import { ActivepiecesError, ErrorCode, isNil } from '@activepieces/core-utils'
import { ApplicationEventName, OtpType, ResetPasswordRequestBody, VerifyEmailRequestBody } from '@activepieces/shared'
import { RateLimitOptions } from '@fastify/rate-limit'
import { FastifyRequest } from 'fastify'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { otpService } from '../../authentication/otp/otp-service'
import { userIdentityService } from '../../authentication/user-identity/user-identity-service'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { applicationEvents } from '../../helper/application-events'
import { networkUtils } from '../../helper/network-utils'
import { system } from '../../helper/system/system'
import { AppSystemProp } from '../../helper/system/system-props'
import { platformUtils } from '../../platform/platform.utils'
import { userService } from '../../user/user-service'

export const localAuthnController: FastifyPluginAsyncZod = async (app) => {
    app.post('/verify-email', VerifyEmailRequestOptions, async (request, reply) => {
        const { identityId, otp } = request.body
        await confirmOrThrow({ request, identityId, type: OtpType.EMAIL_VERIFICATION, value: otp })
        await userIdentityService(request.log).verify(identityId)
        await emitAuditEvent({ request, identityId, action: ApplicationEventName.USER_EMAIL_VERIFIED })
        return reply.status(StatusCodes.OK).send()
    })

    app.post('/reset-password', ResetPasswordRequestOptions, async (request, reply) => {
        const { identityId, otp, newPassword } = request.body
        await confirmOrThrow({ request, identityId, type: OtpType.PASSWORD_RESET, value: otp })
        await userIdentityService(request.log).updatePassword({ id: identityId, newPassword })
        await emitAuditEvent({ request, identityId, action: ApplicationEventName.USER_PASSWORD_RESET })
        return reply.status(StatusCodes.OK).send()
    })
}

async function confirmOrThrow({ request, identityId, type, value }: ConfirmOrThrowParams): Promise<void> {
    const confirmed = await otpService(request.log).confirm({ identityId, type, value })
    if (!confirmed) {
        throw new ActivepiecesError({ code: ErrorCode.INVALID_OTP, params: {} })
    }
}

async function emitAuditEvent({ request, identityId, action }: EmitAuditEventParams): Promise<void> {
    const platformId = await platformUtils.getPlatformIdForRequest(request)
    if (isNil(platformId)) {
        return
    }
    const user = await userService(request.log).getOneByIdentityAndPlatform({ identityId, platformId })
    if (isNil(user)) {
        return
    }
    applicationEvents(request.log).sendUserEvent({
        platformId,
        userId: user.id,
        ip: networkUtils.extractClientRealIp(request, system.get(AppSystemProp.CLIENT_REAL_IP_HEADER)),
    }, { action, data: {} })
}

const rateLimitOptions: RateLimitOptions = {
    max: Number.parseInt(system.getOrThrow(AppSystemProp.API_RATE_LIMIT_AUTHN_MAX), 10),
    timeWindow: system.getOrThrow(AppSystemProp.API_RATE_LIMIT_AUTHN_WINDOW),
}

const VerifyEmailRequestOptions = {
    config: {
        security: securityAccess.public(),
        rateLimit: rateLimitOptions,
    },
    schema: {
        body: VerifyEmailRequestBody,
    },
}

const ResetPasswordRequestOptions = {
    config: {
        security: securityAccess.public(),
        rateLimit: rateLimitOptions,
    },
    schema: {
        body: ResetPasswordRequestBody,
    },
}

type EmitAuditEventParams = {
    request: FastifyRequest
    identityId: string
    action: ApplicationEventName.USER_EMAIL_VERIFIED | ApplicationEventName.USER_PASSWORD_RESET
}

type ConfirmOrThrowParams = {
    request: FastifyRequest
    identityId: string
    type: OtpType
    value: string
}
