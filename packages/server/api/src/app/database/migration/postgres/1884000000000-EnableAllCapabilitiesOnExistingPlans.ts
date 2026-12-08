import { QueryRunner } from 'typeorm'
import { Migration } from '../../migration'

const CAPABILITY_COLUMNS = [
    'tablesEnabled',
    'eventStreamingEnabled',
    'environmentsEnabled',
    'analyticsEnabled',
    'auditLogEnabled',
    'embeddingEnabled',
    'agentsEnabled',
    'aiProvidersEnabled',
    'chatEnabled',
    'workerGroupsEnabled',
    'managePiecesEnabled',
    'customPiecesEnabled',
    'manageTemplatesEnabled',
    'customAppearanceEnabled',
    'projectRolesEnabled',
    'globalConnectionsEnabled',
    'customRolesEnabled',
    'apiKeysEnabled',
    'ssoEnabled',
    'secretManagersEnabled',
    'scimEnabled',
    'customDomainsEnabled',
]

export class EnableAllCapabilitiesOnExistingPlans1884000000000 implements Migration {
    name = 'EnableAllCapabilitiesOnExistingPlans1884000000000'
    breaking = false
    release = '0.94.0'

    public async up(queryRunner: QueryRunner): Promise<void> {
        const assignments = CAPABILITY_COLUMNS.map((column) => `"${column}" = true`).join(', ')
        await queryRunner.query(`UPDATE "platform_plan" SET ${assignments}`)
    }

    public async down(): Promise<void> {
        return
    }
}
