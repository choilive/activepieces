import { ActivepiecesError, ErrorCode, Permission } from '@activepieces/core-utils'
import { Agent, AgentVisibility, PlatformRole, User } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { userService } from '../../user/user-service'
import { projectMemberService } from '../project-members/project-members.service'

async function resolve({ userId, projectId, log }: { userId: string, projectId: string, log: FastifyBaseLogger }): Promise<AgentAccess> {
    const user = await userService(log).getOneOrFail({ id: userId })
    return resolveForUser({ user, projectId, log })
}

async function resolveForUser({ user, projectId, log }: { user: User, projectId: string, log: FastifyBaseLogger }): Promise<AgentAccess> {
    const role = await projectMemberService(log).getRole({ userId: user.id, projectId })
    const permissions = role?.permissions ?? []
    const privileged = user.platformRole === PlatformRole.ADMIN || user.platformRole === PlatformRole.OPERATOR
    return {
        userId: user.id,
        permissions,
        isProjectAdmin: privileged || permissions.includes(Permission.WRITE_PROJECT_MEMBER),
    }
}

function canSee({ agent, access }: { agent: Pick<Agent, 'visibility' | 'ownerId' | 'sharedWithUserIds'>, access: AgentAccess }): boolean {
    if (!access.permissions.includes(Permission.READ_AGENT)) {
        return false
    }
    if (agent.visibility === AgentVisibility.PROJECT) {
        return true
    }
    return agent.ownerId === access.userId || agent.sharedWithUserIds.includes(access.userId) || access.isProjectAdmin
}

function isOwnerOrAdmin({ agent, access }: { agent: Pick<Agent, 'ownerId'>, access: AgentAccess }): boolean {
    return agent.ownerId === access.userId || access.isProjectAdmin
}

function agentNotFound({ id }: { id: string }): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.ENTITY_NOT_FOUND,
        params: { entityType: 'agent', entityId: id },
    })
}

function permissionDenied({ access, projectId }: { access: AgentAccess, projectId: string }): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.PERMISSION_DENIED,
        params: { userId: access.userId, projectId, projectRole: null, permission: Permission.WRITE_AGENT },
    })
}

export const agentAccess = { resolve, resolveForUser, canSee, isOwnerOrAdmin, agentNotFound, permissionDenied }

export type AgentAccess = {
    userId: string
    permissions: string[]
    isProjectAdmin: boolean
}
