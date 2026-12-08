import { ApEdition } from '@activepieces/shared'
import { QueryRunner } from 'typeorm'
import { isNotOneOfTheseEditions } from '../../../database-common'
import { Migration } from '../../../migration'

export class AddProjectIdToTemplate1688083336934 implements Migration {
    name = 'AddProjectIdToTemplate1688083336934'

    public async up(queryRunner: QueryRunner): Promise<void> {
        if (isNotOneOfTheseEditions([ApEdition.CLOUD, ApEdition.ENTERPRISE])) {
            return
        }
        await queryRunner.query(`
            ALTER TABLE "flow_template" ADD "projectId" character varying
        `)
        await queryRunner.query(`
            ALTER TABLE "flow_template" ADD CONSTRAINT "fk_flow_template_project_id" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `)
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        if (isNotOneOfTheseEditions([ApEdition.CLOUD, ApEdition.ENTERPRISE])) {
            return
        }
        await queryRunner.query(`
            ALTER TABLE "flow_template" DROP CONSTRAINT "fk_flow_template_project_id"
        `)
        await queryRunner.query(`
            ALTER TABLE "flow_template" DROP COLUMN "projectId"
        `)
    }
}
