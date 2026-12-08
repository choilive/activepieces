import { Client, createClient } from '@1password/sdk'
import { OnePasswordProviderConfig, OnePasswordProviderConfigSchema } from '@activepieces/shared'
import { SecretManagerProvider } from './provider'

const SECRET_REFERENCE_PREFIX = 'op://'

async function createOnePasswordClient(config: OnePasswordProviderConfig): Promise<Client> {
    return createClient({
        auth: config.serviceAccountToken,
        integrationName: 'Activepieces',
        integrationVersion: '1.0.0',
    })
}

const onePasswordProvider: SecretManagerProvider = {
    async checkConnection({ config }) {
        const client = await createOnePasswordClient(OnePasswordProviderConfigSchema.parse(config))
        await client.vaults.list()
    },
    async getSecret({ config, path }) {
        if (!path.startsWith(SECRET_REFERENCE_PREFIX)) {
            throw new Error('1Password secret reference must start with op://')
        }
        const client = await createOnePasswordClient(OnePasswordProviderConfigSchema.parse(config))
        return client.secrets.resolve(path)
    },
    async disconnect() {
        // Service account tokens are managed in 1Password: nothing to revoke.
    },
}

export { onePasswordProvider }
