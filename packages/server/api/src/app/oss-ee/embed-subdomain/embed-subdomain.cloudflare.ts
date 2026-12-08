import { ActivepiecesError, ErrorCode, isNil } from '@activepieces/core-utils'
import { safeHttp } from '@activepieces/server-utils'
import { EmbedSubdomainStatus, EmbedVerificationRecord, EmbedVerificationRecordPurpose, EmbedVerificationRecordType } from '@activepieces/shared'
import { AxiosError } from 'axios'
import { z } from 'zod'
import { system } from '../../helper/system/system'
import { AppSystemProp } from '../../helper/system/system-props'

const DEFAULT_API_BASE = 'https://api.cloudflare.com/client/v4'
const FAILED_HOSTNAME_STATUSES = ['blocked', 'moved', 'deleted']
const FAILED_SSL_STATUSES = ['validation_timed_out', 'issuance_timed_out', 'deleted']

const CustomHostnameResult = z.object({
    id: z.string(),
    status: z.string().nullish(),
    ownership_verification: z.object({
        name: z.string(),
        value: z.string(),
    }).nullish(),
    ssl: z.object({
        status: z.string().nullish(),
        validation_records: z.array(z.object({
            txt_name: z.string().nullish(),
            txt_value: z.string().nullish(),
        })).nullish(),
    }).nullish(),
})
type CustomHostnameResult = z.infer<typeof CustomHostnameResult>

const CloudflareEnvelope = z.object({
    result: CustomHostnameResult.nullish(),
})

const CloudflareErrorBody = z.object({
    errors: z.array(z.object({ message: z.string() })).optional(),
})

function getConfig(): CloudflareConfig | null {
    const token = system.get(AppSystemProp.CLOUDFLARE_API_TOKEN)
    const zoneId = system.get(AppSystemProp.CLOUDFLARE_ZONE_ID)
    const fallbackOrigin = system.get(AppSystemProp.CLOUDFLARE_SAAS_FALLBACK_ORIGIN)
    if (isBlank(token) || isBlank(zoneId) || isBlank(fallbackOrigin)) {
        return null
    }
    const apiBase = system.get(AppSystemProp.CLOUDFLARE_API_BASE)
    return { token, zoneId, fallbackOrigin, apiBase: isBlank(apiBase) ? DEFAULT_API_BASE : apiBase }
}

async function createCustomHostname({ config, hostname }: { config: CloudflareConfig, hostname: string }): Promise<CustomHostnameResult> {
    const body = await call({
        config,
        method: 'POST',
        path: '/custom_hostnames',
        data: { hostname, ssl: { method: 'txt', type: 'dv' } },
    })
    return parseResult(body)
}

async function getCustomHostname({ config, id }: { config: CloudflareConfig, id: string }): Promise<CustomHostnameResult> {
    const body = await call({ config, method: 'GET', path: `/custom_hostnames/${encodeURIComponent(id)}` })
    return parseResult(body)
}

async function deleteCustomHostname({ config, id }: { config: CloudflareConfig, id: string }): Promise<void> {
    await call({ config, method: 'DELETE', path: `/custom_hostnames/${encodeURIComponent(id)}` })
}

function toState({ config, hostname, result }: { config: CloudflareConfig, hostname: string, result: CustomHostnameResult }): ProviderState {
    const hostnameStatus = result.status ?? ''
    const sslStatus = result.ssl?.status ?? ''
    if (hostnameStatus === 'active' && sslStatus === 'active') {
        return { status: EmbedSubdomainStatus.ACTIVE, verificationRecords: [] }
    }
    const failed = FAILED_HOSTNAME_STATUSES.includes(hostnameStatus) || FAILED_SSL_STATUSES.includes(sslStatus)
    const ownership = result.ownership_verification
    const ownershipRecords: EmbedVerificationRecord[] = isNil(ownership) ? [] : [{
        type: EmbedVerificationRecordType.TXT,
        name: ownership.name,
        value: ownership.value,
        purpose: EmbedVerificationRecordPurpose.OWNERSHIP,
    }]
    const sslRecords: EmbedVerificationRecord[] = (result.ssl?.validation_records ?? []).flatMap((record) => {
        if (isBlank(record.txt_name) || isBlank(record.txt_value)) {
            return []
        }
        return [{
            type: EmbedVerificationRecordType.TXT,
            name: record.txt_name,
            value: record.txt_value,
            purpose: EmbedVerificationRecordPurpose.SSL,
        }]
    })
    return {
        status: failed ? EmbedSubdomainStatus.FAILED : EmbedSubdomainStatus.PENDING_VERIFICATION,
        verificationRecords: [
            {
                type: EmbedVerificationRecordType.CNAME,
                name: hostname,
                value: config.fallbackOrigin,
                purpose: EmbedVerificationRecordPurpose.HOSTNAME,
            },
            ...ownershipRecords,
            ...sslRecords,
        ],
    }
}

async function call({ config, method, path, data }: CallParams): Promise<unknown> {
    try {
        const response = await safeHttp.axios.request({
            method,
            url: `${config.apiBase}/zones/${encodeURIComponent(config.zoneId)}${path}`,
            headers: { Authorization: `Bearer ${config.token}` },
            data,
        })
        return response.data
    }
    catch (e) {
        throw new ActivepiecesError({
            code: ErrorCode.INVALID_CUSTOM_DOMAIN,
            params: { message: extractErrorMessage(e) },
        })
    }
}

function parseResult(body: unknown): CustomHostnameResult {
    const parsed = CloudflareEnvelope.safeParse(body)
    if (!parsed.success || isNil(parsed.data.result)) {
        throw new ActivepiecesError({
            code: ErrorCode.INVALID_CUSTOM_DOMAIN,
            params: { message: 'Unexpected response from the custom hostname provider' },
        })
    }
    return parsed.data.result
}

function extractErrorMessage(e: unknown): string {
    if (e instanceof AxiosError) {
        const parsed = CloudflareErrorBody.safeParse(e.response?.data)
        const message = parsed.success ? parsed.data.errors?.[0]?.message : undefined
        return message ?? e.message
    }
    return 'Failed to reach the custom hostname provider'
}

function isBlank(value: string | null | undefined): value is '' | null | undefined {
    return isNil(value) || value.length === 0
}

export const cloudflareCustomHostnames = {
    getConfig,
    createCustomHostname,
    getCustomHostname,
    deleteCustomHostname,
    toState,
}

export type CloudflareConfig = {
    token: string
    zoneId: string
    fallbackOrigin: string
    apiBase: string
}

type ProviderState = {
    status: EmbedSubdomainStatus
    verificationRecords: EmbedVerificationRecord[]
}

type CallParams = {
    config: CloudflareConfig
    method: 'GET' | 'POST' | 'DELETE'
    path: string
    data?: unknown
}
