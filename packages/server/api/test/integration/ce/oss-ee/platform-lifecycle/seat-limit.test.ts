import { InvitationType, PlatformRole, PrincipalType, UserStatus } from '@activepieces/shared'
import { faker } from '@faker-js/faker'
import { FastifyInstance } from 'fastify'
import { StatusCodes } from 'http-status-codes'
import { databaseConnection } from '../../../../../src/app/database/database-connection'
import { generateMockToken } from '../../../../helpers/auth'
import { mockAndSaveBasicSetup, mockBasicUser } from '../../../../helpers/mocks'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../../helpers/test-setup'

let app: FastifyInstance | null = null

beforeAll(async () => {
    app = await setupTestEnvironment()
})

afterAll(async () => {
    await teardownTestEnvironment()
})

describe('platform seat limit', () => {
    it('rejects inviting a new user once usersLimit is reached', async () => {
        const { token, projectId } = await setup({ usersLimit: 2 })

        const response = await invite({ token, projectId, email: faker.internet.email() })

        expect(response?.statusCode).toBe(StatusCodes.PAYMENT_REQUIRED)
        expect(response?.json().code).toBe('QUOTA_EXCEEDED')
    })

    it('counts a pending invitation as a reserved seat', async () => {
        const { token, projectId } = await setup({ usersLimit: 3 })

        const first = await invite({ token, projectId, email: faker.internet.email() })
        const second = await invite({ token, projectId, email: faker.internet.email() })

        expect(first?.statusCode).toBe(StatusCodes.CREATED)
        expect(second?.statusCode).toBe(StatusCodes.PAYMENT_REQUIRED)
    })

    it('allows inviting an existing platform member when full', async () => {
        const { token, projectId, memberEmail } = await setup({ usersLimit: 2 })

        const response = await invite({ token, projectId, email: memberEmail })

        expect(response?.statusCode).toBe(StatusCodes.CREATED)
    })

    it('rejects reactivating an inactive user when the platform is full', async () => {
        const { token, platformId } = await setup({ usersLimit: 2 })
        const { mockUser: inactive } = await mockBasicUser({ user: { platformId, status: UserStatus.INACTIVE, platformRole: PlatformRole.MEMBER } })

        const response = await app?.inject({
            method: 'POST',
            url: `/api/v1/users/${inactive.id}`,
            headers: { authorization: `Bearer ${token}` },
            body: { status: UserStatus.ACTIVE },
        })

        expect(response?.statusCode).toBe(StatusCodes.PAYMENT_REQUIRED)
        expect((await databaseConnection().getRepository('user').findOneByOrFail({ id: inactive.id })).status).toBe(UserStatus.INACTIVE)
    })

    it.each([
        ['usersLimit is null', { usersLimit: null }],
        ['only billing limits are set', { usersLimit: null, scheduledUsersLimit: 0, billedTeamProjectsLimit: 0 }],
    ])('does not limit invitations when %s', async (_name, plan) => {
        const { token, projectId } = await setup(plan)

        const response = await invite({ token, projectId, email: faker.internet.email() })

        expect(response?.statusCode).toBe(StatusCodes.CREATED)
    })
})

async function setup(plan: { usersLimit: number | null, scheduledUsersLimit?: number, billedTeamProjectsLimit?: number }): Promise<{ token: string, projectId: string, platformId: string, memberEmail: string }> {
    const { mockOwner, mockPlatform, mockProject } = await mockAndSaveBasicSetup({ plan })
    const { mockUserIdentity } = await mockBasicUser({ user: { platformId: mockPlatform.id, status: UserStatus.ACTIVE, platformRole: PlatformRole.MEMBER } })
    const token = await generateMockToken({ id: mockOwner.id, type: PrincipalType.USER, platform: { id: mockPlatform.id } })
    return { token, projectId: mockProject.id, platformId: mockPlatform.id, memberEmail: mockUserIdentity.email }
}

async function invite({ token, projectId, email }: { token: string, projectId: string, email: string }): Promise<Awaited<ReturnType<FastifyInstance['inject']>> | undefined> {
    return app?.inject({
        method: 'POST',
        url: '/api/v1/user-invitations',
        headers: { authorization: `Bearer ${token}` },
        query: { projectId },
        body: { email, type: InvitationType.PLATFORM, platformRole: PlatformRole.MEMBER },
    })
}
