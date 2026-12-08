import { ApEdition } from '@activepieces/shared'
import { QueryRunner } from 'typeorm'
import { isNotOneOfTheseEditions } from '../../../database-common'
import { Migration } from '../../../migration'

export class AddPinnedOrder1686154285890 implements Migration {
    name = 'AddPinnedOrder1686154285890'

    public async up(queryRunner: QueryRunner): Promise<void> {
        if (isNotOneOfTheseEditions([ApEdition.CLOUD, ApEdition.ENTERPRISE])) {
            return
        }
        await queryRunner.query(`
            ALTER TABLE "flow_template" ALTER COLUMN "blogUrl" DROP NOT NULL
        `)
        await queryRunner.query(`
            ALTER TABLE "flow_template" ADD "pinnedOrder" integer
        `)
        await queryRunner.query(`
            ALTER TABLE "flow_template" DROP COLUMN "pinned"
        `)
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        if (isNotOneOfTheseEditions([ApEdition.CLOUD, ApEdition.ENTERPRISE])) {
            return
        }
        await queryRunner.query(`
            ALTER TABLE "flow_template" ADD "pinned" boolean NOT NULL DEFAULT false
        `)
        await queryRunner.query(`
            ALTER TABLE "flow_template" ALTER COLUMN "pinned" DROP DEFAULT
        `)
        await queryRunner.query(`
            ALTER TABLE "flow_template" DROP COLUMN "pinnedOrder"
        `)
        await queryRunner.query(`
            UPDATE "flow_template" SET "blogUrl" = '' WHERE "blogUrl" IS NULL
        `)
        await queryRunner.query(`
            ALTER TABLE "flow_template" ALTER COLUMN "blogUrl" SET NOT NULL
        `)
    }
}
