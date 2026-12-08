import { Platform, SigningKey } from '@activepieces/shared'
import { EntitySchema } from 'typeorm'
import { ApIdSchema, BaseColumnSchemaPart } from '../../database/database-common'

type SigningKeySchema = SigningKey & {
    platform: Platform
}

const signingKeyEntity = new EntitySchema<SigningKeySchema>({
    name: 'signing_key',
    columns: {
        ...BaseColumnSchemaPart,
        displayName: { type: String, nullable: false },
        platformId: { ...ApIdSchema, nullable: false },
        publicKey: { type: String, nullable: false },
        algorithm: { type: String, nullable: false },
    },
    relations: {
        platform: {
            type: 'many-to-one',
            target: 'platform',
            onDelete: 'RESTRICT',
            onUpdate: 'RESTRICT',
            joinColumn: {
                name: 'platformId',
                foreignKeyConstraintName: 'fk_signing_key_platform_id',
            },
        },
    },
})

export const embeddingEntities: EntitySchema<unknown>[] = [signingKeyEntity]

export { signingKeyEntity }
