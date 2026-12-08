import { isNil, Permission } from '@activepieces/core-utils'
import { McpReachResponse, McpToolResult, Project, ProjectType } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { projectMemberService } from '../oss-ee/project-members/project-members.service'
import { projectService } from '../project/project-service'
import { userService } from '../user/user-service'
import { deny } from './mcp-permissions'

export const mcpAccess = {
    listAccessibleProjects,
    resolveReach,
    hasMcpReach,
    hasMcpAccessToProject,
    noMcpReachResult,
}

async function listAccessibleProjects({ platformId, userId, log }: UserScope): Promise<Project[]> {
    const isPrivileged = await isUserPrivileged({ userId, log })
    return listProjectsForUser({ platformId, userId, isPrivileged, log })
}

async function resolveReach({ platformId, userId, log }: UserScope): Promise<McpReachResponse> {
    const isPrivileged = await isUserPrivileged({ userId, log })
    if (isPrivileged) {
        return { projectIds: null }
    }
    const projects = await listProjectsForUser({ platformId, userId, isPrivileged, log })
    return { projectIds: projects.map((project) => project.id) }
}

async function hasMcpReach({ platformId, userId, log }: UserScope): Promise<boolean> {
    const { projectIds } = await resolveReach({ platformId, userId, log })
    return isNil(projectIds) || projectIds.length > 0
}

async function hasMcpAccessToProject({ platformId, userId, projectId, log }: UserScope & { projectId: string }): Promise<boolean> {
    const project = await projectService(log).getOne(projectId)
    if (isNil(project) || project.platformId !== platformId || !isVisibleToUser({ project, userId })) {
        return false
    }
    const role = await projectMemberService(log).getRole({ userId, projectId })
    return role?.permissions?.includes(Permission.READ_MCP) ?? false
}

function noMcpReachResult(toolTitle: string): McpToolResult {
    return deny(`❌ Permission denied: your role does not have the "${Permission.READ_MCP}" permission in any project. Cannot execute "${toolTitle}".`)
}

async function isUserPrivileged({ userId, log }: Omit<UserScope, 'platformId'>): Promise<boolean> {
    const user = await userService(log).getOneOrFail({ id: userId })
    return userService(log).isUserPrivileged(user)
}

async function listProjectsForUser({ platformId, userId, isPrivileged, log }: UserScope & {
    isPrivileged: boolean
}): Promise<Project[]> {
    const allProjects = await projectService(log).getAllForUser({ platformId, userId, isPrivileged })
    const projects = allProjects.filter((project) => isVisibleToUser({ project, userId }))

    if (isPrivileged || projects.length === 0) {
        return projects
    }

    const roles = await Promise.all(projects.map((project) => projectMemberService(log).getRole({ userId, projectId: project.id })))
    return projects.filter((_project, index) => roles[index]?.permissions?.includes(Permission.READ_MCP) ?? false)
}

function isVisibleToUser({ project, userId }: { project: Project, userId: string }): boolean {
    return project.type !== ProjectType.PERSONAL || project.ownerId === userId
}

type UserScope = {
    platformId: string
    userId: string
    log: FastifyBaseLogger
}
