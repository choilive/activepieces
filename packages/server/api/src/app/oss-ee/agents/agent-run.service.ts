import { AGENT_STEP_TIMEOUT_MS } from '@activepieces/core-piece-types'
import { ActivepiecesError, AIProviderName, AiUsageEnvironment, apId, ApId, ErrorCode, isNil, Permission, SeekPage, tryCatch } from '@activepieces/core-utils'
import { AgentConfig, AgentConversationStatus, AgentOutputField, AgentPieceProps, AgentRunFlowReference, AgentRunListItem, AgentRunSource, AgentTool, AgentToolType, AgentVisibility, DEFAULT_AGENT_MAX_STEPS, ExecuteAgentRunJobData, flowStructureUtil, FlowVersion, LATEST_JOB_DATA_SCHEMA_VERSION, Project, RunEnvironment, WorkerJobType } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { z } from 'zod'
import { aiProviderService } from '../../ai/ai-provider-service'
import { platformModelTierService } from '../../ai/platform-model-tier-service'
import { databaseConnection } from '../../database/database-connection'
import { redisConnections } from '../../database/redis-connections'
import { flowRunService } from '../../flows/flow-run/flow-run-service'
import { flowVersionService } from '../../flows/flow-version/flow-version.service'
import { buildPaginator } from '../../helper/pagination/build-paginator'
import { paginationHelper } from '../../helper/pagination/pagination-utils'
import { platformService } from '../../platform/platform.service'
import { projectService } from '../../project/project-service'
import { waitpointService } from '../../waitpoints/waitpoint-service'
import { WaitpointStatus } from '../../waitpoints/waitpoint-types'
import { jobQueue, JobType } from '../../workers/job-queue/job-queue'
import { chatConversationEntity } from '../chat/chat.entities'
import { chatService } from '../chat/chat.service'
import { agentAccess } from './agent-access'
import { agentFlowTools } from './agent-flow-tools'
import { agentService } from './agent.service'

const TITLE_MAX_LENGTH = 80
const DEFAULT_LIST_LIMIT = 20
const CLAIM_TTL_SECONDS = AGENT_STEP_TIMEOUT_MS / 1000 + 3600

const agentRunService = (log: FastifyBaseLogger) => ({
    async start({ projectId, platformId, request }: { projectId: string, platformId: string, request: RunAgentRequest }): Promise<{ conversationId: string }> {
        const project = await projectService(log).getOneOrThrow(projectId)
        const linked = isNil(request.agentId) ? null : await prepareLinkedRun({ agentExternalId: request.agentId, request, projectId, platformId, log })
        if (isNil(linked)) {
            const existing = await chatService.conversationRepo().findOneBy({
                platformId,
                projectId,
                source: AgentRunSource.FLOW_STEP,
                flowRunId: request.flowRunId,
                waitpointId: request.waitpointId,
            })
            if (!isNil(existing)) {
                return { conversationId: existing.id }
            }
        }
        const saved = linked?.saved ?? null
        const { error, data: conversationId } = await tryCatch(() => enqueueRun({ project, projectId, platformId, request, saved, log }))
        if (!isNil(error) || isNil(conversationId)) {
            if (!isNil(linked)) {
                await releaseClaim({ waitpointId: request.waitpointId })
            }
            throw error ?? new Error('Agent run was not enqueued')
        }
        return { conversationId }
    },

    async listRuns({ projectId, agentId, userId, platformId, cursor, limit }: { projectId: string, agentId: string, userId: string, platformId: string, cursor: string | null, limit: number | undefined }): Promise<SeekPage<AgentRunListItem>> {
        await assertAgentReadable({ projectId, agentId, userId, platformId, log })
        const decodedCursor = paginationHelper.decodeCursor(cursor)
        const paginator = buildPaginator({
            entity: chatConversationEntity,
            query: {
                limit: limit ?? DEFAULT_LIST_LIMIT,
                order: 'DESC',
                afterCursor: decodedCursor.nextCursor,
                beforeCursor: decodedCursor.previousCursor,
            },
        })
        const alias = chatConversationEntity.options.name
        const columns = Object.keys(chatConversationEntity.options.columns).filter((column) => !LIST_OMITTED_COLUMNS.includes(column))
        const queryBuilder = chatService.conversationRepo()
            .createQueryBuilder(alias)
            .select(columns.map((column) => `${alias}.${column}`))
            .where({ platformId, projectId, agentId, source: AgentRunSource.FLOW_STEP })
        const { data, cursor: nextCursor } = await paginator.paginate(queryBuilder)
        const recovered = await Promise.all(data.map((row) => chatService.recoverIfStale({ conversation: { ...row, messages: [], uiMessages: null, summary: null } })))
        const flows = await loadFlowReferences({ projectId, flowRunIds: recovered.flatMap((run) => isNil(run.flowRunId) ? [] : [run.flowRunId]) })
        const items = recovered.map((run) => ({
            ...run,
            messages: [],
            uiMessages: null,
            summary: null,
            flow: isNil(run.flowRunId) ? null : flows.get(run.flowRunId) ?? null,
        }))
        return paginationHelper.createPage(items, nextCursor)
    },

    async getRun({ projectId, id, userId, platformId }: { projectId: string, id: string, userId: string, platformId: string }): Promise<AgentRunListItem> {
        const found = await chatService.conversationRepo().findOneBy({ id, platformId, projectId, source: AgentRunSource.FLOW_STEP })
        if (isNil(found) || isNil(found.agentId)) {
            throw runNotFound({ id })
        }
        await assertAgentReadable({ projectId, agentId: found.agentId, userId, platformId, log })
        const run = await chatService.recoverIfStale({ conversation: found })
        const flows = await loadFlowReferences({ projectId, flowRunIds: isNil(run.flowRunId) ? [] : [run.flowRunId] })
        return { ...run, flow: isNil(run.flowRunId) ? null : flows.get(run.flowRunId) ?? null }
    },
})

async function assertAgentReadable({ projectId, agentId, userId, platformId, log }: { projectId: string, agentId: string, userId: string, platformId: string, log: FastifyBaseLogger }): Promise<void> {
    const { agent } = await agentService(log).getVisibleOrThrow({ id: agentId, userId, platformId, permission: Permission.READ_AGENT })
    if (agent.projectId !== projectId) {
        throw agentAccess.agentNotFound({ id: agentId })
    }
}

async function enqueueRun({ project, projectId, platformId, request, saved, log }: { project: Project, projectId: string, platformId: string, request: RunAgentRequest, saved: SavedAgent | null, log: FastifyBaseLogger }): Promise<string> {
    const config: RunConfig = isNil(saved) ? inlineConfig({ request }) : saved.config
    const selection = await selectModel({ config, platformId, projectId, log })
    const flowTools = await agentFlowTools.resolveFlowTools({ tools: config.tools, projectId, log })
    const nonFlowTools = config.tools.filter((tool) => tool.type !== AgentToolType.FLOW)
    const environment = await resolveEnvironment({ flowRunId: request.flowRunId, projectId, log })
    const conversationId = apId()
    const runId = apId()
    await chatService.conversationRepo().save({
        id: conversationId,
        platformId,
        projectId,
        userId: project.ownerId,
        agentId: saved?.agentId ?? null,
        flowRunId: request.flowRunId,
        waitpointId: request.waitpointId,
        aiCredits: null,
        source: AgentRunSource.FLOW_STEP,
        title: request.instruction.split('\n')[0].slice(0, TITLE_MAX_LENGTH),
        modelName: selection.modelName,
        modelTierId: selection.modelTierId ?? null,
        providerConfigId: selection.providerConfigId ?? null,
        status: AgentConversationStatus.STREAMING,
        activeRunId: runId,
        messages: [],
        uiMessages: null,
        summary: null,
        summarizedUpToIndex: null,
    })
    await jobQueue(log).add({
        id: apId(),
        type: JobType.ONE_TIME,
        data: {
            schemaVersion: LATEST_JOB_DATA_SCHEMA_VERSION,
            jobType: WorkerJobType.EXECUTE_AGENT_RUN,
            conversationId,
            runId,
            projectId,
            platformId,
            userId: project.ownerId,
            userMessage: request.instruction,
            source: AgentRunSource.FLOW_STEP,
            ...(isNil(saved) ? {} : { agentId: saved.agentId, promptOverride: { system: saved.config.instructions ?? '' } }),
            ...(isNil(environment.flowId) ? {} : { flowId: environment.flowId }),
            environment: environment.usage,
            flowRunId: request.flowRunId,
            waitpointId: request.waitpointId,
            tools: nonFlowTools,
            flowTools,
            structuredOutput: config.structuredOutput,
            maxSteps: config.maxSteps,
            ...(isNil(selection.provider) ? {} : { provider: selection.provider }),
            ...(isNil(selection.providerConfigId) ? {} : { providerConfigId: selection.providerConfigId }),
            modelName: selection.modelName,
            ...(isNil(selection.modelTierId) ? {} : { modelTierId: selection.modelTierId }),
        } satisfies ExecuteAgentRunJobData,
    })
    return conversationId
}

async function prepareLinkedRun({ agentExternalId, request, projectId, platformId, log }: { agentExternalId: string, request: RunAgentRequest, projectId: string, platformId: string, log: FastifyBaseLogger }): Promise<{ saved: SavedAgent }> {
    if (request.tools.length > 0) {
        throw validation({ message: 'This step links an agent and carries its own tools, so it is ambiguous which to run' })
    }
    const platform = await platformService(log).getOneWithPlanAndUsageOrThrow(platformId)
    if (!platform.plan.agentsEnabled) {
        throw new ActivepiecesError({ code: ErrorCode.FEATURE_DISABLED, params: { message: 'Agents are not enabled for this platform' } })
    }
    const waitpoint = await waitpointService(log).findByIdAndFlowRunId({ waitpointId: request.waitpointId, flowRunId: request.flowRunId, projectId })
    if (isNil(waitpoint)) {
        throw notFound({ entityType: 'waitpoint', entityId: request.waitpointId })
    }
    const flowRun = await flowRunService(log).getOne({ id: request.flowRunId, projectId })
    if (isNil(flowRun)) {
        throw notFound({ entityType: 'flow_run', entityId: request.flowRunId })
    }
    const version = await flowVersionService(log).getOne(flowRun.flowVersionId)
    if (isNil(version)) {
        throw notFound({ entityType: 'flow_version', entityId: flowRun.flowVersionId })
    }
    const namedAgentIds = agentIdsNamedByStep({ version, stepName: waitpoint.stepName })
    if (namedAgentIds.length > 1) {
        throw validation({ message: 'Steps sharing this name name different agents, so it is ambiguous which to run' })
    }
    if (!namedAgentIds.includes(agentExternalId)) {
        throw validation({ message: 'The flow version running this step did not name that agent' })
    }
    if (waitpoint.status !== WaitpointStatus.PENDING) {
        throw validation({ message: 'This step already had its agent run' })
    }
    const agent = await agentService(log).getPublishedByExternalId({ projectId, externalId: agentExternalId })
    if (isNil(agent) || agent.visibility === AgentVisibility.RESTRICTED) {
        throw validation({ message: 'This agent is not available to this project' })
    }
    if (isNil(agent.published)) {
        throw validation({ message: 'This agent has not been published yet. Publish it first.' })
    }
    const redis = await redisConnections.useExisting()
    const claimed = await redis.set(claimKey({ waitpointId: request.waitpointId }), '1', 'EX', CLAIM_TTL_SECONDS, 'NX')
    if (claimed !== 'OK') {
        throw validation({ message: 'An agent run for this step is already starting' })
    }
    return { saved: { agentId: agent.id, config: agent.published } }
}

function agentIdsNamedByStep({ version, stepName }: { version: FlowVersion, stepName: string }): string[] {
    const named = flowStructureUtil.getAllSteps(version.trigger)
        .filter((step) => step.name === stepName && flowStructureUtil.isAgentPiece(step))
        .map((step) => step.settings.input?.[AgentPieceProps.AGENT_ID])
        .filter((agentId): agentId is string => typeof agentId === 'string' && agentId !== '')
    return [...new Set(named)]
}

async function releaseClaim({ waitpointId }: { waitpointId: string }): Promise<void> {
    const redis = await redisConnections.useExisting()
    await redis.del(claimKey({ waitpointId }))
}

function claimKey({ waitpointId }: { waitpointId: string }): string {
    return `agent-run-claim:${waitpointId}`
}

function validation({ message }: { message: string }): ActivepiecesError {
    return new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message } })
}

function notFound({ entityType, entityId }: { entityType: string, entityId: string }): ActivepiecesError {
    return new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType, entityId } })
}

function inlineConfig({ request }: { request: RunAgentRequest }): RunConfig {
    return {
        provider: request.provider ?? null,
        providerConfigId: request.providerConfigId ?? null,
        modelName: request.modelName ?? null,
        modelTierId: request.modelTierId ?? null,
        tools: request.tools,
        structuredOutput: request.structuredOutput,
        maxSteps: request.maxSteps ?? DEFAULT_AGENT_MAX_STEPS,
    }
}

async function selectModel({ config, platformId, projectId, log }: { config: RunConfig, platformId: string, projectId: string, log: FastifyBaseLogger }): Promise<ModelSelection> {
    const scope = chatService.providerScope({ projectId })
    if (!isNil(config.modelTierId)) {
        await platformModelTierService.getForRun({ platformId, id: config.modelTierId, scope })
        return { provider: null, providerConfigId: null, modelName: null, modelTierId: config.modelTierId }
    }
    if (!isNil(config.provider)) {
        await aiProviderService(log).getConfigOrThrow({ platformId, provider: config.provider, scope, configId: config.providerConfigId ?? undefined })
        await assertCreditsLeft({ platformId, provider: config.provider, log })
        return { provider: config.provider, providerConfigId: config.providerConfigId ?? null, modelName: config.modelName ?? null, modelTierId: null }
    }
    const defaultTier = await platformModelTierService.getDefaultForRun({ platformId, scope })
    if (isNil(defaultTier)) {
        await chatService.assertChatProviderUsable({ platformId, projectId, log })
    }
    return { provider: null, providerConfigId: null, modelName: config.modelName ?? null, modelTierId: null }
}

async function assertCreditsLeft({ platformId, provider, log }: { platformId: string, provider: AIProviderName, log: FastifyBaseLogger }): Promise<void> {
    const remaining = await chatService.creditsRemaining({ platformId, provider, log })
    if (!isNil(remaining) && remaining <= 0) {
        const { usage } = await platformService(log).getOneWithPlanAndUsageOrThrow(platformId)
        throw new ActivepiecesError({
            code: ErrorCode.AI_CREDIT_LIMIT_EXCEEDED,
            params: { usage: usage?.creditsUsed ?? 0, limit: (usage?.creditsUsed ?? 0) + remaining },
        })
    }
}

async function resolveEnvironment({ flowRunId, projectId, log }: { flowRunId: string, projectId: string, log: FastifyBaseLogger }): Promise<{ flowId: string | null, usage: AiUsageEnvironment }> {
    const flowRun = await flowRunService(log).getOne({ id: flowRunId, projectId })
    if (isNil(flowRun)) {
        return { flowId: null, usage: AiUsageEnvironment.PRODUCTION }
    }
    return { flowId: flowRun.flowId, usage: flowRun.environment === RunEnvironment.TESTING ? AiUsageEnvironment.TESTING : AiUsageEnvironment.PRODUCTION }
}

async function loadFlowReferences({ projectId, flowRunIds }: { projectId: string, flowRunIds: string[] }): Promise<Map<string, AgentRunFlowReference>> {
    if (flowRunIds.length === 0) {
        return new Map()
    }
    const rows = await databaseConnection().getRepository('flow_run')
        .createQueryBuilder('run')
        .innerJoin('flow_version', 'version', 'version.id = run."flowVersionId"')
        .select('run.id', 'flowRunId')
        .addSelect('run."flowId"', 'flowId')
        .addSelect('version."displayName"', 'displayName')
        .where('run."projectId" = :projectId', { projectId })
        .andWhere('run.id IN (:...flowRunIds)', { flowRunIds })
        .getRawMany<AgentRunFlowReference>()
    return new Map(rows.map((row) => [row.flowRunId, row]))
}

function runNotFound({ id }: { id: string }): ActivepiecesError {
    return new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'agent_run', entityId: id } })
}

const RunAgentRequest = z.object({
    instruction: z.string().min(1),
    flowRunId: ApId,
    waitpointId: ApId,
    agentId: z.optional(ApId),
    provider: z.enum(AIProviderName).optional(),
    providerConfigId: z.string().optional(),
    modelName: z.string().optional(),
    modelTierId: z.optional(ApId),
    tools: z.array(AgentTool).default([]),
    structuredOutput: z.array(AgentOutputField).default([]),
    maxSteps: z.number().int().min(1).max(1000).optional(),
})

const LIST_OMITTED_COLUMNS = ['messages', 'uiMessages', 'summary']

export { agentRunService, RunAgentRequest }

export type RunAgentRequest = z.infer<typeof RunAgentRequest>

type SavedAgent = { agentId: string, config: AgentConfig }

type RunConfig = Pick<AgentConfig, 'provider' | 'providerConfigId' | 'modelName' | 'modelTierId' | 'tools' | 'structuredOutput' | 'maxSteps'>

type ModelSelection = {
    provider: AIProviderName | null
    providerConfigId: string | null
    modelName: string | null
    modelTierId: string | null
}
