import { apId } from '@activepieces/core-utils'
import { FlowStatus, UserStatus } from '@activepieces/shared'
import dayjs from 'dayjs'
import { FastifyInstance } from 'fastify'
import { databaseConnection } from '../../../../../src/app/database/database-connection'
import { platformTeardown } from '../../../../../src/app/oss-ee/platform/platform-teardown.service'
import { createMockApiKey, createMockFlow, createMockPlatformPlan, createMockUser, mockAndSaveBasicSetup, mockBasicUser } from '../../../../helpers/mocks'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../../helpers/test-setup'

const sendMail = vi.hoisted(() => vi.fn())

vi.mock('../../../../../src/app/oss-ee/helper/email/smtp-email-sender', () => ({
    ossEeSmtpEmailSender: () => ({
        isSmtpConfigured: () => true,
        send: sendMail,
    }),
}))

let app: FastifyInstance | null = null

beforeAll(async () => {
    app = await setupTestEnvironment()
})

afterAll(async () => {
    await teardownTestEnvironment()
})

beforeEach(() => {
    sendMail.mockReset()
})

describe('platform teardown', () => {
    it('begin deactivates every user, deletes api keys and disables flows', async () => {
        const { mockOwner, mockPlatform, mockProject } = await mockAndSaveBasicSetup()
        const { mockUser: member } = await mockBasicUser({ user: { platformId: mockPlatform.id } })
        await databaseConnection().getRepository('api_key').save(createMockApiKey({ platformId: mockPlatform.id }))
        const flow = createMockFlow({ projectId: mockProject.id, status: FlowStatus.ENABLED })
        await databaseConnection().getRepository('flow').save(flow)

        await platformTeardown(app!.log).begin({ platformId: mockPlatform.id })
        await platformTeardown(app!.log).begin({ platformId: mockPlatform.id })

        const users = await databaseConnection().getRepository('user').findBy({ platformId: mockPlatform.id })
        expect(users.map((user) => user.id).sort()).toEqual([mockOwner.id, member.id].sort())
        expect(users.every((user) => user.status === UserStatus.INACTIVE)).toBe(true)
        expect(await databaseConnection().getRepository('api_key').countBy({ platformId: mockPlatform.id })).toBe(0)
        expect((await databaseConnection().getRepository('flow').findOneByOrFail({ id: flow.id })).status).toBe(FlowStatus.DISABLED)
        expect(await databaseConnection().getRepository('platform').existsBy({ id: mockPlatform.id })).toBe(true)
    })

    it('hardDelete removes platform, projects, users and orphaned identities', async () => {
        const { mockOwner, mockPlatform, mockProject, mockUserIdentity } = await mockAndSaveBasicSetup()
        await databaseConnection().getRepository('platform_plan').upsert(createMockPlatformPlan({ platformId: mockPlatform.id }), ['platformId'])
        const { mockUser: member, mockUserIdentity: memberIdentity } = await mockBasicUser({ user: { platformId: mockPlatform.id } })
        const otherPlatform = await mockAndSaveBasicSetup()
        await databaseConnection().getRepository('user').save(createMockUser({ identityId: memberIdentity.id, platformId: otherPlatform.mockPlatform.id }))
        const flow = createMockFlow({ projectId: mockProject.id, status: FlowStatus.DISABLED })
        await databaseConnection().getRepository('flow').save(flow)
        await databaseConnection().getRepository('file').save({
            id: apId(),
            platformId: mockPlatform.id,
            projectId: null,
            location: 'DB',
            fileName: 'logo.png',
            size: 1,
            type: 'PLATFORM_ASSET',
            compression: 'NONE',
        })
        await platformTeardown(app!.log).begin({ platformId: mockPlatform.id })

        await platformTeardown(app!.log).hardDelete({ platformId: mockPlatform.id })

        expect(await databaseConnection().getRepository('platform').existsBy({ id: mockPlatform.id })).toBe(false)
        expect(await databaseConnection().getRepository('project').findOne({ where: { id: mockProject.id }, withDeleted: true })).toBeNull()
        expect(await databaseConnection().getRepository('flow').existsBy({ id: flow.id })).toBe(false)
        expect(await databaseConnection().getRepository('file').countBy({ platformId: mockPlatform.id })).toBe(0)
        expect(await databaseConnection().getRepository('user').existsBy({ id: mockOwner.id })).toBe(false)
        expect(await databaseConnection().getRepository('user').existsBy({ id: member.id })).toBe(false)
        expect(await databaseConnection().getRepository('user_identity').existsBy({ id: mockUserIdentity.id })).toBe(false)
        expect(await databaseConnection().getRepository('platform').existsBy({ id: otherPlatform.mockPlatform.id })).toBe(true)
        expect(await databaseConnection().getRepository('user_identity').existsBy({ id: memberIdentity.id })).toBe(true)

        await expect(platformTeardown(app!.log).hardDelete({ platformId: mockPlatform.id })).resolves.toBeUndefined()
    })

    it('hardDelete refuses to purge a platform whose owner is still active', async () => {
        const { mockPlatform, mockProject } = await mockAndSaveBasicSetup()

        await platformTeardown(app!.log).hardDelete({ platformId: mockPlatform.id })

        expect(await databaseConnection().getRepository('platform').existsBy({ id: mockPlatform.id })).toBe(true)
        expect(await databaseConnection().getRepository('project').existsBy({ id: mockProject.id })).toBe(true)
    })

    it('sends the deleted email with the formatted purge date', async () => {
        const { mockPlatform } = await mockAndSaveBasicSetup()
        const purgeDate = dayjs('2027-01-15T00:00:00Z')

        await platformTeardown(app!.log).sendDeletedEmail({ platformId: mockPlatform.id, ownerEmail: 'owner@example.com', purgeDate })

        expect(sendMail).toHaveBeenCalledTimes(1)
        const sent = sendMail.mock.calls[0][0]
        expect(sent.to).toBe('owner@example.com')
        expect(sent.html).toContain(purgeDate.format('MMMM D, YYYY'))
    })
})
