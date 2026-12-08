import { ConnectSecretManagerRequestSchema, PrincipalType, SecretManagerConnectionWithStatusSchema } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { secretManagerCache } from './secret-manager-cache'
import { secretManagersService } from './secret-managers.service'

export const secretManagersController: FastifyPluginAsyncZod = async (app) => {
    app.get('/', ListRequest, async (request) => {
        const data = await secretManagersService(request.log).list({
            platformId: request.principal.platform.id,
            projectId: request.query.projectId,
        })
        return { data, next: null, previous: null }
    })

    app.post('/', CreateRequest, async (request, reply) => {
        const created = await secretManagersService(request.log).create({
            platformId: request.principal.platform.id,
            request: request.body,
        })
        return reply.status(StatusCodes.CREATED).send(created)
    })

    app.post('/:id', UpdateRequest, async (request) => {
        return secretManagersService(request.log).update({
            id: request.params.id,
            platformId: request.principal.platform.id,
            request: request.body,
        })
    })

    app.delete('/cache', ClearCacheRequest, async (request, reply) => {
        await secretManagerCache.invalidateConnectionEntries({
            platformId: request.principal.platform.id,
            connectionId: request.query.connectionId,
        })
        return reply.status(StatusCodes.NO_CONTENT).send()
    })

    app.delete('/:id', DeleteRequest, async (request, reply) => {
        await secretManagersService(request.log).delete({
            id: request.params.id,
            platformId: request.principal.platform.id,
        })
        return reply.status(StatusCodes.NO_CONTENT).send()
    })
}

const ListRequest = {
    config: {
        security: securityAccess.publicPlatform([PrincipalType.USER]),
    },
    schema: {
        querystring: z.object({
            projectId: z.string().optional(),
        }),
    },
}

const CreateRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER]),
    },
    schema: {
        body: ConnectSecretManagerRequestSchema,
        response: {
            [StatusCodes.CREATED]: SecretManagerConnectionWithStatusSchema,
        },
    },
}

const UpdateRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER]),
    },
    schema: {
        params: z.object({ id: z.string() }),
        body: ConnectSecretManagerRequestSchema,
        response: {
            [StatusCodes.OK]: SecretManagerConnectionWithStatusSchema,
        },
    },
}

const DeleteRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER]),
    },
    schema: {
        params: z.object({ id: z.string() }),
    },
}

const ClearCacheRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        querystring: z.object({
            connectionId: z.string().optional(),
        }),
    },
}
