import { ProjectRole, SeekPage } from '@activepieces/core-utils'
import {
    ApplicationEventName,
    CreateProjectRoleRequestBody,
    ListProjectMembersForProjectRoleRequestQuery,
    PrincipalType,
    ProjectMemberWithUser,
    SERVICE_KEY_SECURITY_OPENAPI,
    UpdateProjectRoleRequestBody,
} from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { applicationEvents } from '../../helper/application-events'
import { ossEeAuthorization } from '../authorization/oss-ee-authorization'
import { projectMemberService } from '../project-members/project-members.service'
import { projectRoleService } from './project-roles-rbac.service'

const customRolesEnabled = ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.customRolesEnabled)

const projectRoleModule: FastifyPluginAsyncZod = async (app) => {
    await app.register(projectRoleController, { prefix: '/v1/project-roles' })
}

const projectRoleController: FastifyPluginAsyncZod = async (app) => {
    app.get('/', ListRequest, async (request) => {
        return projectRoleService(request.log).list({ platformId: request.principal.platform.id })
    })

    app.get('/:id', GetRequest, async (request) => {
        return projectRoleService(request.log).getVisibleOrThrow({ id: request.params.id, platformId: request.principal.platform.id })
    })

    app.get('/:id/project-members', ListMembersRequest, async (request) => {
        const platformId = request.principal.platform.id
        const role = await projectRoleService(request.log).getVisibleOrThrow({ id: request.params.id, platformId })
        return projectMemberService(request.log).list({
            platformId,
            projectId: undefined,
            projectRoleId: role.id,
            cursorRequest: request.query.cursor ?? null,
            limit: request.query.limit ?? 10,
        })
    })

    app.post('/', CreateRequest, async (request, reply) => {
        const projectRole = await projectRoleService(request.log).create({
            platformId: request.principal.platform.id,
            name: request.body.name,
            permissions: request.body.permissions,
        })
        applicationEvents(request.log).sendUserEvent(request, {
            action: ApplicationEventName.PROJECT_ROLE_CREATED,
            data: { projectRole },
        })
        return reply.status(StatusCodes.CREATED).send(projectRole)
    })

    app.post('/:id', UpdateRequest, async (request) => {
        const projectRole = await projectRoleService(request.log).update({
            id: request.params.id,
            platformId: request.principal.platform.id,
            name: request.body.name,
            permissions: request.body.permissions,
        })
        applicationEvents(request.log).sendUserEvent(request, {
            action: ApplicationEventName.PROJECT_ROLE_UPDATED,
            data: { projectRole },
        })
        return projectRole
    })

    app.delete('/:name', DeleteRequest, async (request, reply) => {
        const projectRole = await projectRoleService(request.log).deleteByName({
            name: request.params.name,
            platformId: request.principal.platform.id,
        })
        applicationEvents(request.log).sendUserEvent(request, {
            action: ApplicationEventName.PROJECT_ROLE_DELETED,
            data: { projectRole },
        })
        return reply.status(StatusCodes.OK).send()
    })
}

const ListRequest = {
    config: {
        security: securityAccess.publicPlatform([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        response: {
            [StatusCodes.OK]: SeekPage(ProjectRole),
        },
    },
}

const GetRequest = {
    config: {
        security: securityAccess.publicPlatform([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        params: z.object({ id: z.string() }),
        response: {
            [StatusCodes.OK]: ProjectRole,
        },
    },
}

const ListMembersRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        tags: ['project-members'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        params: z.object({ id: z.string() }),
        querystring: ListProjectMembersForProjectRoleRequestQuery,
        response: {
            [StatusCodes.OK]: SeekPage(ProjectMemberWithUser),
        },
    },
}

const CreateRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    preHandler: [customRolesEnabled],
    schema: {
        body: CreateProjectRoleRequestBody,
        response: {
            [StatusCodes.CREATED]: ProjectRole,
        },
    },
}

const UpdateRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    preHandler: [customRolesEnabled],
    schema: {
        params: z.object({ id: z.string() }),
        body: UpdateProjectRoleRequestBody,
        response: {
            [StatusCodes.OK]: ProjectRole,
        },
    },
}

const DeleteRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    preHandler: [customRolesEnabled],
    schema: {
        params: z.object({ name: z.string() }),
    },
}

export { projectRoleModule }
