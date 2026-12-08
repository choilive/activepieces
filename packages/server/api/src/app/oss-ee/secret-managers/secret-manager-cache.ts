import { createHash } from 'crypto'
import { isNil } from '@activepieces/core-utils'
import { distributedStore, redisConnections } from '../../database/redis-connections'
import { EncryptedObject, encryptUtils } from '../../helper/encryption'

const TTL_IN_SECONDS = 60 * 60
const KEY_PREFIX = 'secret-manager'

function connectionPrefix({ platformId, connectionId }: ConnectionParams): string {
    return `${KEY_PREFIX}:${platformId}:${connectionId}:`
}

function statusKey(params: ConnectionParams): string {
    return `${connectionPrefix(params)}status`
}

function secretKey({ platformId, connectionId, path }: SecretParams): string {
    const pathHash = createHash('sha256').update(path).digest('hex')
    return `${connectionPrefix({ platformId, connectionId })}secret:${pathHash}`
}

async function scanKeys(pattern: string): Promise<string[]> {
    const redis = await redisConnections.useExisting()
    const keys: string[] = []
    let cursor = '0'
    do {
        const [nextCursor, batch] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 200)
        keys.push(...batch)
        cursor = nextCursor
    } while (cursor !== '0')
    return keys
}

export const secretManagerCache = {
    async getConnected(params: ConnectionParams): Promise<boolean | null> {
        return distributedStore.get<boolean>(statusKey(params))
    },
    async setConnected(params: ConnectionParams): Promise<void> {
        await distributedStore.put(statusKey(params), true, TTL_IN_SECONDS)
    },
    async getSecret(params: SecretParams): Promise<string | null> {
        const encrypted = await distributedStore.get<EncryptedObject>(secretKey(params))
        if (isNil(encrypted)) {
            return null
        }
        return encryptUtils.decryptString(encrypted)
    },
    async setSecret({ value, ...params }: SecretParams & { value: string }): Promise<void> {
        const encrypted = await encryptUtils.encryptString(value)
        await distributedStore.put(secretKey(params), encrypted, TTL_IN_SECONDS)
    },
    async invalidateConnectionEntries({ platformId, connectionId }: { platformId: string, connectionId?: string }): Promise<void> {
        const pattern = isNil(connectionId)
            ? `${KEY_PREFIX}:${platformId}:*`
            : `${connectionPrefix({ platformId, connectionId })}*`
        const keys = await scanKeys(pattern)
        await distributedStore.delete(keys)
    },
}

type ConnectionParams = {
    platformId: string
    connectionId: string
}

type SecretParams = ConnectionParams & {
    path: string
}
