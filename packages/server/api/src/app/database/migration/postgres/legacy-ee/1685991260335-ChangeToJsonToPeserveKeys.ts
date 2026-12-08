import { ApEdition } from '@activepieces/shared'
import { QueryRunner } from 'typeorm'
import { isNotOneOfTheseEditions } from '../../../database-common'
import { Migration } from '../../../migration'

export class ChangeToJsonToKeepKeysOrder1685991260335 implements Migration {
    name = 'ChangeToJsonToKeepKeysOrder1685991260335'

    public async up(queryRunner: QueryRunner): Promise<void> {
        if (isNotOneOfTheseEditions([ApEdition.CLOUD])) {
            return
        }
        await queryRunner.query(`
            ALTER TABLE "piece_metadata" ALTER COLUMN "actions" TYPE json USING "actions"::json
        `)
        await queryRunner.query(`
            ALTER TABLE "piece_metadata" ALTER COLUMN "triggers" TYPE json USING "triggers"::json
        `)
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        if (isNotOneOfTheseEditions([ApEdition.CLOUD])) {
            return
        }
        await queryRunner.query(`
            ALTER TABLE "piece_metadata" ALTER COLUMN "actions" TYPE jsonb USING "actions"::jsonb
        `)
        await queryRunner.query(`
            ALTER TABLE "piece_metadata" ALTER COLUMN "triggers" TYPE jsonb USING "triggers"::jsonb
        `)
    }
}
