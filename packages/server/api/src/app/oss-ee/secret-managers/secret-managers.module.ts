import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { ossEeAuthorization } from '../authorization/oss-ee-authorization'
import { secretManagersController } from './secret-managers.controller'

export const ossEeSecretManagersModule: FastifyPluginAsyncZod = async (app) => {
    app.addHook('preHandler', ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.secretManagersEnabled))
    await app.register(secretManagersController, { prefix: '/v1/secret-managers' })
}
