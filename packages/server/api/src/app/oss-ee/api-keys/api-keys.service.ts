import { ActivepiecesError, apId, ErrorCode, isNil, secureApId } from '@activepieces/core-utils'
import { cryptoUtils } from '@activepieces/server-utils'
import { ApiKey, ApiKeyResponseWithoutValue, ApiKeyResponseWithValue, SeekPage } from '@activepieces/shared'
import dayjs from 'dayjs'
import { repoFactory } from '../../core/db/repo-factory'
import { apiKeyEntity } from './api-keys.entities'

const apiKeyRepo = repoFactory(apiKeyEntity)

const KEY_PREFIX = 'sk-'
const RANDOM_PART_LENGTH = 61
const TRUNCATED_LENGTH = 4

function generateApiKey(): { secret: string, secretHashed: string, secretTruncated: string } {
    const secret = `${KEY_PREFIX}${secureApId(RANDOM_PART_LENGTH)}`
    return {
        secret,
        secretHashed: cryptoUtils.hashSHA256(secret),
        secretTruncated: secret.slice(-TRUNCATED_LENGTH),
    }
}

async function create({ platformId, displayName }: CreateParams): Promise<ApiKeyResponseWithValue> {
    const { secret, secretHashed, secretTruncated } = generateApiKey()
    const saved = await apiKeyRepo().save({
        id: apId(),
        platformId,
        displayName,
        hashedValue: secretHashed,
        truncatedValue: secretTruncated,
        lastUsedAt: null,
    })
    return {
        id: saved.id,
        created: saved.created,
        updated: saved.updated,
        platformId: saved.platformId,
        displayName: saved.displayName,
        truncatedValue: saved.truncatedValue,
        lastUsedAt: saved.lastUsedAt,
        value: secret,
    }
}

async function list({ platformId }: ListParams): Promise<SeekPage<ApiKeyResponseWithoutValue>> {
    const keys = await apiKeyRepo().find({
        where: { platformId },
        order: { created: 'DESC' },
    })
    return {
        data: keys.map(toResponseWithoutValue),
        next: null,
        previous: null,
    }
}

async function deleteOrThrow({ platformId, id }: DeleteParams): Promise<void> {
    const apiKey = await apiKeyRepo().findOneBy({ id, platformId })
    if (isNil(apiKey)) {
        throw new ActivepiecesError({
            code: ErrorCode.ENTITY_NOT_FOUND,
            params: {
                message: `Api key ${id} is not found`,
            },
        })
    }
    await apiKeyRepo().delete({ id, platformId })
}

// Deliberately not platform-scoped: the key itself identifies the platform.
async function getByValue({ value }: GetByValueParams): Promise<ApiKey | null> {
    const apiKey = await apiKeyRepo().findOneBy({ hashedValue: cryptoUtils.hashSHA256(value) })
    if (isNil(apiKey)) {
        return null
    }
    const lastUsedAt = dayjs().toISOString()
    await apiKeyRepo().update({ id: apiKey.id }, { lastUsedAt })
    return { ...apiKey, lastUsedAt }
}

function toResponseWithoutValue({ hashedValue: _hashedValue, ...rest }: ApiKey): ApiKeyResponseWithoutValue {
    return rest
}

export const apiKeysService = {
    create,
    list,
    deleteOrThrow,
    getByValue,
    generateApiKey,
}

type CreateParams = {
    platformId: string
    displayName: string
}

type ListParams = {
    platformId: string
}

type DeleteParams = {
    platformId: string
    id: string
}

type GetByValueParams = {
    value: string
}
