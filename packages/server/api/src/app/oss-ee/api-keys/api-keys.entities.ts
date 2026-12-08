import { ApiKey, Platform } from '@activepieces/shared'
import { EntitySchema } from 'typeorm'
import { ApIdSchema, BaseColumnSchemaPart } from '../../database/database-common'

type ApiKeySchema = ApiKey & {
    platform: Platform
}

const apiKeyEntity = new EntitySchema<ApiKeySchema>({
    name: 'api_key',
    columns: {
        ...BaseColumnSchemaPart,
        platformId: { ...ApIdSchema, nullable: false },
        displayName: { type: String, nullable: false },
        hashedValue: { type: String, nullable: false },
        truncatedValue: { type: String, nullable: false },
        lastUsedAt: { type: String, nullable: true },
    },
    relations: {
        platform: {
            type: 'many-to-one',
            target: 'platform',
            onDelete: 'CASCADE',
            onUpdate: 'NO ACTION',
            joinColumn: {
                name: 'platformId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_api_key_platform_id',
            },
        },
    },
})

export const apiKeysEntities: EntitySchema<unknown>[] = [apiKeyEntity]
export { apiKeyEntity }
