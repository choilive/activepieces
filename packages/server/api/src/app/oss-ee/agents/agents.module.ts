import { PrincipalType } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { ossEeAuthorization } from '../authorization/oss-ee-authorization'
import { agentRunHistoryController, agentRunsController } from './agent-runs.controller'
import { agentController } from './agent.controller'

export const ossEeAgentsModule: FastifyPluginAsyncZod = async (app) => {
    await app.register(agentsEnabledModule, { prefix: '/v1/agents' })
    await app.register(agentRunsController, { prefix: '/v1/agents' })
}

const agentsEnabledModule: FastifyPluginAsyncZod = async (app) => {
    app.addHook('preHandler', async (request, reply) => {
        if (request.principal.type !== PrincipalType.USER) {
            return
        }
        await ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.agentsEnabled)(request, reply)
    })
    await app.register(agentController)
    await app.register(agentRunHistoryController)
}
