import { Nullable } from '@activepieces/core-utils'
import { AddAllowedEmbedOriginsRequestBody, AddAllowedEmbedOriginsResponse, EmbedSubdomain, GenerateEmbedSubdomainRequest, PrincipalType, SERVICE_KEY_SECURITY_OPENAPI } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { ossEeAuthorization } from '../authorization/oss-ee-authorization'
import { embedSubdomainService } from './embed-subdomain.service'

export const embedSubdomainModule: FastifyPluginAsyncZod = async (app) => {
    app.addHook('preHandler', ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.embeddingEnabled))
    await app.register(embedSubdomainController, { prefix: '/v1/embed-subdomain' })
}

const embedSubdomainController: FastifyPluginAsyncZod = async (app) => {
    app.get('/', GetRequest, async (request) => {
        return embedSubdomainService(request.log).getForPlatform({ platformId: request.principal.platform.id })
    })

    app.post('/', UpsertRequest, async (request) => {
        return embedSubdomainService(request.log).upsert({
            platformId: request.principal.platform.id,
            hostname: request.body.hostname,
        })
    })

    app.post('/allowed-embed-origins', AddAllowedEmbedOriginsRequest, async (request): Promise<AddAllowedEmbedOriginsResponse> => {
        const allowedEmbedOrigins = await embedSubdomainService(request.log).addAllowedEmbedOrigins({
            platformId: request.principal.platform.id,
            origins: request.body.allowedEmbedOrigins,
        })
        return { allowedEmbedOrigins }
    })
}

const GetRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        response: {
            [StatusCodes.OK]: Nullable(EmbedSubdomain),
        },
    },
}

const UpsertRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER]),
    },
    schema: {
        body: GenerateEmbedSubdomainRequest,
        response: {
            [StatusCodes.OK]: EmbedSubdomain,
        },
    },
}

const AddAllowedEmbedOriginsRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        tags: ['embedding'],
        description: 'Add origins to the list allowed to embed this platform in an iframe. Existing origins are preserved; duplicates are ignored.',
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        body: AddAllowedEmbedOriginsRequestBody,
        response: {
            [StatusCodes.OK]: AddAllowedEmbedOriginsResponse,
        },
    },
}
