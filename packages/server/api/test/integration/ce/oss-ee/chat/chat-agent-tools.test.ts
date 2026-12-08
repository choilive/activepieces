import { apId } from '@activepieces/core-utils'
import { AgentRunSource } from '@activepieces/shared'
import { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { ossEeChatRpcHandlers } from '../../../../../src/app/oss-ee/chat/chat-rpc-handlers'
import { chatStore } from '../../../../../src/app/oss-ee/chat/chat-store'
import { db } from '../../../../helpers/db'
import { createTestContext, TestContext } from '../../../../helpers/test-context'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../../helpers/test-setup'

let app: FastifyInstance

beforeAll(async () => {
    app = await setupTestEnvironment()
})

afterAll(async () => {
    await teardownTestEnvironment()
})

const Described = z.object({ id: z.string(), displayName: z.string(), isPublished: z.boolean(), hasUnpublishedChanges: z.boolean(), url: z.string() })

function describedOf(result: unknown): z.infer<typeof Described> {
    return Described.parse(result)
}

async function chatConversation({ ctx }: { ctx: TestContext }): Promise<string> {
    const created = await ctx.post('/v1/agents/conversations', { projectId: ctx.project.id })
    return created.json().id
}

function callTool({ ctx, conversationId, source, toolName, toolInput }: { ctx: TestContext, conversationId: string, source: AgentRunSource, toolName: string, toolInput: Record<string, unknown> }): Promise<{ result: unknown }> {
    return ossEeChatRpcHandlers(app.log).executeAgentTool({ toolName, toolInput, platformId: ctx.platform.id, userId: ctx.user.id, source, conversationId })
}

describe('agent tools of the assistant', () => {
    it('creates a draft agent, lists it, and publishes it on request', async () => {
        const ctx = await createTestContext(app, { plan: { agentsEnabled: true, chatEnabled: true } })
        const conversationId = await chatConversation({ ctx })
        const call = (toolName: string, toolInput: Record<string, unknown>) => callTool({ ctx, conversationId, source: AgentRunSource.CHAT, toolName, toolInput })

        const created = describedOf((await call('ap_create_agent', { displayName: 'Inbox triage', instructions: 'Sort the mail.' })).result)
        expect(created).toMatchObject({ displayName: 'Inbox triage', isPublished: false, hasUnpublishedChanges: true })
        expect(created.url).toContain(`/projects/${ctx.project.id}/agents/${created.id}`)

        const listed = z.object({ agents: z.array(Described) }).parse((await call('ap_list_agents', {})).result)
        expect(listed.agents.map((agent) => agent.id)).toEqual([created.id])

        const published = describedOf((await call('ap_update_agent', { agentId: created.id, instructions: 'Sort the mail, then summarize.', publish: true })).result)
        expect(published).toMatchObject({ isPublished: true, hasUnpublishedChanges: false })
    })

    it('needs an agent id in the assistant chat and refuses to publish an agent without instructions', async () => {
        const ctx = await createTestContext(app, { plan: { agentsEnabled: true, chatEnabled: true } })
        const conversationId = await chatConversation({ ctx })
        const call = (toolName: string, toolInput: Record<string, unknown>) => callTool({ ctx, conversationId, source: AgentRunSource.CHAT, toolName, toolInput })
        const created = describedOf((await call('ap_create_agent', { displayName: 'Blank', instructions: '' })).result)

        expect((await call('ap_update_agent', { displayName: 'x' })).result).toEqual({ error: 'agentId is required' })
        expect((await call('ap_update_agent', { agentId: created.id, publish: true })).result).toEqual({ error: 'Add instructions before publishing' })
    })

    it('adds and removes a piece tool, replacing a duplicate instead of adding it twice', async () => {
        const ctx = await createTestContext(app, { plan: { agentsEnabled: true, chatEnabled: true } })
        const conversationId = await chatConversation({ ctx })
        const call = (toolName: string, toolInput: Record<string, unknown>) => callTool({ ctx, conversationId, source: AgentRunSource.CHAT, toolName, toolInput })
        const created = describedOf((await call('ap_create_agent', { displayName: 'Mailer', instructions: 'Send mail.' })).result)

        const missingPiece = (await call('ap_add_agent_tool', { agentId: created.id, pieceName: '@activepieces/piece-does-not-exist', actionNames: ['send'] })).result
        expect(missingPiece).toEqual({ error: expect.stringContaining('not found') })

        const row = await db.findOneByOrFail<{ draft: { tools: unknown[] } }>('agent', { id: created.id })
        expect(row.draft.tools).toEqual([])
        const removed = describedOf((await call('ap_remove_agent_tool', { agentId: created.id, actionNames: ['send'] })).result)
        expect(removed.id).toBe(created.id)
    })

    it('lets an agent edit only itself, and keeps flow steps away from the tools', async () => {
        const ctx = await createTestContext(app, { plan: { agentsEnabled: true, chatEnabled: true } })
        const chat = await chatConversation({ ctx })
        const created = describedOf((await callTool({ ctx, conversationId: chat, source: AgentRunSource.CHAT, toolName: 'ap_create_agent', toolInput: { displayName: 'A', instructions: 'Do A.' } })).result)
        const other = describedOf((await callTool({ ctx, conversationId: chat, source: AgentRunSource.CHAT, toolName: 'ap_create_agent', toolInput: { displayName: 'B', instructions: 'Do B.' } })).result)
        await ctx.post('/v1/agents/conversations', { agentId: created.id })
        const agentConversation = await db.findOneByOrFail<{ id: string }>('agent_conversation', { agentId: created.id })

        const self = await callTool({ ctx, conversationId: agentConversation.id, source: AgentRunSource.AGENT, toolName: 'ap_update_agent', toolInput: { instructions: 'Do A well.' } })
        const foreign = await callTool({ ctx, conversationId: agentConversation.id, source: AgentRunSource.AGENT, toolName: 'ap_update_agent', toolInput: { agentId: other.id, instructions: 'x' } })
        const create = await callTool({ ctx, conversationId: agentConversation.id, source: AgentRunSource.AGENT, toolName: 'ap_create_agent', toolInput: { displayName: 'C', instructions: 'x' } })
        const flowStepId = apId()
        await db.save('agent_conversation', { id: flowStepId, platformId: ctx.platform.id, projectId: ctx.project.id, userId: ctx.user.id, source: AgentRunSource.FLOW_STEP, messages: [] })
        const flowStep = await callTool({ ctx, conversationId: flowStepId, source: AgentRunSource.FLOW_STEP, toolName: 'ap_list_agents', toolInput: {} })

        expect(self.result).toMatchObject({ id: created.id })
        expect(foreign.result).toEqual({ error: expect.any(String) })
        expect(create.result).toEqual({ error: expect.any(String) })
        expect(flowStep.result).toEqual({ error: expect.any(String) })
    })

    it('only edits drafts in a builder chat, even when asked to publish', async () => {
        const ctx = await createTestContext(app, { plan: { agentsEnabled: true, chatEnabled: true } })
        const chat = await chatConversation({ ctx })
        const created = describedOf((await callTool({ ctx, conversationId: chat, source: AgentRunSource.CHAT, toolName: 'ap_create_agent', toolInput: { displayName: 'A', instructions: 'Do A.' } })).result)
        await ctx.post('/v1/agents/conversations', { agentId: created.id, builder: true })
        const builder = await db.findOneByOrFail<{ id: string, source: string }>('agent_conversation', { agentId: created.id })

        const updated = describedOf((await callTool({ ctx, conversationId: builder.id, source: AgentRunSource.AGENT_BUILDER, toolName: 'ap_update_agent', toolInput: { instructions: 'Do A better.', publish: true } })).result)

        expect(builder.source).toBe(AgentRunSource.AGENT_BUILDER)
        expect(updated).toMatchObject({ isPublished: false, hasUnpublishedChanges: true })
    })

    it('refuses a change whose approval gate was not approved', async () => {
        const ctx = await createTestContext(app, { plan: { agentsEnabled: true, chatEnabled: true } })
        const conversationId = await chatConversation({ ctx })
        await chatStore.registerGate({ gateId: 'gate-denied', ownerId: ctx.user.id, conversationId, gate: { gateId: 'gate-denied', toolName: 'ap_create_agent', displayName: 'x', toolInput: {} } })
        await chatStore.decideGate({ gateId: 'gate-denied', userId: ctx.user.id, decision: { approved: false } })

        const refused = await callTool({ ctx, conversationId, source: AgentRunSource.CHAT, toolName: 'ap_create_agent', toolInput: { displayName: 'A', instructions: 'x', approvedGateId: 'gate-denied' } })

        expect(refused.result).toEqual({ error: 'This change was not approved.' })
    })
})
