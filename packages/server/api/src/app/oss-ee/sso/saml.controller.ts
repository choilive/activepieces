import { ActivepiecesError, ErrorCode, isNil } from '@activepieces/core-utils'
import { PrincipalType, UserIdentityProvider } from '@activepieces/shared'
import { RateLimitOptions } from '@fastify/rate-limit'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { authenticationSideEffects } from '../../authentication/authentication-side-effects'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { domainHelper } from '../../helper/domain-helper'
import { networkUtils } from '../../helper/network-utils'
import { system } from '../../helper/system/system'
import { AppSystemProp } from '../../helper/system/system-props'
import { platformUtils } from '../../platform/platform.utils'
import { ossEeAuthorization } from '../authorization/oss-ee-authorization'
import { ssoService } from './sso.service'

export const samlController: FastifyPluginAsyncZod = async (app) => {
    app.post('/discover', DiscoverRequest, async (request) => {
        return ssoService(request.log).discover({ domain: request.body.domain })
    })

    app.get('/login', LoginRequest, async (request, reply) => {
        const platformId = request.query.platformId ?? await platformUtils.getPlatformIdForRequest(request)
        if (isNil(platformId)) {
            throw new ActivepiecesError({
                code: ErrorCode.ENTITY_NOT_FOUND,
                params: { entityType: 'Platform' },
            })
        }
        const url = await ssoService(request.log).getLoginUrl({ platformId })
        return reply.redirect(url)
    })

    app.post('/acs', AcsRequest, async (request, reply) => {
        const platformId = request.body.RelayState ?? await platformUtils.getPlatformIdForRequest(request)
        if (isNil(platformId)) {
            throw new ActivepiecesError({
                code: ErrorCode.INVALID_SAML_RESPONSE,
                params: { message: 'Unable to resolve the platform for this SAML response' },
            })
        }
        const { response, signedUp } = await ssoService(request.log).handleAcs({ platformId, samlResponse: request.body.SAMLResponse })
        authenticationSideEffects(request.log).onSignIn({
            response,
            signedUp,
            method: UserIdentityProvider.SAML,
            ip: networkUtils.clientIp(request),
        })
        const target = await domainHelper.getPublicUrl({ path: `/authenticate?response=${encodeURIComponent(JSON.stringify(response))}` })
        return reply.redirect(target)
    })

    app.post('/sso-domain', SsoDomainRequest, async (request, reply) => {
        await ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.ssoEnabled)(request, reply)
        return ssoService(request.log).setSsoDomain({
            platformId: request.principal.platform.id,
            ssoDomain: request.body.ssoDomain,
        })
    })

    app.post('/sso-domain/verify', VerifyRequest, async (request, reply) => {
        await ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.ssoEnabled)(request, reply)
        return ssoService(request.log).verifySsoDomain({ platformId: request.principal.platform.id })
    })
}

const rateLimit: RateLimitOptions = {
    max: Number.parseInt(system.getOrThrow(AppSystemProp.API_RATE_LIMIT_AUTHN_MAX), 10),
    timeWindow: system.getOrThrow(AppSystemProp.API_RATE_LIMIT_AUTHN_WINDOW),
}

const DiscoverRequest = {
    config: { security: securityAccess.public(), rateLimit },
    schema: { body: z.object({ domain: z.string() }) },
}

const LoginRequest = {
    config: { security: securityAccess.public(), rateLimit },
    schema: { querystring: z.object({ platformId: z.string().optional() }) },
}

const AcsRequest = {
    config: { security: securityAccess.public(), rateLimit },
    schema: { body: z.object({ SAMLResponse: z.string(), RelayState: z.string().optional() }) },
}

const SsoDomainRequest = {
    config: { security: securityAccess.platformAdminOnly([PrincipalType.USER]) },
    schema: { body: z.object({ ssoDomain: z.string().nullable() }) },
}

const VerifyRequest = {
    config: { security: securityAccess.platformAdminOnly([PrincipalType.USER]) },
}
