import { OAuthApp, Platform } from '@activepieces/shared'
import { EntitySchema } from 'typeorm'
import { ApIdSchema, BaseColumnSchemaPart } from '../../database/database-common'
import { EncryptedObject } from '../../helper/encryption'

const oauthAppEntity = new EntitySchema<OAuthAppSchema>({
    name: 'oauth_app',
    columns: {
        ...BaseColumnSchemaPart,
        pieceName: { type: String, nullable: false },
        platformId: { ...ApIdSchema, nullable: false },
        clientId: { type: String, nullable: false },
        clientSecret: { type: 'jsonb', nullable: false },
    },
    indices: [
        {
            name: 'idx_oauth_app_platformId_pieceName',
            columns: ['platformId', 'pieceName'],
            unique: true,
        },
    ],
    relations: {
        platform: {
            type: 'many-to-one',
            target: 'platform',
            cascade: true,
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'platformId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_oauth_app_platform_id',
            },
        },
    },
})

export const oauthAppsEntities: EntitySchema<unknown>[] = [oauthAppEntity]

export { oauthAppEntity }

export type OAuthAppWithEncryptedSecret = OAuthApp & {
    clientSecret: EncryptedObject
}

type OAuthAppSchema = OAuthAppWithEncryptedSecret & {
    platform: Platform
}
