import { ApEdition } from '@activepieces/shared'
import { QueryRunner } from 'typeorm'
import { isNotOneOfTheseEditions } from '../../../database-common'
import { Migration } from '../../../migration'

export class AddProjectMembers1689177797092 implements Migration {
    name = 'AddProjectMembers1689177797092'

    public async up(queryRunner: QueryRunner): Promise<void> {
        if (isNotOneOfTheseEditions([ApEdition.CLOUD, ApEdition.ENTERPRISE])) {
            return
        }
        await queryRunner.query(`
            CREATE TABLE "project_member" (
                "id" character varying(21) NOT NULL,
                "created" timestamp with time zone NOT NULL DEFAULT now(),
                "updated" timestamp with time zone NOT NULL DEFAULT now(),
                "userId" character varying(21) NOT NULL,
                "projectId" character varying(21) NOT NULL,
                "role" character varying NOT NULL,
                "status" character varying NOT NULL,
                CONSTRAINT "PK_64dba8e9dcf96ce383cfd19d6fb" PRIMARY KEY ("id")
            )
        `)
        await queryRunner.query(`
            CREATE UNIQUE INDEX "idx_project_member_project_id_user_id" ON "project_member" ("projectId", "userId")
        `)
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        if (isNotOneOfTheseEditions([ApEdition.CLOUD, ApEdition.ENTERPRISE])) {
            return
        }
        await queryRunner.query(`
            DROP INDEX "idx_project_member_project_id_user_id"
        `)
        await queryRunner.query(`
            DROP TABLE "project_member"
        `)
    }
}
