import { AIProviderName, apId } from '@activepieces/core-utils'
import { AgentConversationStatus, AgentIcon, AgentRunSource, ColorName, FlowActionType, FlowTriggerType, PauseType } from '@activepieces/shared'
import { FastifyInstance } from 'fastify'
import { StatusCodes } from 'http-status-codes'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { accessTokenManager } from '../../../../../src/app/authentication/lib/access-token-manager'
import { agentRunRetention } from '../../../../../src/app/oss-ee/agents/agent-retention'
import { WaitpointStatus } from '../../../../../src/app/waitpoints/waitpoint-types'
import { db } from '../../../../helpers/db'
import { createMockFlow, createMockFlowRun, createMockFlowVersion, mockAndSaveAIProvider } from '../../../../helpers/mocks'
import { createTestContext, TestContext } from '../../../../helpers/test-context'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../../helpers/test-setup'

let app: FastifyInstance

beforeAll(async () => {
    app = await setupTestEnvironment()
})

afterAll(async () => {
    await teardownTestEnvironment()
})

async function runnerContext(): Promise<TestContext> {
    const ctx = await createTestContext(app, { plan: { agentsEnabled: true } })
    await mockAndSaveAIProvider({ platformId: ctx.platform.id, provider: AIProviderName.OPENAI, enabledForChat: true })
    return ctx
}

async function createAgent({ ctx, visibility, instructions = 'Triage the ticket.' }: { ctx: TestContext, visibility?: string, instructions?: string }): Promise<{ id: string, externalId: string }> {
    const response = await ctx.post('/v1/agents', {
        projectId: ctx.project.id,
        displayName: 'Triage',
        description: null,
        icon: AgentIcon.BOT,
        color: ColorName.BLUE,
        ...(visibility === undefined ? {} : { visibility }),
        draft: { instructions, provider: null, providerConfigId: null, modelName: null, modelTierId: null, maxSteps: 7, tools: [], structuredOutput: [] },
    })
    return response.json()
}

async function pausedAgentStep({ ctx, agentId }: { ctx: TestContext, agentId: string }): Promise<{ flowRunId: string, waitpointId: string }> {
    const flow = createMockFlow({ projectId: ctx.project.id })
    await db.save('flow', flow)
    const version = createMockFlowVersion({
        flowId: flow.id,
        updatedBy: ctx.user.id,
        agentIds: [agentId],
        trigger: {
            name: 'trigger',
            type: FlowTriggerType.EMPTY,
            valid: true,
            displayName: 'Select Trigger',
            settings: {},
            nextAction: {
                name: 'step_1',
                type: FlowActionType.PIECE,
                valid: true,
                displayName: 'Ask an agent',
                settings: {
                    input: { agentId, prompt: 'handle ticket 12' },
                    pieceName: '@activepieces/piece-ai',
                    pieceVersion: '0.7.0',
                    actionName: 'run_agent',
                    propertySettings: {},
                },
            },
        } as never,
    })
    await db.save('flow_version', version)
    const flowRun = createMockFlowRun({ projectId: ctx.project.id, flowId: flow.id, flowVersionId: version.id })
    await db.save('flow_run', flowRun)
    const waitpoint = {
        id: apId(),
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        flowRunId: flowRun.id,
        projectId: ctx.project.id,
        type: PauseType.WEBHOOK,
        status: WaitpointStatus.PENDING,
        version: 'V1',
        stepName: 'step_1',
    }
    await db.save('waitpoint', waitpoint)
    return { flowRunId: flowRun.id, waitpointId: waitpoint.id }
}

async function startRun({ ctx, agentId, flowRunId, waitpointId }: { ctx: TestContext, agentId: string, flowRunId?: string, waitpointId?: string }): ReturnType<FastifyInstance['inject']> {
    const bound = flowRunId !== undefined && waitpointId !== undefined ? { flowRunId, waitpointId } : await pausedAgentStep({ ctx, agentId })
    const token = await accessTokenManager(app.log).generateEngineToken({ jobId: apId(), projectId: ctx.project.id, platformId: ctx.platform.id })
    return app.inject({
        method: 'POST',
        url: '/api/v1/agents/runs',
        headers: { authorization: `Bearer ${token}` },
        body: { instruction: 'handle ticket 12', ...bound, agentId },
    })
}

describe('saved agent runs from a flow step', () => {
    it('refuses an agent that is not published, restricted, or missing', async () => {
        const ctx = await runnerContext()
        const draftOnly = await createAgent({ ctx })
        const restricted = await createAgent({ ctx, visibility: 'RESTRICTED' })
        await ctx.post(`/v1/agents/${restricted.id}`, {})

        const unpublished = await startRun({ ctx, agentId: draftOnly.externalId })
        const notShared = await startRun({ ctx, agentId: restricted.externalId })
        const missing = await startRun({ ctx, agentId: apId() })

        expect(unpublished.statusCode).toBe(StatusCodes.CONFLICT)
        expect(notShared.statusCode).toBe(StatusCodes.CONFLICT)
        expect(missing.statusCode).toBe(StatusCodes.CONFLICT)
    })

    it('starts a published agent once per waitpoint and lists it in the run history', async () => {
        const ctx = await runnerContext()
        const agent = await createAgent({ ctx })
        await ctx.post(`/v1/agents/${agent.id}`, {})
        const { flowRunId, waitpointId } = await pausedAgentStep({ ctx, agentId: agent.externalId })

        const first = await startRun({ ctx, agentId: agent.externalId, flowRunId, waitpointId })
        const again = await startRun({ ctx, agentId: agent.externalId, flowRunId, waitpointId })
        const history = await ctx.get('/v1/agents/conversations/runs', { projectId: ctx.project.id, agentId: agent.id })
        const detail = await ctx.get(`/v1/agents/conversations/runs/${first.json().conversationId}`, { projectId: ctx.project.id })

        expect(first.statusCode).toBe(StatusCodes.OK)
        expect(again.statusCode).toBe(StatusCodes.CONFLICT)
        expect(history.statusCode).toBe(StatusCodes.OK)
        expect(history.json().data.map((run: { id: string }) => run.id)).toEqual([first.json().conversationId])
        expect(history.json().data[0]).toMatchObject({ source: AgentRunSource.FLOW_STEP, agentId: agent.id, flowRunId, status: AgentConversationStatus.STREAMING, flow: { flowRunId } })
        expect(detail.statusCode).toBe(StatusCodes.OK)
    })
})

describe('agent run retention', () => {
    it('deletes old flow step conversations and keeps chats of the same age', async () => {
        const ctx = await runnerContext()
        const old = new Date('2000-01-01T00:00:00.000Z').toISOString()
        const row = (source: AgentRunSource): Record<string, unknown> => ({
            id: apId(),
            platformId: ctx.platform.id,
            projectId: ctx.project.id,
            userId: ctx.user.id,
            source,
            status: AgentConversationStatus.IDLE,
            messages: [],
            created: old,
            updated: old,
        })
        const flowStep = row(AgentRunSource.FLOW_STEP)
        const chat = row(AgentRunSource.CHAT)
        await db.save('agent_conversation', [flowStep, chat])

        await agentRunRetention.sweep({ log: app.log })

        expect(await db.findOneBy('agent_conversation', { id: flowStep.id })).toBeNull()
        expect(await db.findOneBy('agent_conversation', { id: chat.id })).not.toBeNull()
    })
})
