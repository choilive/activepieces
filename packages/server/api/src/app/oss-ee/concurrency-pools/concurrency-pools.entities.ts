import { ConcurrencyPool } from '@activepieces/shared'
import { EntitySchema } from 'typeorm'
import { ApIdSchema, BaseColumnSchemaPart } from '../../database/database-common'

export const ConcurrencyPoolEntity = new EntitySchema<ConcurrencyPool>({
    name: 'concurrency_pool',
    columns: {
        ...BaseColumnSchemaPart,
        platformId: { ...ApIdSchema, nullable: false },
        key: { type: String, nullable: false },
        maxConcurrentJobs: { type: Number, nullable: false },
    },
    indices: [
        {
            name: 'idx_concurrency_pool_platform_key',
            columns: ['platformId', 'key'],
            unique: true,
        },
    ],
})

export const concurrencyPoolsEntities: EntitySchema<unknown>[] = [ConcurrencyPoolEntity]
