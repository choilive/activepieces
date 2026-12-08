import { ErrorCode } from '@activepieces/core-utils'
import { SsoDomainVerificationStatus, UserIdentityProvider } from '@activepieces/shared'
import { FastifyInstance } from 'fastify'
import { StatusCodes } from 'http-status-codes'
import { authenticationUtils } from '../../../../../src/app/authentication/authentication-utils'
import { createTestContext } from '../../../../helpers/test-context'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../../helpers/test-setup'

const resolveTxtMock = vi.hoisted(() => vi.fn())
vi.mock('node:dns/promises', () => ({ resolveTxt: resolveTxtMock }))

let app: FastifyInstance

beforeAll(async () => {
    app = await setupTestEnvironment()
})

afterAll(async () => {
    await teardownTestEnvironment()
})

describe('SSO domain', () => {
    it('sets, re-reads and clears the domain', async () => {
        const ctx = await createTestContext(app, { plan: { ssoEnabled: true } })
        const set = await ctx.post('/v1/authn/saml/sso-domain', { ssoDomain: ' Set-Test.Example.com ' })
        expect(set.statusCode).toBe(StatusCodes.OK)
        expect(set.json().ssoDomain).toBe('set-test.example.com')
        expect(set.json().ssoDomainVerification.status).toBe(SsoDomainVerificationStatus.PENDING_VERIFICATION)
        expect(set.json().ssoDomainVerification.record.name).toBe('_activepieces-verify.set-test.example.com')

        const again = await ctx.post('/v1/authn/saml/sso-domain', { ssoDomain: 'set-test.example.com' })
        expect(again.json().ssoDomainVerification.record.value).toBe(set.json().ssoDomainVerification.record.value)

        const cleared = await ctx.post('/v1/authn/saml/sso-domain', { ssoDomain: null })
        expect(cleared.json()).toEqual({ ssoDomain: null, ssoDomainVerification: null })
    })

    it('rejects invalid domains and domains claimed by another platform', async () => {
        const first = await createTestContext(app, { plan: { ssoEnabled: true } })
        const second = await createTestContext(app, { plan: { ssoEnabled: true } })
        const invalid = await first.post('/v1/authn/saml/sso-domain', { ssoDomain: 'nodot' })
        expect(invalid.json().code).toBe(ErrorCode.VALIDATION)

        await first.post('/v1/authn/saml/sso-domain', { ssoDomain: 'claimed.example.com' })
        const conflict = await second.post('/v1/authn/saml/sso-domain', { ssoDomain: 'claimed.example.com' })
        expect(conflict.json().code).toBe(ErrorCode.VALIDATION)
    })

    it('verifies the domain only when the TXT record matches', async () => {
        const ctx = await createTestContext(app, { plan: { ssoEnabled: true } })
        const set = await ctx.post('/v1/authn/saml/sso-domain', { ssoDomain: 'verify-test.example.com' })
        const { value } = set.json().ssoDomainVerification.record

        resolveTxtMock.mockResolvedValueOnce([['something-else']])
        const pending = await ctx.post('/v1/authn/saml/sso-domain/verify', {})
        expect(pending.json().ssoDomainVerification.status).toBe(SsoDomainVerificationStatus.PENDING_VERIFICATION)

        resolveTxtMock.mockResolvedValueOnce([[value.slice(0, 10), value.slice(10)]])
        const verified = await ctx.post('/v1/authn/saml/sso-domain/verify', {})
        expect(verified.json().ssoDomainVerification.status).toBe(SsoDomainVerificationStatus.VERIFIED)
    })
})

describe('SSO flags', () => {
    it('serves the provider map, redirect url and ACS url', async () => {
        const response = await app.inject({ method: 'GET', url: '/api/v1/flags' })
        const body = response.json()
        expect(body.THIRD_PARTY_AUTH_PROVIDERS_TO_SHOW_MAP).toHaveProperty('saml')
        expect(body.THIRD_PARTY_AUTH_PROVIDER_REDIRECT_URL).toMatch(/\/redirect$/)
        expect(body.SAML_AUTH_ACS_URL).toMatch(/\/api\/v1\/authn\/saml\/acs$/)
    })
})

describe('Community enforcement', () => {
    it('enforces allowed email domains and the email login toggle', async () => {
        const ctx = await createTestContext(app, {
            platform: { enforceAllowedAuthDomains: true, allowedAuthDomains: ['allowed.com'], emailAuthEnabled: false },
            plan: { ssoEnabled: true },
        })
        const utils = authenticationUtils(app.log)
        await expect(utils.assertDomainIsAllowed({ email: 'a@other.com', platformId: ctx.platform.id })).rejects.toMatchObject({ error: { code: ErrorCode.DOMAIN_NOT_ALLOWED } })
        await expect(utils.assertDomainIsAllowed({ email: 'a@allowed.com', platformId: ctx.platform.id })).resolves.toBeUndefined()
        await expect(utils.assertEmailAuthIsEnabled({ platformId: ctx.platform.id, provider: UserIdentityProvider.EMAIL })).rejects.toMatchObject({ error: { code: ErrorCode.EMAIL_AUTH_DISABLED } })
    })
})
