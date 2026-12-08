import { Alert } from '@activepieces/shared'
import { EntitySchema } from 'typeorm'
import { ApIdSchema, BaseColumnSchemaPart } from '../../database/database-common'

const alertEntity = new EntitySchema<Alert>({
    name: 'alert',
    columns: {
        ...BaseColumnSchemaPart,
        projectId: {
            ...ApIdSchema,
            nullable: false,
        },
        channel: {
            type: String,
            nullable: false,
        },
        receiver: {
            type: String,
            nullable: false,
        },
    },
})

export const alertsEntities: EntitySchema<unknown>[] = [alertEntity]

export { alertEntity }
