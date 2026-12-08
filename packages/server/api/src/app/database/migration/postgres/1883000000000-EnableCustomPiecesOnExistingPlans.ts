import { QueryRunner } from 'typeorm'
import { Migration } from '../../migration'

export class EnableCustomPiecesOnExistingPlans1883000000000 implements Migration {
    name = 'EnableCustomPiecesOnExistingPlans1883000000000'
    breaking = false
    release = '0.94.0'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('UPDATE "platform_plan" SET "customPiecesEnabled" = true WHERE "customPiecesEnabled" = false')
    }

    public async down(): Promise<void> {
        return
    }
}
