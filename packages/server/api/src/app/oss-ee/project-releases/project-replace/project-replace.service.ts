import { ActivepiecesError, ErrorCode, isNil, tryCatch } from '@activepieces/core-utils'
import { apVersionUtil, memoryLock, UNKNOWN_VERSION } from '@activepieces/server-utils'
import {
    AppConnectionStatus,
    ApplicationEventName,
    ConnectionOperationType,
    ConnectionState,
    FlowProjectOperationType,
    FlowStatus,
    FolderState,
    InstalledPiece,
    PackageType,
    PieceInstallFailure,
    PieceScope,
    PopulatedFlow,
    ProjectReplaceApplied,
    ProjectReplaceErrorKind,
    ProjectReplaceItemFailure,
    ProjectReplaceItemKind,
    ProjectReplaceItemOp,
    ProjectReplacePreflightError,
    ProjectReplaceRequest,
    ProjectReplaceResponse,
    ProjectState,
    TableOperation,
    TableOperationType,
} from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import semver from 'semver'
import { ArrayContains, In } from 'typeorm'
import { appConnectionsRepo } from '../../../app-connection/app-connection-service/app-connection-service'
import { flowFolderService } from '../../../flows/folder/folder.service'
import { applicationEvents } from '../../../helper/application-events'
import { pieceMetadataService } from '../../../pieces/metadata/piece-metadata-service'
import { pieceInstallService } from '../../../pieces/piece-install-service'
import { projectDiffService } from '../project-state/project-diff.service'
import { projectStateHelper } from '../project-state/project-state-helper'
import { projectStateService } from '../project-state/project-state.service'

const projectReplaceService = (log: FastifyBaseLogger) => ({
    async replace({ projectId, platformId, request }: ReplaceParams): Promise<ReplaceResult> {
        const lock = await memoryLock.tryAcquire(`project-replace:${projectId}`)
        if (isNil(lock)) {
            return { kind: 'IN_PROGRESS' }
        }
        try {
            const startedAt = Date.now()
            const currentState = await projectStateService(log).getProjectState({ projectId })
            const preflightErrors = preflight({ request, currentState })
            if (preflightErrors.length > 0) {
                return { kind: 'PREFLIGHT_FAILED', errors: preflightErrors }
            }
            const installation = await installPieces({ request, platformId, log })
            if (installation.failures.length > 0) {
                return { kind: 'INSTALL_FAILED', failures: installation.failures }
            }
            const { applied, failed } = await applyState({ request, currentState, projectId, platformId, log })
            const response: ProjectReplaceResponse = {
                applied,
                failed,
                connectionsAwaitingAuthorization: await findAwaitingAuthorization({ connections: request.connections, projectId, platformId }),
                piecesInstalled: installation.installed,
                durationMs: Date.now() - startedAt,
            }
            applicationEvents(log).sendUserEvent({ platformId, projectId }, {
                action: ApplicationEventName.PROJECT_REPLACED,
                data: {
                    sourceActivepiecesVersion: request.sourceActivepiecesVersion,
                    applied,
                    failedCount: failed.length,
                    outcome: failed.length === 0 ? 'SUCCESS' : 'PARTIAL_FAILURE',
                    durationMs: response.durationMs,
                },
            })
            return { kind: 'APPLIED', response }
        }
        finally {
            await lock.release()
        }
    },
})

function preflight({ request, currentState }: { request: ProjectReplaceRequest, currentState: ProjectState }): ProjectReplacePreflightError[] {
    const errors: ProjectReplacePreflightError[] = []
    const destVersion = apVersionUtil.getCurrentRelease()
    if (!versionsAreReplaceCompatible({ source: request.sourceActivepiecesVersion, dest: destVersion })) {
        errors.push({
            kind: ProjectReplaceErrorKind.AP_VERSION_MISMATCH,
            sourceVersion: request.sourceActivepiecesVersion,
            destVersion,
            message: `Source version ${request.sourceActivepiecesVersion} cannot be replaced onto destination version ${destVersion}: the major version must match and the destination must not be older.`,
        })
    }
    const destConnections = new Map((currentState.connections ?? []).map((connection) => [connection.externalId, connection]))
    for (const connection of request.connections) {
        const found = destConnections.get(connection.externalId)
        if (!isNil(found) && found.pieceName !== connection.pieceName) {
            errors.push({
                kind: ProjectReplaceErrorKind.CONNECTION_PIECE_MISMATCH,
                externalId: connection.externalId,
                expectedPieceName: connection.pieceName,
                foundPieceName: found.pieceName,
            })
        }
    }
    return errors
}

// UNKNOWN_VERSION means the version read failed; never treat it as a real release.
function versionsAreReplaceCompatible({ source, dest }: { source: string, dest: string }): boolean {
    if (source === UNKNOWN_VERSION || dest === UNKNOWN_VERSION) {
        return false
    }
    const sourceVersion = semver.valid(source)
    const destVersion = semver.valid(dest)
    if (isNil(sourceVersion) || isNil(destVersion)) {
        return false
    }
    return semver.major(sourceVersion) === semver.major(destVersion) && semver.gte(destVersion, sourceVersion)
}

async function installPieces({ request, platformId, log }: { request: ProjectReplaceRequest, platformId: string, log: FastifyBaseLogger }): Promise<{ installed: InstalledPiece[], failures: PieceInstallFailure[] }> {
    const results = await Promise.all(request.requiredPieces.map(async (piece) => {
        const existing = await pieceMetadataService(log).get({ name: piece.name, version: piece.version, platformId })
        if (existing?.version === piece.version) {
            return { installed: [], failures: [] }
        }
        const { error } = await tryCatch(() => pieceInstallService(log).installPiece(platformId, {
            packageType: PackageType.REGISTRY,
            scope: PieceScope.PLATFORM,
            pieceName: piece.name,
            pieceVersion: piece.version,
        }))
        if (error) {
            return { installed: [], failures: [{ pieceName: piece.name, version: piece.version, pieceType: piece.pieceType, message: error.message }] }
        }
        return { installed: [{ name: piece.name, version: piece.version, pieceType: piece.pieceType }], failures: [] }
    }))
    return {
        installed: results.flatMap((result) => result.installed),
        failures: results.flatMap((result) => result.failures),
    }
}

async function applyState({ request, currentState, projectId, platformId, log }: ApplyStateParams): Promise<{ applied: ProjectReplaceApplied, failed: ProjectReplaceItemFailure[] }> {
    const stateService = projectStateService(log)
    const flows = await Promise.all(request.flows.map((flow) => stateService.getFlowState(flow)))
    const diffs = await projectDiffService.diff({
        currentState,
        newState: { flows, tables: request.tables, connections: request.connections },
    })
    const folderOps = diffFolders({ current: currentState.folders ?? [], next: request.folders })
    const failed: ProjectReplaceItemFailure[] = []
    const counts = emptyApplied()

    const attempt = async ({ kind, externalId, op, fn }: { kind: ProjectReplaceItemKind, externalId: string, op: ProjectReplaceItemOp, fn: () => Promise<void> }): Promise<boolean> => {
        const { error } = await tryCatch(fn)
        if (isNil(error)) {
            return true
        }
        if (!isPerItemError(error)) {
            throw error
        }
        failed.push({ kind, externalId, op, error: error.message })
        return false
    }

    for (const operation of diffs.connections) {
        const created = operation.type === ConnectionOperationType.CREATE_CONNECTION
        const ok = await attempt({
            kind: ProjectReplaceItemKind.CONNECTION,
            externalId: operation.connectionState.externalId,
            op: created ? ProjectReplaceItemOp.CREATE : ProjectReplaceItemOp.UPDATE,
            fn: () => stateService.applyConnectionOperation({ operation, projectId, platformId }),
        })
        if (ok) {
            counts[created ? 'connectionsCreated' : 'connectionsUpdated']++
        }
    }
    counts.connectionsUnchanged = request.connections.length - counts.connectionsCreated - counts.connectionsUpdated - countFailed({ failed, kind: ProjectReplaceItemKind.CONNECTION })

    for (const folder of [...folderOps.creates, ...folderOps.updates]) {
        const created = folderOps.creates.includes(folder)
        const ok = await attempt({
            kind: ProjectReplaceItemKind.FOLDER,
            externalId: folder.externalId,
            op: created ? ProjectReplaceItemOp.CREATE : ProjectReplaceItemOp.UPDATE,
            fn: async () => {
                await flowFolderService(log).upsertByExternalId({ projectId, ...folder })
            },
        })
        if (ok) {
            counts[created ? 'foldersCreated' : 'foldersUpdated']++
        }
    }
    counts.foldersUnchanged = request.folders.length - folderOps.creates.length - folderOps.updates.length

    const tableUpserts = diffs.tables.filter((operation) => operation.type !== TableOperationType.DELETE_TABLE)
    const tableDeletes = diffs.tables.filter((operation) => operation.type === TableOperationType.DELETE_TABLE)
    for (const operation of tableUpserts) {
        const created = operation.type === TableOperationType.CREATE_TABLE
        const ok = await attempt({
            kind: ProjectReplaceItemKind.TABLE,
            externalId: tableExternalId(operation),
            op: created ? ProjectReplaceItemOp.CREATE : ProjectReplaceItemOp.UPDATE,
            fn: () => stateService.applyTableOperation({ operation, projectId }),
        })
        if (ok) {
            counts[created ? 'tablesCreated' : 'tablesUpdated']++
        }
    }

    const helper = projectStateHelper(log)
    const upsertFlows = diffs.flows.filter((operation) => operation.type !== FlowProjectOperationType.DELETE_FLOW)
    for (const operation of upsertFlows) {
        if (operation.type === FlowProjectOperationType.CREATE_FLOW) {
            const ok = await attempt({
                kind: ProjectReplaceItemKind.FLOW,
                externalId: operation.flowState.externalId,
                op: ProjectReplaceItemOp.CREATE,
                fn: async () => {
                    const flow = await helper.createFlowInProject(operation.flowState, projectId)
                    await publishOrThrow({ helper, flow, projectId, status: operation.flowState.status })
                },
            })
            if (ok) {
                counts.flowsCreated++
            }
        }
        else if (operation.type === FlowProjectOperationType.UPDATE_FLOW) {
            const ok = await attempt({
                kind: ProjectReplaceItemKind.FLOW,
                externalId: operation.flowState.externalId,
                op: ProjectReplaceItemOp.UPDATE,
                fn: async () => {
                    const flow = await helper.updateFlowInProject(operation.flowState, operation.newFlowState, projectId)
                    await publishOrThrow({ helper, flow, projectId, status: operation.flowState.status })
                },
            })
            if (ok) {
                counts.flowsUpdated++
            }
        }
    }
    const flowsMatched = flows.filter((flow) => currentState.flows.some((current) => current.externalId === flow.externalId)).length
    counts.flowsUnchanged = flowsMatched - diffs.flows.filter((operation) => operation.type === FlowProjectOperationType.UPDATE_FLOW).length

    for (const operation of diffs.flows) {
        if (operation.type !== FlowProjectOperationType.DELETE_FLOW) {
            continue
        }
        const ok = await attempt({
            kind: ProjectReplaceItemKind.FLOW,
            externalId: operation.flowState.externalId,
            op: ProjectReplaceItemOp.DELETE,
            fn: () => helper.deleteFlowFromProject(operation.flowState.id, projectId),
        })
        if (ok) {
            counts.flowsDeleted++
        }
    }
    for (const operation of tableDeletes) {
        const ok = await attempt({
            kind: ProjectReplaceItemKind.TABLE,
            externalId: tableExternalId(operation),
            op: ProjectReplaceItemOp.DELETE,
            fn: () => stateService.applyTableOperation({ operation, projectId }),
        })
        if (ok) {
            counts.tablesDeleted++
        }
    }
    const tablesMatched = request.tables.filter((table) => (currentState.tables ?? []).some((current) => current.externalId === table.externalId)).length
    counts.tablesUnchanged = tablesMatched - tableUpserts.filter((operation) => operation.type === TableOperationType.UPDATE_TABLE).length

    for (const folder of folderOps.deletes) {
        const ok = await attempt({
            kind: ProjectReplaceItemKind.FOLDER,
            externalId: folder.externalId,
            op: ProjectReplaceItemOp.DELETE,
            fn: () => flowFolderService(log).deleteByExternalId({ projectId, externalId: folder.externalId }),
        })
        if (ok) {
            counts.foldersDeleted++
        }
    }
    return { applied: counts, failed }
}

async function publishOrThrow({ helper, flow, projectId, status }: { helper: ReturnType<typeof projectStateHelper>, flow: PopulatedFlow, projectId: string, status: FlowStatus }): Promise<void> {
    const displayName = flow.version.displayName
    if (!flow.version.valid) {
        const message = `Failed to publish flow "${displayName}": the flow is not valid`
        throw new ActivepiecesError({ code: ErrorCode.FLOW_OPERATION_INVALID, params: { message } }, message)
    }
    const publishError = await helper.republishFlow({ flow, projectId, status })
    if (!isNil(publishError)) {
        const message = `Failed to publish flow "${displayName}": ${publishError.message}`
        throw new ActivepiecesError({ code: ErrorCode.FLOW_OPERATION_INVALID, params: { message } }, message)
    }
}

function diffFolders({ current, next }: { current: FolderState[], next: FolderState[] }): { creates: FolderState[], updates: FolderState[], deletes: FolderState[] } {
    const currentByExternalId = new Map(current.map((folder) => [folder.externalId, folder]))
    const nextExternalIds = new Set(next.map((folder) => folder.externalId))
    return {
        creates: next.filter((folder) => !currentByExternalId.has(folder.externalId)),
        updates: next.filter((folder) => {
            const existing = currentByExternalId.get(folder.externalId)
            return !isNil(existing) && (existing.displayName !== folder.displayName || existing.displayOrder !== folder.displayOrder)
        }),
        deletes: current.filter((folder) => !nextExternalIds.has(folder.externalId)),
    }
}

async function findAwaitingAuthorization({ connections, projectId, platformId }: { connections: ConnectionState[], projectId: string, platformId: string }): Promise<ConnectionState[]> {
    if (connections.length === 0) {
        return []
    }
    const missing = await appConnectionsRepo().findBy({
        platformId,
        projectIds: ArrayContains([projectId]),
        externalId: In(connections.map((connection) => connection.externalId)),
        status: AppConnectionStatus.MISSING,
    })
    const missingIds = new Set(missing.map((connection) => connection.externalId))
    return connections.filter((connection) => missingIds.has(connection.externalId))
}

function isPerItemError(error: Error): boolean {
    if (error instanceof ActivepiecesError) {
        return true
    }
    const code = readSqlState(error)
    return typeof code === 'string' && code.startsWith('23')
}

function readSqlState(error: unknown): unknown {
    if (typeof error !== 'object' || error === null) {
        return undefined
    }
    if ('code' in error) {
        return error.code
    }
    if ('driverError' in error) {
        return readSqlState(error.driverError)
    }
    return undefined
}

function tableExternalId(operation: TableOperation): string {
    return operation.tableState.externalId
}

function countFailed({ failed, kind }: { failed: ProjectReplaceItemFailure[], kind: ProjectReplaceItemKind }): number {
    return failed.filter((item) => item.kind === kind).length
}

function emptyApplied(): ProjectReplaceApplied {
    return {
        flowsCreated: 0,
        flowsUpdated: 0,
        flowsDeleted: 0,
        flowsUnchanged: 0,
        tablesCreated: 0,
        tablesUpdated: 0,
        tablesDeleted: 0,
        tablesUnchanged: 0,
        foldersCreated: 0,
        foldersUpdated: 0,
        foldersDeleted: 0,
        foldersUnchanged: 0,
        connectionsCreated: 0,
        connectionsUpdated: 0,
        connectionsUnchanged: 0,
    }
}

export { projectReplaceService }

type ReplaceParams = {
    projectId: string
    platformId: string
    request: ProjectReplaceRequest
}

type ReplaceResult =
    | { kind: 'IN_PROGRESS' }
    | { kind: 'PREFLIGHT_FAILED', errors: ProjectReplacePreflightError[] }
    | { kind: 'INSTALL_FAILED', failures: PieceInstallFailure[] }
    | { kind: 'APPLIED', response: ProjectReplaceResponse }

type ApplyStateParams = {
    request: ProjectReplaceRequest
    currentState: ProjectState
    projectId: string
    platformId: string
    log: FastifyBaseLogger
}
