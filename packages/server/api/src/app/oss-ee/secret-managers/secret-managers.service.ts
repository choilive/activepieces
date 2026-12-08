import { ActivepiecesError, apId, ErrorCode, isNil, tryCatch } from '@activepieces/core-utils'
import {
    ConnectSecretManagerRequest,
    SecretManagerConnection,
    SecretManagerConnectionScope,
    SecretManagerConnectionWithStatus,
    SecretManagerFieldsSeparator,
    SecretManagerProviderId,
} from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { In } from 'typeorm'
import { z } from 'zod'
import { repoFactory } from '../../core/db/repo-factory'
import { encryptUtils } from '../../helper/encryption'
import { projectRepo } from '../../project/project-repo'
import { awsProvider } from './providers/aws-provider'
import { cyberarkProvider } from './providers/cyberark-provider'
import { hashicorpProvider } from './providers/hashicorp-provider'
import { onePasswordProvider } from './providers/onepassword-provider'
import { SecretManagerProvider } from './providers/provider'
import { secretManagerCache } from './secret-manager-cache'
import { secretManagerConnectionEntity, SecretManagerConnectionRow } from './secret-managers.entities'

const connectionRepo = repoFactory(secretManagerConnectionEntity)

const providers: Record<SecretManagerProviderId, SecretManagerProvider> = {
    [SecretManagerProviderId.HASHICORP]: hashicorpProvider,
    [SecretManagerProviderId.AWS]: awsProvider,
    [SecretManagerProviderId.CYBERARK]: cyberarkProvider,
    [SecretManagerProviderId.ONEPASSWORD]: onePasswordProvider,
}

function parseReference(key: string): { connectionId: string, path: string } | null {
    if (!key.startsWith('{{') || !key.endsWith('}}')) {
        return null
    }
    const inner = key.slice(2, -2)
    const separatorIndex = inner.indexOf(SecretManagerFieldsSeparator)
    if (separatorIndex === -1) {
        return null
    }
    return {
        connectionId: inner.slice(0, separatorIndex),
        path: inner.slice(separatorIndex + SecretManagerFieldsSeparator.length),
    }
}

function containsSecretManagerReference(value: unknown): boolean {
    if (typeof value === 'string') {
        return parseReference(value) !== null
    }
    if (Array.isArray(value)) {
        return value.some(containsSecretManagerReference)
    }
    if (typeof value === 'object' && value !== null) {
        return Object.values(value).some(containsSecretManagerReference)
    }
    return false
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error)
}

function getProvider(providerId: string): SecretManagerProvider | undefined {
    const id = Object.values(SecretManagerProviderId).find((candidate) => candidate === providerId)
    return isNil(id) ? undefined : providers[id]
}

function toConnection(row: SecretManagerConnectionRow): SecretManagerConnection {
    const base = {
        id: row.id,
        created: row.created,
        updated: row.updated,
        platformId: row.platformId,
        providerId: z.enum(SecretManagerProviderId).parse(row.providerId),
        name: row.name,
    }
    if (row.scope === SecretManagerConnectionScope.PROJECT) {
        return { ...base, scope: SecretManagerConnectionScope.PROJECT, projectIds: row.projectIds ?? [] }
    }
    return { ...base, scope: SecretManagerConnectionScope.PLATFORM }
}

async function assertProjectsBelongToPlatform({ projectIds, platformId }: { projectIds: string[], platformId: string }): Promise<void> {
    const count = await projectRepo().countBy({ id: In(projectIds), platformId })
    if (count !== new Set(projectIds).size) {
        throw new ActivepiecesError({
            code: ErrorCode.ENTITY_NOT_FOUND,
            params: { entityType: 'Project' },
        })
    }
}

export const secretManagersService = (log: FastifyBaseLogger): SecretManagersService => {
    async function checkConnectionOrThrow({ providerId, config }: { providerId: SecretManagerProviderId, config: unknown }): Promise<void> {
        const { error } = await tryCatch(() => providers[providerId].checkConnection({ config }))
        if (error) {
            throw new ActivepiecesError({
                code: ErrorCode.SECRET_MANAGER_CONNECTION_FAILED,
                params: { message: errorMessage(error), provider: providerId },
            })
        }
    }

    async function isConnected({ row }: { row: SecretManagerConnectionRow }): Promise<boolean> {
        const provider = getProvider(row.providerId)
        if (isNil(row.auth) || isNil(provider)) {
            return false
        }
        const auth = row.auth
        const key = { platformId: row.platformId, connectionId: row.id }
        if (await secretManagerCache.getConnected(key) === true) {
            return true
        }
        const { error } = await tryCatch(async () => {
            const config = await encryptUtils.decryptObject<unknown>(auth)
            await provider.checkConnection({ config })
        })
        if (error) {
            log.warn({ connection: { id: row.id } }, 'secret manager connectivity check failed')
            return false
        }
        await secretManagerCache.setConnected(key)
        return true
    }

    async function withStatus({ row }: { row: SecretManagerConnectionRow }): Promise<SecretManagerConnectionWithStatus> {
        return {
            ...toConnection(row),
            connection: { configured: !isNil(row.auth), connected: await isConnected({ row }) },
        }
    }

    async function getOneOrThrow({ id, platformId }: { id: string, platformId: string }): Promise<SecretManagerConnectionRow> {
        const row = await connectionRepo().findOneBy({ id, platformId })
        if (isNil(row)) {
            throw new ActivepiecesError({
                code: ErrorCode.ENTITY_NOT_FOUND,
                params: { entityType: 'SecretManagerConnection', entityId: id },
            })
        }
        return row
    }

    async function fetchSecret({ connectionId, path, platformId, projectIds }: { connectionId: string, path: string, platformId: string, projectIds?: string[] }): Promise<string> {
        const row = await connectionRepo().findOneBy({ id: connectionId, platformId })
        if (isNil(row) || isNil(row.auth)) {
            throw new Error('Secret manager connection was not found')
        }
        const requested = projectIds ?? []
        if (row.scope === SecretManagerConnectionScope.PROJECT && requested.length > 0) {
            const allowed = row.projectIds ?? []
            if (!requested.every((id) => allowed.includes(id))) {
                throw new Error('Secret manager connection is not available for this project')
            }
        }
        const cached = await secretManagerCache.getSecret({ platformId, connectionId, path })
        if (!isNil(cached)) {
            return cached
        }
        const provider = getProvider(row.providerId)
        if (isNil(provider)) {
            throw new Error(`Unknown secret manager provider ${row.providerId}`)
        }
        const config = await encryptUtils.decryptObject<unknown>(row.auth)
        const value = await provider.getSecret({ config, path })
        await secretManagerCache.setSecret({ platformId, connectionId, path, value })
        return value
    }

    async function resolveString({ key, platformId, projectIds, throwOnFailure = true }: ResolveParams<string>): Promise<string> {
        const reference = parseReference(key)
        if (isNil(reference)) {
            return key
        }
        const { data, error } = await tryCatch(() => fetchSecret({ ...reference, platformId, projectIds }))
        if (error) {
            if (!throwOnFailure) {
                log.warn({ connection: { id: reference.connectionId } }, 'failed to resolve secret manager reference')
                return key
            }
            const row = await connectionRepo().findOneBy({ id: reference.connectionId, platformId })
            throw new ActivepiecesError({
                code: ErrorCode.SECRET_MANAGER_GET_SECRET_FAILED,
                params: {
                    message: errorMessage(error),
                    provider: row?.providerId ?? '',
                    request: reference,
                },
            })
        }
        return data
    }

    async function resolveObject<T>({ value, platformId, projectIds, throwOnFailure }: ResolveObjectParams<T>): Promise<T> {
        const resolved = await resolveUnknown({ value, platformId, projectIds, throwOnFailure })
        return resolved as T
    }

    async function resolveUnknown({ value, platformId, projectIds, throwOnFailure }: ResolveObjectParams<unknown>): Promise<unknown> {
        if (typeof value === 'string') {
            return resolveString({ key: value, platformId, projectIds, throwOnFailure })
        }
        if (Array.isArray(value)) {
            return Promise.all(value.map((item) => resolveUnknown({ value: item, platformId, projectIds, throwOnFailure })))
        }
        if (typeof value === 'object' && value !== null) {
            const entries = await Promise.all(
                Object.entries(value).map(async ([k, v]) => [k, await resolveUnknown({ value: v, platformId, projectIds, throwOnFailure })] as const),
            )
            return Object.fromEntries(entries)
        }
        return value
    }

    return {
        resolveString,
        resolveObject,
        async list({ platformId, projectId }: { platformId: string, projectId?: string }): Promise<SecretManagerConnectionWithStatus[]> {
            const query = connectionRepo()
                .createQueryBuilder('connection')
                .where('connection."platformId" = :platformId', { platformId })
                .orderBy('connection.created', 'DESC')
            if (!isNil(projectId)) {
                query.andWhere('(connection.scope = :platformScope OR connection."projectIds" @> :projectIds::jsonb)', {
                    platformScope: SecretManagerConnectionScope.PLATFORM,
                    projectIds: JSON.stringify([projectId]),
                })
            }
            const rows = await query.getMany()
            return Promise.all(rows.map((row) => withStatus({ row })))
        },
        async create({ platformId, request }: { platformId: string, request: ConnectSecretManagerRequest }): Promise<SecretManagerConnectionWithStatus> {
            await assertScopeProjects({ platformId, request })
            await checkConnectionOrThrow({ providerId: request.providerId, config: request.config })
            const row = await connectionRepo().save({
                id: apId(),
                platformId,
                providerId: request.providerId,
                name: request.name,
                scope: request.scope,
                projectIds: request.scope === SecretManagerConnectionScope.PROJECT ? request.projectIds : null,
                auth: await encryptUtils.encryptObject(request.config),
            })
            await secretManagerCache.invalidateConnectionEntries({ platformId, connectionId: row.id })
            return { ...toConnection(row), connection: { configured: true, connected: true } }
        },
        async update({ id, platformId, request }: { id: string, platformId: string, request: ConnectSecretManagerRequest }): Promise<SecretManagerConnectionWithStatus> {
            await getOneOrThrow({ id, platformId })
            await assertScopeProjects({ platformId, request })
            await checkConnectionOrThrow({ providerId: request.providerId, config: request.config })
            await connectionRepo().update({ id, platformId }, {
                providerId: request.providerId,
                name: request.name,
                scope: request.scope,
                projectIds: request.scope === SecretManagerConnectionScope.PROJECT ? request.projectIds : null,
                auth: await encryptUtils.encryptObject(request.config),
            })
            await secretManagerCache.invalidateConnectionEntries({ platformId, connectionId: id })
            const row = await getOneOrThrow({ id, platformId })
            return { ...toConnection(row), connection: { configured: true, connected: true } }
        },
        async delete({ id, platformId }: { id: string, platformId: string }): Promise<void> {
            const row = await getOneOrThrow({ id, platformId })
            const provider = getProvider(row.providerId)
            if (!isNil(row.auth) && !isNil(provider)) {
                const auth = row.auth
                await tryCatch(async () => {
                    const config = await encryptUtils.decryptObject<unknown>(auth)
                    await provider.disconnect({ config })
                })
            }
            await connectionRepo().delete({ id, platformId })
            await secretManagerCache.invalidateConnectionEntries({ platformId, connectionId: id })
        },
    }
}

async function assertScopeProjects({ platformId, request }: { platformId: string, request: ConnectSecretManagerRequest }): Promise<void> {
    if (request.scope === SecretManagerConnectionScope.PROJECT && !isNil(request.projectIds)) {
        await assertProjectsBelongToPlatform({ projectIds: request.projectIds, platformId })
    }
}

type ResolveParams<T> = {
    key: T
    platformId: string
    projectIds?: string[]
    throwOnFailure?: boolean
}

type ResolveObjectParams<T> = {
    value: T
    platformId: string
    projectIds?: string[]
    throwOnFailure?: boolean
}

export { containsSecretManagerReference }

type SecretManagersService = {
    resolveString: (params: ResolveParams<string>) => Promise<string>
    resolveObject: <T>(params: ResolveObjectParams<T>) => Promise<T>
    list: (params: { platformId: string, projectId?: string }) => Promise<SecretManagerConnectionWithStatus[]>
    create: (params: { platformId: string, request: ConnectSecretManagerRequest }) => Promise<SecretManagerConnectionWithStatus>
    update: (params: { id: string, platformId: string, request: ConnectSecretManagerRequest }) => Promise<SecretManagerConnectionWithStatus>
    delete: (params: { id: string, platformId: string }) => Promise<void>
}
