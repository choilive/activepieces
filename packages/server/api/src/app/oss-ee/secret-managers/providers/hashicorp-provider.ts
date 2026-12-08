import { ActivepiecesError, ErrorCode, isNil } from '@activepieces/core-utils'
import { safeHttp } from '@activepieces/server-utils'
import { HashicorpProviderConfig, HashicorpProviderConfigSchema } from '@activepieces/shared'
import { SecretManagerProvider } from './provider'

const MIN_PATH_SEGMENTS = 3

async function validatePathFormat(path: string): Promise<void> {
    if (path.split('/').length < MIN_PATH_SEGMENTS) {
        throw new ActivepiecesError({
            code: ErrorCode.VALIDATION,
            params: {
                message: 'Invalid HashiCorp Vault secret path, expected format: mount/data/secret-path/key',
            },
        })
    }
}

function baseUrl(config: HashicorpProviderConfig): string {
    return config.url.replace(/\/+$/, '')
}

function namespaceHeaders(config: HashicorpProviderConfig): Record<string, string> {
    return isNil(config.namespace) || config.namespace === '' ? {} : { 'X-Vault-Namespace': config.namespace }
}

async function login(config: HashicorpProviderConfig): Promise<Record<string, string>> {
    const response = await safeHttp.retryingAxios.request({
        method: 'POST',
        url: `${baseUrl(config)}/v1/auth/approle/login`,
        headers: namespaceHeaders(config),
        data: { role_id: config.roleId, secret_id: config.secretId },
    })
    const token: unknown = response.data?.auth?.client_token
    if (typeof token !== 'string') {
        throw new Error('Vault login did not return a token')
    }
    return { ...namespaceHeaders(config), 'X-Vault-Token': token }
}

const hashicorpProvider: SecretManagerProvider = {
    async checkConnection({ config }) {
        const parsed = HashicorpProviderConfigSchema.parse(config)
        const headers = await login(parsed)
        await safeHttp.retryingAxios.request({
            method: 'GET',
            url: `${baseUrl(parsed)}/v1/sys/mounts`,
            headers,
        })
    },
    async getSecret({ config, path }) {
        const parsed = HashicorpProviderConfigSchema.parse(config)
        await validatePathFormat(path)
        const segments = path.split('/')
        const key = segments[segments.length - 1]
        const apiPath = segments.slice(0, -1).join('/')
        const headers = await login(parsed)
        const response = await safeHttp.retryingAxios.request({
            method: 'GET',
            url: `${baseUrl(parsed)}/v1/${apiPath}`,
            headers,
        })
        const value: unknown = response.data?.data?.data?.[key]
        if (typeof value !== 'string') {
            throw new Error(`Key "${key}" was not found in the secret or is not a string`)
        }
        return value
    },
    async disconnect({ config }) {
        const parsed = HashicorpProviderConfigSchema.parse(config)
        const headers = await login(parsed)
        await safeHttp.retryingAxios.request({
            method: 'POST',
            url: `${baseUrl(parsed)}/v1/auth/token/revoke-self`,
            headers,
        })
    },
}

export { hashicorpProvider, validatePathFormat }
