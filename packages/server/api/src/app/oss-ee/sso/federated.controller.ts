import { ActivepiecesError, ErrorCode, isNil } from '@activepieces/core-utils'
import { attributionUtils, ClaimTokenRequest, FederatedAuthnLoginResponse, ThirdPartyAuthnProviderEnum, UserIdentityProvider } from '@activepieces/shared'
import { RateLimitOptions } from '@fastify/rate-limit'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { authenticationSideEffects } from '../../authentication/authentication-side-effects'
import { authenticationService } from '../../authentication/authentication.service'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { networkUtils } from '../../helper/network-utils'
import { rejectedPromiseHandler } from '../../helper/promise-handler'
import { system } from '../../helper/system/system'
import { AppSystemProp } from '../../helper/system/system-props'
import { telemetry } from '../../helper/telemetry.utils'
import { platformService } from '../../platform/platform.service'
import { platformUtils } from '../../platform/platform.utils'
import { googleProvider } from './google-provider'
import { ssoUtils } from './sso.service'

export const federatedController: FastifyPluginAsyncZod = async (app) => {
    app.get('/login', LoginRequest, async (request): Promise<FederatedAuthnLoginResponse> => {
        if (request.query.providerName !== ThirdPartyAuthnProviderEnum.GOOGLE) {
            throw new ActivepiecesError({
                code: ErrorCode.VALIDATION,
                params: { message: 'Unsupported provider, SAML uses /v1/authn/saml/login' },
            })
        }
        await assertGoogleEnabled({ platformId: await platformUtils.getPlatformIdForRequest(request), log: request.log })
        const loginUrl = googleProvider.buildLoginUrl({ redirectUri: await ssoUtils.getThirdPartyRedirectUrl() })
        return { loginUrl }
    })

    app.post('/claim', ClaimRequest, async (request) => {
        if (request.body.providerName !== ThirdPartyAuthnProviderEnum.GOOGLE) {
            throw new ActivepiecesError({
                code: ErrorCode.VALIDATION,
                params: { message: 'Unsupported provider' },
            })
        }
        const platformId = await platformUtils.getPlatformIdForRequest(request)
        await assertGoogleEnabled({ platformId, log: request.log })
        const profile = await googleProvider.claim({
            code: request.body.code,
            redirectUri: await ssoUtils.getThirdPartyRedirectUrl(),
        })
        const { response, signedUp } = await authenticationService(request.log).federatedAuthn({
            ...profile,
            trackEvents: true,
            newsLetter: false,
            provider: UserIdentityProvider.GOOGLE,
            predefinedPlatformId: platformId,
        })
        authenticationSideEffects(request.log).onSignIn({
            response,
            signedUp,
            method: UserIdentityProvider.GOOGLE,
            ip: networkUtils.clientIp(request),
        })
        if (signedUp && !isNil(response.platformId)) {
            rejectedPromiseHandler(telemetry(request.log).identifySignUp({
                userId: response.id,
                platformId: response.platformId,
                method: attributionUtils.signUpMethodFromProvider({ provider: UserIdentityProvider.GOOGLE }),
                attribution: request.body.attribution,
            }), request.log)
        }
        return response
    })
}

async function assertGoogleEnabled({ platformId, log }: { platformId: string | null, log: Parameters<typeof platformService>[0] }): Promise<void> {
    const platform = isNil(platformId) ? null : await platformService(log).getOne(platformId)
    if (!isNil(platform) && !platform.googleAuthEnabled) {
        throw new ActivepiecesError({
            code: ErrorCode.FEATURE_DISABLED,
            params: { message: 'Google sign-in is disabled for this platform' },
        })
    }
}

const rateLimit: RateLimitOptions = {
    max: Number.parseInt(system.getOrThrow(AppSystemProp.API_RATE_LIMIT_AUTHN_MAX), 10),
    timeWindow: system.getOrThrow(AppSystemProp.API_RATE_LIMIT_AUTHN_WINDOW),
}

const LoginRequest = {
    config: { security: securityAccess.public(), rateLimit },
    schema: { querystring: z.object({ providerName: z.enum(ThirdPartyAuthnProviderEnum) }) },
}

const ClaimRequest = {
    config: { security: securityAccess.public(), rateLimit },
    schema: { body: ClaimTokenRequest },
}
