import { FastifyInstance } from 'fastify'
import { StatusCodes } from 'http-status-codes'
import { createTestContext, TestContext } from '../../../helpers/test-context'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../helpers/test-setup'

let app: FastifyInstance | null = null
let ctx: TestContext

beforeAll(async () => {
    app = await setupTestEnvironment()
})

afterAll(async () => {
    await teardownTestEnvironment()
})

beforeEach(async () => {
    ctx = await createTestContext(app!)
})

describe('AI Tools API', () => {
    it('registers the ai-tools routes in every edition', async () => {
        const response = await ctx.get('/v1/ai-tools')

        expect(response?.statusCode).toBe(StatusCodes.OK)
        expect(Array.isArray(response?.json())).toBe(true)
    })
})
