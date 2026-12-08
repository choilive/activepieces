import { ActivepiecesError, connectionTemplate, ErrorCode, isNil, Permission } from '@activepieces/core-utils'
import { AgentConversation, AgentRunSource, AgentToolType, ChatPersonalizationView, CreateAgentConversationRequest, GetAgentMemoryResponse, ImportAgentMemoryRequest, InstructAgentMemoryRequest, PrincipalType, SendAgentMessageRequest, SetAgentMessageFeedbackRequest, UpdateAgentConversationRequest, UpdateAgentMemoryRequest, UpsertChatPersonalizationRequest } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { repoFactory } from '../../core/db/repo-factory'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { mcpUtils } from '../../mcp/tools/mcp-utils'
import { agentService } from '../agents/agent.service'
import { agentEntity } from '../agents/agents.entities'
import { chatMemory } from './chat-memory'
import { chatPersonalization } from './chat-personalization'
import { chatStore } from './chat-store'
import { listConversationConnections, listPinnedConnection } from './chat-tools'
import { chatService } from './chat.service'

const DEFAULT_LIST_LIMIT = 20

const agentRepo = repoFactory(agentEntity)

export const chatController: FastifyPluginAsyncZod = async (app) => {
    app.post('/conversations', CreateConversationRequest, async (request, reply) => {
        const { platformId, userId } = scopeOf(request.principal)
        const { agentId, builder, ...fields } = request.body ?? {}
        const target = await resolveConversationTarget({ platformId, userId, agentId, builder, log: request.log })
        const conversation = await chatService.create({ platformId, userId, ...fields, ...target, log: request.log })
        return reply.status(StatusCodes.CREATED).send(conversation)
    })

    app.get('/conversations', ListConversationsRequest, async (request) => {
        const { platformId, userId } = scopeOf(request.principal)
        const { agentId } = request.query
        if (!isNil(agentId)) {
            await agentService(request.log).getVisibleOrThrow({ id: agentId, userId, platformId, permission: Permission.READ_AGENT })
        }
        return chatService.list({ platformId, userId, cursor: request.query.cursor ?? null, limit: request.query.limit ?? DEFAULT_LIST_LIMIT, agentId })
    })

    app.get('/conversations/:id', ConversationIdRequest, async (request) => {
        return chatService.getOwnedOrThrow({ id: request.params.id, ...scopeOf(request.principal) })
    })

    app.post('/conversations/:id', UpdateConversationRequest, async (request) => {
        return chatService.update({ id: request.params.id, ...scopeOf(request.principal), ...request.body })
    })

    app.delete('/conversations/:id', ConversationIdRequest, async (request, reply) => {
        await chatService.remove({ id: request.params.id, ...scopeOf(request.principal) })
        return reply.status(StatusCodes.NO_CONTENT).send()
    })

    app.get('/conversations/:id/messages', ConversationIdRequest, async (request) => {
        return chatService.getMessages({ id: request.params.id, ...scopeOf(request.principal) })
    })

    app.post('/conversations/:id/messages', SendMessageRequest, async (request) => {
        return chatService.send({ id: request.params.id, ...scopeOf(request.principal), request: request.body, log: request.log })
    })

    app.post('/conversations/:id/messages/:messageIndex/feedback', FeedbackRequest, async (request, reply) => {
        await chatService.setFeedback({ id: request.params.id, ...scopeOf(request.principal), messageIndex: request.params.messageIndex, feedback: request.body })
        return reply.status(StatusCodes.OK).send()
    })

    app.post('/conversations/:id/cancel', ConversationIdRequest, async (request, reply) => {
        await chatService.cancel({ id: request.params.id, ...scopeOf(request.principal) })
        return reply.status(StatusCodes.OK).send()
    })

    app.get('/conversations/:id/connections', ConnectionsRequest, async (request) => {
        const scope = scopeOf(request.principal)
        const conversation = await chatService.getOwnedOrThrow({ id: request.params.id, ...scope })
        const pin = await agentPin({ conversation, pieceName: request.query.pieceName })
        if (isNil(pin)) {
            const connections = await listConversationConnections({ ...scope, conversationId: request.params.id, pieceName: request.query.pieceName, log: request.log })
            return { connections, reconnectOnly: false }
        }
        const connections = await listPinnedConnection({ platformId: scope.platformId, ...pin, pieceName: request.query.pieceName, log: request.log })
        return { connections, reconnectOnly: true }
    })

    app.get('/conversations/:id/pending-gate', ConversationIdRequest, async (request) => {
        const { userId } = scopeOf(request.principal)
        await chatService.getOwnedOrThrow({ id: request.params.id, ...scopeOf(request.principal) })
        const gate = await chatStore.getPendingGate({ conversationId: request.params.id })
        if (isNil(gate) || !isNil(await chatStore.getGateDecision({ gateId: gate.gateId, userId }))) {
            return null
        }
        return gate
    })

    app.post('/tool-approvals/:gateId', ToolApprovalRequest, async (request, reply) => {
        const { userId } = scopeOf(request.principal)
        const recorded = await chatStore.decideGate({
            gateId: request.params.gateId,
            userId,
            decision: { approved: request.body.approved, ...(request.body.payload === undefined ? {} : { payload: request.body.payload }) },
        })
        if (!recorded) {
            throw new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'ChatToolGate', entityId: request.params.gateId } })
        }
        return reply.status(StatusCodes.OK).send()
    })

    // Cloud rollout funnel; nothing to record in Community.
    app.post('/funnel/landing', FunnelRequest, async (_request, reply) => {
        return reply.status(StatusCodes.OK).send()
    })

    app.get('/memory', MemoryRequest, async (request) => {
        return chatMemory.get(scopeOf(request.principal))
    })

    app.post('/memory', UpdateMemoryRequest, async (request) => {
        return chatMemory.update({ ...scopeOf(request.principal), request: request.body })
    })

    app.post('/memory/import', ImportMemoryRequest, async (request) => {
        return chatMemory.importText({ ...scopeOf(request.principal), text: request.body.text, log: request.log })
    })

    app.post('/memory/instruct', InstructMemoryRequest, async (request) => {
        return chatMemory.instruct({ ...scopeOf(request.principal), instruction: request.body.instruction, log: request.log })
    })

    app.get('/memory/import-nudge', MemoryRequest, async (request) => {
        return { eligible: await chatMemory.isImportNudgeEligible(scopeOf(request.principal)) }
    })

    app.post('/memory/import-nudge/claim', MemoryRequest, async (request) => {
        return { claimed: await chatMemory.claimImportNudge(scopeOf(request.principal)) }
    })

    app.get('/personalization', MemoryRequest, async (request) => {
        return chatPersonalization.getView(scopeOf(request.principal))
    })

    app.post('/personalization', UpsertPersonalizationRequest, async (request) => {
        return chatPersonalization.upsert({ ...scopeOf(request.principal), request: request.body, log: request.log })
    })
}

async function resolveConversationTarget({ platformId, userId, agentId, builder, log }: {
    platformId: string
    userId: string
    agentId: string | undefined
    builder: boolean | undefined
    log: FastifyBaseLogger
}): Promise<{ source?: AgentRunSource, agentId?: string, projectId?: string }> {
    if (isNil(agentId)) {
        if (builder === true) {
            throw new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message: 'A builder conversation needs an agent' } })
        }
        return {}
    }
    const { agent } = await agentService(log).getVisibleOrThrow({
        id: agentId,
        userId,
        platformId,
        permission: builder === true ? Permission.WRITE_AGENT : Permission.READ_AGENT,
    })
    return { source: builder === true ? AgentRunSource.AGENT_BUILDER : AgentRunSource.AGENT, agentId: agent.id, projectId: agent.projectId }
}

async function agentPin({ conversation, pieceName }: { conversation: AgentConversation, pieceName: string }): Promise<{ projectId: string, externalId: string } | null> {
    if (isNil(conversation.agentId) || conversation.source === AgentRunSource.AGENT_BUILDER) {
        return null
    }
    const agent = await agentRepo().findOneBy({ id: conversation.agentId })
    const normalized = mcpUtils.normalizePieceName(pieceName) ?? pieceName
    const pin = agent?.draft.tools.flatMap((tool) => tool.type === AgentToolType.PIECE && tool.pieceMetadata.pieceName === normalized
        ? [connectionTemplate.unwrapExternalId(tool.pieceMetadata.predefinedInput?.auth)]
        : []).find((externalId) => !isNil(externalId))
    return isNil(agent) || isNil(pin) ? null : { projectId: agent.projectId, externalId: pin }
}

function scopeOf(principal: { type: PrincipalType, id: string, platform: { id: string } }): { platformId: string, userId: string } {
    if (principal.type !== PrincipalType.USER) {
        throw new ActivepiecesError({ code: ErrorCode.AUTHORIZATION, params: { message: 'Chat is only available to users' } })
    }
    return { platformId: principal.platform.id, userId: principal.id }
}

const security = { security: securityAccess.publicPlatform([PrincipalType.USER]) }

const IdParams = z.object({ id: z.string() })

const CreateConversationRequest = {
    config: security,
    schema: { body: CreateAgentConversationRequest.optional(), response: { [StatusCodes.CREATED]: AgentConversation } },
}

const ListConversationsRequest = {
    config: security,
    schema: { querystring: z.object({ limit: z.coerce.number().int().min(1).max(100).optional(), cursor: z.string().optional(), agentId: z.string().optional() }) },
}

const ConversationIdRequest = {
    config: security,
    schema: { params: IdParams },
}

const UpdateConversationRequest = {
    config: security,
    schema: { params: IdParams, body: UpdateAgentConversationRequest },
}

const SendMessageRequest = {
    config: security,
    schema: { params: IdParams, body: SendAgentMessageRequest },
}

const FeedbackRequest = {
    config: security,
    schema: { params: z.object({ id: z.string(), messageIndex: z.coerce.number().int().min(0) }), body: SetAgentMessageFeedbackRequest },
}

const ConnectionsRequest = {
    config: security,
    schema: { params: IdParams, querystring: z.object({ pieceName: z.string().min(1) }) },
}

const ToolApprovalRequest = {
    config: security,
    schema: {
        params: z.object({ gateId: z.string() }),
        body: z.object({ approved: z.boolean(), payload: z.record(z.string(), z.unknown()).optional() }),
    },
}

const FunnelRequest = {
    config: security,
}

const MemoryRequest = {
    config: security,
}

const UpdateMemoryRequest = {
    config: security,
    schema: { body: UpdateAgentMemoryRequest, response: { [StatusCodes.OK]: GetAgentMemoryResponse } },
}

const ImportMemoryRequest = {
    config: security,
    schema: { body: ImportAgentMemoryRequest, response: { [StatusCodes.OK]: GetAgentMemoryResponse } },
}

const InstructMemoryRequest = {
    config: security,
    schema: { body: InstructAgentMemoryRequest, response: { [StatusCodes.OK]: GetAgentMemoryResponse } },
}

const UpsertPersonalizationRequest = {
    config: security,
    schema: { body: UpsertChatPersonalizationRequest, response: { [StatusCodes.OK]: ChatPersonalizationView } },
}
