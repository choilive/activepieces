import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { oauthAppsController } from './oauth-apps.controller'

export const oauthAppsModule: FastifyPluginAsyncZod = async (app) => {
    await app.register(oauthAppsController, { prefix: '/v1/oauth-apps' })
}
