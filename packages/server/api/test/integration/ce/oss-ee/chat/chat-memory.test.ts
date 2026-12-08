import { AgentRunSource } from '@activepieces/shared'
import { FastifyInstance } from 'fastify'
import { StatusCodes } from 'http-status-codes'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ossEeChatRpcHandlers } from '../../../../../src/app/oss-ee/chat/chat-rpc-handlers'
import { db } from '../../../../helpers/db'
import { createTestContext, TestContext } from '../../../../helpers/test-context'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../../helpers/test-setup'

const MEMORY_URL = '/v1/agents/memory'

let app: FastifyInstance

beforeAll(async () => {
    app = await setupTestEnvironment()
})

afterAll(async () => {
    await teardownTestEnvironment()
})

function chatContext(): Promise<TestContext> {
    return createTestContext(app, { plan: { chatEnabled: true } })
}

describe('user memory routes', () => {
    it('answers empty before anything is saved', async () => {
        const ctx = await chatContext()

        const response = await ctx.get(MEMORY_URL)

        expect(response.statusCode).toBe(StatusCodes.OK)
        expect(response.json()).toEqual({ instructions: null, memories: [] })
    })

    it('saves instructions and memories, and clears the instructions with null', async () => {
        const ctx = await chatContext()

        const saved = await ctx.post(MEMORY_URL, { instructions: '  Be brief  ', memories: { base: [], next: ['likes tea', 'works in EU', 'likes tea'] } })
        expect(saved.json()).toEqual({ instructions: 'Be brief', memories: ['likes tea', 'works in EU'] })

        const cleared = await ctx.post(MEMORY_URL, { instructions: null })
        expect(cleared.json()).toEqual({ instructions: null, memories: ['likes tea', 'works in EU'] })
    })

    it('merges against what is stored when another client changed the list meanwhile', async () => {
        const ctx = await chatContext()
        await ctx.post(MEMORY_URL, { instructions: null, memories: { base: [], next: ['a', 'b'] } })
        await ctx.post(MEMORY_URL, { instructions: null, memories: { base: ['a', 'b'], next: ['a', 'b', 'c'] } })

        const response = await ctx.post(MEMORY_URL, { instructions: null, memories: { base: ['a', 'b'], next: ['a', 'd'] } })

        expect(response.json().memories).toEqual(['a', 'c', 'd'])
    })

    it('keeps memories per user', async () => {
        const first = await chatContext()
        const second = await chatContext()
        await first.post(MEMORY_URL, { instructions: 'mine', memories: { base: [], next: ['secret'] } })

        const response = await second.get(MEMORY_URL)

        expect(response.json()).toEqual({ instructions: null, memories: [] })
    })

    it('refuses more than 200 memories and memories longer than 1000 characters', async () => {
        const ctx = await chatContext()

        const tooMany = await ctx.post(MEMORY_URL, { instructions: null, memories: { base: [], next: Array.from({ length: 201 }, (_, index) => `fact ${index}`) } })
        const tooLong = await ctx.post(MEMORY_URL, { instructions: null, memories: { base: [], next: ['x'.repeat(1001)] } })

        expect(tooMany.statusCode).toBe(StatusCodes.CONFLICT)
        expect(tooLong.statusCode).toBe(StatusCodes.CONFLICT)
    })

    it('asks for a chat provider before importing or instructing', async () => {
        const ctx = await chatContext()

        const imported = await ctx.post(`${MEMORY_URL}/import`, { text: 'I like tea' })
        const instructed = await ctx.post(`${MEMORY_URL}/instruct`, { instruction: 'remember tea' })

        expect(imported.statusCode).toBe(StatusCodes.NOT_FOUND)
        expect(instructed.statusCode).toBe(StatusCodes.NOT_FOUND)
    })

    it('lets exactly one caller claim the import nudge', async () => {
        const ctx = await chatContext()
        await ctx.post('/v1/agents/conversations', {})
        const before = await ctx.get(`${MEMORY_URL}/import-nudge`)
        expect(before.json()).toEqual({ eligible: true })

        const claims = await Promise.all([1, 2, 3].map(() => ctx.post(`${MEMORY_URL}/import-nudge/claim`)))

        expect(claims.filter((claim) => claim.json().claimed === true)).toHaveLength(1)
        const after = await ctx.get(`${MEMORY_URL}/import-nudge`)
        expect(after.json()).toEqual({ eligible: false })
    })

    it('is not eligible for the nudge once something is remembered', async () => {
        const ctx = await chatContext()
        await ctx.post(MEMORY_URL, { instructions: null, memories: { base: [], next: ['likes tea'] } })

        const response = await ctx.get(`${MEMORY_URL}/import-nudge`)

        expect(response.json()).toEqual({ eligible: false })
    })
})

describe('ap_remember', () => {
    it('appends the fact without duplicates when no model is available', async () => {
        const ctx = await chatContext()
        const created = await ctx.post('/v1/agents/conversations', {})
        const conversationId = created.json().id
        const handlers = ossEeChatRpcHandlers(app.log)
        const call = () => handlers.executeAgentTool({
            toolName: 'ap_remember',
            toolInput: { memory: 'Prefers tea' },
            platformId: ctx.platform.id,
            userId: ctx.user.id,
            source: AgentRunSource.CHAT,
            conversationId,
        })

        expect(await call()).toEqual({ result: { saved: true } })
        expect(await call()).toEqual({ result: { saved: true } })

        const stored = await db.findOneByOrFail<{ memories: string[] }>('user_memory', { platformId: ctx.platform.id, userId: ctx.user.id })
        expect(stored.memories).toEqual(['Prefers tea'])
    })

    it('is refused outside the assistant chat', async () => {
        const ctx = await chatContext()
        const handlers = ossEeChatRpcHandlers(app.log)

        const response = await handlers.executeAgentTool({
            toolName: 'ap_remember',
            toolInput: { memory: 'x' },
            platformId: ctx.platform.id,
            userId: ctx.user.id,
            source: AgentRunSource.FLOW_STEP,
        })

        expect(response.result).toEqual({ error: expect.any(String) })
    })
})
