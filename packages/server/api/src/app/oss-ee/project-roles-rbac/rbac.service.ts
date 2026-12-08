import { ActivepiecesError, ErrorCode, isNil, Permission, ProjectRole } from '@activepieces/core-utils'
import { ApEdition, FlowOperationType, Principal, PrincipalType, Project } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { system } from '../../helper/system/system'
import { projectService } from '../../project/project-service'
import { projectMemberService } from '../project-members/project-members.service'

const rbacService = (log: FastifyBaseLogger) => ({
    async assertPrincipalAccessToProject({ principal, permission, projectId }: AssertAccessParams): Promise<void> {
        switch (principal.type) {
            case PrincipalType.USER:
                await assertProjectExists({ projectId, log })
                await assertUserHasPermission({ userId: principal.id, projectId, permission, log })
                break
            case PrincipalType.ENGINE:
                if (principal.projectId !== projectId) {
                    throw authorizationError({ message: 'Engine is not allowed to access this project' })
                }
                break
            case PrincipalType.SERVICE: {
                const project = await getExistingProjectOrThrow({ projectId, log })
                if (project.platformId !== principal.platform.id) {
                    throw authorizationError({ message: 'Service is not allowed to access this project' })
                }
                break
            }
            default:
                break
        }
    },
})

async function getExistingProjectOrThrow({ projectId, log }: { projectId: string, log: FastifyBaseLogger }): Promise<Project> {
    const project = await projectService(log).getOne(projectId)
    if (isNil(project) || !isNil(project.deleted)) {
        throw new ActivepiecesError({
            code: ErrorCode.ENTITY_NOT_FOUND,
            params: { entityType: 'project', entityId: projectId },
        })
    }
    return project
}

async function assertProjectExists({ projectId, log }: { projectId: string, log: FastifyBaseLogger }): Promise<void> {
    await getExistingProjectOrThrow({ projectId, log })
}

async function getPrincipalRoleOrThrow({ userId, projectId, log }: { userId: string, projectId: string, log: FastifyBaseLogger }): Promise<ProjectRole> {
    const role = await projectMemberService(log).getRole({ userId, projectId })
    if (isNil(role)) {
        throw authorizationError({ message: 'No role found for the user' })
    }
    return role
}

async function assertRoleHasPermission({ principal, projectId, permission, log }: { principal: Principal, projectId: string, permission: Permission, log: FastifyBaseLogger }): Promise<void> {
    if (principal.type !== PrincipalType.USER) {
        return
    }
    await assertUserHasPermission({ userId: principal.id, projectId, permission, log })
}

async function assertUserHasPermissionToFlow({ principal, projectId, operationType, log }: { principal: Principal, projectId: string, operationType: FlowOperationType, log: FastifyBaseLogger }): Promise<void> {
    if (principal.type !== PrincipalType.USER) {
        return
    }
    await assertUserHasPermission({ userId: principal.id, projectId, permission: permissionForFlowOperation(operationType), log })
}

async function assertUserHasPermission({ userId, projectId, permission, log }: { userId: string, projectId: string, permission: Permission | undefined, log: FastifyBaseLogger }): Promise<void> {
    const role = await getPrincipalRoleOrThrow({ userId, projectId, log })
    if (!isNil(permission) && !role.permissions.includes(permission)) {
        throw new ActivepiecesError({
            code: ErrorCode.PERMISSION_DENIED,
            params: { userId, projectId, projectRole: role, permission },
        })
    }
}

function permissionForFlowOperation(operationType: FlowOperationType): Permission {
    switch (operationType) {
        case FlowOperationType.CHANGE_STATUS:
        case FlowOperationType.LOCK_AND_PUBLISH:
            return Permission.UPDATE_FLOW_STATUS
        default:
            return Permission.WRITE_FLOW
    }
}

// Community's MCP surface has never enforced project roles.
function editionRequiresRbac(): boolean {
    return system.getEdition() !== ApEdition.COMMUNITY
}

function authorizationError({ message }: { message: string }): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.AUTHORIZATION,
        params: { message },
    })
}

export { assertRoleHasPermission, editionRequiresRbac, assertUserHasPermissionToFlow, getPrincipalRoleOrThrow, rbacService }

type AssertAccessParams = {
    principal: Principal
    permission: Permission | undefined
    projectId: string
}
