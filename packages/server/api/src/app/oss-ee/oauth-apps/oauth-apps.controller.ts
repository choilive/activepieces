import { SeekPage } from '@activepieces/core-utils'
import { ListOAuth2AppRequest, OAuthApp, PrincipalType, UpsertOAuth2AppRequest } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { oauthAppsService } from './oauth-apps.service'

export const oauthAppsController: FastifyPluginAsyncZod = async (fastify) => {
    fastify.get('/', ListRequest, async (request) => {
        return oauthAppsService.list({
            platformId: request.principal.platform.id,
            limit: request.query.limit,
            cursor: request.query.cursor,
        })
    })

    fastify.post('/', UpsertRequest, async (request) => {
        return oauthAppsService.upsert({
            platformId: request.principal.platform.id,
            request: request.body,
        })
    })

    fastify.delete('/:id', DeleteRequest, async (request, reply) => {
        await oauthAppsService.delete({
            id: request.params.id,
            platformId: request.principal.platform.id,
        })
        return reply.status(StatusCodes.OK).send()
    })
}

const ListRequest = {
    config: {
        security: securityAccess.publicPlatform([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        querystring: ListOAuth2AppRequest,
        response: {
            [StatusCodes.OK]: SeekPage(OAuthApp),
        },
    },
}

const UpsertRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        body: UpsertOAuth2AppRequest,
        response: {
            [StatusCodes.OK]: OAuthApp,
        },
    },
}

const DeleteRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        params: z.object({
            id: z.string(),
        }),
    },
}
