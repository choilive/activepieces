import { ActivepiecesError, ErrorCode, isNil } from '@activepieces/core-utils'
import { ApEdition, PlatformRole, PlatformWithoutSensitiveData, PrincipalType, ProjectType } from '@activepieces/shared'
import { FastifyReply, FastifyRequest } from 'fastify'
import { getProjectIdFromRequest } from '../../core/security/v2/authz/authorization-middleware'
import { system } from '../../helper/system/system'
import { platformService } from '../../platform/platform.service'
import { projectService } from '../../project/project-service'
import { userService } from '../../user/user-service'

// Same call shape as the hooks used in route handlers: `await guard(request, reply)`; each throws on failure.
function platformMustHaveFeatureEnabled(isEnabled: (platform: PlatformWithoutSensitiveData) => boolean) {
    return async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
        const platformId = getPrincipalPlatformIdOrThrow(request)
        const platform = await platformService(request.log).getOneWithPlanAndUsageOrThrow(platformId)
        if (!isEnabled(platform)) {
            throw new ActivepiecesError({
                code: ErrorCode.FEATURE_DISABLED,
                params: {
                    message: 'This feature is not enabled for this platform',
                },
            })
        }
    }
}

// Upstream Community has no plans, so its tests create platforms with every flag off; only licensed editions gate.
function licensedPlatformMustHaveFeatureEnabled(isEnabled: (platform: PlatformWithoutSensitiveData) => boolean) {
    const guard = platformMustHaveFeatureEnabled(isEnabled)
    return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
        if (system.getEdition() === ApEdition.COMMUNITY) {
            return
        }
        await guard(request, reply)
    }
}

async function platformMustBeOwnedByCurrentUser(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
    await assertPrincipalIsPlatformAdmin(request)
}

async function platformToEditMustBeOwnedByCurrentUser(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
    const platformId = getPrincipalPlatformIdOrThrow(request)
    const { id } = request.params as { id?: string }
    if (!isNil(id) && id !== platformId) {
        throw new ActivepiecesError({
            code: ErrorCode.AUTHORIZATION,
            params: {
                message: 'You are not authorized to edit this platform',
            },
        })
    }
    await assertPrincipalIsPlatformAdmin(request)
}

async function projectMustBeTeamType(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
    const projectId = await getProjectIdFromRequest(request)
    if (isNil(projectId)) {
        throw new ActivepiecesError({
            code: ErrorCode.VALIDATION,
            params: {
                message: 'Project ID is required',
            },
        })
    }
    const project = await projectService(request.log).getOneOrThrow(projectId)
    if (project.type !== ProjectType.TEAM) {
        throw new ActivepiecesError({
            code: ErrorCode.VALIDATION,
            params: {
                message: 'Project must be a team project',
            },
        })
    }
}

async function assertPrincipalIsPlatformAdmin(request: FastifyRequest): Promise<void> {
    const { principal } = request
    if (principal.type === PrincipalType.SERVICE) {
        return
    }
    if (principal.type !== PrincipalType.USER) {
        throw notPlatformAdminError()
    }
    const user = await userService(request.log).getOneOrFail({ id: principal.id })
    if (user.platformRole !== PlatformRole.ADMIN || user.platformId !== principal.platform.id) {
        throw notPlatformAdminError()
    }
}

function getPrincipalPlatformIdOrThrow(request: FastifyRequest): string {
    const { principal } = request
    if (principal.type === PrincipalType.USER || principal.type === PrincipalType.SERVICE || principal.type === PrincipalType.ENGINE) {
        return principal.platform.id
    }
    throw new ActivepiecesError({
        code: ErrorCode.AUTHORIZATION,
        params: {
            message: 'principal is not associated with a platform',
        },
    })
}

function notPlatformAdminError(): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.AUTHORIZATION,
        params: {
            message: 'User is not an admin/owner of the platform.',
        },
    })
}

export const ossEeAuthorization = {
    platformMustHaveFeatureEnabled,
    licensedPlatformMustHaveFeatureEnabled,
    platformMustBeOwnedByCurrentUser,
    platformToEditMustBeOwnedByCurrentUser,
    projectMustBeTeamType,
}
