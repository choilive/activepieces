import { ActivepiecesError, AIProviderName, ErrorCode, isNil } from '@activepieces/core-utils'
import { ACTIVEPIECES_CHAT_TIERS, Agent, AgentConfig, AgentConfigResponse, AgentConversation, AgentModelCandidate, AgentRunSource, AgentToolType, DEFAULT_CHAT_TIER_ID, GetAgentConfigRequest, GetProviderConfigResponse, PersistedAgentMessage, PersistedAgentPartType, PersistedAgentRole, Project } from '@activepieces/shared'
import { ModelMessage } from 'ai'
import { FastifyBaseLogger } from 'fastify'
import { z } from 'zod'
import { ProviderScope } from '../../ai/ai-key-scope'
import { aiModelCandidates, TierConfigs } from '../../ai/ai-model-candidates'
import { aiProviderService } from '../../ai/ai-provider-service'
import { aiToolConfigService } from '../../ai/ai-tool-config-service'
import { platformModelTierService } from '../../ai/platform-model-tier-service'
import { repoFactory } from '../../core/db/repo-factory'
import { domainHelper } from '../../helper/domain-helper'
import { mcpOAuthTokenService } from '../../mcp/oauth/token/mcp-oauth-token.service'
import { platformService } from '../../platform/platform.service'
import { projectService } from '../../project/project-service'
import { userService } from '../../user/user-service'
import { agentEntity } from '../agents/agents.entities'
import { ossEeEmailService } from '../helper/email/email-service'
import { chatCompaction } from './chat-compaction'
import { chatFiles } from './chat-files'
import { chatMemory } from './chat-memory'
import { chatModels } from './chat-models'
import { chatPersonalization } from './chat-personalization'
import { chatPrompt } from './chat-prompt'
import { jsonColumn } from './chat.entities'
import { chatService } from './chat.service'

const MessagesSchema = z.array(z.record(z.string(), z.unknown()))
const SUBAGENTS_NOTE_FILE = 'chat-subagents-note.md'

const agentRepo = repoFactory(agentEntity)

async function getAgentConfig({ request, log }: { request: GetAgentConfigRequest, log: FastifyBaseLogger }): Promise<AgentConfigResponse> {
    const { conversationId, platformId, userId, userMessage, files, promptOverride, dryRun } = request
    const conversation = await chatService.getForTurnOrThrow({ id: conversationId, platformId, userId })
    chatService.assertRunCurrent({ conversation, runId: request.runId })
    const source = conversation.source
    const agent = await loadAgent({ conversation })
    const agentConfig = configFor({ source, agent })
    const scope = chatService.providerScope({ projectId: conversation.projectId })
    const model = await selectModel({ request, conversation, agentConfig, scope, log })

    const projects = await chatService.listAccessibleProjects({ platformId, userId, log })
    const selectedProject = source === AgentRunSource.CHAT
        ? pickProject({ projects, projectId: conversation.projectId })
        : await pinnedProject({ projectId: conversation.projectId ?? null, log })
    if (source === AgentRunSource.CHAT && selectedProject?.id !== conversation.projectId) {
        await chatService.conversationRepo().update({ id: conversationId, platformId }, { projectId: selectedProject?.id ?? null })
    }
    const visibleProjects = source === AgentRunSource.CHAT ? projects : isNil(selectedProject) ? [] : [selectedProject]

    const savedFiles = await Promise.all((files ?? []).map(async (file) => {
        const saved = await chatFiles.save({ platformId, projectId: selectedProject?.id, data: Buffer.from(file.data, 'base64'), mediaType: file.mimeType, fileName: file.name, log })
        return { ...file, fileId: saved.fileId }
    }))
    const attachmentNote = savedFiles.length === 0
        ? ''
        : `\n\nAttachments:\n${savedFiles.map((file) => `- ${file.name} (${file.mimeType}, fileId: ${file.fileId})`).join('\n')}`
    const storedUserMessage: ModelMessage = { role: 'user', content: `${userMessage}${attachmentNote}` }
    const richUserMessage: ModelMessage = savedFiles.length === 0
        ? storedUserMessage
        : {
            role: 'user',
            content: [
                { type: 'text', text: `${userMessage}${attachmentNote}` },
                ...savedFiles.map((file) => file.mimeType.startsWith('image/')
                    ? { type: 'image' as const, image: file.data, mediaType: file.mimeType }
                    : { type: 'file' as const, data: file.data, mediaType: file.mimeType }),
            ],
        }
    const newUiMessage: PersistedAgentMessage = { role: PersistedAgentRole.USER, parts: [{ type: PersistedAgentPartType.TEXT, text: userMessage }] }
    const allMessages = [...chatCompaction.toModelMessages({ raw: conversation.messages }), storedUserMessage]
    const previousUiMessages = [...(conversation.uiMessages ?? []), newUiMessage]
    await chatService.conversationRepo().update({ id: conversationId, platformId }, {
        messages: jsonColumn(MessagesSchema.parse(allMessages)),
        uiMessages: jsonColumn(previousUiMessages),
    })

    const aiTools = await aiToolConfigService(log).getEnabledTools({ platformId })
    const { systemPrompt, guides } = await buildSystemPrompt({ source, agent, agentConfig, projects: visibleProjects, selectedProject, model, aiTools, dryRun: dryRun ?? false, promptOverride, request })

    const prepared = await chatCompaction.prepare({
        messages: allMessages,
        summary: conversation.summary ?? null,
        summarizedUpToIndex: conversation.summarizedUpToIndex ?? null,
        systemPromptLength: systemPrompt.length,
        model: { credentials: model.credentials, modelId: model.fastModelId },
        log,
    })
    if (prepared.summary !== (conversation.summary ?? null)) {
        await chatService.conversationRepo().update({ id: conversationId, platformId }, { summary: prepared.summary, summarizedUpToIndex: prepared.summarizedUpToIndex })
    }
    const payload = [...prepared.payload.slice(0, -1), richUserMessage]

    const [user, plan] = await Promise.all([
        userService(log).getMetaInformation({ id: userId }),
        platformService(log).getOneWithPlanAndUsageOrThrow(platformId),
    ])
    const agentsAvailable = source !== AgentRunSource.FLOW_STEP && plan.plan.agentsEnabled
    return {
        credentials: model.credentials,
        providerConfigId: model.providerConfigId,
        source,
        modelId: model.modelId,
        fastModelId: model.fastModelId,
        systemPrompt,
        messages: payload,
        allMessages,
        previousUiMessages,
        tier: model.tier,
        ...(isNil(model.platformTier) ? {} : { platformTier: model.platformTier }),
        ...(isNil(model.candidates) ? {} : { candidates: model.candidates }),
        ...(isNil(model.fastCandidate) ? {} : { fastCandidate: model.fastCandidate }),
        mcpCredentials: dryRun ? null : await mcpCredentialsFor({ source, userId, platformId, agent }),
        projects: visibleProjects.map((project) => ({ id: project.id, displayName: project.displayName, type: project.type })),
        guides,
        ...(source === AgentRunSource.CHAT ? { taskSystemPrompt: await chatPrompt.buildTaskPrompt({ projects: visibleProjects, selectedProject }) } : {}),
        aiTools,
        emailEnabled: ossEeEmailService(log).isSmtpConfigured(),
        agentsAvailable,
        userEmail: user.email,
        ...(isNil(agent) ? {} : { agentId: agent.id }),
        ...(isNil(selectedProject) || source === AgentRunSource.CHAT ? {} : { projectId: selectedProject.id }),
    }
}

async function loadAgent({ conversation }: { conversation: AgentConversation }): Promise<Agent | null> {
    const needsAgent = conversation.source === AgentRunSource.AGENT || conversation.source === AgentRunSource.AGENT_BUILDER
    if (isNil(conversation.agentId)) {
        if (needsAgent) {
            throw agentNotFound({ id: conversation.id })
        }
        return null
    }
    const agent = await agentRepo().findOneBy({ id: conversation.agentId })
    if (isNil(agent)) {
        throw agentNotFound({ id: conversation.agentId })
    }
    return agent
}

function configFor({ source, agent }: { source: AgentRunSource, agent: Agent | null }): AgentConfig | null {
    if (isNil(agent)) {
        return null
    }
    if (source === AgentRunSource.FLOW_STEP) {
        if (isNil(agent.published)) {
            throw new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message: 'This agent is not published yet' } })
        }
        return agent.published
    }
    return agent.draft
}

async function selectModel({ request, conversation, agentConfig, scope, log }: {
    request: GetAgentConfigRequest
    conversation: AgentConversation
    agentConfig: AgentConfig | null
    scope: ProviderScope
    log: FastifyBaseLogger
}): Promise<ModelSelection> {
    const { platformId } = conversation
    const tierId = request.modelTierId ?? conversation.modelTierId ?? agentConfig?.modelTierId ?? null
    if (!isNil(tierId)) {
        const configs = await aiModelCandidates(log).resolveConfigs({ platformId, tierId, scope })
        return fromTier({ configs, fast: await fastConfigs({ platformId, scope, log }) })
    }
    const provider = request.provider ?? agentConfig?.provider ?? null
    const configId = request.providerConfigId ?? conversation.providerConfigId ?? agentConfig?.providerConfigId ?? undefined
    const modelName = firstExplicitModel({ names: [request.modelName, conversation.modelName, agentConfig?.modelName] })
    if (!isNil(provider)) {
        const config = await aiProviderService(log).getConfigOrThrow({ platformId, provider, scope, ...(isNil(configId) ? {} : { configId }) })
        return explicit({ config, modelName, scope, log })
    }
    const keyConfig = isNil(configId) ? null : await aiProviderService(log).findKeyConfig({ platformId, configId, scope })
    if (!isNil(keyConfig)) {
        return explicit({ config: keyConfig, modelName, scope, log })
    }
    const legacyTier = ACTIVEPIECES_CHAT_TIERS.find((candidate) => candidate.id === conversation.modelName)
    if (isNil(legacyTier)) {
        const defaultTier = await platformModelTierService.getDefaultForRun({ platformId, scope })
        const configs = isNil(defaultTier) ? null : await aiModelCandidates(log).configsFor({ platformId, forRun: defaultTier })
        if (!isNil(configs) && configs.candidates.length > 0) {
            return fromTier({ configs, fast: await fastConfigs({ platformId, scope, log }) })
        }
    }
    return fromChatProvider({ platformId, scope, tierName: conversation.modelName ?? null, log })
}

async function fromChatProvider({ platformId, scope, tierName, log }: { platformId: string, scope: ProviderScope, tierName: string | null, log: FastifyBaseLogger }): Promise<ModelSelection> {
    const chatProvider = await aiProviderService(log).getChatProvider({ platformId, scope })
    if (isNil(chatProvider)) {
        throw new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'ChatAiProvider' } })
    }
    const tier = ACTIVEPIECES_CHAT_TIERS.find((candidate) => candidate.id === tierName)
        ?? ACTIVEPIECES_CHAT_TIERS.find((candidate) => candidate.id === DEFAULT_CHAT_TIER_ID)
        ?? ACTIVEPIECES_CHAT_TIERS[0]
    const [modelId, fastModelId] = await Promise.all([
        chatModels.resolveModelId({ provider: chatProvider, tierId: tier.id, scope, log }),
        chatModels.resolveModelId({ provider: chatProvider, tierId: 'fast', scope, log }),
    ])
    return { credentials: chatProvider, providerConfigId: chatProvider.configId, modelId, fastModelId, tier: { id: tier.id, thinkingBudget: tier.thinkingBudget, modelId }, provider: chatProvider.provider }
}

async function explicit({ config, modelName, scope, log }: { config: GetProviderConfigResponse, modelName: string | null, scope: ProviderScope, log: FastifyBaseLogger }): Promise<ModelSelection> {
    const [smartModelId, fastModelId] = await Promise.all([
        isNil(modelName) ? chatModels.resolveModelId({ provider: config, tierId: 'smart', scope, log }) : Promise.resolve(modelName),
        chatModels.resolveModelId({ provider: config, tierId: 'fast', scope, log }),
    ])
    return { credentials: config, providerConfigId: config.configId, modelId: smartModelId, fastModelId, tier: { id: 'custom', thinkingBudget: 0, modelId: smartModelId }, provider: config.provider }
}

function fromTier({ configs, fast }: { configs: TierConfigs, fast: TierConfigs | null }): ModelSelection {
    const thinkingBudget = configs.tier.thinkingBudget ?? 0
    const candidates = configs.candidates.map((candidate): AgentModelCandidate => ({ ...candidate.config, providerConfigId: candidate.config.configId, modelId: candidate.modelId, status: candidate.status, thinkingBudget }))
    const first = candidates[0]
    const fastFirst = fast?.candidates[0]
    const fastCandidate: AgentModelCandidate | undefined = isNil(fastFirst) || isNil(fast)
        ? first
        : { ...fastFirst.config, providerConfigId: fastFirst.config.configId, modelId: fastFirst.modelId, status: fastFirst.status, thinkingBudget: fast.tier.thinkingBudget ?? 0 }
    return {
        credentials: configs.candidates[0].config,
        providerConfigId: first.providerConfigId,
        modelId: first.modelId,
        fastModelId: fastCandidate?.modelId ?? first.modelId,
        tier: { id: configs.tier.id, thinkingBudget, modelId: first.modelId },
        platformTier: { id: configs.tier.id, name: configs.tier.name },
        candidates,
        fastCandidate,
        provider: first.provider,
    }
}

async function fastConfigs({ platformId, scope, log }: { platformId: string, scope: ProviderScope, log: FastifyBaseLogger }): Promise<TierConfigs | null> {
    const forRun = await platformModelTierService.getFastForRun({ platformId, scope })
    if (isNil(forRun)) {
        return null
    }
    const configs = await aiModelCandidates(log).configsFor({ platformId, forRun })
    return configs.candidates.length === 0 ? null : configs
}

async function buildSystemPrompt({ source, agent, agentConfig, projects, selectedProject, model, aiTools, dryRun, promptOverride, request }: {
    source: AgentRunSource
    agent: Agent | null
    agentConfig: AgentConfig | null
    projects: Project[]
    selectedProject: Project | null
    model: ModelSelection
    aiTools: Awaited<ReturnType<ReturnType<typeof aiToolConfigService>['getEnabledTools']>>
    dryRun: boolean
    promptOverride: GetAgentConfigRequest['promptOverride']
    request: GetAgentConfigRequest
}): Promise<{ systemPrompt: string, guides: Record<string, string> }> {
    if (source === AgentRunSource.CHAT) {
        const built = await chatPrompt.build({ projects, selectedProject, provider: model.provider, aiTools, dryRun, promptOverride })
        const [note, memory, personalization] = await Promise.all([
            chatPrompt.readPrompt(SUBAGENTS_NOTE_FILE),
            chatMemory.promptSection({ platformId: request.platformId, userId: request.userId }),
            chatPersonalization.promptSection({ platformId: request.platformId, userId: request.userId }),
        ])
        return { guides: built.guides, systemPrompt: [built.systemPrompt, note, memory, personalization].filter((part) => !isNil(part)).join('\n\n') }
    }
    const instructions = agentConfig?.instructions.trim() ?? ''
    const fallbackBrief = `You complete the task you are given. The task is: ${request.userMessage}`
    return chatPrompt.buildForAgent({
        instructions: instructions.length > 0 ? instructions : fallbackBrief,
        agentState: isNil(agent) ? '' : renderAgentState({ agent }),
        builder: source === AgentRunSource.AGENT_BUILDER,
        provider: model.provider,
        aiTools,
        dryRun,
    })
}

function renderAgentState({ agent }: { agent: Agent }): string {
    const { draft } = agent
    const tools = draft.tools.map((tool) => {
        switch (tool.type) {
            case AgentToolType.PIECE:
                return `- ${tool.pieceMetadata.pieceName} / ${tool.pieceMetadata.actionName}${isNil(tool.pieceMetadata.predefinedInput?.auth) ? '' : ` (connection: ${tool.pieceMetadata.predefinedInput.auth})`}`
            case AgentToolType.FLOW:
                return `- Flow: ${tool.flowDisplayName ?? tool.externalFlowId}`
            case AgentToolType.MCP:
                return `- MCP server: ${tool.serverUrl}`
            case AgentToolType.KNOWLEDGE_BASE:
                return `- Knowledge: ${tool.sourceName}`
        }
    })
    return [
        `Name: ${agent.displayName}`,
        `Description: ${agent.description ?? ''}`,
        `Model: ${draft.modelName ?? 'default'}`,
        `Instructions:\n${draft.instructions.length === 0 ? '(none yet)' : draft.instructions}`,
        `Tools:\n${tools.length === 0 ? '(none)' : tools.join('\n')}`,
        `Structured output:\n${draft.structuredOutput.length === 0 ? '(none)' : draft.structuredOutput.map((field) => `- ${field.displayName} (${field.type})`).join('\n')}`,
    ].join('\n')
}

async function mcpCredentialsFor({ source, userId, platformId, agent }: { source: AgentRunSource, userId: string, platformId: string, agent: Agent | null }): Promise<AgentConfigResponse['mcpCredentials']> {
    if (source === AgentRunSource.FLOW_STEP) {
        return null
    }
    const projectId = source === AgentRunSource.CHAT ? null : agent?.projectId ?? null
    return {
        mcpServerUrl: await domainHelper.getInternalUrl({ path: '/mcp/platform' }),
        mcpToken: await mcpOAuthTokenService.issueInternalAccessToken({ userId, platformId, projectId }),
    }
}

async function pinnedProject({ projectId, log }: { projectId: string | null, log: FastifyBaseLogger }): Promise<Project | null> {
    return isNil(projectId) ? null : projectService(log).getOne(projectId).then((project) => project ?? null)
}

function pickProject({ projects, projectId }: { projects: Project[], projectId: string | null | undefined }): Project | null {
    return projects.find((project) => project.id === projectId) ?? projects[0] ?? null
}

function firstExplicitModel({ names }: { names: (string | null | undefined)[] }): string | null {
    const legacy = ACTIVEPIECES_CHAT_TIERS.map((tier): string => tier.id)
    return names.find((name): name is string => !isNil(name) && !legacy.includes(name)) ?? null
}

function agentNotFound({ id }: { id: string }): ActivepiecesError {
    return new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'agent', entityId: id } })
}

export const chatAgentConfig = {
    getAgentConfig,
}

type ModelSelection = {
    credentials: AgentConfigResponse['credentials']
    providerConfigId: string
    modelId: string
    fastModelId: string
    tier: AgentConfigResponse['tier']
    platformTier?: AgentConfigResponse['platformTier']
    candidates?: AgentModelCandidate[]
    fastCandidate?: AgentModelCandidate
    provider: AIProviderName
}
