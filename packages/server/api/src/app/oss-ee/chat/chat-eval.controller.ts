import { timingSafeEqual } from 'node:crypto'
import { ActivepiecesError, apId, ErrorCode, isNil } from '@activepieces/core-utils'
import { AgentConversation, AgentConversationStatus, AgentPromptOverride, PersistedAgentRole, SimulateAgentRequest } from '@activepieces/shared'
import { FastifyBaseLogger, FastifyRequest } from 'fastify'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { system } from '../../helper/system/system'
import { AppSystemProp } from '../../helper/system/system-props'
import { platformRepo, platformService } from '../../platform/platform.service'
import { chatPrompt } from './chat-prompt'
import { chatService, EVAL_CONVERSATION_PREFIX } from './chat.service'

const SIMULATE_TURN_TIMEOUT_MS = 10 * 60 * 1000
const SIMULATE_POLL_INTERVAL_MS = 1500

// Prompt-evaluation harness: runs as the platform owner with chat visibility bypassed, guarded by the instance API key.
export const chatEvalController: FastifyPluginAsyncZod = async (app) => {
    app.addHook('preHandler', async (request) => {
        assertApiKey(request)
    })

    app.get('/prompt-sources', EvalRequest, async () => {
        return chatPrompt.getSources()
    })

    app.get('/sandbox-platform', EvalRequest, async () => {
        const [oldest] = await platformRepo().find({ order: { created: 'ASC' }, take: 1 })
        if (isNil(oldest)) {
            throw new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'platform' } })
        }
        return { platformId: oldest.id }
    })

    app.post('/turn/start', TurnStartRequest, async (request) => {
        const { platformId, userMessage, conversationId, promptOverride, executeTools, discoveryOnly } = request.body
        const conversation = await getOrCreateEvalConversation({ platformId, conversationId, log: request.log })
        const priorAssistantTurns = (conversation.uiMessages ?? []).filter((message) => message.role === PersistedAgentRole.ASSISTANT).length
        const runId = apId()
        await chatService.startTurn({
            conversation,
            runId,
            userMessage,
            promptOverride,
            dryRun: !(executeTools ?? false),
            discoveryOnly: discoveryOnly ?? false,
            log: request.log,
        })
        return { conversationId: conversation.id, runId, priorAssistantTurns }
    })

    app.get('/conversations/:id/state', StateRequest, async (request) => {
        const conversation = await chatService.conversationRepo().findOneBy({ id: request.params.id })
        if (isNil(conversation) || !chatService.isEvalConversationId(conversation.id)) {
            throw new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'ChatConversation', entityId: request.params.id } })
        }
        return { status: conversation.status, uiMessages: conversation.uiMessages ?? [] }
    })

    app.post('/simulate', SimulateRequest, async (request) => {
        const { platformId, userMessage, userMessages, promptOverride } = request.body
        const turns = userMessages ?? (isNil(userMessage) ? [] : [userMessage])
        let conversation = await getOrCreateEvalConversation({ platformId, log: request.log })
        let status: SimulateStatus = 'IDLE'
        for (const turn of turns) {
            await chatService.startTurn({ conversation, runId: apId(), userMessage: turn, promptOverride, dryRun: true, log: request.log })
            conversation = await waitUntilSettled({ conversationId: conversation.id })
            status = toSimulateStatus(conversation.status)
            if (status !== 'IDLE') {
                break
            }
        }
        return { conversationId: conversation.id, status, uiMessages: conversation.uiMessages ?? [] }
    })
}

async function getOrCreateEvalConversation({ platformId, conversationId, log }: { platformId: string, conversationId?: string, log: FastifyBaseLogger }): Promise<AgentConversation> {
    const platform = await platformService(log).getOneOrThrow(platformId)
    if (isNil(conversationId)) {
        return chatService.conversationRepo().save({
            id: `${EVAL_CONVERSATION_PREFIX}${apId()}`.slice(0, 21),
            platformId,
            userId: platform.ownerId,
            projectId: null,
            title: null,
            modelName: null,
            status: AgentConversationStatus.IDLE,
            activeRunId: null,
            messages: [],
            uiMessages: null,
            summary: null,
            summarizedUpToIndex: null,
        })
    }
    const conversation = chatService.isEvalConversationId(conversationId)
        ? await chatService.conversationRepo().findOneBy({ id: conversationId, platformId, userId: platform.ownerId })
        : null
    if (isNil(conversation)) {
        throw new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'ChatConversation', entityId: conversationId } })
    }
    if (conversation.status === AgentConversationStatus.STREAMING) {
        throw new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message: 'The conversation is still streaming a turn' } })
    }
    return conversation
}

async function waitUntilSettled({ conversationId }: { conversationId: string }): Promise<AgentConversation> {
    const deadline = Date.now() + SIMULATE_TURN_TIMEOUT_MS
    let conversation = await chatService.conversationRepo().findOneByOrFail({ id: conversationId })
    while (conversation.status === AgentConversationStatus.STREAMING && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, SIMULATE_POLL_INTERVAL_MS))
        conversation = await chatService.conversationRepo().findOneByOrFail({ id: conversationId })
    }
    return conversation
}

function toSimulateStatus(status: AgentConversationStatus): SimulateStatus {
    switch (status) {
        case AgentConversationStatus.IDLE:
            return 'IDLE'
        case AgentConversationStatus.ERROR:
            return 'ERROR'
        case AgentConversationStatus.STREAMING:
            return 'TIMEOUT'
    }
}

function assertApiKey(request: FastifyRequest): void {
    const expected = system.get(AppSystemProp.API_KEY)
    const header = request.headers['api-key']
    const provided = typeof header === 'string' ? header : ''
    const valid = !isNil(expected) && expected.length > 0 && Buffer.byteLength(provided) === Buffer.byteLength(expected)
        && timingSafeEqual(Buffer.from(provided), Buffer.from(expected))
    if (!valid) {
        throw new ActivepiecesError({ code: ErrorCode.INVALID_API_KEY, params: {} })
    }
}

const security = { security: securityAccess.public() }

const EvalRequest = {
    config: security,
}

const StateRequest = {
    config: security,
    schema: { params: z.object({ id: z.string() }) },
}

const TurnStartRequest = {
    config: security,
    schema: {
        body: z.object({
            platformId: z.string(),
            userMessage: z.string().min(1).max(51200),
            conversationId: z.string().optional(),
            promptOverride: AgentPromptOverride.optional(),
            executeTools: z.boolean().optional(),
            discoveryOnly: z.boolean().optional(),
        }),
    },
}

const SimulateRequest = {
    config: security,
    schema: { body: SimulateAgentRequest },
}

type SimulateStatus = 'IDLE' | 'ERROR' | 'TIMEOUT'
