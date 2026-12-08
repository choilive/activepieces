import { createHash, randomBytes } from 'node:crypto'
import { ActivepiecesError, ErrorCode, isNil, tryCatch } from '@activepieces/core-utils'
import { ApplicationEventName, AuthenticationResponse, PlatformRole, PrincipalType, Project, ProjectType, User, UserIdentity, UserIdentityProvider, UserStatus } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { accessTokenManager } from '../../authentication/lib/access-token-manager'
import { userIdentityService } from '../../authentication/user-identity/user-identity-service'
import { distributedLock } from '../../database/redis-connections'
import { applicationEvents } from '../../helper/application-events'
import { platformService } from '../../platform/platform.service'
import { projectService } from '../../project/project-service'
import { userService } from '../../user/user-service'
import { concurrencyPoolService } from '../concurrency-pools/concurrency-pools.service'
import { pieceSetService } from '../pieces/piece-set.service'
import { projectMemberService } from '../project-members/project-members.service'
import { ExternalPrincipal, externalTokenExtractor } from './external-token-extractor'

const LOCK_TIMEOUT_SECONDS = 30

export const managedAuthnService = (log: FastifyBaseLogger) => ({
    async externalToken({ externalAccessToken }: { externalAccessToken: string }): Promise<AuthenticationResponse> {
        const principal = await externalTokenExtractor.extract({ externalAccessToken, log })
        const project = await distributedLock(log).runExclusive({
            key: `managed-authn:project:${principal.platformId}:${principal.externalProjectId}`,
            timeoutInSeconds: LOCK_TIMEOUT_SECONDS,
            fn: () => getOrCreateProject({ principal, log }),
        })
        await applyConcurrencyPool({ principal, projectId: project.id, log })
        await applyPieceSet({ principal, projectId: project.id, log })
        const { user, identity } = await distributedLock(log).runExclusive({
            key: `managed-authn:user:${principal.platformId}:${principal.externalUserId}`,
            timeoutInSeconds: LOCK_TIMEOUT_SECONDS,
            fn: () => getOrCreateUser({ principal, projectId: project.id, log }),
        })
        await upsertMembership({ principal, projectId: project.id, userId: user.id, log })
        if (user.status === UserStatus.INACTIVE) {
            throw new ActivepiecesError({
                code: ErrorCode.USER_IS_INACTIVE,
                params: { email: identity.email },
            })
        }
        const token = await accessTokenManager(log).generateToken({
            id: user.id,
            type: PrincipalType.USER,
            platform: { id: principal.platformId },
            tokenVersion: identity.tokenVersion,
        })
        return {
            ...user,
            firstName: identity.firstName,
            lastName: identity.lastName,
            email: identity.email,
            trackEvents: identity.trackEvents,
            newsLetter: identity.newsLetter,
            verified: identity.verified,
            token,
            projectId: project.id,
        }
    },
})

async function getOrCreateProject({ principal, log }: { principal: ExternalPrincipal, log: FastifyBaseLogger }): Promise<Project> {
    const existing = await projectService(log).getByPlatformIdAndExternalId({
        platformId: principal.platformId,
        externalId: principal.externalProjectId,
    })
    if (!isNil(existing)) {
        if (!isNil(principal.projectDisplayName) && principal.projectDisplayName !== existing.displayName) {
            return projectService(log).update(existing.id, { type: ProjectType.TEAM, displayName: principal.projectDisplayName })
        }
        return existing
    }
    const platform = await platformService(log).getOneOrThrow(principal.platformId)
    return projectService(log).create({
        type: ProjectType.TEAM,
        ownerId: platform.ownerId,
        platformId: principal.platformId,
        externalId: principal.externalProjectId,
        displayName: principal.projectDisplayName ?? principal.externalProjectId,
    })
}

async function applyConcurrencyPool({ principal, projectId, log }: { principal: ExternalPrincipal, projectId: string, log: FastifyBaseLogger }): Promise<void> {
    if (isNil(principal.concurrencyPoolKey) || isNil(principal.concurrencyPoolLimit)) {
        return
    }
    const service = concurrencyPoolService(log)
    const { poolId } = await service.upsertPool({
        platformId: principal.platformId,
        key: principal.concurrencyPoolKey,
        maxConcurrentJobs: principal.concurrencyPoolLimit,
    })
    await service.assignProject({ projectId, poolId })
}

async function applyPieceSet({ principal, projectId, log }: { principal: ExternalPrincipal, projectId: string, log: FastifyBaseLogger }): Promise<void> {
    const service = pieceSetService(log)
    const matched = isNil(principal.pieceSetKey)
        ? null
        : await service.findByKey({ platformId: principal.platformId, key: principal.pieceSetKey })
    if (!isNil(principal.pieceSetKey) && isNil(matched)) {
        log.warn({ platform: { id: principal.platformId }, pieceSetKey: principal.pieceSetKey }, 'Piece set not found for external token, using the default set')
    }
    const pieceSet = matched ?? await service.getOrCreateDefault({ platformId: principal.platformId })
    await service.assignProject({ projectId, platformId: principal.platformId, pieceSetId: pieceSet.id })
}

async function getOrCreateUser({ principal, projectId, log }: { principal: ExternalPrincipal, projectId: string, log: FastifyBaseLogger }): Promise<{ user: User, identity: UserIdentity }> {
    const existing = await userService(log).getByPlatformAndExternalId({
        platformId: principal.platformId,
        externalId: principal.externalUserId,
    })
    if (!isNil(existing)) {
        const identity = await userIdentityService(log).getOneOrFail({ id: existing.identityId })
        return { user: existing, identity }
    }
    const email = hashedIdentityEmail({ platformId: principal.platformId, externalUserId: principal.externalUserId })
    const identity = await getOrCreateIdentity({ email, principal, log })
    const user = await userService(log).create({
        identityId: identity.id,
        platformId: principal.platformId,
        externalId: principal.externalUserId,
        platformRole: PlatformRole.MEMBER,
    })
    applicationEvents(log).sendUserEvent({ platformId: principal.platformId, userId: user.id, projectId }, {
        action: ApplicationEventName.USER_SIGNED_UP,
        data: {
            source: 'managed',
            user: {
                id: user.id,
                email: identity.email,
                firstName: identity.firstName,
                lastName: identity.lastName,
            },
        },
    })
    return { user, identity }
}

async function getOrCreateIdentity({ email, principal, log }: { email: string, principal: ExternalPrincipal, log: FastifyBaseLogger }): Promise<UserIdentity> {
    const existing = await userIdentityService(log).getIdentityByEmail(email)
    if (!isNil(existing)) {
        return existing
    }
    return userIdentityService(log).create({
        email,
        password: randomBytes(32).toString('hex'),
        firstName: principal.externalFirstName,
        lastName: principal.externalLastName,
        trackEvents: true,
        newsLetter: false,
        provider: UserIdentityProvider.JWT,
        verified: true,
    })
}

async function upsertMembership({ principal, projectId, userId, log }: { principal: ExternalPrincipal, projectId: string, userId: string, log: FastifyBaseLogger }): Promise<void> {
    const { error } = await tryCatch(() => projectMemberService(log).upsert({
        projectId,
        userId,
        projectRoleName: principal.projectRole,
    }))
    if (isNil(error)) {
        return
    }
    if (error instanceof ActivepiecesError && error.error.code === ErrorCode.ENTITY_NOT_FOUND && error.error.params.entityType === 'project_role') {
        throw new ActivepiecesError({
            code: ErrorCode.VALIDATION,
            params: { message: `unknown project role: ${principal.projectRole}` },
        })
    }
    throw error
}

function hashedIdentityEmail({ platformId, externalUserId }: { platformId: string, externalUserId: string }): string {
    return createHash('sha256').update(`managed_${platformId}_${externalUserId}`).digest('hex')
}
