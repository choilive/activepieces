import { ActivepiecesError, ErrorCode, Permission, ProjectRole, SeekPage } from '@activepieces/core-utils'
import { GetCurrentProjectMemberRoleQuery, ListProjectMembersRequestQuery, PrincipalType, ProjectMember, ProjectMemberWithUser, SERVICE_KEY_SECURITY_OPENAPI, UpdateProjectMemberRoleRequestBody } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { ProjectResourceType } from '../../core/security/authorization/common'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { projectService } from '../../project/project-service'
import { ProjectMemberEntity } from './project-members.entities'
import { projectMemberService } from './project-members.service'

const projectMemberModule: FastifyPluginAsyncZod = async (app) => {
    await app.register(projectMemberController, { prefix: '/v1/project-members' })
}

const projectMemberController: FastifyPluginAsyncZod = async (app) => {
    app.get('/', ListProjectMembersRequestParams, async (request) => {
        return projectMemberService(request.log).list({
            platformId: request.principal.platform.id,
            projectId: request.query.projectId,
            projectRoleId: request.query.projectRoleId,
            cursorRequest: request.query.cursor ?? null,
            limit: request.query.limit ?? 10,
            includeLastProjectFlag: request.principal.type === PrincipalType.USER,
        })
    })

    app.get('/role', GetCurrentRoleRequestParams, async (request) => {
        const project = await projectService(request.log).getOne(request.query.projectId)
        if (project?.platformId !== request.principal.platform.id) {
            return null
        }
        return projectMemberService(request.log).getRole({
            projectId: project.id,
            userId: request.principal.id,
        })
    })

    app.post('/:id', UpdateProjectMemberRequestParams, async (request) => {
        const member = await projectMemberService(request.log).getOneOrThrow({ id: request.params.id })
        return projectMemberService(request.log).update({
            id: member.id,
            projectId: member.projectId,
            platformId: request.principal.platform.id,
            projectRoleName: request.body.role,
        })
    })

    app.delete('/:id', DeleteProjectMemberRequestParams, async (request, reply) => {
        const member = await projectMemberService(request.log).getOneOrThrow({ id: request.params.id })
        if (request.principal.type === PrincipalType.USER) {
            const lastProject = await projectMemberService(request.log).findUsersWithoutOtherProject({
                platformId: request.principal.platform.id,
                members: [{ userId: member.userId, projectId: member.projectId }],
            })
            if (lastProject.size > 0) {
                throw new ActivepiecesError({ code: ErrorCode.LAST_PROJECT, params: {} })
            }
        }
        await projectMemberService(request.log).delete({ id: member.id, projectId: member.projectId })
        return reply.status(StatusCodes.NO_CONTENT).send()
    })
}

const memberResource = {
    type: ProjectResourceType.TABLE,
    tableName: ProjectMemberEntity,
} as const

const ListProjectMembersRequestParams = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], Permission.READ_PROJECT_MEMBER, {
            type: ProjectResourceType.QUERY,
        }),
    },
    schema: {
        tags: ['project-members'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        querystring: ListProjectMembersRequestQuery,
        response: {
            [StatusCodes.OK]: SeekPage(ProjectMemberWithUser),
        },
    },
}

const GetCurrentRoleRequestParams = {
    config: {
        security: securityAccess.publicPlatform([PrincipalType.USER]),
    },
    schema: {
        querystring: GetCurrentProjectMemberRoleQuery,
        response: {
            [StatusCodes.OK]: z.union([ProjectRole, z.null()]),
        },
    },
}

const UpdateProjectMemberRequestParams = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], Permission.WRITE_PROJECT_MEMBER, memberResource),
    },
    schema: {
        params: z.object({ id: z.string() }),
        body: UpdateProjectMemberRoleRequestBody,
        response: {
            [StatusCodes.OK]: ProjectMember,
        },
    },
}

const DeleteProjectMemberRequestParams = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], Permission.WRITE_PROJECT_MEMBER, memberResource),
    },
    schema: {
        tags: ['project-members'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        params: z.object({ id: z.string() }),
        response: {
            [StatusCodes.NO_CONTENT]: z.never(),
        },
    },
}

export { projectMemberModule }
