import { ApId, SeekPage } from '@activepieces/core-utils'
import { ApiKeyResponseWithoutValue, ApiKeyResponseWithValue, CreateApiKeyRequest, PrincipalType } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { ossEeAuthorization } from '../authorization/oss-ee-authorization'
import { apiKeysService } from './api-keys.service'

export const apiKeysController: FastifyPluginAsyncZod = async (app) => {
    app.addHook('preHandler', ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.apiKeysEnabled))

    app.post('/', CreateRequest, async (request, reply) => {
        const created = await apiKeysService.create({
            platformId: request.principal.platform.id,
            displayName: request.body.displayName,
        })
        return reply.status(StatusCodes.CREATED).send(created)
    })

    app.get('/', ListRequest, async (request): Promise<SeekPage<ApiKeyResponseWithoutValue>> => {
        return apiKeysService.list({ platformId: request.principal.platform.id })
    })

    app.delete('/:id', DeleteRequest, async (request, reply) => {
        await apiKeysService.deleteOrThrow({
            platformId: request.principal.platform.id,
            id: request.params.id,
        })
        return reply.status(StatusCodes.OK).send()
    })
}

const CreateRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER]),
    },
    schema: {
        hide: true,
        body: CreateApiKeyRequest,
        response: {
            [StatusCodes.CREATED]: ApiKeyResponseWithValue,
        },
    },
}

const ListRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER]),
    },
    schema: {
        hide: true,
        response: {
            [StatusCodes.OK]: SeekPage(ApiKeyResponseWithoutValue),
        },
    },
}

const DeleteRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER]),
    },
    schema: {
        hide: true,
        params: z.object({
            id: ApId,
        }),
    },
}
