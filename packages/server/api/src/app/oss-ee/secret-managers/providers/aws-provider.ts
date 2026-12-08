import { AWSProviderConfig, AWSProviderConfigSchema } from '@activepieces/shared'
import { GetSecretValueCommand, ListSecretsCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager'
import { SecretManagerProvider } from './provider'

function createClient(config: AWSProviderConfig): SecretsManagerClient {
    return new SecretsManagerClient({
        region: config.region,
        credentials: {
            accessKeyId: config.accessKeyId,
            secretAccessKey: config.secretAccessKey,
        },
    })
}

const awsProvider: SecretManagerProvider = {
    async checkConnection({ config }) {
        const client = createClient(AWSProviderConfigSchema.parse(config))
        await client.send(new ListSecretsCommand({ MaxResults: 1 }))
    },
    async getSecret({ config, path }) {
        const client = createClient(AWSProviderConfigSchema.parse(config))
        const separatorIndex = path.indexOf(':')
        const secretName = separatorIndex === -1 ? path : path.slice(0, separatorIndex)
        const response = await client.send(new GetSecretValueCommand({ SecretId: secretName }))
        const secretString = response.SecretString
        if (typeof secretString !== 'string') {
            throw new Error('Secret has no string value')
        }
        if (separatorIndex === -1) {
            return secretString
        }
        const jsonKey = path.slice(separatorIndex + 1)
        const parsed: unknown = JSON.parse(secretString)
        if (typeof parsed !== 'object' || parsed === null || !(jsonKey in parsed)) {
            throw new Error(`Key "${jsonKey}" was not found in the secret`)
        }
        const value: unknown = Reflect.get(parsed, jsonKey)
        return typeof value === 'string' ? value : JSON.stringify(value)
    },
    async disconnect() {
        // Static credentials: nothing to revoke.
    },
}

export { awsProvider }
