import { ApId } from '@activepieces/core-utils'
import { AddSigningKeyRequestBody, ApplicationEventName, PrincipalType, SigningKey } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { applicationEvents } from '../../helper/application-events'
import { ossEeAuthorization } from '../authorization/oss-ee-authorization'
import { signingKeyService } from './signing-key.service'

export const signingKeyModule: FastifyPluginAsyncZod = async (app) => {
    app.addHook('preHandler', ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.embeddingEnabled))
    await app.register(signingKeyController, { prefix: '/v1/signing-keys' })
}

const signingKeyController: FastifyPluginAsyncZod = async (app) => {
    app.post('/', CreateRequest, async (request, reply) => {
        const created = await signingKeyService(request.log).add({
            platformId: request.principal.platform.id,
            displayName: request.body.displayName,
        })
        applicationEvents(request.log).sendUserEvent(request, {
            action: ApplicationEventName.SIGNING_KEY_CREATED,
            data: {
                signingKey: {
                    id: created.id,
                    created: created.created,
                    updated: created.updated,
                    displayName: created.displayName,
                },
            },
        })
        return reply.status(StatusCodes.CREATED).send(created)
    })

    app.get('/', ListRequest, async (request) => {
        return signingKeyService(request.log).list({ platformId: request.principal.platform.id })
    })

    app.get('/:id', GetRequest, async (request) => {
        return signingKeyService(request.log).getOneOrThrow({ platformId: request.principal.platform.id, id: request.params.id })
    })

    app.delete('/:id', DeleteRequest, async (request, reply) => {
        await signingKeyService(request.log).delete({ platformId: request.principal.platform.id, id: request.params.id })
        return reply.status(StatusCodes.OK).send()
    })
}

const config = {
    security: securityAccess.platformAdminOnly([PrincipalType.USER]),
}

const IdParams = z.object({ id: ApId })

const CreateRequest = {
    config,
    schema: {
        tags: ['signing-keys'],
        body: AddSigningKeyRequestBody,
        response: {
            [StatusCodes.CREATED]: SigningKey.extend({ privateKey: z.string() }),
        },
    },
}

const ListRequest = {
    config,
    schema: {
        tags: ['signing-keys'],
    },
}

const GetRequest = {
    config,
    schema: {
        tags: ['signing-keys'],
        params: IdParams,
        response: {
            [StatusCodes.OK]: SigningKey,
        },
    },
}

const DeleteRequest = {
    config,
    schema: {
        tags: ['signing-keys'],
        params: IdParams,
    },
}
