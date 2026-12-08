import { AgentIcon, ColorName, DefaultProjectRole } from '@activepieces/shared'
import { FastifyInstance } from 'fastify'
import { StatusCodes } from 'http-status-codes'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createMemberContext, createTestContext, TestContext } from '../../../../helpers/test-context'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../../helpers/test-setup'

let app: FastifyInstance

beforeAll(async () => {
    app = await setupTestEnvironment()
})

afterAll(async () => {
    await teardownTestEnvironment()
})

function agentBody({ ctx, displayName, instructions = 'Answer politely.', extra = {} }: { ctx: TestContext, displayName: string, instructions?: string, extra?: Record<string, unknown> }): Record<string, unknown> {
    return {
        projectId: ctx.project.id,
        displayName,
        description: null,
        icon: AgentIcon.BOT,
        color: ColorName.BLUE,
        folderId: null,
        draft: { instructions, provider: null, providerConfigId: null, modelName: null, modelTierId: null, maxSteps: 20, tools: [], structuredOutput: [] },
        ...extra,
    }
}

function createAgentsContext(): Promise<TestContext> {
    return createTestContext(app, { plan: { agentsEnabled: true } })
}

describe('saved agents', () => {
    it('creates an unpublished blank agent and lists it', async () => {
        const ctx = await createAgentsContext()

        const created = await ctx.post('/v1/agents', agentBody({ ctx, displayName: 'Support', instructions: '' }))
        const listed = await ctx.get('/v1/agents', { projectId: ctx.project.id })

        expect(created.statusCode).toBe(StatusCodes.CREATED)
        expect(created.json().published).toBeNull()
        expect(listed.statusCode).toBe(StatusCodes.OK)
        expect(listed.json().data.map((agent: { displayName: string }) => agent.displayName)).toEqual(['Support'])
        expect(listed.json().data[0].isPublished).toBe(false)
    })

    it('searches by name and sorts by name', async () => {
        const ctx = await createAgentsContext()
        await ctx.post('/v1/agents', agentBody({ ctx, displayName: 'Zeta' }))
        await ctx.post('/v1/agents', agentBody({ ctx, displayName: 'Alpha' }))

        const sorted = await ctx.get('/v1/agents', { projectId: ctx.project.id, sort: 'name' })
        const searched = await ctx.get('/v1/agents', { projectId: ctx.project.id, search: 'zet' })

        expect(sorted.json().data.map((agent: { displayName: string }) => agent.displayName)).toEqual(['Alpha', 'Zeta'])
        expect(searched.json().data).toHaveLength(1)
    })

    it('publishes on update unless goLive is false, and refuses an unpublishable draft', async () => {
        const ctx = await createAgentsContext()
        const { id } = (await ctx.post('/v1/agents', agentBody({ ctx, displayName: 'Helper' }))).json()

        const renamed = await ctx.post(`/v1/agents/${id}`, { displayName: 'Helper 2', goLive: false })
        const published = await ctx.post(`/v1/agents/${id}`, {})
        const blank = (await ctx.post('/v1/agents', agentBody({ ctx, displayName: 'Blank', instructions: '' }))).json()
        const refused = await ctx.post(`/v1/agents/${blank.id}`, {})

        expect(renamed.json().published).toBeNull()
        expect(published.json().published.instructions).toBe('Answer politely.')
        expect(refused.statusCode).toBe(StatusCodes.CONFLICT)
    })

    it('hides a restricted agent from a project member it is not shared with', async () => {
        const ctx = await createAgentsContext()
        const editor = await createMemberContext(app, ctx, { projectRole: DefaultProjectRole.EDITOR })
        const { id } = (await ctx.post('/v1/agents', agentBody({ ctx, displayName: 'Secret', extra: { visibility: 'RESTRICTED' } }))).json()

        const listed = await editor.get('/v1/agents', { projectId: ctx.project.id })
        const fetched = await editor.get(`/v1/agents/${id}`)
        const shared = await ctx.post(`/v1/agents/${id}`, { sharedWithUserIds: [editor.user.id], goLive: false })
        const fetchedAfterShare = await editor.get(`/v1/agents/${id}`)

        expect(listed.json().data).toHaveLength(0)
        expect(fetched.statusCode).toBe(StatusCodes.NOT_FOUND)
        expect(shared.statusCode).toBe(StatusCodes.OK)
        expect(fetchedAfterShare.statusCode).toBe(StatusCodes.OK)
    })

    it('lets a viewer read but not write agents', async () => {
        const ctx = await createAgentsContext()
        const viewer = await createMemberContext(app, ctx, { projectRole: DefaultProjectRole.VIEWER })
        const { id } = (await ctx.post('/v1/agents', agentBody({ ctx, displayName: 'Shared' }))).json()

        const read = await viewer.get(`/v1/agents/${id}`)
        const write = await viewer.post(`/v1/agents/${id}`, { displayName: 'Nope' })

        expect(read.statusCode).toBe(StatusCodes.OK)
        expect(write.statusCode).toBe(StatusCodes.FORBIDDEN)
    })

    it('only lets the owner or a project admin change who can see an agent', async () => {
        const ctx = await createAgentsContext()
        const editor = await createMemberContext(app, ctx, { projectRole: DefaultProjectRole.EDITOR })
        const { id } = (await ctx.post('/v1/agents', agentBody({ ctx, displayName: 'Owned' }))).json()

        const response = await editor.post(`/v1/agents/${id}`, { visibility: 'RESTRICTED', goLive: false })

        expect(response.statusCode).toBe(StatusCodes.FORBIDDEN)
    })

    it('returns usage only when asked', async () => {
        const ctx = await createAgentsContext()
        const { id } = (await ctx.post('/v1/agents', agentBody({ ctx, displayName: 'Used' }))).json()

        const plain = await ctx.get(`/v1/agents/${id}`)
        const withUsage = await ctx.get(`/v1/agents/${id}`, { includeUsage: true })

        expect(plain.json().publishedFlowsUsingAgent).toBeUndefined()
        expect(withUsage.json().publishedFlowsUsingAgent.total).toBe(0)
    })

    it('deletes an agent', async () => {
        const ctx = await createAgentsContext()
        const { id } = (await ctx.post('/v1/agents', agentBody({ ctx, displayName: 'Gone' }))).json()

        const deleted = await ctx.delete(`/v1/agents/${id}`)
        const fetched = await ctx.get(`/v1/agents/${id}`)

        expect(deleted.statusCode).toBe(StatusCodes.NO_CONTENT)
        expect(fetched.statusCode).toBe(StatusCodes.NOT_FOUND)
    })

    it('moves an agent to another project of the platform and previews the move', async () => {
        const ctx = await createAgentsContext()
        const target = (await ctx.post('/v1/projects', { displayName: 'Second' })).json()
        const { id } = (await ctx.post('/v1/agents', agentBody({ ctx, displayName: 'Traveller' }))).json()

        const preview = await ctx.get(`/v1/agents/${id}/move-preview`, { projectId: target.id })
        const moved = await ctx.post(`/v1/agents/${id}/move`, { projectId: target.id })

        expect(preview.json()).toMatchObject({ mayCreateAgentsThere: true, membersLosingAccess: 0, toolsThatStopWorking: [] })
        expect(moved.statusCode).toBe(StatusCodes.OK)
        expect(moved.json().projectId).toBe(target.id)
    })

    it('answers 402 when the plan does not include agents', async () => {
        const ctx = await createTestContext(app, { plan: { agentsEnabled: false } })

        const response = await ctx.get('/v1/agents', { projectId: ctx.project.id })

        expect(response.statusCode).toBe(StatusCodes.PAYMENT_REQUIRED)
    })

    it('reassigns agents to the project owner when their owner user is deleted', async () => {
        const ctx = await createAgentsContext()
        const editor = await createMemberContext(app, ctx, { projectRole: DefaultProjectRole.EDITOR })
        const { id } = (await editor.post('/v1/agents', agentBody({ ctx, displayName: 'Orphan' }))).json()

        const deleted = await ctx.delete(`/v1/users/${editor.user.id}`)
        const fetched = await ctx.get(`/v1/agents/${id}`)

        expect(deleted.statusCode).toBe(StatusCodes.NO_CONTENT)
        expect(fetched.statusCode).toBe(StatusCodes.OK)
        expect(fetched.json().ownerId).toBe(ctx.user.id)
    })
})
