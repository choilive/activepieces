import { ActivepiecesError, ErrorCode, isNil, PlatformId, PlatformUsageMetric, ProjectId } from '@activepieces/core-utils'
import { FlowStatus, PlatformUsage, ProjectType } from '@activepieces/shared'
import { databaseConnection } from '../../database/database-connection'
import { projectRepo } from '../../project/project-service'
import { userService } from '../../user/user-service'
import { userInvitationsService } from '../../user-invitations/user-invitation.service'
import { ossEePlanService } from '../platform/platform-plan.service'
import { platformProjectsUsersService } from './platform-projects-users.service'
import { projectPlanService } from './project-plan.service'

export const activeFlowsLimits = {
    async getUsage({ platformId, log }: { platformId: PlatformId, log: AssertParams['log'] }): Promise<PlatformUsage> {
        const [activeFlows, teamProjects, users, invitedSeats] = await Promise.all([
            countEnabledFlowsOnPlatform({ platformId }),
            projectRepo().countBy({ platformId, type: ProjectType.TEAM }),
            userService(log).countActiveByPlatformId({ platformId }),
            userInvitationsService(log).countReservedSeats({ platformId }),
        ])
        return {
            creditsUsed: 0,
            creditsRemaining: null,
            creditsNextResetAt: null,
            appSumoAiCreditsUsed: null,
            appSumoAiCreditsRemaining: null,
            activeFlows,
            teamProjects,
            users,
            activeUsers: users,
            invitedSeats,
        }
    },

    async assertNotExceeded({ platformId, projectId, log }: AssertParams): Promise<void> {
        const platformPlan = await ossEePlanService.getOrCreateForPlatform({ platformId })
        if (!isNil(platformPlan.activeFlowsLimit)) {
            const enabledOnPlatform = await countEnabledFlowsOnPlatform({ platformId })
            if (enabledOnPlatform >= platformPlan.activeFlowsLimit) {
                throw quotaExceeded()
            }
        }
        const projectPlan = await projectPlanService.getOrCreate({ projectId })
        if (!isNil(projectPlan.activeFlowsLimit)) {
            const enabledOnProject = await platformProjectsUsersService(log).countEnabledFlows({ projectId })
            if (enabledOnProject >= projectPlan.activeFlowsLimit) {
                throw quotaExceeded()
            }
        }
    },
}

async function countEnabledFlowsOnPlatform({ platformId }: { platformId: PlatformId }): Promise<number> {
    const rows: { count: string }[] = await databaseConnection().query(
        'SELECT COUNT(*) AS count FROM flow f JOIN project p ON p.id = f."projectId" WHERE p."platformId" = $1 AND f.status = $2',
        [platformId, FlowStatus.ENABLED],
    )
    return Number(rows[0].count)
}

function quotaExceeded(): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.QUOTA_EXCEEDED,
        params: { metric: PlatformUsageMetric.ACTIVE_FLOWS },
    })
}

type AssertParams = {
    platformId: PlatformId
    projectId: ProjectId
    log: Parameters<typeof platformProjectsUsersService>[0]
}
