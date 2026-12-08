import { ScimError } from '@activepieces/shared'
import { FastifyError } from 'fastify'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { errorHandler } from '../../helper/error-handler'
import { ossEeAuthorization } from '../authorization/oss-ee-authorization'
import { scimDiscoveryController } from './scim-discovery.controller'
import { scimGroupController } from './scim-group.controller'
import { scimUserController } from './scim-user.controller'

const SCIM_CONTENT_TYPE = 'application/scim+json; charset=utf-8'

export const scimModule: FastifyPluginAsyncZod = async (app) => {
    app.addContentTypeParser(/^application\/scim\+json/i, { parseAs: 'string' }, (_request, body, done) => {
        if (body === '') {
            done(null, undefined)
            return
        }
        try {
            done(null, JSON.parse(String(body)))
        }
        catch {
            done(Object.assign(new Error('Malformed JSON body'), { statusCode: 400 }), undefined)
        }
    })

    app.setErrorHandler<FastifyError>(async (error, request, reply) => {
        if (error instanceof ScimError) {
            await reply.status(error.status).type(SCIM_CONTENT_TYPE).send(error.toString())
            return
        }
        await errorHandler(error, request, reply)
    })

    app.addHook('preHandler', ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.scimEnabled))

    await app.register(scimUserController, { prefix: '/Users' })
    await app.register(scimGroupController, { prefix: '/Groups' })
    await app.register(scimDiscoveryController)
}
