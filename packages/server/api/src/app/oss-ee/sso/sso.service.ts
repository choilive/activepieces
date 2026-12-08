import { randomBytes } from 'node:crypto'
import { resolveTxt } from 'node:dns/promises'
import { ActivepiecesError, ErrorCode, isNil, tryCatch } from '@activepieces/core-utils'
import { PlatformId, SsoDomainVerification, SsoDomainVerificationRecordType, SsoDomainVerificationStatus, ThirdPartyAuthnProvidersToShowMap, UserIdentityProvider } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { z } from 'zod'
import { AuthenticationResult } from '../../authentication/authentication-utils'
import { authenticationService } from '../../authentication/authentication.service'
import { domainHelper } from '../../helper/domain-helper'
import { system } from '../../helper/system/system'
import { AppSystemProp } from '../../helper/system/system-props'
import { platformRepo, platformService } from '../../platform/platform.service'
import { ossEePlanService } from '../platform/platform-plan.service'
import { samlAttributes } from './saml-attributes'
import { samlClient } from './saml-client'

const VERIFY_PREFIX = '_activepieces-verify'

export const ssoService = (log: FastifyBaseLogger) => ({
    async discover({ domain }: { domain: string }): Promise<{ platformId: string | null }> {
        const normalized = domain.trim().toLowerCase()
        const platform = await platformRepo().findOneBy({ ssoDomain: normalized })
        if (isNil(platform) || platform.ssoDomainVerification?.status !== SsoDomainVerificationStatus.VERIFIED) {
            return { platformId: null }
        }
        const withPlan = await platformService(log).getOneWithPlanOrThrow(platform.id)
        if (isNil(withPlan.federatedAuthProviders?.saml) || !withPlan.plan.ssoEnabled) {
            return { platformId: null }
        }
        return { platformId: platform.id }
    },

    async findPlatformIdByVerifiedDomain({ domain }: { domain: string }): Promise<PlatformId | null> {
        const platform = await platformRepo().findOneBy({ ssoDomain: domain.trim().toLowerCase() })
        if (platform?.ssoDomainVerification?.status !== SsoDomainVerificationStatus.VERIFIED) {
            return null
        }
        const plan = await ossEePlanService.getOrCreateForPlatform({ platformId: platform.id })
        return plan.ssoEnabled ? platform.id : null
    },

    async setSsoDomain({ platformId, ssoDomain }: { platformId: PlatformId, ssoDomain: string | null }): Promise<SsoDomainState> {
        const normalized = ssoDomain?.trim().toLowerCase() ?? ''
        if (normalized.length === 0) {
            const platform = await platformRepo().findOneOrFail({ where: { id: platformId }, select: { id: true, federatedAuthProviders: true } })
            // SAML is routed by the verified domain, so removing the domain removes it too.
            const dropSaml = !isNil(platform.federatedAuthProviders?.saml)
            await platformService(log).update({ id: platformId, ssoDomain: null, ssoDomainVerification: null, ...(dropSaml ? { federatedAuthProviders: { saml: null } } : {}) })
            return { ssoDomain: null, ssoDomainVerification: null }
        }
        if (normalized.length > 253 || !normalized.includes('.') || !z.hostname().safeParse(normalized).success) {
            throw validation('Invalid SSO domain')
        }
        const current = await platformService(log).getOneOrThrow(platformId)
        if (current.ssoDomain === normalized && !isNil(current.ssoDomainVerification)) {
            return { ssoDomain: current.ssoDomain, ssoDomainVerification: current.ssoDomainVerification }
        }
        const claimedBy = await platformRepo().findOneBy({ ssoDomain: normalized })
        if (!isNil(claimedBy) && claimedBy.id !== platformId) {
            throw validation('This domain is already claimed by another platform')
        }
        const verification: SsoDomainVerification = {
            status: SsoDomainVerificationStatus.PENDING_VERIFICATION,
            record: {
                type: SsoDomainVerificationRecordType.TXT,
                name: `${VERIFY_PREFIX}.${normalized}`,
                value: `activepieces-verify=${randomBytes(16).toString('hex')}`,
            },
            createdAt: new Date().toISOString(),
        }
        await platformService(log).update({ id: platformId, ssoDomain: normalized, ssoDomainVerification: verification })
        return { ssoDomain: normalized, ssoDomainVerification: verification }
    },

    async verifySsoDomain({ platformId }: { platformId: PlatformId }): Promise<SsoDomainState> {
        const platform = await platformService(log).getOneOrThrow(platformId)
        if (isNil(platform.ssoDomain) || isNil(platform.ssoDomainVerification)) {
            throw validation('No SSO domain is set')
        }
        const state = { ssoDomain: platform.ssoDomain, ssoDomainVerification: platform.ssoDomainVerification }
        if (platform.ssoDomainVerification.status === SsoDomainVerificationStatus.VERIFIED) {
            return state
        }
        const { record } = platform.ssoDomainVerification
        const { data: records, error } = await tryCatch(() => resolveTxt(record.name))
        if (error) {
            log.info({ platform: { id: platformId }, error }, '[ssoService#verifySsoDomain] TXT lookup failed')
            return state
        }
        const found = records.some((chunks) => chunks.join('') === record.value)
        if (!found) {
            return state
        }
        const verified: SsoDomainVerification = { ...platform.ssoDomainVerification, status: SsoDomainVerificationStatus.VERIFIED }
        await platformService(log).update({ id: platformId, ssoDomainVerification: verified })
        return { ssoDomain: platform.ssoDomain, ssoDomainVerification: verified }
    },

    async getLoginUrl({ platformId }: { platformId: PlatformId }): Promise<string> {
        const config = await getSamlConfigOrThrow({ platformId, log })
        return samlClient.createLoginUrl({ platformId, config, acsUrl: await getAcsUrl() })
    },

    async handleAcs({ platformId, samlResponse }: { platformId: PlatformId, samlResponse: string }): Promise<AuthenticationResult> {
        const config = await getSamlConfigOrThrow({ platformId, log })
        const attributes = await samlClient.parseResponse({ platformId, config, acsUrl: await getAcsUrl(), samlResponse })
        const { email, firstName, lastName } = samlAttributes.resolveSamlAttributes({ attributes, attributeMapping: config.attributeMapping })
        return authenticationService(log).federatedAuthn({
            email,
            firstName,
            lastName,
            trackEvents: true,
            newsLetter: false,
            provider: UserIdentityProvider.SAML,
            predefinedPlatformId: platformId,
        })
    },

    async getProvidersToShow({ platformId }: { platformId: PlatformId | null }): Promise<ThirdPartyAuthnProvidersToShowMap> {
        const hasGoogleKeys = !isNil(system.get(AppSystemProp.GOOGLE_CLIENT_ID)) && !isNil(system.get(AppSystemProp.GOOGLE_CLIENT_SECRET))
        if (isNil(platformId)) {
            return { google: hasGoogleKeys, saml: false }
        }
        const platform = await platformService(log).getOneWithPlanOrThrow(platformId)
        return {
            google: hasGoogleKeys && platform.googleAuthEnabled,
            saml: !isNil(platform.federatedAuthProviders?.saml) && platform.plan.ssoEnabled,
        }
    },
})

async function getSamlConfigOrThrow({ platformId, log }: { platformId: PlatformId, log: FastifyBaseLogger }) {
    const platform = await platformService(log).getOneWithPlanOrThrow(platformId)
    if (!platform.plan.ssoEnabled) {
        throw new ActivepiecesError({
            code: ErrorCode.FEATURE_DISABLED,
            params: { message: 'SSO is not enabled for this platform' },
        })
    }
    const full = await platformService(log).getOneWithFederatedAuthOrThrow(platformId)
    const saml = full.federatedAuthProviders.saml
    if (isNil(saml)) {
        throw new ActivepiecesError({
            code: ErrorCode.ENTITY_NOT_FOUND,
            params: { entityType: 'SAML', message: 'SAML is not configured' },
        })
    }
    return saml
}

function getAcsUrl(): Promise<string> {
    return domainHelper.getInternalApiUrl({ path: 'v1/authn/saml/acs' })
}

function validation(message: string): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.VALIDATION,
        params: { message },
    })
}

export const ssoUtils = {
    getAcsUrl,
    getThirdPartyRedirectUrl: (): Promise<string> => domainHelper.getPublicUrl({ path: '/redirect' }),
    invalidateSamlClientCache: (platformId: string): void => samlClient.invalidate(platformId),
}

export type SsoDomainState = {
    ssoDomain: string | null
    ssoDomainVerification: SsoDomainVerification | null
}
