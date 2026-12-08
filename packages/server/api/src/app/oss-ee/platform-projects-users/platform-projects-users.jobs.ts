import { isNil } from '@activepieces/core-utils'
import { FastifyBaseLogger } from 'fastify'
import { appConnectionService } from '../../app-connection/app-connection-service/app-connection-service'
import { repoFactory } from '../../core/db/repo-factory'
import { flowExecutionCache } from '../../flows/flow/flow-execution-cache'
import { flowSideEffects } from '../../flows/flow/flow-service-side-effects'
import { batchDeleteByFlowId } from '../../flows/flow/flow.jobs'
import { flowRepo } from '../../flows/flow/flow.repo'
import { SystemJobData, SystemJobName } from '../../helper/system-jobs/common'
import { systemJobsSchedule } from '../../helper/system-jobs/system-job'
import { projectRepo } from '../../project/project-service'
import { alertEntity } from '../alerts/alerts.entities'
import { platformProjectsUsersJobIds } from './platform-projects-users.service'

const alertRepo = repoFactory(alertEntity)

export const platformProjectsUsersJobs = (log: FastifyBaseLogger) => ({
    async hardDeleteProjectHandler(data: SystemJobData<SystemJobName.HARD_DELETE_PROJECT>): Promise<void> {
        const { projectId } = data
        const project = await projectRepo().findOne({ where: { id: projectId }, withDeleted: true })
        if (isNil(project)) {
            log.info({ project: { id: projectId } }, '[hardDeleteProjectHandler] project already deleted, skipping')
            return
        }

        const job = await systemJobsSchedule(log).getJob(platformProjectsUsersJobIds.hardDelete({ projectId }))
        const flows = await flowRepo().find({ where: { projectId } })
        const preDeletedFlowIds = new Set(data.preDeletedFlowIds)
        for (const flow of flows) {
            if (preDeletedFlowIds.has(flow.id)) {
                continue
            }
            await flowSideEffects(log).preDelete({ flowToDelete: flow })
            preDeletedFlowIds.add(flow.id)
            await job?.updateData({ ...data, preDeletedFlowIds: [...preDeletedFlowIds] })
        }

        for (const flow of flows) {
            await batchDeleteByFlowId(flow.id)
            await flowRepo().delete({ id: flow.id })
            await flowExecutionCache(log).invalidate(flow.id)
        }

        await appConnectionService(log).deleteAllProjectConnections(projectId)
        await alertRepo().delete({ projectId })
        // The remaining dependants (folders, tables, members, plan, ...) go away through ON DELETE CASCADE.
        await projectRepo().createQueryBuilder().delete().where('id = :projectId', { projectId }).execute()
        log.info({ project: { id: projectId } }, '[hardDeleteProjectHandler] project deleted')
    },
})
