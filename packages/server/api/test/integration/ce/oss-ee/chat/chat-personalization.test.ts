import { AIProviderName } from '@activepieces/core-utils'
import { ChatPersonalizationStatus, PersonalizationScope, WorkerJobType } from '@activepieces/shared'
import { FastifyInstance } from 'fastify'
import { StatusCodes } from 'http-status-codes'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { ossEeChatRpcHandlers } from '../../../../../src/app/oss-ee/chat/chat-rpc-handlers'
import { db } from '../../../../helpers/db'
import { mockAndSaveAIProvider } from '../../../../helpers/mocks'
import { createTestContext, TestContext } from '../../../../helpers/test-context'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../../helpers/test-setup'

const enqueued = vi.hoisted(() => ({ jobs: [] as Record<string, unknown>[] }))

vi.mock('../../../../../src/app/workers/job-queue/job-queue', async (importOriginal) => {
    const original = await importOriginal<typeof import('../../../../../src/app/workers/job-queue/job-queue')>()
    return {
        ...original,
        jobQueue: (log: Parameters<typeof original.jobQueue>[0]) => {
            const queue = original.jobQueue(log)
            return {
                ...queue,
                add: async (params: Parameters<typeof queue.add>[0]) => {
                    enqueued.jobs.push({ ...params.data })
                    return queue.add(params)
                },
            }
        },
    }
})

const COMPANY: PersonalizationScope = 'company'
const USER: PersonalizationScope = 'user'
const URL = '/v1/agents/personalization'
const PROFILE = { companyName: 'Acme', displayName: 'Acme Inc', website: 'acme.com', description: 'Makes anvils', industry: 'Manufacturing' }
const USE_CASE = { id: 'uc-1', title: 'Plan my week', prompt: 'Plan my week', imageId: 'plan-week' }

let app: FastifyInstance

beforeAll(async () => {
    app = await setupTestEnvironment()
})

afterAll(async () => {
    await teardownTestEnvironment()
})

async function chatContext(): Promise<TestContext> {
    const ctx = await createTestContext(app, { plan: { chatEnabled: true } })
    await mockAndSaveAIProvider({ platformId: ctx.platform.id, provider: AIProviderName.OPENAI, enabledForChat: true })
    enqueued.jobs.length = 0
    return ctx
}

function tokenOf(job: Record<string, unknown>): string {
    return z.string().parse(job['researchToken'])
}

function researchJobs(): Record<string, unknown>[] {
    return enqueued.jobs.filter((job) => job['jobType'] === WorkerJobType.EXECUTE_PERSONALIZATION_RESEARCH)
}

describe('personalization view', () => {
    it('is UNSET before the user answered anything', async () => {
        const ctx = await chatContext()

        const view = (await ctx.get(URL)).json()

        expect(view).toMatchObject({ status: 'UNSET', personalStatus: 'UNSET', scope: 'company', useCases: [], profile: null, companyInput: null, roleInput: null, prefill: null })
    })

    it('records a skip without queueing research', async () => {
        const ctx = await chatContext()

        const response = await ctx.post(URL, { personalize: false })

        expect(response.statusCode).toBe(StatusCodes.OK)
        expect(response.json()).toMatchObject({ status: 'SKIPPED', personalStatus: 'SKIPPED', useCases: [], profile: null })
        expect(researchJobs()).toHaveLength(0)
    })

    it('reports research that never finished as FAILED so the client stops polling', async () => {
        const ctx = await chatContext()
        await ctx.post(URL, { personalize: true, website: 'acme.com', role: 'CEO' })
        const stale = new Date(Date.now() - 11 * 60 * 1000).toISOString()
        const rows = await db.findBy<{ id: string }>('chat_personalization', { platformId: ctx.platform.id })
        await Promise.all(rows.map((row) => db.update('chat_personalization', row.id, { updated: stale })))

        const view = (await ctx.get(URL)).json()

        expect(view.status).toBe('FAILED')
    })
})

describe('personalization upsert', () => {
    it('stores the normalised website and role and queues one company job', async () => {
        const ctx = await chatContext()

        const response = await ctx.post(URL, { personalize: true, website: 'https://WWW.Acme.com/about', role: 'CTO' })

        expect(response.json()).toMatchObject({ status: 'PENDING', personalStatus: 'PENDING', companyInput: 'www.acme.com', roleInput: 'CTO' })
        expect(researchJobs()).toHaveLength(1)
        expect(researchJobs()[0]).toMatchObject({ scope: 'company', website: 'www.acme.com', role: 'CTO', userId: ctx.user.id, platformId: ctx.platform.id, prefillOnly: false })
        expect(researchJobs()[0]['researchToken']).toEqual(expect.any(String))
    })

    it('keeps a name without a dot as company text', async () => {
        const ctx = await chatContext()

        await ctx.post(URL, { personalize: true, website: 'Acme Corp' })

        expect(researchJobs()[0]).toMatchObject({ website: null, companyText: 'Acme Corp' })
    })

    it('does not research again for an unchanged company that is already researching', async () => {
        const ctx = await chatContext()
        await ctx.post(URL, { personalize: true, website: 'acme.com', role: 'CTO' })
        const token = tokenOf(researchJobs()[0])
        await ossEeChatRpcHandlers(app.log).getPersonalizationConfig({ platformId: ctx.platform.id, userId: ctx.user.id, scope: 'company', researchToken: token })

        await ctx.post(URL, { personalize: true, website: 'acme.com', role: 'CTO' })

        expect(researchJobs()).toHaveLength(1)
    })
})

describe('personalization research rpcs', () => {
    it('lets one worker claim the research and ignores a stale token', async () => {
        const ctx = await chatContext()
        await ctx.post(URL, { personalize: true, website: 'acme.com', role: 'CTO' })
        const token = tokenOf(researchJobs()[0])
        const handlers = ossEeChatRpcHandlers(app.log)
        const request = { platformId: ctx.platform.id, userId: ctx.user.id, scope: COMPANY }

        const wrongToken = await handlers.getPersonalizationConfig({ ...request, researchToken: 'not-the-token' })
        const first = await handlers.getPersonalizationConfig({ ...request, researchToken: token })
        const second = await handlers.getPersonalizationConfig({ ...request, researchToken: token })

        expect(wrongToken).toEqual({ claimed: false })
        expect(first).toMatchObject({ claimed: true, website: 'acme.com', role: 'CTO', companyProfile: null })
        expect(second).toEqual({ claimed: false })
    })

    it('fails the research when no chat provider exists', async () => {
        const ctx = await createTestContext(app, { plan: { chatEnabled: true } })
        enqueued.jobs.length = 0
        await ctx.post(URL, { personalize: true, website: 'acme.com' })
        const token = tokenOf(researchJobs()[0])

        const claim = await ossEeChatRpcHandlers(app.log).getPersonalizationConfig({ platformId: ctx.platform.id, userId: ctx.user.id, scope: 'company', researchToken: token })

        expect(claim).toEqual({ claimed: false })
        expect((await ctx.get(URL)).json().status).toBe(ChatPersonalizationStatus.FAILED)
    })

    it('saves a valid result under the token and rejects a replay', async () => {
        const ctx = await chatContext()
        await ctx.post(URL, { personalize: true, website: 'acme.com', role: 'CTO' })
        const token = tokenOf(researchJobs()[0])
        const handlers = ossEeChatRpcHandlers(app.log)
        const request = { platformId: ctx.platform.id, userId: ctx.user.id, scope: COMPANY, researchToken: token }
        await handlers.getPersonalizationConfig(request)

        await handlers.savePersonalizationResult({ ...request, status: 'READY', profile: PROFILE, useCases: [USE_CASE] })
        await handlers.savePersonalizationResult({ ...request, status: 'FAILED', profile: null, useCases: null })

        const view = (await ctx.get(URL)).json()
        expect(view).toMatchObject({ status: 'READY', scope: 'company', profile: PROFILE, useCases: [USE_CASE] })
    })

    it('turns an invalid profile into FAILED', async () => {
        const ctx = await chatContext()
        await ctx.post(URL, { personalize: true, website: 'acme.com' })
        const token = tokenOf(researchJobs()[0])
        const handlers = ossEeChatRpcHandlers(app.log)
        const request = { platformId: ctx.platform.id, userId: ctx.user.id, scope: COMPANY, researchToken: token }
        await handlers.getPersonalizationConfig(request)

        await handlers.savePersonalizationResult({ ...request, status: 'READY', profile: { companyName: 1 }, useCases: [] })

        expect((await ctx.get(URL)).json().status).toBe('FAILED')
    })

    it('upgrades to the user scope once the company is ready', async () => {
        const ctx = await chatContext()
        await ctx.post(URL, { personalize: true, website: 'acme.com', role: 'CTO' })
        const companyToken = tokenOf(researchJobs()[0])
        const handlers = ossEeChatRpcHandlers(app.log)
        const company = { platformId: ctx.platform.id, userId: ctx.user.id, scope: COMPANY, researchToken: companyToken }
        await handlers.getPersonalizationConfig(company)
        await handlers.savePersonalizationResult({ ...company, status: 'READY', profile: PROFILE, useCases: [USE_CASE] })

        await ctx.post(URL, { personalize: true })
        await ctx.post(URL, { personalize: true })

        const userJobs = researchJobs().filter((job) => job['scope'] === 'user')
        expect(userJobs).toHaveLength(1)
        const user = { platformId: ctx.platform.id, userId: ctx.user.id, scope: USER, researchToken: tokenOf(userJobs[0]) }
        const claim = await handlers.getPersonalizationConfig(user)
        expect(claim).toMatchObject({ claimed: true, companyProfile: PROFILE })
        const personalProfile = { ...PROFILE, userRole: 'CTO' }
        await handlers.savePersonalizationResult({ ...user, status: 'READY', profile: personalProfile, useCases: [USE_CASE] })
        expect((await ctx.get(URL)).json()).toMatchObject({ status: 'READY', personalStatus: 'READY', scope: 'user', profile: personalProfile })
    })
})
