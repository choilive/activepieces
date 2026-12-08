import { ApId, SeekPage } from '@activepieces/core-utils'
import {
    AssignProjectsRequestBody,
    CreatePieceSetRequestBody,
    DuplicatePieceSetRequestBody,
    ListPieceSetsRequestQuery,
    PieceSet,
    PrincipalType,
    SERVICE_KEY_SECURITY_OPENAPI,
    UpdatePieceSetRequestBody,
} from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { ProjectResourceType } from '../../core/security/authorization/common'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { ossEeAuthorization } from '../authorization/oss-ee-authorization'
import { pieceSetService } from './piece-set.service'

export const pieceSetController: FastifyPluginAsyncZod = async (app) => {
    app.addHook('preHandler', ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.managePiecesEnabled))

    app.get('/', ListRequest, async (request): Promise<SeekPage<PieceSet>> => {
        return pieceSetService(request.log).list({
            platformId: request.principal.platform.id,
            cursor: request.query.cursor,
            limit: request.query.limit,
            name: request.query.name,
        })
    })

    app.post('/', CreateRequest, async (request, reply) => {
        const pieceSet = await pieceSetService(request.log).create({
            platformId: request.principal.platform.id,
            request: request.body,
        })
        return reply.status(StatusCodes.CREATED).send(pieceSet)
    })

    app.get('/projects/:projectId', GetForProjectRequest, async (request) => {
        return pieceSetService(request.log).getForProject({
            projectId: request.params.projectId,
            platformId: request.principal.platform.id,
        })
    })

    app.get('/:id', GetRequest, async (request) => {
        return pieceSetService(request.log).getOneOrThrow({
            id: request.params.id,
            platformId: request.principal.platform.id,
        })
    })

    app.post('/:id', UpdateRequest, async (request) => {
        return pieceSetService(request.log).update({
            id: request.params.id,
            platformId: request.principal.platform.id,
            request: request.body,
        })
    })

    app.delete('/:id', DeleteRequest, async (request, reply) => {
        await pieceSetService(request.log).delete({
            id: request.params.id,
            platformId: request.principal.platform.id,
        })
        return reply.status(StatusCodes.NO_CONTENT).send()
    })

    app.post('/:id/duplicate', DuplicateRequest, async (request, reply) => {
        const pieceSet = await pieceSetService(request.log).duplicate({
            id: request.params.id,
            platformId: request.principal.platform.id,
            name: request.body.name,
        })
        return reply.status(StatusCodes.CREATED).send(pieceSet)
    })

    app.post('/:id/projects', AssignProjectsRequest, async (request, reply) => {
        await pieceSetService(request.log).assignProjects({
            id: request.params.id,
            platformId: request.principal.platform.id,
            projectIds: request.body.projectIds,
        })
        return reply.status(StatusCodes.NO_CONTENT).send()
    })

    app.delete('/:id/projects/:projectId', RemoveProjectRequest, async (request, reply) => {
        await pieceSetService(request.log).removeProject({
            id: request.params.id,
            platformId: request.principal.platform.id,
            projectId: request.params.projectId,
        })
        return reply.status(StatusCodes.NO_CONTENT).send()
    })
}

const adminSecurity = {
    security: securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE]),
}

const ListRequest = {
    config: adminSecurity,
    schema: {
        tags: ['piece-sets'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        querystring: ListPieceSetsRequestQuery,
    },
}

const CreateRequest = {
    config: adminSecurity,
    schema: {
        tags: ['piece-sets'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        body: CreatePieceSetRequestBody,
        response: { [StatusCodes.CREATED]: PieceSet },
    },
}

const GetForProjectRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], undefined, { type: ProjectResourceType.PARAM }),
    },
    schema: {
        tags: ['piece-sets'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        params: z.object({ projectId: ApId }),
        response: { [StatusCodes.OK]: PieceSet },
    },
}

const GetRequest = {
    config: adminSecurity,
    schema: {
        tags: ['piece-sets'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        params: z.object({ id: ApId }),
        response: { [StatusCodes.OK]: PieceSet },
    },
}

const UpdateRequest = {
    config: adminSecurity,
    schema: {
        tags: ['piece-sets'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        params: z.object({ id: ApId }),
        body: UpdatePieceSetRequestBody,
        response: { [StatusCodes.OK]: PieceSet },
    },
}

const DeleteRequest = {
    config: adminSecurity,
    schema: {
        tags: ['piece-sets'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        params: z.object({ id: ApId }),
    },
}

const DuplicateRequest = {
    config: adminSecurity,
    schema: {
        tags: ['piece-sets'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        params: z.object({ id: ApId }),
        body: DuplicatePieceSetRequestBody,
        response: { [StatusCodes.CREATED]: PieceSet },
    },
}

const AssignProjectsRequest = {
    config: adminSecurity,
    schema: {
        tags: ['piece-sets'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        params: z.object({ id: ApId }),
        body: AssignProjectsRequestBody,
    },
}

const RemoveProjectRequest = {
    config: adminSecurity,
    schema: {
        tags: ['piece-sets'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        params: z.object({ id: ApId, projectId: ApId }),
    },
}
