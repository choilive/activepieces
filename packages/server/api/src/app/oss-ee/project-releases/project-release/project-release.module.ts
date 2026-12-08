import { Permission, SeekPage } from '@activepieces/core-utils'
import {
    CreateProjectReleaseRequestBody,
    DiffReleaseRequest,
    ListProjectReleasesRequest,
    PrincipalType,
    ProjectRelease,
    ProjectSyncPlan,
    SERVICE_KEY_SECURITY_OPENAPI,
} from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { ProjectResourceType } from '../../../core/security/authorization/common'
import { securityAccess } from '../../../core/security/authorization/fastify-security'
import { ossEeAuthorization } from '../../authorization/oss-ee-authorization'
import { projectReleaseEntity } from '../project-releases.entities'
import { projectReleaseService } from './project-release.service'

const projectReleaseModule: FastifyPluginAsyncZod = async (app) => {
    await app.register(projectReleaseController, { prefix: '/v1/project-releases' })
}

const projectReleaseController: FastifyPluginAsyncZod = async (fastify) => {
    fastify.addHook('preHandler', ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.environmentsEnabled))

    fastify.get('/', ListRequest, async (request) => {
        return projectReleaseService(request.log).list({ projectId: request.projectId, request: request.query })
    })

    fastify.get('/:id', GetRequest, async (request) => {
        return projectReleaseService(request.log).getOneOrThrow({ id: request.params.id, projectId: request.projectId })
    })

    fastify.post('/diff', DiffRequest, async (request) => {
        return projectReleaseService(request.log).diff({ request: request.body, platformId: request.principal.platform.id, principal: request.principal })
    })

    fastify.post('/', CreateRequest, async (request) => {
        return projectReleaseService(request.log).create({
            request: request.body,
            platformId: request.principal.platform.id,
            userId: request.principal.id,
            principalType: request.principal.type,
            principal: request.principal,
        })
    })

    fastify.delete('/:id', DeleteRequest, async (request, reply) => {
        await projectReleaseService(request.log).delete({ id: request.params.id, projectId: request.projectId })
        return reply.status(StatusCodes.NO_CONTENT).send()
    })
}

const ListRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], Permission.READ_PROJECT_RELEASE, {
            type: ProjectResourceType.QUERY,
        }),
    },
    schema: {
        tags: ['project-releases'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'List project releases',
        querystring: ListProjectReleasesRequest,
        response: {
            [StatusCodes.OK]: SeekPage(ProjectRelease),
        },
    },
}

const GetRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], Permission.READ_PROJECT_RELEASE, {
            type: ProjectResourceType.TABLE,
            tableName: projectReleaseEntity,
        }),
    },
    schema: {
        tags: ['project-releases'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Get a project release',
        params: z.object({ id: z.string() }),
        response: {
            [StatusCodes.OK]: ProjectRelease,
        },
    },
}

const DiffRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], Permission.WRITE_PROJECT_RELEASE, {
            type: ProjectResourceType.BODY,
        }),
    },
    schema: {
        tags: ['project-releases'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Compute the changes a release would apply',
        body: DiffReleaseRequest,
        response: {
            [StatusCodes.OK]: ProjectSyncPlan,
        },
    },
}

const CreateRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], Permission.WRITE_PROJECT_RELEASE, {
            type: ProjectResourceType.BODY,
        }),
    },
    schema: {
        tags: ['project-releases'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Create a project release',
        body: CreateProjectReleaseRequestBody,
        response: {
            [StatusCodes.OK]: ProjectRelease,
        },
    },
}

const DeleteRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], Permission.WRITE_PROJECT_RELEASE, {
            type: ProjectResourceType.TABLE,
            tableName: projectReleaseEntity,
        }),
    },
    schema: {
        tags: ['project-releases'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Delete a project release',
        params: z.object({ id: z.string() }),
    },
}

export { projectReleaseModule }
