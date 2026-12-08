import { ActivepiecesError, ErrorCode, isNil, sanitizeObjectForPostgresql, tryCatch } from '@activepieces/core-utils'
import { AgentConversation, AgentConversationStatus, AgentRunSource, ResumeFlowStepRequest, UpdateFlowStepProgressRequest, WebsocketClientEvent } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { repoFactory } from '../../core/db/repo-factory'
import { websocketService } from '../../core/websockets.service'
import { distributedStore } from '../../database/redis-connections'
import { flowRunService } from '../../flows/flow-run/flow-run-service'
import { resumeService } from '../../waitpoints/resume-service'
import { chatConversationEntity } from './chat.entities'

const PROGRESS_TTL_SECONDS = 60 * 60
const STALE_RUN_FAILURE = 'The agent run stopped unexpectedly'
const FLOW_RUN_ENTITY_TYPE = 'flow_run'

const conversationRepo = repoFactory(chatConversationEntity)

async function updateProgress({ conversationId, flowRunId, output, sequence }: UpdateFlowStepProgressRequest): Promise<void> {
    const conversation = await conversationRepo().findOneBy({ id: conversationId })
    if (isNil(conversation) || conversation.source !== AgentRunSource.FLOW_STEP || conversation.flowRunId !== flowRunId || isNil(conversation.projectId)) {
        return
    }
    const key = progressKey({ flowRunId })
    const last = await distributedStore.get<number>(key)
    if (!isNil(last) && sequence <= last) {
        return
    }
    await distributedStore.put(key, sequence, PROGRESS_TTL_SECONDS)
    websocketService.to(conversation.projectId).emit(WebsocketClientEvent.TEST_STEP_PROGRESS, {
        projectId: conversation.projectId,
        runId: flowRunId,
        output,
    })
}

async function resume({ conversationId, flowRunId, waitpointId, output, log }: ResumeFlowStepRequest & { log: FastifyBaseLogger }): Promise<void> {
    const conversation = await conversationRepo().findOneBy({ id: conversationId })
    if (isNil(conversation) || isNil(conversation.projectId) || conversation.flowRunId !== flowRunId || conversation.waitpointId !== waitpointId) {
        throw new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'ChatConversation', entityId: conversationId } })
    }
    await releaseWaitpoint({ projectId: conversation.projectId, flowRunId, waitpointId, output, log })
}

async function releaseWaitpoint({ projectId, flowRunId, waitpointId, output, log }: { projectId: string, flowRunId: string, waitpointId: string, output: unknown, log: FastifyBaseLogger }): Promise<void> {
    const logFields = { flowRun: { id: flowRunId }, waitpoint: { id: waitpointId } }
    const flowRun = await flowRunService(log).getOne({ id: flowRunId, projectId })
    if (isNil(flowRun)) {
        log.warn(logFields, '[chatFlowStep#releaseWaitpoint] The flow run is gone from this project, nothing to resume')
        return
    }
    const { data: resumed, error } = await tryCatch(() => resumeService(log).resumeFromWaitpoint({
        flowRunId: flowRun.id,
        waitpointId,
        resumePayload: { body: sanitizeObjectForPostgresql(output), headers: {}, queryParams: {} },
    }))
    if (!isNil(error)) {
        if (!isFlowRunGone({ error })) {
            throw error
        }
        log.warn(logFields, '[chatFlowStep#releaseWaitpoint] The flow run went away while resuming, nothing to resume')
        return
    }
    if (isNil(resumed) || resumed.stale) {
        log.warn(logFields, '[chatFlowStep#releaseWaitpoint] Nothing to resume, the flow was already released')
    }
}

async function failStaleRun({ conversation, log }: { conversation: AgentConversation, log: FastifyBaseLogger }): Promise<void> {
    const { projectId, flowRunId, waitpointId } = conversation
    if (isNil(projectId) || isNil(flowRunId) || isNil(waitpointId)) {
        return
    }
    const { error } = await tryCatch(() => releaseWaitpoint({
        projectId,
        flowRunId,
        waitpointId,
        output: { prompt: conversation.title ?? '', steps: [], status: 'FAILED', failure: STALE_RUN_FAILURE },
        log,
    }))
    if (!isNil(error)) {
        log.error({ error, conversation: { id: conversation.id } }, '[chatFlowStep#failStaleRun] Could not release the waiting flow step')
    }
}

function markFailed(): { status: AgentConversationStatus, activeRunId: null } {
    return { status: AgentConversationStatus.ERROR, activeRunId: null }
}

function isFlowRunGone({ error }: { error: unknown }): boolean {
    return error instanceof ActivepiecesError
        && error.error.code === ErrorCode.ENTITY_NOT_FOUND
        && error.error.params.entityType === FLOW_RUN_ENTITY_TYPE
}

function progressKey({ flowRunId }: { flowRunId: string }): string {
    return `agent-flow-step-progress:${flowRunId}`
}

export const chatFlowStep = {
    updateProgress,
    resume,
    failStaleRun,
    markFailed,
}
