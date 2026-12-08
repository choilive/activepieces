import { ApEdition } from '@activepieces/shared'
import { repoFactory } from '../../core/db/repo-factory'
import { activeFlowsLimitHooks } from '../../flows/flow/active-flows-limit-hooks'
import { system } from '../../helper/system/system'
import { SystemJobName } from '../../helper/system-jobs/common'
import { systemJobHandlers } from '../../helper/system-jobs/job-handlers'
import { platformPlanHooks } from '../../platform/platform-plan-hooks'
import { platformProjectHooks } from '../../project/platform-project-hooks'
import { projectHooks } from '../../project/project-hooks'
import { ossEeAlertsService } from '../alerts/alerts.service'
import { OssEeFeature } from '../oss-ee-feature'
import { pieceSetService } from '../pieces/piece-set.service'
import { platformPlanEntity } from '../platform/platform-plan.entity'
import { ossEePlanService } from '../platform/platform-plan.service'
import { platformProjectsUsersJobs } from './platform-projects-users.jobs'
import { activeFlowsLimits } from './platform-projects-users.limits'
import { platformProjectsUsersModule } from './platform-projects-users.module'
import { platformProjectsUsersService } from './platform-projects-users.service'
import { projectPlanService } from './project-plan.service'

const platformPlanRepo = repoFactory(platformPlanEntity)

export const platformProjectsUsersFeature: OssEeFeature = {
    name: 'platform-projects-users',
    register: async ({ app }) => {
        await app.register(platformProjectsUsersModule)
        projectHooks.set((log) => ({
            postCreate: async (project, context) => {
                await projectPlanService.getOrCreate({ projectId: project.id })
                await pieceSetService(log).assignDefaultOnProjectCreated({ project })
                await ossEeAlertsService(log).subscribeOnProjectCreate({ project, alertReceiverEmail: context?.alertReceiverEmail })
            },
        }))
        platformProjectHooks.set((log) => ({
            deletePersonalProjectForUser: (params) => platformProjectsUsersService(log).deletePersonalProjectForUser(params),
            markForDeletion: (params) => platformProjectsUsersService(log).markForDeletion(params),
        }))
        platformPlanHooks.set((log) => ({
            getOrCreateForPlatform: (platformId) => ossEePlanService.getOrCreateForPlatform({ platformId }),
            update: async ({ platformId, ...plan }) => {
                await ossEePlanService.getOrCreateForPlatform({ platformId })
                await platformPlanRepo().update({ platformId }, plan)
            },
            // Community has no usage panel (no billing); licensed editions get the counts.
            getUsage: async (platformId) => system.getEdition() === ApEdition.COMMUNITY ? undefined : activeFlowsLimits.getUsage({ platformId, log }),
            isCloudNonEnterprisePlan: async () => false,
            deleteStripeCustomer: async () => undefined,
        }))
        activeFlowsLimitHooks.set((log) => ({
            assertNotExceeded: ({ platformId, projectId }) => activeFlowsLimits.assertNotExceeded({ platformId, projectId, log }),
        }))
        systemJobHandlers.registerJobHandler(SystemJobName.HARD_DELETE_PROJECT, (data) => platformProjectsUsersJobs(app.log).hardDeleteProjectHandler(data))
    },
}
