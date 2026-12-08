import { QueryRunner } from 'typeorm'
import { Migration } from '../../migration'

export class RemoveSeatAndProjectLimitsOnExistingPlans1885000000000 implements Migration {
    name = 'RemoveSeatAndProjectLimitsOnExistingPlans1885000000000'
    breaking = false
    release = '0.94.0'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            UPDATE "platform_plan" SET
                "usersLimit" = NULL,
                "scheduledUsersLimit" = NULL,
                "billedTeamProjectsLimit" = NULL,
                "projectsLimit" = NULL,
                "activeFlowsLimit" = NULL
        `)
    }

    public async down(): Promise<void> {
        return
    }
}
