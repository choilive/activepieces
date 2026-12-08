import { QueryRunner } from 'typeorm'
import { Migration } from '../../migration'

export class DisableTelemetryOnExistingPlatforms1884100000000 implements Migration {
    name = 'DisableTelemetryOnExistingPlatforms1884100000000'
    breaking = false
    release = '0.94.0'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('UPDATE "platform_configuration" SET "isProductTelemetryEnabled" = false, "isInfraSetupTelemetryEnabled" = false WHERE "isProductTelemetryEnabled" = true OR "isInfraSetupTelemetryEnabled" = true')
    }

    public async down(): Promise<void> {
        return
    }
}
