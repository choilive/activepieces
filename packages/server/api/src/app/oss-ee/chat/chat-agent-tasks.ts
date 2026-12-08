import { ActivepiecesError, apId, ErrorCode, isNil } from '@activepieces/core-utils'
import { BeginAgentTaskRequest, BeginAgentTaskResponse, FinishAgentTaskRequest, SubagentTaskStatus } from '@activepieces/shared'
import { IsNull } from 'typeorm'
import { z } from 'zod'
import { repoFactory } from '../../core/db/repo-factory'
import { agentTaskEntity } from '../agents/agents.entities'
import { chatDb } from './chat-db'
import { jsonColumn } from './chat.entities'
import { chatService } from './chat.service'

const MessagesSchema = z.array(z.record(z.string(), z.unknown()))
const ArtifactsSchema = z.array(z.object({ type: z.string(), id: z.string(), name: z.string() }))

const taskRepo = repoFactory(agentTaskEntity)

async function begin({ platformId, conversationId, title, taskId }: BeginAgentTaskRequest): Promise<BeginAgentTaskResponse> {
    const conversation = await chatService.conversationRepo().findOneBy({ id: conversationId, platformId })
    if (isNil(conversation)) {
        throw notFound({ entityType: 'ChatConversation', entityId: conversationId })
    }
    const claimId = apId()
    if (isNil(taskId)) {
        const created = await taskRepo().save({
            id: apId(),
            platformId,
            projectId: conversation.projectId,
            conversationId,
            title,
            status: SubagentTaskStatus.RUNNING,
            messages: [],
            summary: null,
            artifacts: [],
            claimId,
        })
        return { taskId: created.id, claimId, messages: [] }
    }
    const task = await taskRepo().findOneBy({ id: taskId, platformId, conversationId })
    if (isNil(task)) {
        throw notFound({ entityType: 'AgentTask', entityId: taskId })
    }
    if (task.status === SubagentTaskStatus.RUNNING && !isNil(task.claimId)) {
        throw new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message: 'This task is still running' } })
    }
    const claimed = await chatDb.updateAndCount({
        repo: taskRepo(),
        where: { id: taskId, platformId, conversationId, claimId: isNil(task.claimId) ? IsNull() : task.claimId, status: task.status },
        set: { status: SubagentTaskStatus.RUNNING, claimId },
    })
    if (claimed === 0) {
        throw new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message: 'This task was taken over by another run' } })
    }
    return { taskId, claimId, messages: task.messages }
}

async function finish({ platformId, conversationId, taskId, claimId, status, messages, summary, artifacts }: FinishAgentTaskRequest): Promise<void> {
    await taskRepo().update(
        { id: taskId, platformId, conversationId, claimId },
        {
            status: SubagentTaskStatus[status],
            messages: jsonColumn(MessagesSchema.parse(messages)),
            summary,
            artifacts: jsonColumn(ArtifactsSchema.parse(artifacts)),
            claimId: null,
        },
    )
}

function notFound({ entityType, entityId }: { entityType: string, entityId: string }): ActivepiecesError {
    return new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType, entityId } })
}

export const chatAgentTasks = {
    begin,
    finish,
}
