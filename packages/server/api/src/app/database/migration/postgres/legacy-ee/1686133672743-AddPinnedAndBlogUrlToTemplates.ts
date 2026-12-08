import { ApEdition } from '@activepieces/shared'
import { QueryRunner } from 'typeorm'
import { isNotOneOfTheseEditions } from '../../../database-common'
import { Migration } from '../../../migration'

export class AddPinnedAndBlogUrlToTemplates1686133672743 implements Migration {
    name = 'AddPinnedAndBlogUrlToTemplates1686133672743'

    public async up(queryRunner: QueryRunner): Promise<void> {
        if (isNotOneOfTheseEditions([ApEdition.CLOUD, ApEdition.ENTERPRISE])) {
            return
        }
        await queryRunner.query(`
            ALTER TABLE "flow_template" ADD "pinned" boolean NOT NULL
        `)
        await queryRunner.query(`
            ALTER TABLE "flow_template" ADD "blogUrl" character varying NOT NULL
        `)
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        if (isNotOneOfTheseEditions([ApEdition.CLOUD, ApEdition.ENTERPRISE])) {
            return
        }
        await queryRunner.query(`
            ALTER TABLE "flow_template" DROP COLUMN "blogUrl"
        `)
        await queryRunner.query(`
            ALTER TABLE "flow_template" DROP COLUMN "pinned"
        `)
    }
}
