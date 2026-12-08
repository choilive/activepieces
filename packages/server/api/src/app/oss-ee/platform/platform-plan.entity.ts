import { Platform, PlatformPlan } from '@activepieces/shared'
import { EntitySchema } from 'typeorm'
import { ApIdSchema, BaseColumnSchemaPart } from '../../database/database-common'

type PlatformPlanSchema = PlatformPlan & {
    platform: Platform
}

const platformPlanEntity = new EntitySchema<PlatformPlanSchema>({
    name: 'platform_plan',
    columns: {
        ...BaseColumnSchemaPart,
        platformId: { ...ApIdSchema, nullable: false },
        plan: { type: String, nullable: true },
        includedCredits: { type: Number, nullable: false },
        tablesEnabled: { type: Boolean, nullable: false },
        eventStreamingEnabled: { type: Boolean, nullable: false },
        environmentsEnabled: { type: Boolean, nullable: false },
        analyticsEnabled: { type: Boolean, nullable: false },
        showPoweredBy: { type: Boolean, nullable: false },
        auditLogEnabled: { type: Boolean, nullable: false },
        embeddingEnabled: { type: Boolean, nullable: false },
        agentsEnabled: { type: Boolean, nullable: false },
        aiProvidersEnabled: { type: Boolean, nullable: false, default: false },
        chatEnabled: { type: Boolean, nullable: false },
        workerGroupsEnabled: { type: Boolean, nullable: false, default: false },
        managePiecesEnabled: { type: Boolean, nullable: false },
        manageTemplatesEnabled: { type: Boolean, nullable: false },
        customAppearanceEnabled: { type: Boolean, nullable: false },
        projectRolesEnabled: { type: Boolean, nullable: false },
        globalConnectionsEnabled: { type: Boolean, nullable: false },
        customRolesEnabled: { type: Boolean, nullable: false },
        apiKeysEnabled: { type: Boolean, nullable: false },
        ssoEnabled: { type: Boolean, nullable: false },
        secretManagersEnabled: { type: Boolean, nullable: false },
        scimEnabled: { type: Boolean, nullable: false },
        licenseKey: { type: String, nullable: true },
        projectsLimit: { type: Number, nullable: true },
        activeFlowsLimit: { type: Number, nullable: true },
        dedicatedWorkers: { type: 'jsonb', nullable: true },
        canary: { type: Boolean, nullable: false, default: false },
        customPiecesEnabled: { type: Boolean, nullable: false, default: false },
        billedTeamProjectsLimit: { type: Number, nullable: true },
        usersLimit: { type: Number, nullable: true },
        scheduledUsersLimit: { type: Number, nullable: true },
        customDomainsEnabled: { type: Boolean, nullable: false },
        workerGroupId: { type: String, nullable: true },
    },
    indices: [
        {
            name: 'idx_platform_plan_platform_id',
            columns: ['platformId'],
            unique: true,
        },
        {
            name: 'idx_platform_plan_worker_group_id',
            columns: ['workerGroupId'],
            where: '"workerGroupId" IS NOT NULL',
        },
    ],
    relations: {
        platform: {
            type: 'one-to-one',
            target: 'platform',
            cascade: true,
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'platformId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_platform_plan_platform_id',
            },
        },
    },
})

export { platformPlanEntity }
