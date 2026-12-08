import { ActivepiecesError, ErrorCode, isNil } from '@activepieces/core-utils'
import { PiecesFilterType } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { z } from 'zod'
import { JwtSignAlgorithm, jwtUtils } from '../../helper/jwt-utils'
import { signingKeyService } from './signing-key.service'

const DEFAULT_ROLE = 'Editor'

const commonFields = {
    externalUserId: z.string(),
    externalProjectId: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    role: z.string().optional(),
    projectDisplayName: z.string().optional(),
    concurrencyPoolKey: z.string().optional(),
    concurrencyPoolLimit: z.number().optional(),
}

const ExternalTokenPayloadV4 = z.object({
    ...commonFields,
    version: z.literal('v4'),
    pieceSet: z.string(),
})

const ExternalTokenPayloadV3 = z.object({
    ...commonFields,
    version: z.literal('v3'),
    piecesFilterType: z.nativeEnum(PiecesFilterType).optional(),
    piecesTags: z.array(z.string()).optional(),
})

const ExternalTokenPayloadV2 = z.object({
    ...commonFields,
    pieces: z.object({
        filterType: z.nativeEnum(PiecesFilterType),
        tags: z.array(z.string()),
    }).optional(),
})

// Order matters: v2 has no discriminator and would strip-and-accept a v3/v4 token.
const ExternalTokenPayload = z.union([ExternalTokenPayloadV4, ExternalTokenPayloadV3, ExternalTokenPayloadV2])

async function extract({ externalAccessToken, log }: { externalAccessToken: string, log: FastifyBaseLogger }): Promise<ExternalPrincipal> {
    const decoded = decodeHeader({ jwt: externalAccessToken })
    const kid = decoded?.header.kid
    if (isNil(kid)) {
        throw invalidToken({ message: 'external token is malformed or has no kid' })
    }
    const signingKey = await signingKeyService(log).getByIdUnscoped({ id: kid })
    if (isNil(signingKey)) {
        throw invalidToken({ message: `signing key not found signingKeyId=${kid}` })
    }
    const verified = await verify({ jwt: externalAccessToken, key: signingKey.publicKey })
    const parsed = ExternalTokenPayload.safeParse(verified)
    if (!parsed.success) {
        throw invalidToken({ message: 'external token payload is invalid' })
    }
    return toPrincipal({ payload: parsed.data, platformId: signingKey.platformId })
}

function decodeHeader({ jwt }: { jwt: string }): { header: { kid?: string } } | null {
    try {
        return jwtUtils.decode<unknown>({ jwt })
    }
    catch {
        return null
    }
}

async function verify({ jwt, key }: { jwt: string, key: string }): Promise<unknown> {
    try {
        return await jwtUtils.decodeAndVerify<unknown>({ jwt, key, algorithm: JwtSignAlgorithm.RS256, issuer: null })
    }
    catch (error) {
        throw invalidToken({ message: error instanceof Error ? error.message : 'external token verification failed' })
    }
}

function toPrincipal({ payload, platformId }: { payload: ExternalTokenPayload, platformId: string }): ExternalPrincipal {
    const base = {
        platformId,
        externalUserId: payload.externalUserId,
        externalProjectId: payload.externalProjectId,
        externalFirstName: payload.firstName,
        externalLastName: payload.lastName,
        projectRole: payload.role ?? DEFAULT_ROLE,
        projectDisplayName: payload.projectDisplayName,
        concurrencyPoolKey: payload.concurrencyPoolKey,
        concurrencyPoolLimit: payload.concurrencyPoolLimit,
    }
    if ('pieceSet' in payload) {
        return { ...base, pieces: { filterType: PiecesFilterType.NONE, tags: [] }, pieceSetKey: payload.pieceSet }
    }
    if ('version' in payload) {
        const filterType = payload.piecesFilterType ?? PiecesFilterType.NONE
        const tags = payload.piecesTags ?? []
        return { ...base, pieces: { filterType, tags }, pieceSetKey: firstTagIfAllowed({ filterType, tags }) }
    }
    const pieces = payload.pieces ?? { filterType: PiecesFilterType.NONE, tags: [] }
    return { ...base, pieces, pieceSetKey: firstTagIfAllowed({ filterType: pieces.filterType, tags: pieces.tags }) }
}

function firstTagIfAllowed({ filterType, tags }: { filterType: PiecesFilterType, tags: string[] }): string | null {
    return filterType === PiecesFilterType.ALLOWED ? tags[0] ?? null : null
}

function invalidToken({ message }: { message: string }): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.INVALID_BEARER_TOKEN,
        params: { message },
    })
}

export const externalTokenExtractor = { extract }

export type ExternalTokenPayload = z.infer<typeof ExternalTokenPayload>

export type ExternalPrincipal = {
    platformId: string
    externalUserId: string
    externalProjectId: string
    externalFirstName: string
    externalLastName: string
    projectRole: string
    projectDisplayName?: string
    pieces: { filterType: PiecesFilterType, tags: string[] }
    pieceSetKey: string | null
    concurrencyPoolKey?: string
    concurrencyPoolLimit?: number
}
