import { apId } from '@activepieces/core-utils'
import { FlowStatus } from '@activepieces/shared'
import { FastifyInstance } from 'fastify'
import { databaseConnection } from '../../../../../src/app/database/database-connection'
import { platformProjectsUsersJobs } from '../../../../../src/app/oss-ee/platform-projects-users/platform-projects-users.jobs'
import { db } from '../../../../helpers/db'
import { createMockFlow, mockAndSaveBasicSetup } from '../../../../helpers/mocks'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../../helpers/test-setup'

let app: FastifyInstance | null = null

beforeAll(async () => {
    app = await setupTestEnvironment()
})

afterAll(async () => {
    await teardownTestEnvironment()
})

describe('HARD_DELETE_PROJECT handler', () => {
    it('removes the project, its flows and its alerts', async () => {
        const { mockPlatform, mockProject } = await mockAndSaveBasicSetup()
        const flow = createMockFlow({ projectId: mockProject.id, status: FlowStatus.DISABLED })
        await db.save('flow', flow)
        await db.save('alert', { id: apId(), projectId: mockProject.id, channel: 'EMAIL', receiver: 'a@b.com' })
        await databaseConnection().getRepository('project').softDelete({ id: mockProject.id })

        await platformProjectsUsersJobs(app!.log).hardDeleteProjectHandler({
            projectId: mockProject.id,
            platformId: mockPlatform.id,
            preDeletedFlowIds: [],
        })

        expect(await databaseConnection().getRepository('project').findOne({ where: { id: mockProject.id }, withDeleted: true })).toBeNull()
        expect(await databaseConnection().getRepository('flow').findOneBy({ id: flow.id })).toBeNull()
        expect(await databaseConnection().getRepository('alert').findOneBy({ projectId: mockProject.id })).toBeNull()
    })

    it('is a no-op when the project is already gone', async () => {
        await expect(platformProjectsUsersJobs(app!.log).hardDeleteProjectHandler({
            projectId: apId(),
            platformId: apId(),
            preDeletedFlowIds: [],
        })).resolves.toBeUndefined()
    })
})
