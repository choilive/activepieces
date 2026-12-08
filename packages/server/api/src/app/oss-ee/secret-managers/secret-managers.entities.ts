import { Platform, SecretManagerConnectionScope } from '@activepieces/shared'
import { EntitySchema } from 'typeorm'
import { ApIdSchema, BaseColumnSchemaPart } from '../../database/database-common'
import { EncryptedObject } from '../../helper/encryption'

const secretManagerConnectionEntity = new EntitySchema<SecretManagerConnectionRow>({
    name: 'secret_manager_connection',
    columns: {
        ...BaseColumnSchemaPart,
        platformId: { ...ApIdSchema, nullable: false },
        providerId: { type: String, nullable: false },
        auth: { type: 'jsonb', nullable: true },
        scope: { type: String, nullable: false, default: SecretManagerConnectionScope.PLATFORM },
        projectIds: { type: 'jsonb', nullable: true },
        name: { type: String, nullable: false },
    },
    indices: [
        {
            name: 'idx_secret_manager_connection_platform_id',
            columns: ['platformId'],
        },
    ],
    relations: {
        platform: {
            type: 'many-to-one',
            target: 'platform',
            cascade: true,
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'platformId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_secret_manager_connection_platform_id',
            },
        },
    },
})

export const secretManagersEntities: EntitySchema<unknown>[] = [secretManagerConnectionEntity]

export { secretManagerConnectionEntity }

export type SecretManagerConnectionRow = {
    id: string
    created: string
    updated: string
    platformId: string
    providerId: string
    auth: EncryptedObject | null
    scope: SecretManagerConnectionScope
    projectIds: string[] | null
    name: string
    platform?: Platform
}
