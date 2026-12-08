import { isNil, PlatformId } from '@activepieces/core-utils'
import { FlowStatus, UserStatus } from '@activepieces/shared'
import dayjs from 'dayjs'
import { FastifyBaseLogger } from 'fastify'
import { aiProviderService } from '../../ai/ai-provider-service'
import { userIdentityRepository } from '../../authentication/user-identity/user-identity-service'
import { repoFactory } from '../../core/db/repo-factory'
import { transaction } from '../../core/db/transaction'
import { FileEntity } from '../../file/file.entity'
import { flowRepo } from '../../flows/flow/flow.repo'
import { platformRepo } from '../../platform/platform.service'
import { projectRepo } from '../../project/project-service'
import { triggerSourceService } from '../../trigger/trigger-source/trigger-source-service'
import { userRepo } from '../../user/user-service'
import { apiKeyEntity } from '../api-keys/api-keys.entities'
import { signingKeyEntity } from '../embedding/embedding.entities'
import { ossEeEmailService } from '../helper/email/email-service'
import { platformProjectsUsersJobs } from '../platform-projects-users/platform-projects-users.jobs'

const apiKeyRepo = repoFactory(apiKeyEntity)
const signingKeyRepo = repoFactory(signingKeyEntity)
const fileRepo = repoFactory(FileEntity)

export const platformTeardown = (log: FastifyBaseLogger) => ({
    async begin({ platformId }: { platformId: PlatformId }): Promise<void> {
        await userRepo().update({ platformId }, { status: UserStatus.INACTIVE })
        await disableAllFlows({ log, platformId })
        await apiKeyRepo().delete({ platformId })
    },

    async sendDeletedEmail({ platformId, ownerEmail, purgeDate }: { platformId: PlatformId, ownerEmail: string, purgeDate: dayjs.Dayjs }): Promise<void> {
        await ossEeEmailService(log).send({
            platformId,
            to: ownerEmail,
            template: 'platform-deleted',
            variables: { purgeDate: purgeDate.format('MMMM D, YYYY') },
        })
    },

    async hardDelete({ platformId }: { platformId: PlatformId }): Promise<void> {
        const platform = await platformRepo().findOneBy({ id: platformId })
        if (isNil(platform)) {
            log.info({ platform: { id: platformId } }, '[platformTeardown#hardDelete] platform already deleted, skipping')
            return
        }
        const owner = await userRepo().findOneBy({ id: platform.ownerId })
        if (!isNil(owner) && owner.status !== UserStatus.INACTIVE) {
            log.error({ platform: { id: platformId } }, '[platformTeardown#hardDelete] owner is still active, refusing to delete the platform')
            return
        }

        await aiProviderService(log).deleteManagedProvider({ platformId })

        const projects = await projectRepo().find({ where: { platformId }, withDeleted: true, select: { id: true } })
        for (const project of projects) {
            await platformProjectsUsersJobs(log).hardDeleteProjectHandler({ projectId: project.id, platformId, preDeletedFlowIds: [] })
        }

        await fileRepo().createQueryBuilder().delete().where('"platformId" = :platformId AND "projectId" IS NULL', { platformId }).execute()
        await signingKeyRepo().delete({ platformId })

        const users = await userRepo().find({ where: { platformId }, select: { id: true, identityId: true } })
        await transaction(async (entityManager) => {
            await platformRepo(entityManager).delete({ id: platformId })
            await userRepo(entityManager).delete({ platformId })
            for (const identityId of new Set(users.map((user) => user.identityId))) {
                const stillReferenced = await userRepo(entityManager).existsBy({ identityId })
                if (!stillReferenced) {
                    await userIdentityRepository(entityManager).delete({ id: identityId })
                }
            }
            await userIdentityRepository(entityManager).update({ lastLoggedInPlatformId: platformId }, { lastLoggedInPlatformId: null })
        })
        log.info({ platform: { id: platformId } }, '[platformTeardown#hardDelete] platform deleted')
    },
})

async function disableAllFlows({ log, platformId }: { log: FastifyBaseLogger, platformId: PlatformId }): Promise<void> {
    const projects = await projectRepo().find({ where: { platformId }, withDeleted: true, select: { id: true } })
    const failures: unknown[] = []
    for (const project of projects) {
        const flows = await flowRepo().find({ where: { projectId: project.id, status: FlowStatus.ENABLED }, select: { id: true, projectId: true } })
        for (const flow of flows) {
            try {
                await triggerSourceService(log).disable({ flowId: flow.id, projectId: flow.projectId, simulate: false, ignoreError: true })
                await flowRepo().update({ id: flow.id }, { status: FlowStatus.DISABLED })
            }
            catch (error) {
                failures.push(error)
            }
        }
    }
    if (failures.length > 0) {
        throw new AggregateError(failures, `Failed to disable ${failures.length} flow(s) of platform ${platformId}`)
    }
}
