import {
    CreateScimGroupRequest,
    PrincipalType,
    ReplaceScimGroupRequest,
    ScimListQueryParams,
    ScimPatchRequest,
    ScimResourceId,
} from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { scimGroupService } from './scim-group.service'

export const scimGroupController: FastifyPluginAsyncZod = async (app) => {
    app.get('/', { ...ListRequest }, async (request) => {
        return scimGroupService(request.log).list({ platformId: request.principal.platform.id, query: request.query })
    })

    app.get('/:id', { ...IdRequest }, async (request) => {
        return scimGroupService(request.log).get({ platformId: request.principal.platform.id, id: request.params.id })
    })

    app.post('/', { ...CreateRequest }, async (request, reply) => {
        const group = await scimGroupService(request.log).create({ platformId: request.principal.platform.id, request: request.body })
        return reply.status(StatusCodes.CREATED).send(group)
    })

    app.put('/:id', { ...ReplaceRequest }, async (request) => {
        return scimGroupService(request.log).replace({ platformId: request.principal.platform.id, id: request.params.id, request: request.body })
    })

    app.patch('/:id', { ...PatchRequest }, async (request) => {
        return scimGroupService(request.log).patch({ platformId: request.principal.platform.id, id: request.params.id, operations: request.body.Operations })
    })

    app.delete('/:id', { ...IdRequest }, async (request, reply) => {
        await scimGroupService(request.log).delete({ platformId: request.principal.platform.id, id: request.params.id })
        return reply.status(StatusCodes.NO_CONTENT).send()
    })
}

const config = {
    security: securityAccess.platformAdminOnly([PrincipalType.SERVICE]),
}

const ListRequest = {
    config,
    schema: { hide: true, querystring: ScimListQueryParams },
}

const IdRequest = {
    config,
    schema: { hide: true, params: ScimResourceId },
}

const CreateRequest = {
    config,
    schema: { hide: true, body: CreateScimGroupRequest },
}

const ReplaceRequest = {
    config,
    schema: { hide: true, params: ScimResourceId, body: ReplaceScimGroupRequest },
}

const PatchRequest = {
    config,
    schema: { hide: true, params: ScimResourceId, body: ScimPatchRequest },
}
