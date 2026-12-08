import { isNil } from '@activepieces/core-utils'
import {
    AppConnectionScope,
    AppConnectionStatus,
    AppConnectionType,
    ConnectionOperation,
    ConnectionOperationType,
    DiffState,
    FieldState,
    FieldType,
    Flow,
    FlowOperationStatus,
    FlowProjectOperationType,
    FlowState,
    FlowStatus,
    FlowSyncError,
    FolderState,
    PopulatedTable,
    ProjectState,
    TableOperation,
    TableOperationType,
    TableState,
} from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { IsNull, Not } from 'typeorm'
import { appConnectionService } from '../../../app-connection/app-connection-service/app-connection-service'
import { flowRepo } from '../../../flows/flow/flow.repo'
import { flowService } from '../../../flows/flow/flow.service'
import { flowMigrations } from '../../../flows/flow-version/migrations'
import { folderRepo } from '../../../flows/folder/folder.service'
import { pieceMetadataService } from '../../../pieces/metadata/piece-metadata-service'
import { fieldService } from '../../../tables/field/field.service'
import { tableRepo, tableService } from '../../../tables/table/table.service'
import { projectStateHelper } from './project-state-helper'
import { tableStateUtils } from './table-state'

const UNRESOLVED_PIECE_VERSION = '0.0.0'

const projectStateService = (log: FastifyBaseLogger) => ({
    async getFlowState(flow: FlowState): Promise<FlowState> {
        const version = await flowMigrations.apply(flow.version, { log, projectId: flow.projectId })
        // Flow.parse strips unknown properties; the version is not re-validated because stored triggers can predate current name rules.
        const base = Flow.parse({ ...flow, operationStatus: flow.operationStatus ?? FlowOperationStatus.NONE })
        return { ...base, version, triggerSource: flow.triggerSource }
    },

    getTableState(table: PopulatedTable): TableState {
        return tableStateUtils.getTableState(table)
    },

    async getProjectState({ projectId }: { projectId: string }): Promise<ProjectState> {
        const flows = await flowRepo().findBy({ projectId })
        const populated = await Promise.all(flows.map((flow) => flowService(log).getOnePopulatedOrThrow({
            id: flow.id,
            projectId,
            versionId: flow.publishedVersionId ?? undefined,
        })))
        const tables = await tableRepo().findBy({ projectId })
        const fieldsByTable = await fieldService.getAllByTableIds({ projectId, tableIds: tables.map((table) => table.id) })
        const folders = await folderRepo().findBy({ projectId, externalId: Not(IsNull()) })
        return {
            flows: await Promise.all(populated.map((flow) => this.getFlowState(flow))),
            connections: await appConnectionService(log).getManyConnectionStates({ projectId }),
            tables: tables.map((table) => this.getTableState({ ...table, fields: fieldsByTable.get(table.id) ?? [] })),
            folders: folders.flatMap((folder): FolderState[] => isNil(folder.externalId) ? [] : [{
                externalId: folder.externalId,
                displayName: folder.displayName,
                displayOrder: folder.displayOrder,
            }]),
        }
    },

    async apply({ projectId, diffs, platformId }: ApplyParams): Promise<FlowSyncError[]> {
        for (const operation of diffs.connections) {
            await this.applyConnectionOperation({ operation, projectId, platformId })
        }
        for (const operation of diffs.tables) {
            await this.applyTableOperation({ operation, projectId })
        }
        return applyFlowOperations({ diffs, projectId, log })
    },

    async applyConnectionOperation({ operation, projectId, platformId }: ApplyConnectionParams): Promise<void> {
        switch (operation.type) {
            case ConnectionOperationType.CREATE_CONNECTION: {
                const { externalId, pieceName, displayName } = operation.connectionState
                const piece = await pieceMetadataService(log).get({ name: pieceName, platformId })
                await appConnectionService(log).upsert({
                    platformId,
                    projectIds: [projectId],
                    externalId,
                    displayName,
                    pieceName,
                    pieceVersion: piece?.version ?? UNRESOLVED_PIECE_VERSION,
                    ownerId: null,
                    scope: AppConnectionScope.PROJECT,
                    type: AppConnectionType.NO_AUTH,
                    value: { type: AppConnectionType.NO_AUTH },
                    status: AppConnectionStatus.MISSING,
                })
                break
            }
            case ConnectionOperationType.UPDATE_CONNECTION: {
                const existing = await appConnectionService(log).getOneWithoutValue({
                    projectId,
                    platformId,
                    externalId: operation.connectionState.externalId,
                })
                if (isNil(existing)) {
                    break
                }
                await appConnectionService(log).update({
                    id: existing.id,
                    platformId,
                    projectIds: [projectId],
                    scope: AppConnectionScope.PROJECT,
                    request: { displayName: operation.newConnectionState.displayName, projectIds: null },
                })
                break
            }
        }
    },

    async applyTableOperation({ operation, projectId }: ApplyTableParams): Promise<void> {
        switch (operation.type) {
            case TableOperationType.CREATE_TABLE: {
                const { name, externalId, fields } = operation.tableState
                const table = await tableService.create({
                    projectId,
                    request: { projectId, name, externalId, fields },
                })
                await updateAutomation({ projectId, tableId: table.id, state: operation.tableState })
                break
            }
            case TableOperationType.UPDATE_TABLE: {
                const table = await tableService.getOneByExternalIdOrThrow({ projectId, externalId: operation.tableState.externalId })
                await tableService.update({
                    projectId,
                    id: table.id,
                    request: { name: operation.newTableState.name, folderId: undefined },
                })
                await updateAutomation({ projectId, tableId: table.id, state: operation.newTableState })
                await syncFields({ projectId, tableId: table.id, fields: operation.newTableState.fields })
                break
            }
            case TableOperationType.DELETE_TABLE: {
                const table = await tableService.getOneByExternalIdOrThrow({ projectId, externalId: operation.tableState.externalId })
                await tableService.delete({ projectId, id: table.id })
                break
            }
        }
    },
})

async function applyFlowOperations({ diffs, projectId, log }: { diffs: DiffState, projectId: string, log: FastifyBaseLogger }): Promise<FlowSyncError[]> {
    const helper = projectStateHelper(log)
    const errors: FlowSyncError[] = []
    for (const operation of diffs.flows) {
        switch (operation.type) {
            case FlowProjectOperationType.CREATE_FLOW: {
                const created = await helper.createFlowInProject(operation.flowState, projectId)
                errors.push(...toErrors(await helper.republishFlow({ flow: created, projectId, status: FlowStatus.ENABLED })))
                break
            }
            case FlowProjectOperationType.UPDATE_FLOW: {
                const updated = await helper.updateFlowInProject(operation.flowState, operation.newFlowState, projectId)
                errors.push(...toErrors(await helper.republishFlow({ flow: updated, projectId, status: operation.flowState.status })))
                break
            }
            case FlowProjectOperationType.DELETE_FLOW: {
                await helper.deleteFlowFromProject(operation.flowState.id, projectId)
                break
            }
        }
    }
    return errors
}

function toErrors(error: FlowSyncError | null | undefined): FlowSyncError[] {
    return isNil(error) ? [] : [error]
}

async function updateAutomation({ projectId, tableId, state }: { projectId: string, tableId: string, state: TableState }): Promise<void> {
    if (isNil(state.status) && isNil(state.trigger)) {
        return
    }
    await tableService.update({
        projectId,
        id: tableId,
        request: {
            folderId: undefined,
            ...(isNil(state.status) ? {} : { status: state.status }),
            ...(isNil(state.trigger) ? {} : { trigger: state.trigger }),
        },
    })
}

// Field type/options are immutable through fieldService.update, so a changed definition is recreated.
async function syncFields({ projectId, tableId, fields }: { projectId: string, tableId: string, fields: FieldState[] }): Promise<void> {
    const existing = await fieldService.getAll({ projectId, tableId })
    const wanted = new Map(fields.map((field) => [field.externalId, field]))
    const existingByExternalId = new Map(existing.map((field) => [field.externalId, field]))
    for (const field of existing.filter((candidate) => !wanted.has(candidate.externalId))) {
        await fieldService.delete({ id: field.id, projectId })
    }
    for (const field of fields) {
        const current = existingByExternalId.get(field.externalId)
        if (isNil(current)) {
            await fieldService.createFromState({ projectId, tableId, field })
            continue
        }
        const currentData = current.type === FieldType.STATIC_DROPDOWN ? current.data : null
        if (current.type !== field.type || JSON.stringify(currentData) !== JSON.stringify(field.data)) {
            await fieldService.delete({ id: current.id, projectId })
            await fieldService.createFromState({ projectId, tableId, field })
        }
        else if (current.name !== field.name) {
            await fieldService.update({ id: current.id, projectId, request: { name: field.name } })
        }
    }
}

export { projectStateService }

type ApplyParams = {
    projectId: string
    platformId: string
    diffs: DiffState
    log: FastifyBaseLogger
}

type ApplyConnectionParams = {
    operation: ConnectionOperation
    projectId: string
    platformId: string
}

type ApplyTableParams = {
    operation: TableOperation
    projectId: string
}
