import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { ossEeAuthorization } from '../authorization/oss-ee-authorization'
import { platformWebhooksController } from './platform-webhooks.controller'

export const platformWebhooksModule: FastifyPluginAsyncZod = async (app) => {
    app.addHook('preHandler', ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.eventStreamingEnabled))
    await app.register(platformWebhooksController, { prefix: '/v1/event-destinations' })
}
