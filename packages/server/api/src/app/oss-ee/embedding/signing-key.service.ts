import { generateKeyPair } from 'node:crypto'
import { promisify } from 'node:util'
import { ActivepiecesError, apId, ErrorCode, isNil } from '@activepieces/core-utils'
import { AddSigningKeyRequestBody, AddSigningKeyResponse, KeyAlgorithm, SeekPage, SigningKey } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { repoFactory } from '../../core/db/repo-factory'
import { signingKeyEntity } from './embedding.entities'

const RSA_MODULUS_LENGTH = 4096

const signingKeyRepo = repoFactory<SigningKey>(signingKeyEntity)
const generateKeyPairAsync = promisify(generateKeyPair)

export const signingKeyService = (_log: FastifyBaseLogger) => ({
    async add({ platformId, displayName }: AddParams): Promise<AddSigningKeyResponse> {
        const { publicKey, privateKey } = await generateKeyPairAsync('rsa', {
            modulusLength: RSA_MODULUS_LENGTH,
            publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
            privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
        })
        const saved = await signingKeyRepo().save({
            id: apId(),
            platformId,
            displayName,
            publicKey,
            algorithm: KeyAlgorithm.RSA,
        })
        return { ...saved, privateKey }
    },

    async list({ platformId }: { platformId: string }): Promise<SeekPage<SigningKey>> {
        const data = await signingKeyRepo().find({ where: { platformId }, order: { created: 'DESC' } })
        return { data, next: null, previous: null }
    },

    async getOneOrThrow({ platformId, id }: IdParams): Promise<SigningKey> {
        const key = await signingKeyRepo().findOneBy({ platformId, id })
        if (isNil(key)) {
            throw notFound({ id })
        }
        return key
    },

    // The platform is unknown until the key is resolved (token exchange), so this lookup is intentionally unscoped.
    async getByIdUnscoped({ id }: { id: string }): Promise<SigningKey | null> {
        return signingKeyRepo().findOneBy({ id })
    },

    async delete({ platformId, id }: IdParams): Promise<void> {
        const result = await signingKeyRepo().delete({ platformId, id })
        if (result.affected === 0) {
            throw notFound({ id })
        }
    },
})

function notFound({ id }: { id: string }): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.ENTITY_NOT_FOUND,
        params: { entityType: 'signing_key', entityId: id },
    })
}

type AddParams = AddSigningKeyRequestBody & { platformId: string }

type IdParams = {
    platformId: string
    id: string
}
