import { ActivepiecesError, ErrorCode, isNil } from '@activepieces/core-utils'
import { ConnectionOption } from '@activepieces/shared'
import { distributedStore, redisConnections } from '../../database/redis-connections'

const RATE_LIMIT = 40
const RATE_WINDOW_SECONDS = 600
const CANCEL_TTL_SECONDS = 600
const GATE_TTL_SECONDS = 60 * 60
const CONNECTION_TTL_SECONDS = 2 * 60 * 60
const APPROVAL_POLL_INTERVAL_MS = 500

async function consumeMessageQuota({ platformId, userId }: { platformId: string, userId: string }): Promise<void> {
    const redis = await redisConnections.useExisting()
    const key = `chat-message-rate:${platformId}:${userId}`
    const count = await redis.incr(key)
    if (count === 1) {
        await redis.expire(key, RATE_WINDOW_SECONDS)
    }
    if (count > RATE_LIMIT) {
        throw new ActivepiecesError({
            code: ErrorCode.CHAT_MESSAGE_LIMIT_EXCEEDED,
            params: { limit: RATE_LIMIT, windowSeconds: RATE_WINDOW_SECONDS },
        })
    }
}

async function requestCancel({ conversationId, runId }: { conversationId: string, runId: string }): Promise<void> {
    await distributedStore.put(cancelKey({ conversationId, runId }), true, CANCEL_TTL_SECONDS)
}

async function isCancelRequested({ conversationId, runId }: { conversationId: string, runId: string }): Promise<boolean> {
    return !isNil(await distributedStore.get<boolean>(cancelKey({ conversationId, runId })))
}

async function registerGate({ gateId, ownerId, conversationId, gate }: {
    gateId: string
    ownerId: string
    conversationId: string
    gate: PendingGate
}): Promise<void> {
    await distributedStore.put(gateOwnerKey(gateId), ownerId, GATE_TTL_SECONDS)
    await distributedStore.put(pendingGateKey(conversationId), gate, GATE_TTL_SECONDS)
}

async function getPendingGate({ conversationId }: { conversationId: string }): Promise<PendingGate | null> {
    return distributedStore.get<PendingGate>(pendingGateKey(conversationId))
}

async function clearPendingGate({ conversationId, gateId }: { conversationId: string, gateId?: string }): Promise<void> {
    if (!isNil(gateId)) {
        const pending = await getPendingGate({ conversationId })
        if (pending?.gateId !== gateId) {
            return
        }
    }
    await distributedStore.delete(pendingGateKey(conversationId))
}

// False when the gate belongs to someone else. The first decision wins.
async function decideGate({ gateId, userId, decision }: { gateId: string, userId: string, decision: Omit<GateDecision, 'userId'> }): Promise<boolean> {
    const owner = await distributedStore.get<string>(gateOwnerKey(gateId))
    if (!isNil(owner) && owner !== userId) {
        return false
    }
    await distributedStore.putIfAbsent(gateDecisionKey(gateId), { ...decision, userId }, GATE_TTL_SECONDS)
    return true
}

async function waitForDecision({ gateId, userId, timeoutMs }: { gateId: string, userId: string, timeoutMs: number }): Promise<GateDecision | null> {
    const deadline = Date.now() + timeoutMs
    do {
        const decision = await distributedStore.get<GateDecision>(gateDecisionKey(gateId))
        if (!isNil(decision) && decision.userId === userId) {
            return decision
        }
        await new Promise((resolve) => setTimeout(resolve, APPROVAL_POLL_INTERVAL_MS))
    } while (Date.now() < deadline)
    return null
}

async function getGateDecision({ gateId, userId }: { gateId: string, userId: string }): Promise<GateDecision | null> {
    const decision = await distributedStore.get<GateDecision>(gateDecisionKey(gateId))
    return !isNil(decision) && decision.userId === userId ? decision : null
}

async function setAvailableConnections({ conversationId, pieceName, connections }: { conversationId: string, pieceName: string, connections: ConnectionOption[] }): Promise<void> {
    await distributedStore.put(availableKey({ conversationId, pieceName }), connections, CONNECTION_TTL_SECONDS)
}

async function getAvailableConnections({ conversationId, pieceName }: { conversationId: string, pieceName: string }): Promise<ConnectionOption[]> {
    return await distributedStore.get<ConnectionOption[]>(availableKey({ conversationId, pieceName })) ?? []
}

async function setSelectedConnection({ conversationId, pieceName, connection }: { conversationId: string, pieceName: string, connection: SelectedConnection }): Promise<void> {
    await distributedStore.put(selectedKey({ conversationId, pieceName }), connection, CONNECTION_TTL_SECONDS)
}

async function getSelectedConnection({ conversationId, pieceName }: { conversationId: string, pieceName: string }): Promise<SelectedConnection | null> {
    return distributedStore.get<SelectedConnection>(selectedKey({ conversationId, pieceName }))
}

function cancelKey({ conversationId, runId }: { conversationId: string, runId: string }): string {
    return `chat-cancel:${conversationId}:${runId}`
}

function gateOwnerKey(gateId: string): string {
    return `chat-gate-owner:${gateId}`
}

function gateDecisionKey(gateId: string): string {
    return `chat-gate-decision:${gateId}`
}

function pendingGateKey(conversationId: string): string {
    return `chat-pending-gate:${conversationId}`
}

function availableKey({ conversationId, pieceName }: { conversationId: string, pieceName: string }): string {
    return `chat-connections-available:${conversationId}:${pieceName}`
}

function selectedKey({ conversationId, pieceName }: { conversationId: string, pieceName: string }): string {
    return `chat-connections-selected:${conversationId}:${pieceName}`
}

export const chatStore = {
    consumeMessageQuota,
    requestCancel,
    isCancelRequested,
    registerGate,
    getPendingGate,
    clearPendingGate,
    decideGate,
    waitForDecision,
    getGateDecision,
    setAvailableConnections,
    getAvailableConnections,
    setSelectedConnection,
    getSelectedConnection,
}

export type PendingGate = {
    gateId: string
    toolName: string
    displayName: string
    toolInput: Record<string, unknown>
}

export type GateDecision = {
    approved: boolean
    payload?: Record<string, unknown>
    userId: string
}

export type SelectedConnection = {
    connectionExternalId: string
    label: string
    projectId: string
}
