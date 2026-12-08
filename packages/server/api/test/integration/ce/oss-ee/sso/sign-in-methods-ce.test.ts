import { FastifyBaseLogger } from 'fastify'
import { authenticationUtils } from '../../../../../src/app/authentication/authentication-utils'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../../helpers/test-setup'

let mockLog: FastifyBaseLogger

beforeAll(async () => {
    const app = await setupTestEnvironment()
    mockLog = app.log
})

afterEach(() => {
    delete process.env.AP_GOOGLE_CLIENT_ID
    delete process.env.AP_GOOGLE_CLIENT_SECRET
})

afterAll(async () => {
    await teardownTestEnvironment()
})

describe('Sign-in methods of a platform on CE', () => {
    it('reflects the platform settings', () => {
        process.env.AP_GOOGLE_CLIENT_ID = 'test-google-client-id'
        process.env.AP_GOOGLE_CLIENT_SECRET = 'test-google-client-secret'
        const methods = authenticationUtils(mockLog).getSignInMethods({
            platform: { emailAuthEnabled: false, googleAuthEnabled: true, federatedAuthProviders: { saml: {} }, ssoDomainVerification: null },
        })
        expect(methods).toEqual({ email: false, google: true, sso: true })
    })

    it('reports no working method when email is off and nothing else is set up', () => {
        const methods = authenticationUtils(mockLog).getSignInMethods({
            platform: { emailAuthEnabled: false, googleAuthEnabled: true, federatedAuthProviders: {}, ssoDomainVerification: null },
        })
        expect(methods).toEqual({ email: false, google: false, sso: false })
    })
})
