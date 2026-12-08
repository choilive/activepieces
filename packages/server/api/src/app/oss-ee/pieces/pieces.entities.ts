import { PieceSet, Platform } from '@activepieces/shared'
import { EntitySchema } from 'typeorm'
import { ApIdSchema, BaseColumnSchemaPart } from '../../database/database-common'

type PieceSetSchema = PieceSet & { platform: Platform }

const pieceSetEntity = new EntitySchema<PieceSetSchema>({
    name: 'piece_set',
    columns: {
        ...BaseColumnSchemaPart,
        platformId: { ...ApIdSchema, nullable: false },
        name: { type: String, nullable: false },
        key: { type: String, nullable: true },
        isDefault: { type: Boolean, nullable: false, default: false },
        generatedForProjectId: { ...ApIdSchema, nullable: true },
        config: {
            type: 'jsonb',
            nullable: false,
            default: () => '\'{"pieces":{"mode":"include_all","exceptions":[]},"selectedActions":{},"selectedTriggers":{}}\'',
        },
    },
    indices: [
        {
            name: 'idx_piece_set_platform_id_created_id',
            columns: ['platformId', 'created', 'id'],
        },
        {
            name: 'idx_piece_set_platform_id_is_default',
            columns: ['platformId'],
            unique: true,
            where: '"isDefault" = true',
        },
        {
            name: 'idx_piece_set_platform_id_key',
            columns: ['platformId', 'key'],
            unique: true,
            where: '"key" IS NOT NULL',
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
                foreignKeyConstraintName: 'fk_piece_set_platform_id',
            },
        },
    },
})

const piecesEntities: EntitySchema<unknown>[] = [pieceSetEntity]

export { pieceSetEntity, piecesEntities }
