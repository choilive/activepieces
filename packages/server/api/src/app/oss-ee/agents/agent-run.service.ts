import { ActivepiecesError, AIProviderName, AiUsageEnvironment, apId, ApId, ErrorCode, isNil, Permission, SeekPage } from '@activepieces/core-utils'
import { AgentConfig, AgentConversationStatus, AgentOutputField, AgentRunFlowReference, AgentRunListItem, AgentRunSource, AgentTool, AgentToolType, AgentVisibility, DEFAULT_AGENT_MAX_STEPS, ExecuteAgentRunJobData, LATEST_JOB_DATA_SCHEMA_VERSION, RunEnvironment, WorkerJobType } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { z } from 'zod'
import { aiProviderService } from '../../ai/ai-provider-service'
import { platformModelTierService } from '../../ai/platform-model-tier-service'
import { databaseConnection } from '../../database/database-connection'
import { flowRunService } from '../../flows/flow-run/flow-run-service'
import { buildPaginator } from '../../helper/pagination/build-paginator'
import { paginationHelper } from '../../helper/pagination/pagination-utils'
import { platformService } from '../../platform/platform.service'
import { projectService } from '../../project/project-service'
import { jobQueue, JobType } from '../../workers/job-queue/job-queue'
import { chatConversationEntity } from '../chat/chat.entities'
import { chatService } from '../chat/chat.service'
import { agentAccess } from './agent-access'
import { agentFlowTools } from './agent-flow-tools'
import { agentService } from './agent.service'

const TITLE_MAX_LENGTH = 80
const DEFAULT_LIST_LIMIT = 20

const agentRunService = (log: FastifyBaseLogger) => ({
    async start({ projectId, platformId, request }: { projectId: string, platformId: string, request: RunAgentRequest }): Promise<{ conversationId: string }> {
        const project = await projectService(log).getOneOrThrow(projectId)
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
        const saved = isNil(request.agentId) ? null : await loadRunnableAgent({ externalId: request.agentId, projectId, platformId, log })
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
                ...(isNil(saved) ? {} : { agentId: saved.agentId }),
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

async function loadRunnableAgent({ externalId, projectId, platformId, log }: { externalId: string, projectId: string, platformId: string, log: FastifyBaseLogger }): Promise<{ agentId: string, config: RunConfig }> {
    const platform = await platformService(log).getOneWithPlanAndUsageOrThrow(platformId)
    if (!platform.plan.agentsEnabled) {
        throw new ActivepiecesError({ code: ErrorCode.FEATURE_DISABLED, params: { message: 'Agents are not enabled for this platform' } })
    }
    const agent = await agentService(log).getPublishedByExternalId({ projectId, externalId })
    if (isNil(agent)) {
        throw agentAccess.agentNotFound({ id: externalId })
    }
    if (isNil(agent.published)) {
        throw new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message: 'This agent is not published yet' } })
    }
    if (agent.visibility === AgentVisibility.RESTRICTED) {
        throw new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message: 'Only agents shared with the whole project can run in a flow' } })
    }
    return { agentId: agent.id, config: agent.published }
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
    agentId: z.string().optional(),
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

type RunConfig = Pick<AgentConfig, 'provider' | 'providerConfigId' | 'modelName' | 'modelTierId' | 'tools' | 'structuredOutput' | 'maxSteps'>

type ModelSelection = {
    provider: AIProviderName | null
    providerConfigId: string | null
    modelName: string | null
    modelTierId: string | null
}
