import { AuthenticationResponse, ManagedAuthnRequestBody } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { managedAuthnService } from './managed-authn.service'

export const managedAuthnModule: FastifyPluginAsyncZod = async (app) => {
    await app.register(managedAuthnController, { prefix: '/v1/managed-authn' })
}

const managedAuthnController: FastifyPluginAsyncZod = async (app) => {
    app.post('/external-token', ExternalTokenRequest, async (request) => {
        return managedAuthnService(request.log).externalToken({ externalAccessToken: request.body.externalAccessToken })
    })
}

const ExternalTokenRequest = {
    config: {
        security: securityAccess.public(),
    },
    schema: {
        tags: ['managed-authn'],
        body: ManagedAuthnRequestBody,
        response: {
            [StatusCodes.OK]: AuthenticationResponse,
        },
    },
}
