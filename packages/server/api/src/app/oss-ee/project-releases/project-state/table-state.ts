import { FieldType, PopulatedTable, TableState } from '@activepieces/shared'

// Kept free of service imports: tables/table/table.service.ts depends on it.
function getTableState(table: PopulatedTable): TableState {
    return TableState.parse({
        id: table.id,
        name: table.name,
        externalId: table.externalId,
        status: table.status ?? null,
        trigger: table.trigger ?? null,
        fields: table.fields.map((field) => ({
            name: field.name,
            type: field.type,
            externalId: field.externalId,
            data: field.type === FieldType.STATIC_DROPDOWN ? { options: field.data.options } : null,
        })),
    })
}

export const tableStateUtils = { getTableState }
