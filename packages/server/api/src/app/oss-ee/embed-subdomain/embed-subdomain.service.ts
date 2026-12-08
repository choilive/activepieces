import { ActivepiecesError, apId, ErrorCode, isNil, tryCatch } from '@activepieces/core-utils'
import { EmbedSubdomain, EmbedSubdomainStatus, PlatformId } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { repoFactory } from '../../core/db/repo-factory'
import { system } from '../../helper/system/system'
import { AppSystemProp } from '../../helper/system/system-props'
import { platformService } from '../../platform/platform.service'
import { CloudflareConfig, cloudflareCustomHostnames } from './embed-subdomain.cloudflare'
import { embedSubdomainEntity } from './embed-subdomain.entities'

const embedSubdomainRepo = repoFactory(embedSubdomainEntity)
const PG_UNIQUE_VIOLATION = '23505'

export const embedSubdomainService = (log: FastifyBaseLogger): EmbedSubdomainService => ({
    async getByHostname({ hostname }: { hostname: string }): Promise<EmbedSubdomain | null> {
        return embedSubdomainRepo().findOneBy({ hostname: normalizeHostname(hostname) })
    },

    async getActiveForPlatform({ platformId }: { platformId: PlatformId }): Promise<EmbedSubdomain | null> {
        return embedSubdomainRepo().findOneBy({ platformId, status: EmbedSubdomainStatus.ACTIVE })
    },

    async getForPlatform({ platformId }: { platformId: PlatformId }): Promise<EmbedSubdomain | null> {
        const record = await embedSubdomainRepo().findOneBy({ platformId })
        if (isNil(record)) {
            return null
        }
        return refreshIfPending({ record, log })
    },

    async upsert({ platformId, hostname }: { platformId: PlatformId, hostname: string }): Promise<EmbedSubdomain> {
        const config = cloudflareCustomHostnames.getConfig()
        if (isNil(config)) {
            throw invalidDomain('Custom embed domains are not available on this instance')
        }
        const existing = await embedSubdomainRepo().findOneBy({ platformId })
        if (existing?.hostname === hostname) {
            return refreshIfPending({ record: existing, log })
        }
        assertNotInstanceHost({ hostname })
        const owner = await embedSubdomainRepo().findOneBy({ hostname })
        if (!isNil(owner)) {
            throw hostnameTaken()
        }

        const result = await cloudflareCustomHostnames.createCustomHostname({ config, hostname })
        const state = cloudflareCustomHostnames.toState({ config, hostname, result })
        const { error } = await tryCatch(() => embedSubdomainRepo().save({
            id: existing?.id ?? apId(),
            platformId,
            hostname,
            cloudflareId: result.id,
            status: state.status,
            verificationRecords: state.verificationRecords,
        }))
        if (!isNil(error)) {
            await deleteProviderHostname({ config, id: result.id, log })
            throw isUniqueViolation(error) ? hostnameTaken() : error
        }
        if (!isNil(existing)) {
            await deleteProviderHostname({ config, id: existing.cloudflareId, log })
        }
        return embedSubdomainRepo().findOneByOrFail({ platformId })
    },

    async addAllowedEmbedOrigins({ platformId, origins }: { platformId: PlatformId, origins: string[] }): Promise<string[]> {
        const platform = await platformService(log).getOneOrThrow(platformId)
        const allowedEmbedOrigins = Array.from(new Set([...(platform.allowedEmbedOrigins ?? []), ...origins]))
        await platformService(log).update({ id: platformId, allowedEmbedOrigins })
        return allowedEmbedOrigins
    },
})

async function refreshIfPending({ record, log }: { record: EmbedSubdomain, log: FastifyBaseLogger }): Promise<EmbedSubdomain> {
    const config = cloudflareCustomHostnames.getConfig()
    if (record.status !== EmbedSubdomainStatus.PENDING_VERIFICATION || isNil(config)) {
        return record
    }
    const { data: result, error } = await tryCatch(() => cloudflareCustomHostnames.getCustomHostname({ config, id: record.cloudflareId }))
    if (!isNil(error) || isNil(result)) {
        log.warn({ error, platform: { id: record.platformId } }, 'Failed to refresh embed subdomain state')
        return record
    }
    const state = cloudflareCustomHostnames.toState({ config, hostname: record.hostname, result })
    await embedSubdomainRepo().update({ id: record.id, platformId: record.platformId }, state)
    return { ...record, ...state }
}

async function deleteProviderHostname({ config, id, log }: { config: CloudflareConfig, id: string, log: FastifyBaseLogger }): Promise<void> {
    const { error } = await tryCatch(() => cloudflareCustomHostnames.deleteCustomHostname({ config, id }))
    if (!isNil(error)) {
        log.warn({ error }, 'Failed to delete custom hostname at the provider')
    }
}

function normalizeHostname(hostname: string): string {
    return hostname.toLowerCase().replace(/:\d+$/, '')
}

function assertNotInstanceHost({ hostname }: { hostname: string }): void {
    const frontendUrl = system.get(AppSystemProp.FRONTEND_URL)
    if (isNil(frontendUrl)) {
        return
    }
    const { data: instanceHost } = tryCatchHost(frontendUrl)
    if (!isNil(instanceHost) && (hostname === instanceHost || hostname.endsWith(`.${instanceHost}`))) {
        throw invalidDomain('This domain cannot be used because it belongs to this instance')
    }
}

function tryCatchHost(url: string): { data: string | null } {
    try {
        return { data: new URL(url).hostname.toLowerCase() }
    }
    catch {
        return { data: null }
    }
}

function isUniqueViolation(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === PG_UNIQUE_VIOLATION
}

function hostnameTaken(): ActivepiecesError {
    return invalidDomain('This domain is already in use by another platform')
}

function invalidDomain(message: string): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.INVALID_CUSTOM_DOMAIN,
        params: { message },
    })
}

export type EmbedSubdomainService = {
    getByHostname: (params: { hostname: string }) => Promise<EmbedSubdomain | null>
    getActiveForPlatform: (params: { platformId: PlatformId }) => Promise<EmbedSubdomain | null>
    getForPlatform: (params: { platformId: PlatformId }) => Promise<EmbedSubdomain | null>
    upsert: (params: { platformId: PlatformId, hostname: string }) => Promise<EmbedSubdomain>
    addAllowedEmbedOrigins: (params: { platformId: PlatformId, origins: string[] }) => Promise<string[]>
}
