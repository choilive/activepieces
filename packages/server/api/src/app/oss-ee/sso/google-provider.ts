import { ActivepiecesError, ErrorCode, isNil, tryCatch } from '@activepieces/core-utils'
import { safeHttp } from '@activepieces/server-utils'
import jwtLibrary from 'jsonwebtoken'
import jwksRsa from 'jwks-rsa'
import { system } from '../../helper/system/system'
import { AppSystemProp } from '../../helper/system/system-props'

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const ISSUERS: [string, string] = ['accounts.google.com', 'https://accounts.google.com']

const jwksClient = jwksRsa({ jwksUri: 'https://www.googleapis.com/oauth2/v3/certs', cache: true, rateLimit: true })

function buildLoginUrl({ redirectUri }: { redirectUri: string }): string {
    const { clientId } = getCredentialsOrThrow()
    const url = new URL(AUTH_URL)
    url.searchParams.set('client_id', clientId)
    url.searchParams.set('redirect_uri', redirectUri)
    url.searchParams.set('response_type', 'code')
    url.searchParams.set('scope', 'openid email profile')
    return url.toString()
}

async function claim({ code, redirectUri }: { code: string, redirectUri: string }): Promise<GoogleProfile> {
    const { clientId, clientSecret } = getCredentialsOrThrow()
    const { data: response, error } = await tryCatch(() => safeHttp.axios.post<{ id_token?: string }>(TOKEN_URL, new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
    }).toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 10000,
    }))
    const idToken = response?.data.id_token
    if (error || isNil(idToken)) {
        throw authenticationError('Failed to exchange the Google authorization code')
    }
    const { data: payload, error: verifyError } = await tryCatch(() => verifyIdToken({ idToken, clientId }))
    if (verifyError || isNil(payload)) {
        throw authenticationError('Invalid Google identity token')
    }
    if (payload.email_verified !== true || typeof payload.email !== 'string') {
        throw authenticationError('Google account email is not verified')
    }
    const localPart = payload.email.split('@')[0] ?? ''
    return {
        email: payload.email,
        firstName: typeof payload.given_name === 'string' ? payload.given_name : localPart,
        lastName: typeof payload.family_name === 'string' ? payload.family_name : '',
        imageUrl: typeof payload.picture === 'string' ? payload.picture : undefined,
    }
}

async function verifyIdToken({ idToken, clientId }: { idToken: string, clientId: string }): Promise<jwtLibrary.JwtPayload> {
    return new Promise((resolve, reject) => {
        jwtLibrary.verify(
            idToken,
            (header, callback) => {
                jwksClient.getSigningKey(header.kid)
                    .then((key) => callback(null, key.getPublicKey()))
                    .catch((err: Error) => callback(err))
            },
            { algorithms: ['RS256'], audience: clientId, issuer: ISSUERS },
            (err, decoded) => {
                if (err || isNil(decoded) || typeof decoded === 'string') {
                    return reject(err ?? new Error('Invalid token'))
                }
                return resolve(decoded)
            },
        )
    })
}

function getCredentialsOrThrow(): { clientId: string, clientSecret: string } {
    const clientId = system.get(AppSystemProp.GOOGLE_CLIENT_ID)
    const clientSecret = system.get(AppSystemProp.GOOGLE_CLIENT_SECRET)
    if (isNil(clientId) || isNil(clientSecret)) {
        throw new ActivepiecesError({
            code: ErrorCode.FEATURE_DISABLED,
            params: { message: 'Google sign-in is not configured' },
        })
    }
    return { clientId, clientSecret }
}

function authenticationError(message: string): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.AUTHENTICATION,
        params: { message },
    })
}

export const googleProvider = { buildLoginUrl, claim }

type GoogleProfile = {
    email: string
    firstName: string
    lastName: string
    imageUrl: string | undefined
}
