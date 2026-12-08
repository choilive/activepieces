import { ApplicationEvent, Platform } from '@activepieces/shared'
import { EntitySchema } from 'typeorm'
import { BaseColumnSchemaPart } from '../../database/database-common'

const auditEventEntity = new EntitySchema<AuditEventSchema>({
    name: 'audit_event',
    columns: {
        ...BaseColumnSchemaPart,
        platformId: { type: String, nullable: false },
        projectId: { type: String, nullable: true },
        action: { type: String, nullable: false },
        userEmail: { type: String, nullable: true },
        projectDisplayName: { type: String, nullable: true },
        data: { type: 'jsonb', nullable: false },
        ip: { type: String, nullable: true },
        userId: { type: String, nullable: true },
    },
    indices: [
        {
            name: 'audit_event_platform_id_project_id_user_id_action_idx',
            columns: ['platformId', 'projectId', 'userId', 'action'],
        },
        {
            name: 'audit_event_platform_id_user_id_action_idx',
            columns: ['platformId', 'userId', 'action'],
        },
        {
            name: 'audit_event_platform_id_action_idx',
            columns: ['platformId', 'action'],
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
                foreignKeyConstraintName: 'FK_8188cdbf5c16c58d431efddd451',
            },
        },
    },
})

export const auditLogsEntities: EntitySchema<unknown>[] = [auditEventEntity]

export { auditEventEntity }

export type AuditEventSchema = ApplicationEvent & {
    platform: Platform
}
