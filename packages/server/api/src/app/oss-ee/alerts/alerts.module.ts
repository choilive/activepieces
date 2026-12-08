import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { alertsController } from './alerts.controller'

export const ossEeAlertsModule: FastifyPluginAsyncZod = async (app) => {
    await app.register(alertsController, { prefix: '/v1/alerts' })
}
