import { ActivepiecesError, ErrorCode, isNil } from '@activepieces/core-utils'
import { OAuth2AuthorizationMethod } from '@activepieces/pieces-framework'
import { safeHttp } from '@activepieces/server-utils'
import { AppConnectionType, BaseOAuth2ConnectionValue, OAuth2GrantType, PlatformOAuth2ConnectionValue } from '@activepieces/shared'
import { AxiosError } from 'axios'
import { FastifyBaseLogger } from 'fastify'
import { ClaimOAuth2Request, OAuth2Service, RefreshOAuth2Request } from '../../app-connection/app-connection-service/oauth2/oauth2-service'
import { oauth2Util } from '../../app-connection/app-connection-service/oauth2/oauth2-util'
import { secretManagersService } from '../secret-managers/secret-managers.service'
import { oauthAppsService, OAuthAppWithSecret } from './oauth-apps.service'

export const ossEePlatformOAuth2Service = (log: FastifyBaseLogger): OAuth2Service<PlatformOAuth2ConnectionValue> => ({
    async claim({ platformId, projectId, pieceName, request }: ClaimOAuth2Request): Promise<PlatformOAuth2ConnectionValue> {
        const authorizationMethod = request.authorizationMethod ?? OAuth2AuthorizationMethod.BODY
        try {
            const app = await oauthAppsService.getWithSecret({ platformId, pieceName })
            if (isNil(app)) {
                throw new Error('no platform oauth app configured')
            }
            const body: Record<string, string> = {
                grant_type: OAuth2GrantType.AUTHORIZATION_CODE,
                code: request.code,
                redirect_uri: request.redirectUrl ?? '',
            }
            if (request.codeVerifier) {
                body.code_verifier = request.codeVerifier
            }
            const { clientId, clientSecret } = await resolveCredentials({ log, platformId, projectId, app })
            const { headers, clientAuthBody } = buildClientAuth({ authorizationMethod, clientId, clientSecret })
            const response = (
                await safeHttp.retryingAxios.post(request.tokenUrl, new URLSearchParams({ ...body, ...clientAuthBody }), { headers })
            ).data
            return {
                type: AppConnectionType.PLATFORM_OAUTH2,
                ...oauth2Util(log).formatOAuth2Response(response),
                token_url: request.tokenUrl,
                client_id: app.clientId,
                redirect_url: request.redirectUrl ?? '',
                props: request.props,
                authorization_method: authorizationMethod,
                grant_type: OAuth2GrantType.AUTHORIZATION_CODE,
            }
        }
        catch (e: unknown) {
            log.error({ error: e instanceof AxiosError ? e.response?.data : e, clientId: request.clientId, tokenUrl: request.tokenUrl }, 'platform oauth2 claim failed')
            throw new ActivepiecesError({
                code: ErrorCode.INVALID_CLAIM,
                params: {
                    clientId: request.clientId,
                    tokenUrl: request.tokenUrl,
                    redirectUrl: request.redirectUrl ?? '',
                    message: e instanceof AxiosError ? e.response?.data?.error_description : e instanceof Error ? e.message : 'unknown error',
                },
            })
        }
    },

    async refresh({ platformId, projectId, pieceName, connectionValue }: RefreshOAuth2Request<PlatformOAuth2ConnectionValue>): Promise<PlatformOAuth2ConnectionValue> {
        if (!oauth2Util(log).isExpired(connectionValue)) {
            return connectionValue
        }
        const app = await oauthAppsService.getWithSecret({ platformId, pieceName })
        if (isNil(app)) {
            throw new ActivepiecesError({
                code: ErrorCode.ENTITY_NOT_FOUND,
                params: { entityType: 'OAuthApp', message: `no platform oauth app for piece ${pieceName}` },
            })
        }
        const { clientId, clientSecret } = await resolveCredentials({ log, platformId, projectId, app })
        const { headers, clientAuthBody } = buildClientAuth({
            authorizationMethod: connectionValue.authorization_method ?? OAuth2AuthorizationMethod.BODY,
            clientId,
            clientSecret,
        })
        const body = new URLSearchParams({
            grant_type: 'refresh_token',
            refresh_token: connectionValue.refresh_token,
            ...clientAuthBody,
        })
        const response = (
            await safeHttp.retryingAxios.post(connectionValue.token_url, body, { headers, timeout: 20000 })
        ).data
        return {
            ...connectionValue,
            ...withoutNil(oauth2Util(log).formatOAuth2Response({ ...response })),
            type: AppConnectionType.PLATFORM_OAUTH2,
            props: connectionValue.props,
        }
    },
})

async function resolveCredentials({ log, platformId, projectId, app }: ResolveCredentialsParams): Promise<ResolvedCredentials> {
    const projectIds = isNil(projectId) ? undefined : [projectId]
    const secrets = secretManagersService(log)
    const [clientId, clientSecret] = await Promise.all([
        secrets.resolveString({ key: app.clientId, platformId, projectIds, throwOnFailure: true }),
        secrets.resolveString({ key: app.clientSecret, platformId, projectIds, throwOnFailure: true }),
    ])
    return { clientId, clientSecret }
}

function buildClientAuth({ authorizationMethod, clientId, clientSecret }: ClientAuthParams): ClientAuth {
    const headers: Record<string, string> = {
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
    }
    switch (authorizationMethod) {
        case OAuth2AuthorizationMethod.BODY:
            return { headers, clientAuthBody: { client_id: clientId, client_secret: clientSecret } }
        case OAuth2AuthorizationMethod.HEADER:
            return {
                headers: { ...headers, authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}` },
                clientAuthBody: {},
            }
        default:
            throw new Error(`Unknown authorization method: ${authorizationMethod}`)
    }
}

function withoutNil(value: BaseOAuth2ConnectionValue): Partial<BaseOAuth2ConnectionValue> {
    return Object.fromEntries(Object.entries(value).filter(([, v]) => !isNil(v)))
}

type ClientAuthParams = {
    authorizationMethod: OAuth2AuthorizationMethod
    clientId: string
    clientSecret: string
}

type ClientAuth = {
    headers: Record<string, string>
    clientAuthBody: Record<string, string>
}

type ResolveCredentialsParams = {
    log: FastifyBaseLogger
    platformId: string
    projectId: string | undefined
    app: OAuthAppWithSecret
}

type ResolvedCredentials = {
    clientId: string
    clientSecret: string
}
