import { AIProviderName, apId, ErrorCode } from '@activepieces/core-utils'
import { AgentConversationStatus, AgentIcon, AgentRunSource, ColorName, FlowRunStatus, FlowVersionState, RunEnvironment, SubagentTaskStatus } from '@activepieces/shared'
import { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { websocketService } from '../../../../../src/app/core/websockets.service'
import { ossEeChatRpcHandlers } from '../../../../../src/app/oss-ee/chat/chat-rpc-handlers'
import { chatService } from '../../../../../src/app/oss-ee/chat/chat.service'
import { db } from '../../../../helpers/db'
import { createMockFlow, createMockFlowRun, createMockFlowVersion, mockAndSaveAIProvider } from '../../../../helpers/mocks'
import { createTestContext, TestContext } from '../../../../helpers/test-context'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../../helpers/test-setup'

const resumed = vi.hoisted(() => ({ calls: [] as { flowRunId: string, waitpointId: string, resumePayload: { body: Record<string, unknown> } }[], stale: false }))

vi.mock('../../../../../src/app/waitpoints/resume-service', async (importOriginal) => {
    const original = await importOriginal<typeof import('../../../../../src/app/waitpoints/resume-service')>()
    return {
        ...original,
        resumeService: () => ({
            resumeFromWaitpoint: async (params: { flowRunId: string, waitpointId: string, resumePayload: { body: Record<string, unknown> } }) => {
                resumed.calls.push(params)
                return { flowRun: { id: params.flowRunId }, stale: resumed.stale }
            },
        }),
    }
})

let app: FastifyInstance

beforeAll(async () => {
    app = await setupTestEnvironment()
})

afterAll(async () => {
    await teardownTestEnvironment()
})

beforeEach(() => {
    resumed.calls.length = 0
    resumed.stale = false
    vi.restoreAllMocks()
})

async function agentsContext(): Promise<TestContext> {
    const ctx = await createTestContext(app, { plan: { agentsEnabled: true, chatEnabled: true } })
    await mockAndSaveAIProvider({ platformId: ctx.platform.id, provider: AIProviderName.OPENAI, enabledForChat: true })
    return ctx
}

async function saveConversation({ ctx, overrides }: { ctx: TestContext, overrides?: Record<string, unknown> }): Promise<{ id: string }> {
    const row = {
        id: apId(),
        platformId: ctx.platform.id,
        projectId: ctx.project.id,
        userId: ctx.user.id,
        source: AgentRunSource.CHAT,
        status: AgentConversationStatus.STREAMING,
        activeRunId: 'run-current',
        messages: [],
        ...overrides,
    }
    await db.save('agent_conversation', row)
    return { id: row.id }
}

async function createAgent({ ctx, instructions, publish }: { ctx: TestContext, instructions: string, publish: boolean }): Promise<{ id: string, externalId: string }> {
    const created = await ctx.post('/v1/agents', {
        projectId: ctx.project.id,
        displayName: 'Triage',
        description: null,
        icon: AgentIcon.BOT,
        color: ColorName.BLUE,
        draft: { instructions, provider: null, providerConfigId: null, modelName: null, modelTierId: null, maxSteps: 7, tools: [], structuredOutput: [] },
    })
    const agent = created.json()
    if (publish) {
        await ctx.post(`/v1/agents/${agent.id}`, {})
    }
    return agent
}

describe('run fencing', () => {
    it('throws AGENT_RUN_SUPERSEDED for a stale run on progress, heartbeat and save', async () => {
        const ctx = await agentsContext()
        const { id } = await saveConversation({ ctx })
        const handlers = ossEeChatRpcHandlers(app.log)
        const superseded = { error: { code: ErrorCode.AGENT_RUN_SUPERSEDED } }

        await expect(handlers.updateAgentProgress({ conversationId: id, runId: 'run-old', uiMessages: [] })).rejects.toMatchObject(superseded)
        await expect(handlers.heartbeatAgentConversation({ conversationId: id, runId: 'run-old' })).rejects.toMatchObject(superseded)
        await expect(handlers.saveAgentMessages({ conversationId: id, runId: 'run-old', messages: [], uiMessages: [] })).rejects.toMatchObject(superseded)
        expect((await db.findOneByOrFail<{ status: string }>('agent_conversation', { id })).status).toBe(AgentConversationStatus.STREAMING)
    })

    it('lets the current run save, and tolerates a retried save after the run finished', async () => {
        const ctx = await agentsContext()
        const { id } = await saveConversation({ ctx })
        const handlers = ossEeChatRpcHandlers(app.log)
        const save = () => handlers.saveAgentMessages({ conversationId: id, runId: 'run-current', messages: [{ role: 'user', content: 'hi' }], uiMessages: [] })

        await save()
        await save()

        const stored = await db.findOneByOrFail<{ status: string, activeRunId: string | null }>('agent_conversation', { id })
        expect(stored).toMatchObject({ status: AgentConversationStatus.IDLE, activeRunId: null })
    })

    it('keeps the user message of a turn that failed before its config loaded', async () => {
        const ctx = await agentsContext()
        const { id } = await saveConversation({ ctx })

        await ossEeChatRpcHandlers(app.log).saveAgentMessages({
            conversationId: id,
            runId: 'run-current',
            messages: [],
            uiMessages: [],
            failure: { message: 'provider down', userMessage: 'please help' },
        })

        const stored = await db.findOneByOrFail<{ status: string, messages: unknown[], uiMessages: { role: string }[] }>('agent_conversation', { id })
        expect(stored.status).toBe(AgentConversationStatus.ERROR)
        expect(stored.messages).toEqual([{ role: 'user', content: 'please help' }])
        expect(stored.uiMessages[0].role).toBe('user')
    })
})

describe('getAgentConfig per source', () => {
    it('refuses a superseded run', async () => {
        const ctx = await agentsContext()
        const { id } = await saveConversation({ ctx })

        await expect(ossEeChatRpcHandlers(app.log).getAgentConfig({
            conversationId: id, runId: 'run-old', platformId: ctx.platform.id, userId: ctx.user.id, userMessage: 'hi', modelName: null,
        })).rejects.toMatchObject({ error: { code: ErrorCode.AGENT_RUN_SUPERSEDED } })
    })

    it('uses the published instructions and a single pinned project for a flow step', async () => {
        const ctx = await agentsContext()
        const agent = await createAgent({ ctx, instructions: 'Triage tickets carefully.', publish: true })
        await ctx.post(`/v1/agents/${agent.id}`, { draft: { instructions: 'Draft only text.', provider: null, providerConfigId: null, modelName: null, modelTierId: null, maxSteps: 7, tools: [], structuredOutput: [] }, goLive: false })
        const { id } = await saveConversation({ ctx, overrides: { source: AgentRunSource.FLOW_STEP, agentId: agent.id, flowRunId: apId(), waitpointId: apId() } })

        const config = await ossEeChatRpcHandlers(app.log).getAgentConfig({
            conversationId: id, runId: 'run-current', platformId: ctx.platform.id, userId: ctx.user.id, userMessage: 'handle ticket 12', modelName: null, source: AgentRunSource.FLOW_STEP,
        })

        expect(config.source).toBe(AgentRunSource.FLOW_STEP)
        expect(config.systemPrompt).toContain('Triage tickets carefully.')
        expect(config.systemPrompt).not.toContain('Draft only text.')
        expect(config.projects.map((project) => project.id)).toEqual([ctx.project.id])
        expect(config.mcpCredentials).toBeNull()
        expect(config.agentsAvailable).toBe(false)
        expect(config.agentId).toBe(agent.id)
        expect(config.taskSystemPrompt).toBeUndefined()
        expect(config.messages).toEqual([{ role: 'user', content: 'handle ticket 12' }])
    })

    it('uses the draft for an agent chat and the builder prompt for a builder chat', async () => {
        const ctx = await agentsContext()
        const agent = await createAgent({ ctx, instructions: 'Published brief.', publish: true })
        await ctx.post(`/v1/agents/${agent.id}`, { draft: { instructions: 'Draft brief.', provider: null, providerConfigId: null, modelName: null, modelTierId: null, maxSteps: 7, tools: [], structuredOutput: [] }, goLive: false })
        const chat = await saveConversation({ ctx, overrides: { source: AgentRunSource.AGENT, agentId: agent.id } })
        const builder = await saveConversation({ ctx, overrides: { source: AgentRunSource.AGENT_BUILDER, agentId: agent.id } })
        const handlers = ossEeChatRpcHandlers(app.log)
        const base = { runId: 'run-current', platformId: ctx.platform.id, userId: ctx.user.id, userMessage: 'hi', modelName: null }

        const chatConfig = await handlers.getAgentConfig({ ...base, conversationId: chat.id })
        const builderConfig = await handlers.getAgentConfig({ ...base, conversationId: builder.id })

        expect(chatConfig.systemPrompt).toContain('Draft brief.')
        expect(chatConfig.systemPrompt).not.toContain('Published brief.')
        expect(chatConfig.agentsAvailable).toBe(true)
        expect(chatConfig.mcpCredentials).not.toBeNull()
        expect(builderConfig.systemPrompt).toContain('You build one saved agent')
        expect(builderConfig.systemPrompt).toContain('Draft brief.')
    })

    it('adds what the assistant remembers about the user to a chat prompt only', async () => {
        const ctx = await agentsContext()
        await ctx.post('/v1/agents/memory', { instructions: 'Answer in French', memories: { base: [], next: ['Lives in Lyon'] } })
        const { id } = await saveConversation({ ctx })

        const config = await ossEeChatRpcHandlers(app.log).getAgentConfig({
            conversationId: id, runId: 'run-current', platformId: ctx.platform.id, userId: ctx.user.id, userMessage: 'hi', modelName: null,
        })

        expect(config.systemPrompt).toContain('## What you know about this user')
        expect(config.systemPrompt).toContain('Answer in French')
        expect(config.systemPrompt).toContain('- Lives in Lyon')
        expect(config.taskSystemPrompt).toEqual(expect.any(String))
    })
})

describe('agent tasks', () => {
    it('claims a task, fences the finish by claim, and lets a finished task continue', async () => {
        const ctx = await agentsContext()
        const { id: conversationId } = await saveConversation({ ctx })
        const handlers = ossEeChatRpcHandlers(app.log)

        const begun = await handlers.beginAgentTask({ platformId: ctx.platform.id, conversationId, title: 'Research vendors' })
        expect(begun.messages).toEqual([])
        await expect(handlers.beginAgentTask({ platformId: ctx.platform.id, conversationId, title: 'x', taskId: begun.taskId })).rejects.toMatchObject({ error: { code: ErrorCode.VALIDATION } })

        const finish = { platformId: ctx.platform.id, conversationId, taskId: begun.taskId, status: 'DONE' as const, messages: [{ role: 'assistant', content: 'done' }], summary: 'All good', artifacts: [{ type: 'flow', id: 'f1', name: 'Flow' }] }
        await handlers.finishAgentTask({ ...finish, claimId: 'stale-claim' })
        expect((await db.findOneByOrFail<{ status: string }>('agent_task', { id: begun.taskId })).status).toBe(SubagentTaskStatus.RUNNING)
        await handlers.finishAgentTask({ ...finish, claimId: begun.claimId })

        const stored = await db.findOneByOrFail<{ status: string, summary: string, claimId: string | null }>('agent_task', { id: begun.taskId })
        expect(stored).toMatchObject({ status: SubagentTaskStatus.DONE, summary: 'All good', claimId: null })
        const continued = await handlers.beginAgentTask({ platformId: ctx.platform.id, conversationId, title: 'ignored', taskId: begun.taskId })
        expect(continued.taskId).toBe(begun.taskId)
        expect(continued.claimId).not.toBe(begun.claimId)
        expect(continued.messages).toEqual(finish.messages)
    })

    it('does not find a task of another conversation', async () => {
        const ctx = await agentsContext()
        const first = await saveConversation({ ctx })
        const second = await saveConversation({ ctx })
        const handlers = ossEeChatRpcHandlers(app.log)
        const begun = await handlers.beginAgentTask({ platformId: ctx.platform.id, conversationId: first.id, title: 'T' })

        await expect(handlers.beginAgentTask({ platformId: ctx.platform.id, conversationId: second.id, title: 'T', taskId: begun.taskId })).rejects.toMatchObject({ error: { code: ErrorCode.ENTITY_NOT_FOUND } })
    })
})

describe('flow step rpcs', () => {
    async function flowStepConversation({ ctx }: { ctx: TestContext }): Promise<{ id: string, flowRunId: string, waitpointId: string }> {
        const flow = createMockFlow({ projectId: ctx.project.id })
        await db.save('flow', flow)
        const flowVersion = createMockFlowVersion({ flowId: flow.id, state: FlowVersionState.LOCKED })
        await db.save('flow_version', flowVersion)
        const flowRun = createMockFlowRun({ projectId: ctx.project.id, flowId: flow.id, flowVersionId: flowVersion.id, status: FlowRunStatus.PAUSED, environment: RunEnvironment.PRODUCTION })
        await db.save('flow_run', flowRun)
        const waitpointId = apId()
        const { id } = await saveConversation({ ctx, overrides: { source: AgentRunSource.FLOW_STEP, flowRunId: flowRun.id, waitpointId, title: 'handle ticket' } })
        return { id, flowRunId: flowRun.id, waitpointId }
    }

    it('hands the output back to the flow as the resume body, and tolerates a second call', async () => {
        const ctx = await agentsContext()
        const step = await flowStepConversation({ ctx })
        const handlers = ossEeChatRpcHandlers(app.log)
        const output = { prompt: 'p', steps: [], status: 'COMPLETED' }

        await handlers.resumeFlowStep({ conversationId: step.id, flowRunId: step.flowRunId, waitpointId: step.waitpointId, output })
        resumed.stale = true
        await handlers.resumeFlowStep({ conversationId: step.id, flowRunId: step.flowRunId, waitpointId: step.waitpointId, output })

        expect(resumed.calls).toHaveLength(2)
        expect(resumed.calls[0]).toMatchObject({ flowRunId: step.flowRunId, waitpointId: step.waitpointId, resumePayload: { body: output } })
    })

    it('does not throw when the flow run is gone, and refuses a mismatching waitpoint', async () => {
        const ctx = await agentsContext()
        const gone = await saveConversation({ ctx, overrides: { source: AgentRunSource.FLOW_STEP, flowRunId: apId(), waitpointId: 'wp-1' } })
        const handlers = ossEeChatRpcHandlers(app.log)

        const goneRun = await db.findOneByOrFail<{ flowRunId: string }>('agent_conversation', { id: gone.id })
        await expect(handlers.resumeFlowStep({ conversationId: gone.id, flowRunId: goneRun.flowRunId, waitpointId: 'wp-1', output: {} })).resolves.toBeUndefined()
        await expect(handlers.resumeFlowStep({ conversationId: gone.id, flowRunId: goneRun.flowRunId, waitpointId: 'other', output: {} })).rejects.toMatchObject({ error: { code: ErrorCode.ENTITY_NOT_FOUND } })
        expect(resumed.calls).toHaveLength(0)
    })

    it('publishes progress to the project room in sequence order', async () => {
        const ctx = await agentsContext()
        const step = await flowStepConversation({ ctx })
        const emit = vi.fn()
        const to = vi.spyOn(websocketService, 'to').mockReturnValue({ emit })
        const handlers = ossEeChatRpcHandlers(app.log)
        const progress = (sequence: number) => handlers.updateFlowStepProgress({ conversationId: step.id, flowRunId: step.flowRunId, output: { sequence }, sequence })

        await progress(1)
        await progress(3)
        await progress(2)
        await handlers.updateFlowStepProgress({ conversationId: step.id, flowRunId: apId(), output: {}, sequence: 9 })

        expect(to).toHaveBeenCalledWith(ctx.project.id)
        expect(emit).toHaveBeenCalledTimes(2)
        expect(emit.mock.calls.map((call) => call[1])).toEqual([
            { projectId: ctx.project.id, runId: step.flowRunId, output: { sequence: 1 } },
            { projectId: ctx.project.id, runId: step.flowRunId, output: { sequence: 3 } },
        ])
    })

    it('fails a stale flow step and releases the waiting flow through the stale sweep', async () => {
        const ctx = await agentsContext()
        const step = await flowStepConversation({ ctx })
        const chat = await saveConversation({ ctx })
        const longAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString()
        await db.update('agent_conversation', step.id, { updated: longAgo })
        await db.update('agent_conversation', chat.id, { updated: longAgo })

        await chatService.recoverAllStaleStreamingConversations({ log: app.log })

        const recoveredStep = await db.findOneByOrFail<{ status: string, activeRunId: string | null }>('agent_conversation', { id: step.id })
        expect(recoveredStep).toMatchObject({ status: AgentConversationStatus.ERROR, activeRunId: null })
        expect(resumed.calls).toHaveLength(1)
        expect(resumed.calls[0].resumePayload.body).toMatchObject({ status: 'FAILED', steps: [], failure: 'The agent run stopped unexpectedly' })
        const recoveredChat = await db.findOneByOrFail<{ status: string }>('agent_conversation', { id: chat.id })
        expect(recoveredChat.status).toBe(AgentConversationStatus.IDLE)
    })
})
