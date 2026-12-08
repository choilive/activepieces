import { isNil } from '@activepieces/core-utils'
import {
    ConnectionOperation,
    ConnectionOperationType,
    ConnectionState,
    DiffState,
    FlowProjectOperationType,
    FlowState,
    flowStructureUtil,
    ProjectOperation,
    ProjectState,
    TableOperation,
    TableOperationType,
    TableState,
} from '@activepieces/shared'

const VOLATILE_STEP_KEYS = new Set(['lastUpdatedDate', 'valid', 'sampleData'])

async function diff({ currentState, newState }: DiffParams): Promise<DiffState> {
    return {
        flows: diffFlows({ current: currentState.flows, next: newState.flows }),
        connections: diffConnections({ current: currentState.connections ?? [], next: newState.connections }),
        tables: diffTables({ current: currentState.tables ?? [], next: newState.tables }),
    }
}

function flowsAreEqual({ a, b }: { a: FlowState, b: FlowState }): boolean {
    return canonicalJson(flowContent(a)) === canonicalJson(flowContent(b))
}

function tablesAreEqual({ a, b }: { a: TableState, b: TableState }): boolean {
    if (a.name !== b.name) {
        return false
    }
    if (canonicalJson(tableFields(a)) !== canonicalJson(tableFields(b))) {
        return false
    }
    const statusDiffers = !isNil(a.status) && !isNil(b.status) && a.status !== b.status
    const triggerDiffers = !isNil(a.trigger) && !isNil(b.trigger) && a.trigger !== b.trigger
    return !statusDiffers && !triggerDiffers
}

function diffFlows({ current, next }: { current: FlowState[], next: FlowState[] }): ProjectOperation[] {
    const currentByExternalId = new Map(current.map((flow) => [flow.externalId, flow]))
    const nextByExternalId = new Map(next.map((flow) => [flow.externalId, flow]))
    const deletes: ProjectOperation[] = current
        .filter((flow) => !nextByExternalId.has(flow.externalId))
        .map((flowState) => ({ type: FlowProjectOperationType.DELETE_FLOW, flowState }))
    const creates: ProjectOperation[] = next
        .filter((flow) => !currentByExternalId.has(flow.externalId))
        .map((flowState) => ({ type: FlowProjectOperationType.CREATE_FLOW, flowState }))
    const updates: ProjectOperation[] = next.flatMap((newFlowState): ProjectOperation[] => {
        const flowState = currentByExternalId.get(newFlowState.externalId)
        if (flowState === undefined) {
            return []
        }
        const normalizedNew = keepDestinationAuth({ destination: flowState, incoming: newFlowState })
        if (flowsAreEqual({ a: flowState, b: normalizedNew })) {
            return []
        }
        return [{ type: FlowProjectOperationType.UPDATE_FLOW, flowState, newFlowState: normalizedNew }]
    })
    return [...deletes, ...creates, ...updates]
}

function keepDestinationAuth({ destination, incoming }: { destination: FlowState, incoming: FlowState }): FlowState {
    const destinationSteps = new Map(flowStructureUtil.getAllSteps(destination.version.trigger).map((step) => [step.name, step]))
    const version = flowStructureUtil.transferFlow(incoming.version, (step) => {
        const previous = destinationSteps.get(step.name)
        if (isNil(previous) || !('pieceName' in step.settings) || !('pieceName' in previous.settings) || step.settings.pieceName !== previous.settings.pieceName) {
            return step
        }
        const inheritedAuth = previous.settings.input['auth']
        if (isBlank(step.settings.input['auth']) && !isBlank(inheritedAuth)) {
            step.settings.input = { ...step.settings.input, auth: inheritedAuth }
        }
        return step
    })
    return { ...incoming, version }
}

function isBlank(value: unknown): boolean {
    return value === undefined || value === null || value === ''
}

function diffTables({ current, next }: { current: TableState[], next: TableState[] | undefined }): TableOperation[] {
    if (next === undefined) {
        return []
    }
    const currentByExternalId = new Map(current.map((table) => [table.externalId, table]))
    const nextByExternalId = new Map(next.map((table) => [table.externalId, table]))
    const deletes: TableOperation[] = current
        .filter((table) => !nextByExternalId.has(table.externalId))
        .map((tableState) => ({ type: TableOperationType.DELETE_TABLE, tableState }))
    const creates: TableOperation[] = next
        .filter((table) => !currentByExternalId.has(table.externalId))
        .map((tableState) => ({ type: TableOperationType.CREATE_TABLE, tableState }))
    const updates: TableOperation[] = next.flatMap((newTableState): TableOperation[] => {
        const tableState = currentByExternalId.get(newTableState.externalId)
        if (tableState === undefined || tablesAreEqual({ a: tableState, b: newTableState })) {
            return []
        }
        return [{ type: TableOperationType.UPDATE_TABLE, tableState, newTableState }]
    })
    return [...deletes, ...creates, ...updates]
}

function diffConnections({ current, next }: { current: ConnectionState[], next: ConnectionState[] | undefined }): ConnectionOperation[] {
    if (next === undefined) {
        return []
    }
    const currentByExternalId = new Map(current.map((connection) => [connection.externalId, connection]))
    return next.flatMap((newConnectionState): ConnectionOperation[] => {
        const connectionState = currentByExternalId.get(newConnectionState.externalId)
        if (connectionState === undefined) {
            return [{ type: ConnectionOperationType.CREATE_CONNECTION, connectionState: newConnectionState }]
        }
        if (connectionState.displayName !== newConnectionState.displayName) {
            return [{ type: ConnectionOperationType.UPDATE_CONNECTION, connectionState, newConnectionState }]
        }
        return []
    })
}

function flowContent(flow: FlowState): unknown {
    return {
        displayName: flow.version.displayName,
        trigger: stripVolatileKeys(flow.version.trigger),
    }
}

function tableFields(table: TableState): unknown {
    return [...table.fields]
        .map((field) => ({ name: field.name, type: field.type, externalId: field.externalId, data: field.data }))
        .sort((a, b) => a.externalId.localeCompare(b.externalId))
}

function stripVolatileKeys(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value.map(stripVolatileKeys)
    }
    if (typeof value === 'object' && value !== null) {
        return Object.fromEntries(
            Object.entries(value)
                .filter(([key]) => !VOLATILE_STEP_KEYS.has(key))
                .map(([key, child]) => [key, stripVolatileKeys(child)]),
        )
    }
    return value
}

function canonicalJson(value: unknown): string {
    return JSON.stringify(sortKeys(value))
}

function sortKeys(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value.map(sortKeys)
    }
    if (typeof value === 'object' && value !== null) {
        return Object.fromEntries(
            Object.entries(value)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([key, child]) => [key, sortKeys(child)]),
        )
    }
    return value
}

export const projectDiffService = { diff, flowsAreEqual, tablesAreEqual }

type DiffParams = {
    currentState: ProjectState
    newState: ProjectState
}
