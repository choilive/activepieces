import { safeHttp } from '@activepieces/server-utils'
import { CyberarkConjurProviderConfig, CyberarkConjurProviderConfigSchema } from '@activepieces/shared'
import { SecretManagerProvider } from './provider'

function baseUrl(config: CyberarkConjurProviderConfig): string {
    return config.url.replace(/\/+$/, '')
}

async function authenticate(config: CyberarkConjurProviderConfig): Promise<Record<string, string>> {
    const account = encodeURIComponent(config.organizationAccountName)
    const login = encodeURIComponent(config.loginId)
    const response = await safeHttp.retryingAxios.request({
        method: 'POST',
        url: `${baseUrl(config)}/authn/${account}/${login}/authenticate`,
        headers: { 'Accept-Encoding': 'base64', 'Content-Type': 'text/plain' },
        data: config.apiKey,
    })
    const token: unknown = response.data
    if (typeof token !== 'string' || token.length === 0) {
        throw new Error('Conjur authentication did not return a token')
    }
    return { Authorization: `Token token="${token}"` }
}

const cyberarkProvider: SecretManagerProvider = {
    async checkConnection({ config }) {
        await authenticate(CyberarkConjurProviderConfigSchema.parse(config))
    },
    async getSecret({ config, path }) {
        const parsed = CyberarkConjurProviderConfigSchema.parse(config)
        const headers = await authenticate(parsed)
        const account = encodeURIComponent(parsed.organizationAccountName)
        const response = await safeHttp.retryingAxios.request({
            method: 'GET',
            url: `${baseUrl(parsed)}/secrets/${account}/variable/${encodeURIComponent(path)}`,
            headers,
            responseType: 'text',
            transformResponse: (data: unknown) => data,
        })
        const value: unknown = response.data
        if (typeof value !== 'string') {
            throw new Error('Conjur did not return a string value')
        }
        return value
    },
    async disconnect() {
        // Tokens are short-lived: nothing to revoke.
    },
}

export { cyberarkProvider }
