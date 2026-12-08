import { ActivepiecesError, ErrorCode, isNil, PlatformUsageMetric } from '@activepieces/core-utils'
import { FastifyBaseLogger } from 'fastify'
import { AssertUsersWithinLimitParams } from '../../user/user-hooks'
import { userService } from '../../user/user-service'
import { userInvitationsService } from '../../user-invitations/user-invitation.service'
import { ossEePlanService } from './platform-plan.service'

async function assertUsersWithinLimit({ log, platformId, entityManager, additionalSeatsNeeded }: AssertUsersWithinLimitParams & { log: FastifyBaseLogger }): Promise<void> {
    const { usersLimit } = await ossEePlanService.getOrCreateForPlatform({ platformId })
    if (isNil(usersLimit)) {
        return
    }
    const needed = additionalSeatsNeeded ?? 1
    if (needed <= 0) {
        return
    }
    await userService(log).lockActiveByPlatformId({ platformId, entityManager })
    await userInvitationsService(log).lockPendingInvites({ platformId, entityManager })
    const active = await userService(log).countActiveByPlatformId({ platformId, entityManager })
    const reserved = await userInvitationsService(log).countReservedSeats({ platformId, entityManager })
    if (active + reserved + needed > usersLimit) {
        throw new ActivepiecesError({
            code: ErrorCode.QUOTA_EXCEEDED,
            params: {
                metric: PlatformUsageMetric.USERS,
                usage: active + reserved,
                limit: usersLimit,
                message: 'The platform reached its users limit',
            },
        })
    }
}

export const platformSeats = { assertUsersWithinLimit }
