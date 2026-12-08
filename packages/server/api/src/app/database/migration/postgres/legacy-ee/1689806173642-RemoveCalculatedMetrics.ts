import { ApEdition } from '@activepieces/shared'
import { QueryRunner } from 'typeorm'
import { isNotOneOfTheseEditions } from '../../../database-common'
import { Migration } from '../../../migration'

export class RemoveCalculatedMetrics1689806173642 implements Migration {
    name = 'RemoveCalculatedMetrics1689806173642'

    public async up(queryRunner: QueryRunner): Promise<void> {
        if (isNotOneOfTheseEditions([ApEdition.CLOUD, ApEdition.ENTERPRISE])) {
            return
        }
        await queryRunner.query(`
            ALTER TABLE "project_usage" DROP COLUMN "activeFlows"
        `)
        await queryRunner.query(`
            ALTER TABLE "project_usage" DROP COLUMN "connections"
        `)
        await queryRunner.query(`
            ALTER TABLE "project_usage" DROP COLUMN "teamMembers"
        `)
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        if (isNotOneOfTheseEditions([ApEdition.CLOUD, ApEdition.ENTERPRISE])) {
            return
        }
        await queryRunner.query(`
            ALTER TABLE "project_usage" ADD "teamMembers" integer NOT NULL DEFAULT 0
        `)
        await queryRunner.query(`
            ALTER TABLE "project_usage" ADD "connections" integer NOT NULL DEFAULT 0
        `)
        await queryRunner.query(`
            ALTER TABLE "project_usage" ADD "activeFlows" integer NOT NULL DEFAULT 0
        `)
        await queryRunner.query(`
            ALTER TABLE "project_usage" ALTER COLUMN "teamMembers" DROP DEFAULT
        `)
        await queryRunner.query(`
            ALTER TABLE "project_usage" ALTER COLUMN "connections" DROP DEFAULT
        `)
        await queryRunner.query(`
            ALTER TABLE "project_usage" ALTER COLUMN "activeFlows" DROP DEFAULT
        `)
    }
}
