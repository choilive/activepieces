import { AlertChannel, FlowRun, FlowRunStatus, FlowVersion, FlowVersionState, RunEnvironment } from '@activepieces/shared'
import { FastifyInstance } from 'fastify'
import { beforeEach, vi } from 'vitest'
import { redisConnections } from '../../../../../src/app/database/redis-connections'
import { flowRunHooks } from '../../../../../src/app/flows/flow-run/flow-run-hooks'
import { ossEeSmtpEmailSender } from '../../../../../src/app/oss-ee/helper/email/smtp-email-sender'
import { db } from '../../../../helpers/db'
import { createMockFlow, createMockFlowRun, createMockFlowVersion } from '../../../../helpers/mocks'
import { createTestContext, TestContext } from '../../../../helpers/test-context'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../../helpers/test-setup'

const sendMock = vi.fn()

vi.mock('../../../../../src/app/oss-ee/helper/email/smtp-email-sender', () => ({
    ossEeSmtpEmailSender: () => ({
        isSmtpConfigured: () => true,
        send: sendMock,
    }),
}))

let app: FastifyInstance

beforeAll(async () => {
    app = await setupTestEnvironment()
})

afterAll(async () => {
    await teardownTestEnvironment()
})

beforeEach(() => {
    sendMock.mockReset()
})

async function failProductionRun(ctx: TestContext): Promise<{ flowRun: FlowRun, flowVersion: FlowVersion }> {
    const flow = createMockFlow({ projectId: ctx.project.id })
    await db.save('flow', flow)
    const flowVersion = createMockFlowVersion({ flowId: flow.id, state: FlowVersionState.LOCKED, displayName: 'My failing flow' })
    await db.save('flow_version', flowVersion)
    const flowRun = createMockFlowRun({
        projectId: ctx.project.id,
        flowId: flow.id,
        flowVersionId: flowVersion.id,
        status: FlowRunStatus.FAILED,
        environment: RunEnvironment.PRODUCTION,
    })
    await db.save('flow_run', flowRun)
    const failedStepRun = { ...flowRun, failedStep: { name: 'trigger', displayName: 'Trigger', message: 'boom' } }
    await flowRunHooks(app.log).onFinish(failedStepRun)
    return { flowRun, flowVersion }
}

describe('Failure alert email (CE)', () => {
    it('sends the issue-created email to alert receivers when a production run fails', async () => {
        expect(ossEeSmtpEmailSender(app.log).isSmtpConfigured()).toBe(true)
        const ctx = await createTestContext(app)
        await ctx.post('/v1/alerts', {
            projectId: ctx.project.id,
            channel: AlertChannel.EMAIL,
            receiver: 'Receiver@Example.com',
        })

        const { flowRun } = await failProductionRun(ctx)

        expect(sendMock).toHaveBeenCalledTimes(1)
        const [mail] = sendMock.mock.calls[0]
        expect(mail.to).toBe('receiver@example.com')
        expect(mail.subject).toContain('My failing flow')
        expect(mail.html).toContain(flowRun.id)
    })

    it('sends nothing when the project has no receivers', async () => {
        const ctx = await createTestContext(app)
        await failProductionRun(ctx)
        expect(sendMock).not.toHaveBeenCalled()
    })

    it('sends only one email per flow version within the dedupe window', async () => {
        const ctx = await createTestContext(app)
        await ctx.post('/v1/alerts', {
            projectId: ctx.project.id,
            channel: AlertChannel.EMAIL,
            receiver: 'one@example.com',
        })
        const { flowRun, flowVersion } = await failProductionRun(ctx)
        await flowRunHooks(app.log).onFinish({ ...flowRun, failedStep: { name: 'trigger', displayName: 'Trigger' } })

        expect(sendMock).toHaveBeenCalledTimes(1)
        const redis = await redisConnections.useExisting()
        expect(await redis.get(`flow_fail_count:${flowVersion.id}`)).toBe('2')
    })
})
