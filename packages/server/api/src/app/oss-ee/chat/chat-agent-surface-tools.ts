import { isDeepStrictEqual } from 'node:util'
import { ActivepiecesError, isNil, isObject, Permission, tryCatch } from '@activepieces/core-utils'
import { Agent, AGENT_SELF_EDIT_TOOLS, AGENT_SURFACE_TOOLS, AgentConfig, AgentIcon, AgentRunSource, AgentToolType, AgentVisibility, ColorName, DEFAULT_AGENT_MAX_STEPS, MAX_AGENT_TOOLS, mcpToolNameUtils } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { In } from 'typeorm'
import { z } from 'zod'
import { appConnectionService } from '../../app-connection/app-connection-service/app-connection-service'
import { repoFactory } from '../../core/db/repo-factory'
import { system } from '../../helper/system/system'
import { AppSystemProp } from '../../helper/system/system-props'
import { mcpUtils } from '../../mcp/tools/mcp-utils'
import { pieceMetadataService } from '../../pieces/metadata/piece-metadata-service'
import { agentAccess } from '../agents/agent-access'
import { agentService } from '../agents/agent.service'
import { agentEntity } from '../agents/agents.entities'
import { chatMemory } from './chat-memory'
import { chatStore } from './chat-store'
import { chatService } from './chat.service'

const LIST_LIMIT_PER_PROJECT = 50
const HANDLED_TOOLS: readonly string[] = [...AGENT_SURFACE_TOOLS, 'ap_remember']

const agentRepo = repoFactory(agentEntity)

function handles({ toolName }: { toolName: string }): boolean {
    return HANDLED_TOOLS.includes(toolName)
}

async function execute({ toolName, toolInput, platformId, userId, conversationId, requestSource, log }: {
    toolName: string
    toolInput: Record<string, unknown>
    platformId: string
    userId: string
    conversationId?: string
    requestSource?: AgentRunSource
    log: FastifyBaseLogger
}): Promise<unknown> {
    const conversation = isNil(conversationId) ? null : await chatService.conversationRepo().findOneBy({ id: conversationId, platformId, userId })
    const source = conversation?.source ?? requestSource ?? AgentRunSource.CHAT
    const scope: ToolScope = { platformId, userId, conversation, source, log }
    if (toolName === 'ap_remember') {
        return source === AgentRunSource.CHAT ? remember({ scope, toolInput }) : { error: 'Memory is only available in the assistant chat.' }
    }
    const refusal = refuseBySource({ toolName, toolInput, scope })
    if (!isNil(refusal)) {
        return { error: refusal }
    }
    const approval = await checkApproval({ toolInput, userId })
    if (!isNil(approval)) {
        return { error: approval }
    }
    const { data, error } = await tryCatch(() => dispatch({ toolName, toolInput, scope }))
    if (!isNil(error)) {
        return { error: messageOf({ error }) }
    }
    return data
}

async function dispatch({ toolName, toolInput, scope }: { toolName: string, toolInput: Record<string, unknown>, scope: ToolScope }): Promise<unknown> {
    switch (toolName) {
        case 'ap_list_agents':
            return listAgents({ scope })
        case 'ap_create_agent':
            return createAgent({ scope, input: z.object({ displayName: z.string().min(1), instructions: z.string(), description: z.string().optional() }).parse(toolInput) })
        case 'ap_update_agent':
            return updateAgent({ scope, input: z.object({ agentId: z.string().optional(), displayName: z.string().min(1).optional(), description: z.string().optional(), instructions: z.string().optional(), publish: z.boolean().optional() }).parse(toolInput) })
        case 'ap_add_agent_tool':
            return addAgentTool({ scope, input: z.object({ agentId: z.string().optional(), pieceName: z.string(), actionNames: z.array(z.string()).min(1), connectionExternalId: z.string().optional(), publish: z.boolean().optional() }).parse(toolInput) })
        case 'ap_remove_agent_tool':
            return removeAgentTool({ scope, input: z.object({ agentId: z.string().optional(), actionNames: z.array(z.string()).min(1), pieceName: z.string().optional(), publish: z.boolean().optional() }).parse(toolInput) })
        default:
            return { error: 'Unknown tool' }
    }
}

function refuseBySource({ toolName, toolInput, scope }: { toolName: string, toolInput: Record<string, unknown>, scope: ToolScope }): string | null {
    if (scope.source === AgentRunSource.FLOW_STEP) {
        return 'Agent tools are not available in a flow step.'
    }
    if (scope.source === AgentRunSource.AGENT) {
        if (!AGENT_SELF_EDIT_TOOLS.includes(toolName)) {
            return 'This agent can only edit itself.'
        }
        const requested = toolInput['agentId']
        if (typeof requested === 'string' && requested !== scope.conversation?.agentId) {
            return 'This agent can only edit itself.'
        }
    }
    return null
}

async function checkApproval({ toolInput, userId }: { toolInput: Record<string, unknown>, userId: string }): Promise<string | null> {
    const gateId = toolInput['approvedGateId']
    if (typeof gateId !== 'string') {
        return null
    }
    const decision = await chatStore.getGateDecision({ gateId, userId })
    return decision?.approved === true ? null : 'This change was not approved.'
}

async function listAgents({ scope }: { scope: ToolScope }): Promise<unknown> {
    const projectIds = isNil(scope.conversation?.projectId)
        ? (await chatService.listAccessibleProjects({ platformId: scope.platformId, userId: scope.userId, log: scope.log })).map((project) => project.id)
        : [scope.conversation.projectId]
    const pages = await Promise.all(projectIds.map((projectId) => agentService(scope.log).list({
        userId: scope.userId,
        platformId: scope.platformId,
        request: { projectId, limit: LIST_LIMIT_PER_PROJECT, connectionExternalIds: undefined },
    })))
    const ids = pages.flatMap((page) => page.data.map((summary) => summary.id))
    const rows = ids.length === 0 ? [] : await agentRepo().findBy({ id: In(ids) })
    return { agents: rows.map((agent) => describe({ agent })) }
}

async function createAgent({ scope, input }: { scope: ToolScope, input: { displayName: string, instructions: string, description?: string } }): Promise<unknown> {
    const projectId = scope.conversation?.projectId
    if (isNil(projectId)) {
        return { error: 'No project selected' }
    }
    const access = await agentAccess.resolve({ userId: scope.userId, projectId, log: scope.log })
    if (!access.permissions.includes(Permission.WRITE_AGENT)) {
        return { error: 'You do not have permission to create agents in this project.' }
    }
    const agent = await agentService(scope.log).create({
        userId: scope.userId,
        platformId: scope.platformId,
        request: {
            projectId,
            displayName: input.displayName,
            description: input.description ?? null,
            icon: AgentIcon.BOT,
            color: ColorName.PURPLE,
            visibility: AgentVisibility.PROJECT,
            folderId: null,
            draft: AgentConfig.parse({ instructions: input.instructions, provider: null, providerConfigId: null, modelName: null, modelTierId: null, maxSteps: DEFAULT_AGENT_MAX_STEPS, tools: [], structuredOutput: [] }),
        },
    })
    return describe({ agent })
}

async function updateAgent({ scope, input }: { scope: ToolScope, input: { agentId?: string, displayName?: string, description?: string, instructions?: string, publish?: boolean } }): Promise<unknown> {
    const agent = await loadTarget({ scope, agentId: input.agentId })
    if (typeof agent === 'string') {
        return { error: agent }
    }
    const updated = await saveChanges({
        scope,
        agent,
        draft: { ...agent.draft, ...(input.instructions === undefined ? {} : { instructions: input.instructions }) },
        publish: input.publish,
        extra: { ...(input.displayName === undefined ? {} : { displayName: input.displayName }), ...(input.description === undefined ? {} : { description: input.description }) },
    })
    return describe({ agent: updated })
}

async function addAgentTool({ scope, input }: { scope: ToolScope, input: { agentId?: string, pieceName: string, actionNames: string[], connectionExternalId?: string, publish?: boolean } }): Promise<unknown> {
    const agent = await loadTarget({ scope, agentId: input.agentId })
    if (typeof agent === 'string') {
        return { error: agent }
    }
    const pieceName = mcpUtils.normalizePieceName(input.pieceName) ?? input.pieceName
    const piece = await pieceMetadataService(scope.log).get({ name: pieceName, projectId: agent.projectId, platformId: scope.platformId })
    if (isNil(piece)) {
        return { error: `Piece "${pieceName}" not found.` }
    }
    const unknownActions = input.actionNames.filter((actionName) => isNil(piece.actions[actionName]))
    if (unknownActions.length > 0) {
        return { error: `Unknown actions for ${pieceName}: ${unknownActions.join(', ')}` }
    }
    if (!isNil(input.connectionExternalId)) {
        const connection = await appConnectionService(scope.log).getOneWithoutValue({ projectId: agent.projectId, platformId: scope.platformId, externalId: input.connectionExternalId })
        if (isNil(connection)) {
            return { error: `The connection "${input.connectionExternalId}" does not exist in the agent's project.` }
        }
    }
    const added = input.actionNames.map((actionName) => ({
        type: AgentToolType.PIECE as const,
        toolName: mcpToolNameUtils.createPieceToolName(pieceName, actionName),
        pieceMetadata: {
            pieceName,
            pieceVersion: piece.version,
            actionName,
            ...(isNil(input.connectionExternalId) ? {} : { predefinedInput: { auth: input.connectionExternalId, fields: {} } }),
        },
    }))
    const kept = agent.draft.tools.filter((tool) => tool.type !== AgentToolType.PIECE
        || !added.some((candidate) => candidate.pieceMetadata.pieceName === tool.pieceMetadata.pieceName && candidate.pieceMetadata.actionName === tool.pieceMetadata.actionName))
    const tools = [...kept, ...added]
    if (tools.length > MAX_AGENT_TOOLS) {
        return { error: `An agent can have at most ${MAX_AGENT_TOOLS} tools.` }
    }
    const pieceHasAuth = Array.isArray(piece.auth) ? piece.auth.length > 0 : !isNil(piece.auth)
    const updated = await saveChanges({ scope, agent, draft: { ...agent.draft, tools }, publish: input.publish, extra: {} })
    return {
        ...describe({ agent: updated }),
        ...(pieceHasAuth && isNil(input.connectionExternalId) ? { needsConnection: true } : {}),
    }
}

async function removeAgentTool({ scope, input }: { scope: ToolScope, input: { agentId?: string, actionNames: string[], pieceName?: string, publish?: boolean } }): Promise<unknown> {
    const agent = await loadTarget({ scope, agentId: input.agentId })
    if (typeof agent === 'string') {
        return { error: agent }
    }
    const normalized = isNil(input.pieceName) ? undefined : mcpUtils.normalizePieceName(input.pieceName) ?? input.pieceName
    const matching = agent.draft.tools.flatMap((tool) => tool.type === AgentToolType.PIECE
        && input.actionNames.includes(tool.pieceMetadata.actionName)
        && (isNil(normalized) || tool.pieceMetadata.pieceName === normalized)
        ? [tool]
        : [])
    const pieces = new Set(matching.map((tool) => tool.pieceMetadata.pieceName))
    if (isNil(normalized) && pieces.size > 1) {
        return { error: `The action names match tools of several pieces (${[...pieces].join(', ')}). Pass pieceName to say which one.` }
    }
    const tools = agent.draft.tools.filter((tool) => !matching.some((removed) => removed === tool))
    const updated = await saveChanges({ scope, agent, draft: { ...agent.draft, tools }, publish: input.publish, extra: {} })
    return describe({ agent: updated })
}

async function remember({ scope, toolInput }: { scope: ToolScope, toolInput: Record<string, unknown> }): Promise<unknown> {
    const { memory } = z.object({ memory: z.string() }).parse(toolInput)
    const { error } = await tryCatch(() => chatMemory.remember({ platformId: scope.platformId, userId: scope.userId, memory, log: scope.log }))
    return isNil(error) ? { saved: true } : { error: messageOf({ error }) }
}

async function loadTarget({ scope, agentId }: { scope: ToolScope, agentId: string | undefined }): Promise<Agent | string> {
    const target = agentId ?? scope.conversation?.agentId
    if (isNil(target)) {
        return 'agentId is required'
    }
    const { data, error } = await tryCatch(() => agentService(scope.log).getVisibleOrThrow({ id: target, userId: scope.userId, platformId: scope.platformId, permission: Permission.WRITE_AGENT }))
    if (error) {
        return messageOf({ error })
    }
    return data.agent
}

async function saveChanges({ scope, agent, draft, publish, extra }: { scope: ToolScope, agent: Agent, draft: AgentConfig, publish: boolean | undefined, extra: { displayName?: string, description?: string } }): Promise<Agent> {
    const goLive = publish === true && scope.source !== AgentRunSource.AGENT_BUILDER
    return agentService(scope.log).update({
        id: agent.id,
        userId: scope.userId,
        platformId: scope.platformId,
        request: { ...extra, draft, goLive },
    })
}

function describe({ agent }: { agent: Agent }): AgentDescription {
    return {
        id: agent.id,
        displayName: agent.displayName,
        description: agent.description ?? null,
        isPublished: !isNil(agent.published),
        hasUnpublishedChanges: !isDeepStrictEqual(agent.draft, agent.published),
        url: `${system.getOrThrow(AppSystemProp.FRONTEND_URL)}/projects/${agent.projectId}/agents/${agent.id}`,
    }
}

function messageOf({ error }: { error: unknown }): string {
    if (error instanceof ActivepiecesError) {
        const params: unknown = error.error.params
        const message = isObject(params) && typeof params['message'] === 'string' ? params['message'] : null
        return message ?? `Request failed (${error.error.code})`
    }
    return error instanceof Error ? error.message : 'Request failed'
}

export const chatAgentSurfaceTools = {
    handles,
    execute,
}

type ToolScope = {
    platformId: string
    userId: string
    conversation: Awaited<ReturnType<ReturnType<typeof chatService.conversationRepo>['findOneBy']>>
    source: AgentRunSource
    log: FastifyBaseLogger
}

type AgentDescription = {
    id: string
    displayName: string
    description: string | null
    isPublished: boolean
    hasUnpublishedChanges: boolean
    url: string
}
