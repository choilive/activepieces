import { SignUpMethod, ThirdPartyAuthnProviderEnum } from '@activepieces/shared'
import { FastifyInstance } from 'fastify'
import { StatusCodes } from 'http-status-codes'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../../helpers/test-setup'

const mocks = vi.hoisted(() => ({
    federatedAuthn: vi.fn(),
    identifySignUp: vi.fn(),
}))

vi.mock('../../../../../src/app/authentication/authentication.service', () => ({
    authenticationService: () => ({ federatedAuthn: mocks.federatedAuthn }),
}))
vi.mock('../../../../../src/app/helper/telemetry.utils', () => ({
    telemetry: () => ({ identifySignUp: mocks.identifySignUp, trackUser: vi.fn() }),
}))
vi.mock('../../../../../src/app/oss-ee/sso/google-provider', () => ({
    googleProvider: {
        claim: vi.fn().mockResolvedValue({ email: 'g@example.com', firstName: 'G', lastName: 'User' }),
        buildLoginUrl: vi.fn(),
    },
}))

let app: FastifyInstance | null = null

beforeAll(async () => {
    app = await setupTestEnvironment()
})

afterAll(async () => {
    await teardownTestEnvironment()
})

beforeEach(() => {
    mocks.federatedAuthn.mockReset()
    mocks.identifySignUp.mockReset().mockResolvedValue(undefined)
})

describe('POST /v1/authn/federated/claim sign-up telemetry', () => {
    const attribution = { utm_source: 'newsletter' }

    it('records the sign-up with attribution on first sign-up only', async () => {
        const response = { id: 'user-1', platformId: 'platform-1' }
        mocks.federatedAuthn.mockResolvedValueOnce({ response, signedUp: true }).mockResolvedValueOnce({ response, signedUp: false })

        const first = await claim({ attribution })
        const second = await claim({ attribution })

        expect(first?.statusCode).toBe(StatusCodes.OK)
        expect(second?.statusCode).toBe(StatusCodes.OK)
        expect(mocks.identifySignUp).toHaveBeenCalledTimes(1)
        expect(mocks.identifySignUp).toHaveBeenCalledWith(expect.objectContaining({
            userId: 'user-1',
            platformId: 'platform-1',
            method: SignUpMethod.GOOGLE,
            attribution,
        }))
    })

    it('does not fail the response when telemetry rejects', async () => {
        mocks.federatedAuthn.mockResolvedValueOnce({ response: { id: 'user-2', platformId: 'platform-1' }, signedUp: true })
        mocks.identifySignUp.mockRejectedValueOnce(new Error('posthog down'))

        const response = await claim({ attribution })

        expect(response?.statusCode).toBe(StatusCodes.OK)
    })
})

async function claim({ attribution }: { attribution: Record<string, string> }): Promise<Awaited<ReturnType<FastifyInstance['inject']>> | undefined> {
    return app?.inject({
        method: 'POST',
        url: '/api/v1/authn/federated/claim',
        body: { providerName: ThirdPartyAuthnProviderEnum.GOOGLE, code: 'code', attribution },
    })
}
