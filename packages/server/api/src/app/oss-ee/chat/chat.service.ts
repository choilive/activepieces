import { ActivepiecesError, AIProviderName, AiUsageEnvironment, apId, ErrorCode, isNil, SeekPage } from '@activepieces/core-utils'
import { AgentConversation, AgentConversationStatus, AgentHistoryMessage, AgentPromptOverride, AgentRunSource, AgentToolType, ExecuteAgentRunJobData, LATEST_JOB_DATA_SCHEMA_VERSION, PersistedAgentMessage, PersistedAgentRole, Project, SendAgentMessageRequest, SetAgentMessageFeedbackRequest, WorkerJobType } from '@activepieces/shared'
import dayjs from 'dayjs'
import { FastifyBaseLogger } from 'fastify'
import { LessThan } from 'typeorm'
import { ProviderScope } from '../../ai/ai-key-scope'
import { aiProviderService } from '../../ai/ai-provider-service'
import { repoFactory } from '../../core/db/repo-factory'
import { buildPaginator } from '../../helper/pagination/build-paginator'
import { paginationHelper } from '../../helper/pagination/pagination-utils'
import { platformService } from '../../platform/platform.service'
import { projectService } from '../../project/project-service'
import { userService } from '../../user/user-service'
import { jobQueue, JobType } from '../../workers/job-queue/job-queue'
import { agentFlowTools } from '../agents/agent-flow-tools'
import { agentEntity } from '../agents/agents.entities'
import { chatDb } from './chat-db'
import { chatFlowStep } from './chat-flow-step'
import { chatHistory } from './chat-history'
import { chatStore } from './chat-store'
import { chatConversationEntity, jsonColumn } from './chat.entities'

const EVAL_CONVERSATION_PREFIX = 'evalconv'
const STALE_STREAMING_SECONDS = 90
const STALE_FLOW_STEP_BATCH = 100
const LIST_OMITTED_COLUMNS = ['messages', 'uiMessages', 'summary']

const conversationRepo = repoFactory(chatConversationEntity)
const agentRepo = repoFactory(agentEntity)

function isEvalConversationId(id: string): boolean {
    return id.startsWith(EVAL_CONVERSATION_PREFIX)
}

function staleCutoff(): Date {
    return dayjs().subtract(STALE_STREAMING_SECONDS, 'second').toDate()
}

function conversationNotFound(id: string): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.ENTITY_NOT_FOUND,
        params: { entityType: 'ChatConversation', entityId: id },
    })
}

async function getOwnedOrThrow({ id, platformId, userId }: OwnedParams): Promise<AgentConversation> {
    if (isEvalConversationId(id)) {
        throw conversationNotFound(id)
    }
    const conversation = await conversationRepo().findOneBy({ id, platformId, userId })
    if (isNil(conversation)) {
        throw conversationNotFound(id)
    }
    return recoverIfStale({ conversation })
}

// Evaluation conversations are loaded by the worker's config call, which is not user-facing.
async function getForTurnOrThrow({ id, platformId, userId }: OwnedParams): Promise<AgentConversation> {
    const conversation = await conversationRepo().findOneBy({ id, platformId, userId })
    if (isNil(conversation)) {
        throw conversationNotFound(id)
    }
    return conversation
}

async function recoverIfStale({ conversation }: { conversation: AgentConversation }): Promise<AgentConversation> {
    const flowStepRecoveredBySweep = conversation.source === AgentRunSource.FLOW_STEP
    if (flowStepRecoveredBySweep || conversation.status !== AgentConversationStatus.STREAMING || !dayjs(conversation.updated).isBefore(staleCutoff())) {
        return conversation
    }
    await conversationRepo().update(
        { id: conversation.id, platformId: conversation.platformId, status: AgentConversationStatus.STREAMING, updated: LessThan(staleCutoff().toISOString()) },
        { status: AgentConversationStatus.IDLE, activeRunId: null },
    )
    return conversationRepo().findOneByOrFail({ id: conversation.id, platformId: conversation.platformId })
}

// Deliberately cross-tenant: a maintenance sweep over every platform. Evaluation conversations are observed, never recovered.
async function recoverAllStaleStreamingConversations({ log }: { log: FastifyBaseLogger }): Promise<void> {
    const result = await conversationRepo()
        .createQueryBuilder()
        .update()
        .set({ status: AgentConversationStatus.IDLE, activeRunId: null })
        .where('"status" = :status', { status: AgentConversationStatus.STREAMING })
        .andWhere('"source" <> :flowStep', { flowStep: AgentRunSource.FLOW_STEP })
        .andWhere('"updated" < :cutoff', { cutoff: staleCutoff() })
        .andWhere('"id" NOT LIKE :evalPrefix', { evalPrefix: `${EVAL_CONVERSATION_PREFIX}%` })
        .execute()
    if ((result.affected ?? 0) > 0) {
        log.info({ recoveredCount: result.affected }, '[chat#recoverAllStaleStreamingConversations] Recovered stale conversations')
    }
    await recoverStaleFlowSteps({ log })
}

// A dead worker must not leave the flow paused until the waitpoint deadline.
async function recoverStaleFlowSteps({ log }: { log: FastifyBaseLogger }): Promise<void> {
    const stale = await conversationRepo().find({
        where: { source: AgentRunSource.FLOW_STEP, status: AgentConversationStatus.STREAMING, updated: LessThan(staleCutoff().toISOString()) },
        take: STALE_FLOW_STEP_BATCH,
    })
    for (const conversation of stale) {
        const claimed = await chatDb.updateAndCount({
            repo: conversationRepo(),
            where: { id: conversation.id, platformId: conversation.platformId, status: AgentConversationStatus.STREAMING, updated: LessThan(staleCutoff().toISOString()) },
            set: chatFlowStep.markFailed(),
        })
        if (claimed > 0) {
            await chatFlowStep.failStaleRun({ conversation, log })
        }
    }
}

function assertRunCurrent({ conversation, runId, allowFinished }: { conversation: AgentConversation, runId?: string, allowFinished?: boolean }): void {
    if (isNil(runId) || conversation.activeRunId === runId) {
        return
    }
    if (allowFinished && isNil(conversation.activeRunId)) {
        return
    }
    throw new ActivepiecesError({
        code: ErrorCode.AGENT_RUN_SUPERSEDED,
        params: { message: 'A newer run took over this conversation' },
    })
}

async function create({ platformId, userId, title, modelName, modelTierId, providerConfigId, source, agentId, projectId, log }: {
    platformId: string
    userId: string
    title?: string | null
    modelName?: string | null
    modelTierId?: string | null
    providerConfigId?: string | null
    source?: AgentRunSource
    agentId?: string | null
    projectId?: string | null
    log: FastifyBaseLogger
}): Promise<AgentConversation> {
    const accessibleProjectId = isNil(projectId) || !isNil(agentId)
        ? projectId ?? null
        : (await listAccessibleProjects({ platformId, userId, log })).find((project) => project.id === projectId)?.id ?? null
    return conversationRepo().save({
        id: apId(),
        platformId,
        userId,
        projectId: accessibleProjectId,
        agentId: agentId ?? null,
        flowRunId: null,
        waitpointId: null,
        aiCredits: null,
        source: source ?? AgentRunSource.CHAT,
        title: title ?? null,
        modelName: modelName ?? null,
        modelTierId: modelTierId ?? null,
        providerConfigId: providerConfigId ?? null,
        status: AgentConversationStatus.IDLE,
        activeRunId: null,
        messages: [],
        uiMessages: null,
        summary: null,
        summarizedUpToIndex: null,
    })
}

async function list({ platformId, userId, cursor, limit, agentId }: { platformId: string, userId: string, cursor: string | null, limit: number, agentId?: string }): Promise<SeekPage<Omit<AgentConversation, 'messages' | 'uiMessages' | 'summary'>>> {
    const decodedCursor = paginationHelper.decodeCursor(cursor)
    const paginator = buildPaginator({
        entity: chatConversationEntity,
        query: {
            limit,
            order: 'DESC',
            afterCursor: decodedCursor.nextCursor,
            beforeCursor: decodedCursor.previousCursor,
        },
    })
    const alias = chatConversationEntity.options.name
    const columns = Object.keys(chatConversationEntity.options.columns).filter((column) => !LIST_OMITTED_COLUMNS.includes(column))
    const queryBuilder = conversationRepo()
        .createQueryBuilder(alias)
        .select(columns.map((column) => `${alias}.${column}`))
        .where({ platformId, userId, source: isNil(agentId) ? AgentRunSource.CHAT : AgentRunSource.AGENT })
        .andWhere(isNil(agentId) ? `${alias}."agentId" IS NULL` : `${alias}."agentId" = :agentId`, { agentId })
        .andWhere(`${alias}.id NOT LIKE :evalPrefix`, { evalPrefix: `${EVAL_CONVERSATION_PREFIX}%` })
    const { data, cursor: nextCursor } = await paginator.paginate(queryBuilder)
    const recovered = await Promise.all(data.map(async (row) => {
        const conversation = await recoverIfStale({ conversation: { ...row, messages: [], uiMessages: null, summary: null } })
        const { messages: _messages, uiMessages: _uiMessages, summary: _summary, ...rest } = conversation
        return rest
    }))
    return paginationHelper.createPage(recovered, nextCursor)
}

async function update({ id, platformId, userId, title, modelName, modelTierId, providerConfigId }: OwnedParams & { title?: string | null, modelName?: string | null, modelTierId?: string | null, providerConfigId?: string | null }): Promise<AgentConversation> {
    await getOwnedOrThrow({ id, platformId, userId })
    const changes = {
        ...(title === undefined ? {} : { title }),
        ...(modelName === undefined ? {} : { modelName }),
        ...(modelTierId === undefined ? {} : { modelTierId }),
        ...(providerConfigId === undefined ? {} : { providerConfigId }),
    }
    if (Object.keys(changes).length > 0) {
        await conversationRepo().update({ id, platformId, userId }, changes)
    }
    return getOwnedOrThrow({ id, platformId, userId })
}

async function remove({ id, platformId, userId }: OwnedParams): Promise<void> {
    const conversation = await getOwnedOrThrow({ id, platformId, userId })
    if (conversation.status === AgentConversationStatus.STREAMING) {
        throw new ActivepiecesError({
            code: ErrorCode.VALIDATION,
            params: { message: 'Cannot delete a conversation while it is streaming' },
        })
    }
    await conversationRepo().delete({ id, platformId, userId })
}

async function getMessages({ id, platformId, userId }: OwnedParams): Promise<{ data: PersistedAgentMessage[] | AgentHistoryMessage[] }> {
    const conversation = await getOwnedOrThrow({ id, platformId, userId })
    if (!isNil(conversation.uiMessages)) {
        return { data: conversation.uiMessages }
    }
    return { data: chatHistory.reconstructHistory({ messages: conversation.messages }) }
}

async function setFeedback({ id, platformId, userId, messageIndex, feedback }: OwnedParams & { messageIndex: number, feedback: SetAgentMessageFeedbackRequest }): Promise<void> {
    const conversation = await getOwnedOrThrow({ id, platformId, userId })
    const target = conversation.uiMessages?.[messageIndex]
    if (isNil(conversation.uiMessages) || isNil(target) || target.role !== PersistedAgentRole.ASSISTANT) {
        throw conversationNotFound(id)
    }
    const { feedback: _previous, ...withoutFeedback } = target
    const updated: PersistedAgentMessage = isNil(feedback.rating)
        ? withoutFeedback
        : {
            ...withoutFeedback,
            feedback: {
                rating: feedback.rating,
                ...(feedback.reasons === undefined ? {} : { reasons: feedback.reasons }),
                ...(feedback.comment === undefined ? {} : { comment: feedback.comment }),
            },
        }
    const uiMessages = conversation.uiMessages.map((message, index) => index === messageIndex ? updated : message)
    await conversationRepo().update({ id, platformId, userId }, { uiMessages: jsonColumn(uiMessages) })
}

async function cancel({ id, platformId, userId }: OwnedParams): Promise<void> {
    const conversation = await getOwnedOrThrow({ id, platformId, userId })
    if (conversation.status === AgentConversationStatus.STREAMING && !isNil(conversation.activeRunId)) {
        await chatStore.requestCancel({ conversationId: id, runId: conversation.activeRunId })
    }
}

async function send({ id, platformId, userId, request, log }: OwnedParams & { request: SendAgentMessageRequest, log: FastifyBaseLogger }): Promise<{ conversationId: string, runId: string }> {
    const conversation = await getOwnedOrThrow({ id, platformId, userId })
    await chatStore.consumeMessageQuota({ platformId, userId })
    const providerProjectId = conversation.projectId ?? (await listAccessibleProjects({ platformId, userId, log }))[0]?.id
    await assertChatProviderUsable({ platformId, projectId: providerProjectId, log })
    if (conversation.status === AgentConversationStatus.STREAMING && !isNil(conversation.activeRunId)) {
        await chatStore.requestCancel({ conversationId: id, runId: conversation.activeRunId })
    }
    const runId = request.runId ?? apId()
    await startTurn({
        conversation,
        runId,
        userMessage: request.content,
        files: request.files,
        messageSource: request.messageSource,
        log,
    })
    return { conversationId: id, runId }
}

async function startTurn({ conversation, runId, userMessage, files, messageSource, promptOverride, dryRun, discoveryOnly, log }: {
    conversation: AgentConversation
    runId: string
    userMessage: string
    files?: ExecuteAgentRunJobData['files']
    messageSource?: ExecuteAgentRunJobData['messageSource']
    promptOverride?: AgentPromptOverride
    dryRun?: boolean
    discoveryOnly?: boolean
    log: FastifyBaseLogger
}): Promise<void> {
    await conversationRepo().update(
        { id: conversation.id, platformId: conversation.platformId },
        { status: AgentConversationStatus.STREAMING, activeRunId: runId },
    )
    const agentFields = await agentJobFields({ conversation, log })
    await jobQueue(log).add({
        id: apId(),
        type: JobType.ONE_TIME,
        data: {
            schemaVersion: LATEST_JOB_DATA_SCHEMA_VERSION,
            jobType: WorkerJobType.EXECUTE_AGENT_RUN,
            conversationId: conversation.id,
            runId,
            projectId: conversation.projectId ?? null,
            platformId: conversation.platformId,
            userId: conversation.userId,
            userMessage,
            source: conversation.source,
            modelName: conversation.modelName ?? null,
            ...(isNil(conversation.modelTierId) ? {} : { modelTierId: conversation.modelTierId }),
            ...(isNil(conversation.providerConfigId) ? {} : { providerConfigId: conversation.providerConfigId }),
            ...agentFields,
            ...(messageSource === undefined ? {} : { messageSource }),
            ...(files === undefined ? {} : { files }),
            ...(promptOverride === undefined ? {} : { promptOverride }),
            ...(dryRun === undefined ? {} : { dryRun }),
            ...(discoveryOnly === undefined ? {} : { discoveryOnly }),
        },
    })
}

async function agentJobFields({ conversation, log }: { conversation: AgentConversation, log: FastifyBaseLogger }): Promise<Partial<ExecuteAgentRunJobData>> {
    const isAgentChat = conversation.source === AgentRunSource.AGENT || conversation.source === AgentRunSource.AGENT_BUILDER
    if (!isAgentChat || isNil(conversation.agentId) || isNil(conversation.projectId)) {
        return {}
    }
    const agent = await agentRepo().findOneBy({ id: conversation.agentId })
    if (isNil(agent)) {
        throw conversationNotFound(conversation.id)
    }
    const { draft } = agent
    const model: Partial<ExecuteAgentRunJobData> = {
        agentId: agent.id,
        ...(isNil(draft.modelName) ? {} : { modelName: draft.modelName }),
        ...(isNil(draft.modelTierId) ? {} : { modelTierId: draft.modelTierId }),
        ...(isNil(draft.provider) ? {} : { provider: draft.provider }),
        ...(isNil(draft.providerConfigId) ? {} : { providerConfigId: draft.providerConfigId }),
    }
    if (conversation.source === AgentRunSource.AGENT_BUILDER) {
        return { ...model, environment: AiUsageEnvironment.TESTING }
    }
    const flowTools = await agentFlowTools.resolveFlowTools({ tools: draft.tools, projectId: conversation.projectId, log })
    return {
        ...model,
        tools: draft.tools.filter((tool) => tool.type !== AgentToolType.FLOW),
        flowTools,
        structuredOutput: draft.structuredOutput,
        maxSteps: draft.maxSteps,
        environment: AiUsageEnvironment.TESTING,
    }
}

function providerScope({ projectId }: { projectId: string | null | undefined }): ProviderScope {
    return isNil(projectId) ? { type: 'platform' } : { type: 'project', projectId }
}

// A job for a provider that cannot run must never be enqueued.
async function assertChatProviderUsable({ platformId, projectId, log }: { platformId: string, projectId?: string | null, log: FastifyBaseLogger }): Promise<void> {
    const provider = await aiProviderService(log).getChatProvider({ platformId, scope: providerScope({ projectId }) })
    if (isNil(provider)) {
        throw new ActivepiecesError({
            code: ErrorCode.ENTITY_NOT_FOUND,
            params: { entityType: 'ChatAiProvider' },
        })
    }
    const remaining = await creditsRemaining({ platformId, provider: provider.provider, log })
    if (!isNil(remaining) && remaining <= 0) {
        const { usage } = await platformService(log).getOneWithPlanAndUsageOrThrow(platformId)
        throw new ActivepiecesError({
            code: ErrorCode.AI_CREDIT_LIMIT_EXCEEDED,
            params: { usage: usage?.creditsUsed ?? 0, limit: (usage?.creditsUsed ?? 0) + remaining },
        })
    }
}

// null means the run is not metered: a bring-your-own key, or no credit limit.
async function creditsRemaining({ platformId, provider, log }: { platformId: string, provider: AIProviderName, log: FastifyBaseLogger }): Promise<number | null> {
    if (provider !== AIProviderName.ACTIVEPIECES) {
        return null
    }
    const { usage } = await platformService(log).getOneWithPlanAndUsageOrThrow(platformId)
    return usage?.creditsRemaining ?? null
}

async function listAccessibleProjects({ platformId, userId, log }: { platformId: string, userId: string, log: FastifyBaseLogger }): Promise<Project[]> {
    const user = await userService(log).getOneOrFail({ id: userId })
    return projectService(log).getAllForUser({
        platformId,
        userId,
        isPrivileged: userService(log).isUserPrivileged(user),
    })
}

async function updateProject({ id, platformId, projectId, runId, log }: { id: string, platformId: string, projectId: string | null, runId?: string, log: FastifyBaseLogger }): Promise<void> {
    const conversation = await conversationRepo().findOneBy({ id, platformId })
    if (isNil(conversation)) {
        throw conversationNotFound(id)
    }
    if (!isNil(projectId)) {
        const projects = await listAccessibleProjects({ platformId, userId: conversation.userId, log })
        if (!projects.some((project) => project.id === projectId)) {
            throw new ActivepiecesError({
                code: ErrorCode.ENTITY_NOT_FOUND,
                params: { entityType: 'project', entityId: projectId },
            })
        }
    }
    await conversationRepo().update(
        { id, platformId, ...(isNil(runId) ? {} : { activeRunId: runId }) },
        { projectId },
    )
}

export const chatService = {
    conversationRepo,
    isEvalConversationId,
    getOwnedOrThrow,
    getForTurnOrThrow,
    recoverIfStale,
    recoverAllStaleStreamingConversations,
    assertRunCurrent,
    create,
    list,
    update,
    remove,
    getMessages,
    setFeedback,
    cancel,
    send,
    startTurn,
    providerScope,
    assertChatProviderUsable,
    creditsRemaining,
    listAccessibleProjects,
    updateProject,
}

export { EVAL_CONVERSATION_PREFIX }

type OwnedParams = {
    id: string
    platformId: string
    userId: string
}
