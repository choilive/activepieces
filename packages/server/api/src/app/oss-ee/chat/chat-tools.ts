import { isNil, Permission, tryCatch, tryCatchSync } from '@activepieces/core-utils'
import { AgentRunSource, agentToolClassification, AppConnection, AppConnectionStatus, ConnectionOption, FlowActionType, FlowRunStatus, FlowStatus, flowStructureUtil, McpToolResult, Project, RunEnvironment } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { z } from 'zod'
import { appConnectionService } from '../../app-connection/app-connection-service/app-connection-service'
import { flowService } from '../../flows/flow/flow.service'
import { flowRunService } from '../../flows/flow-run/flow-run-service'
import { resolvePermissionChecker } from '../../mcp/mcp-permissions'
import { executeCodeActionRun, executePieceActionRun } from '../../mcp/tools/flow-run-utils'
import { mcpUtils } from '../../mcp/tools/mcp-utils'
import { pieceMetadataService } from '../../pieces/metadata/piece-metadata-service'
import { projectService } from '../../project/project-service'
import { tableService } from '../../tables/table/table.service'
import { chatAgentSurfaceTools } from './chat-agent-surface-tools'
import { chatFiles } from './chat-files'
import { chatStore, SelectedConnection } from './chat-store'
import { chatService } from './chat.service'

const MAX_APPROVAL_WAIT_MS = 50_000
const LIST_LIMIT_PER_PROJECT = 50

async function executeCrossProjectTool({ toolName, toolInput, platformId, userId, conversationId, source, log }: ExecuteToolParams): Promise<{ result: unknown }> {
    const scope = { platformId, userId, conversationId, log }
    switch (toolName) {
        case '__cancel_check': {
            const input = z.object({ conversationId: z.string(), runId: z.string() }).parse(toolInput)
            return { result: await chatStore.isCancelRequested(input) }
        }
        case '__approval_wait': {
            const input = z.object({ gateId: z.string(), timeoutMs: z.number().default(MAX_APPROVAL_WAIT_MS) }).parse(toolInput)
            const decision = await chatStore.waitForDecision({ gateId: input.gateId, userId, timeoutMs: Math.min(input.timeoutMs, MAX_APPROVAL_WAIT_MS) })
            return { result: isNil(decision) ? 'pending' : { approved: decision.approved, ...(decision.payload === undefined ? {} : { payload: decision.payload }) } }
        }
        case '__store_pending_gate': {
            const input = z.object({ conversationId: z.string(), gateId: z.string(), toolName: z.string(), displayName: z.string(), toolInput: z.record(z.string(), z.unknown()) }).parse(toolInput)
            await chatService.getForTurnOrThrow({ id: input.conversationId, platformId, userId })
            await chatStore.registerGate({
                gateId: input.gateId,
                ownerId: userId,
                conversationId: input.conversationId,
                gate: { gateId: input.gateId, toolName: input.toolName, displayName: input.displayName, toolInput: input.toolInput },
            })
            return { result: { success: true } }
        }
        case '__store_selected_connection': {
            const input = z.object({ pieceName: z.string(), connectionExternalId: z.string(), label: z.string(), projectId: z.string() }).parse(toolInput)
            if (!isNil(conversationId)) {
                await chatStore.setSelectedConnection({
                    conversationId,
                    pieceName: normalizePiece(input.pieceName),
                    connection: { connectionExternalId: input.connectionExternalId, label: input.label, projectId: input.projectId },
                })
            }
            return { result: { success: true } }
        }
        case '__flow_write_check':
            return { result: await flowWriteCheck({ ...scope, flowId: z.object({ flowId: z.string() }).parse(toolInput).flowId }) }
        case 'ap_discover_action_auth':
            return { result: await discoverActionAuth({ ...scope, pieceName: z.object({ pieceName: z.string() }).parse(toolInput).pieceName }) }
        case 'ap_execute_action':
            return { result: await runPieceAction({ ...scope, input: parseActionInput(toolInput), readOnly: false }) }
        case 'ap_explore_data': {
            const input = parseActionInput(toolInput)
            if (!agentToolClassification.isReadOnlyActionCall({ actionName: input.actionName, input: input.input })) {
                return { result: agentToolClassification.readOnlyRejection(input.actionName) }
            }
            return { result: await runPieceAction({ ...scope, input, readOnly: true }) }
        }
        case 'ap_run_code':
            return { result: await runCode({ ...scope, input: parseCodeInput(toolInput) }) }
        case 'ap_list_across_projects':
            return { result: await listAcrossProjects({ ...scope, input: z.object({ resource: z.enum(['flows', 'tables', 'runs', 'connections']), status: z.string().optional() }).parse(toolInput) }) }
        case 'ap_revalidate_connection':
            return { result: await revalidateConnection({ ...scope, connectionExternalId: z.object({ connectionExternalId: z.string() }).parse(toolInput).connectionExternalId }) }
        case '__get_selected_connection': {
            const { pieceName } = z.object({ pieceName: z.string() }).parse(toolInput)
            const selected = isNil(conversationId) ? null : await chatStore.getSelectedConnection({ conversationId, pieceName: normalizePiece(pieceName) })
            return { result: isNil(selected) ? null : { externalId: selected.connectionExternalId, label: selected.label } }
        }
        case '__get_available_connections': {
            const { pieceName } = z.object({ pieceName: z.string() }).parse(toolInput)
            return { result: isNil(conversationId) ? [] : await chatStore.getAvailableConnections({ conversationId, pieceName: normalizePiece(pieceName) }) }
        }
        case '__action_read_only':
            return { result: null }
        case '__action_requires_auth': {
            const { pieceName, actionName } = z.object({ pieceName: z.string(), actionName: z.string() }).parse(toolInput)
            return { result: await actionRequiresAuth({ ...scope, pieceName, actionName }) }
        }
        default:
            if (chatAgentSurfaceTools.handles({ toolName })) {
                return { result: await chatAgentSurfaceTools.execute({ toolName, toolInput, platformId, userId, conversationId, requestSource: source, log }) }
            }
            return { result: { success: false, error: 'Unknown tool' } }
    }
}

async function actionRequiresAuth({ platformId, userId, conversationId, pieceName, actionName, log }: ToolScope & { pieceName: string, actionName: string }): Promise<boolean | null> {
    const projectId = await resolveTargetProject({ platformId, userId, conversationId, log })
    const lookup = await mcpUtils.lookupPieceComponent({ pieceName, componentName: actionName, componentType: 'action', platformId, projectId: projectId ?? undefined, log })
    if (lookup.error) {
        return null
    }
    const pieceNeedsAuth = Array.isArray(lookup.piece.auth) ? lookup.piece.auth.length > 0 : !isNil(lookup.piece.auth)
    return pieceNeedsAuth && lookup.component.requireAuth
}

async function discoverActionAuth({ platformId, userId, conversationId, pieceName, log }: ToolScope & { pieceName: string }): Promise<unknown> {
    const normalized = normalizePiece(pieceName)
    const projects = await chatService.listAccessibleProjects({ platformId, userId, log })
    const piece = await pieceMetadataService(log).get({ name: normalized, platformId, projectId: projects[0]?.id })
    if (isNil(piece)) {
        return textResult({ text: `❌ Piece "${normalized}" not found. Use ap_research_pieces to get valid piece names.` })
    }
    const requiresAuth = Array.isArray(piece.auth) ? piece.auth.length > 0 : !isNil(piece.auth)
    if (!requiresAuth) {
        return { noAuthRequired: true, piece: normalized }
    }
    const connections = await findConnectionOptions({ platformId, projects, pieceName: normalized, log })
    if (!isNil(conversationId)) {
        await chatStore.setAvailableConnections({ conversationId, pieceName: normalized, connections })
    }
    if (connections.length === 0) {
        return { needsConnection: true, piece: normalized, displayName: piece.displayName }
    }
    return { pickConnection: true, piece: normalized, displayName: piece.displayName, connections }
}

async function findConnectionOptions({ platformId, projects, pieceName, externalIds, log }: { platformId: string, projects: Project[], pieceName: string, externalIds?: string[], log: FastifyBaseLogger }): Promise<ConnectionOption[]> {
    if (projects.length === 0) {
        return []
    }
    const page = await appConnectionService(log).list({
        projectId: null,
        projectIds: projects.map((project) => project.id),
        platformId,
        pieceNames: [pieceName],
        cursorRequest: null,
        scope: undefined,
        displayName: undefined,
        status: undefined,
        limit: 200,
        externalIds,
    })
    return page.data.flatMap((connection) => toConnectionOption({ connection, projects }))
}

function toConnectionOption({ connection, projects }: { connection: AppConnection, projects: Project[] }): ConnectionOption[] {
    const project = projects.find((candidate) => connection.projectIds.includes(candidate.id))
    if (isNil(project)) {
        return []
    }
    return [{
        label: connection.displayName,
        project: project.displayName,
        externalId: connection.externalId,
        projectId: project.id,
        status: connection.status,
    }]
}

async function runPieceAction({ platformId, userId, conversationId, input, readOnly, log }: ToolScope & { input: ActionInput, readOnly: boolean }): Promise<unknown> {
    const pieceName = normalizePiece(input.pieceName)
    const selected = isNil(conversationId) ? null : await chatStore.getSelectedConnection({ conversationId, pieceName })
    const projectId = await resolveTargetProject({ platformId, userId, conversationId, preferredProjectId: selected?.projectId, log })
    if (isNil(projectId)) {
        return textResult({ text: '❌ No accessible project found for this user.' })
    }
    if (!readOnly) {
        const denied = await denyWithoutWritePermission({ userId, projectId, toolTitle: 'ap_execute_action', log })
        if (!isNil(denied)) {
            return denied
        }
    }
    const connection = await resolveConnection({ conversationId, pieceName, selected, inlineAuth: input.input?.['auth'] })
    if (isNil(connection)) {
        const piece = await pieceMetadataService(log).get({ name: pieceName, platformId, projectId })
        const requiresAuth = !isNil(piece) && (Array.isArray(piece.auth) ? piece.auth.length > 0 : !isNil(piece.auth))
        if (requiresAuth) {
            return { needsConnection: true, piece: pieceName, displayName: piece.displayName }
        }
    }
    const result = await executePieceActionRun({
        projectId,
        pieceName,
        actionName: input.actionName,
        input: input.input,
        connectionExternalId: connection?.externalId,
        log,
    })
    const errorSummary = result.structuredContent?.['errorSummary']
    return {
        ...result,
        _meta: {
            ...(isNil(connection?.label) ? {} : { connectionLabel: connection.label }),
            ...(typeof errorSummary === 'string' ? { errorSummary } : {}),
        },
    }
}

// Priority: the user's pick for this piece, the only connection known, then an inline auth value.
async function resolveConnection({ conversationId, pieceName, selected, inlineAuth }: {
    conversationId?: string
    pieceName: string
    selected: SelectedConnection | null
    inlineAuth: unknown
}): Promise<{ externalId: string, label?: string } | null> {
    if (!isNil(selected)) {
        return { externalId: selected.connectionExternalId, label: selected.label }
    }
    if (!isNil(conversationId)) {
        const available = await chatStore.getAvailableConnections({ conversationId, pieceName })
        if (available.length === 1) {
            return { externalId: available[0].externalId, label: available[0].label }
        }
    }
    return typeof inlineAuth === 'string' ? { externalId: inlineAuth } : null
}

async function runCode({ platformId, userId, conversationId, input, log }: ToolScope & { input: CodeInput }): Promise<unknown> {
    const projectId = await resolveTargetProject({ platformId, userId, conversationId, log })
    if (isNil(projectId)) {
        return textResult({ text: '❌ No accessible project found for this user.' })
    }
    const denied = await denyWithoutWritePermission({ userId, projectId, toolTitle: 'ap_run_code', log })
    if (!isNil(denied)) {
        return denied
    }
    const loaded = await Promise.all((input.inputFileIds ?? []).map((fileId) => chatFiles.load({ platformId, fileId, log })))
    const files = loaded.filter((file) => !isNil(file))
    const jsonData = files.filter((file) => file.mimeType === 'application/json').flatMap((file) => {
        const { data } = parseJson({ text: file.data.toString('utf8') })
        return data === undefined ? [] : [data]
    })
    const codeInputs: Record<string, unknown> = {
        ...(files.length > 0 ? { files: files.map((file) => ({ name: file.name, mimeType: file.mimeType, base64: file.data.toString('base64') })) } : {}),
        ...(jsonData.length > 0 ? { data: jsonData.length === 1 ? jsonData[0] : jsonData } : {}),
        ...input.input,
    }
    const result = await executeCodeActionRun({ projectId, code: input.code, packageJson: input.packageJson, input: codeInputs, log })
    if (result.status !== 'succeeded') {
        return { text: `❌ Code ${result.status}: ${result.errorMessage ?? 'no details'}`, producedFiles: [] }
    }
    return collectCodeOutput({ output: result.output, platformId, projectId, log })
}

async function collectCodeOutput({ output, platformId, projectId, log }: { output: unknown, platformId: string, projectId: string, log: FastifyBaseLogger }): Promise<{ text: string, producedFiles: ProducedFile[] }> {
    const parsed = z.object({ files: z.array(z.object({ name: z.string(), mimeType: z.string(), base64: z.string() })) }).loose().safeParse(output)
    if (!parsed.success) {
        return { text: `✅ ${typeof output === 'string' ? output : JSON.stringify(output) ?? '(no output)'}`, producedFiles: [] }
    }
    const { files, ...rest } = parsed.data
    const producedFiles = await Promise.all(files.map(async (file) => {
        const data = Buffer.from(file.base64, 'base64')
        const saved = await chatFiles.save({ platformId, projectId, data, mediaType: file.mimeType, fileName: file.name, log })
        return { fileId: saved.fileId, url: saved.url, mediaType: file.mimeType, fileName: file.name, byteSize: data.length }
    }))
    return { text: `✅ ${JSON.stringify(rest)}`, producedFiles }
}

async function listAcrossProjects({ platformId, userId, input, log }: ToolScope & { input: { resource: 'flows' | 'tables' | 'runs' | 'connections', status?: string } }): Promise<McpToolResult> {
    const projects = await chatService.listAccessibleProjects({ platformId, userId, log })
    const sections = await Promise.all(projects.map(async (project) => {
        const lines = await listProjectResource({ project, platformId, input, log })
        return `## ${project.displayName} (id: ${project.id})\n${lines.length === 0 ? '(none)' : lines.join('\n')}`
    }))
    return textResult({ text: sections.join('\n\n') })
}

async function listProjectResource({ project, platformId, input, log }: { project: Project, platformId: string, input: { resource: 'flows' | 'tables' | 'runs' | 'connections', status?: string }, log: FastifyBaseLogger }): Promise<string[]> {
    switch (input.resource) {
        case 'flows': {
            const status = Object.values(FlowStatus).find((value) => value === input.status)
            const flows = await flowService(log).list({ projectIds: [project.id], cursorRequest: null, limit: LIST_LIMIT_PER_PROJECT, status: isNil(status) ? undefined : [status], name: undefined })
            return flows.data.map((flow) => `- ${flow.version.displayName} (id: ${flow.id}, status: ${flow.status})`)
        }
        case 'tables': {
            const tables = await tableService.list({ projectId: project.id, cursor: undefined, limit: LIST_LIMIT_PER_PROJECT, name: undefined, externalIds: undefined, folderId: undefined, includeRowCount: false })
            return tables.data.map((table) => `- ${table.name} (id: ${table.id})`)
        }
        case 'runs': {
            const status = Object.values(FlowRunStatus).find((value) => value === input.status)
            const runs = await flowRunService(log).list({ projectId: project.id, flowId: undefined, status: isNil(status) ? undefined : [status], environment: RunEnvironment.PRODUCTION, cursor: null, limit: 10 })
            return runs.data.map((run) => `- run ${run.id} (flow: ${run.flowId}, status: ${run.status})`)
        }
        case 'connections': {
            const status = Object.values(AppConnectionStatus).find((value) => value === input.status)
            const connections = await appConnectionService(log).list({ projectId: project.id, platformId, pieceNames: undefined, cursorRequest: null, scope: undefined, displayName: undefined, status: isNil(status) ? undefined : [status], limit: LIST_LIMIT_PER_PROJECT, externalIds: undefined })
            return connections.data.map((connection) => `- ${connection.displayName} (piece: ${connection.pieceName}, externalId: ${connection.externalId}, status: ${connection.status})`)
        }
    }
}

async function revalidateConnection({ platformId, userId, connectionExternalId, log }: ToolScope & { connectionExternalId: string }): Promise<unknown> {
    const projects = await chatService.listAccessibleProjects({ platformId, userId, log })
    const page = await appConnectionService(log).list({
        projectId: null,
        projectIds: projects.map((project) => project.id),
        platformId,
        pieceNames: undefined,
        cursorRequest: null,
        scope: undefined,
        displayName: undefined,
        status: undefined,
        limit: 1,
        externalIds: [connectionExternalId],
    })
    const connection = page.data[0]
    const projectId = connection?.projectIds.find((id) => projects.some((project) => project.id === id))
    if (isNil(connection) || isNil(projectId)) {
        return textResult({ text: `❌ Connection "${connectionExternalId}" was not found in your projects.` })
    }
    const { data, error } = await tryCatch(() => appConnectionService(log).revalidate({ id: connection.id, projectId, platformId }))
    if (error) {
        return { status: AppConnectionStatus.ERROR, working: false }
    }
    return { status: data.status, working: data.status === AppConnectionStatus.ACTIVE }
}

async function flowWriteCheck({ platformId, userId, conversationId, flowId, log }: ToolScope & { flowId: string }): Promise<unknown> {
    const projectId = await resolveTargetProject({ platformId, userId, conversationId, log })
    if (isNil(projectId)) {
        return { hasWrites: false, writeSteps: [], flowName: '' }
    }
    const flow = await flowService(log).getOnePopulated({ id: flowId, projectId })
    if (isNil(flow)) {
        return { hasWrites: false, writeSteps: [], flowName: '' }
    }
    const writeSteps = flowStructureUtil.getAllSteps(flow.version.trigger)
        .filter((step) => step.type === FlowActionType.PIECE && agentToolClassification.isWriteActionName(step.settings.actionName ?? ''))
        .map((step) => step.displayName)
    return { hasWrites: writeSteps.length > 0, writeSteps, flowName: flow.version.displayName }
}

async function resolveTargetProject({ platformId, userId, conversationId, preferredProjectId, log }: {
    platformId: string
    userId: string
    conversationId?: string
    preferredProjectId?: string
    log: FastifyBaseLogger
}): Promise<string | null> {
    const projects = await chatService.listAccessibleProjects({ platformId, userId, log })
    const conversation = isNil(conversationId) ? null : await chatService.conversationRepo().findOneBy({ id: conversationId, platformId, userId })
    const candidates = [preferredProjectId, conversation?.projectId]
    const accessible = candidates.find((candidate) => !isNil(candidate) && projects.some((project) => project.id === candidate))
    return accessible ?? projects[0]?.id ?? null
}

// Runs before any connection lookup or execution.
async function denyWithoutWritePermission({ userId, projectId, toolTitle, log }: { userId: string, projectId: string, toolTitle: string, log: FastifyBaseLogger }): Promise<McpToolResult | null> {
    const checker = await resolvePermissionChecker({ userId, projectId, log })
    return checker.check(Permission.WRITE_RUN, toolTitle)
}

function normalizePiece(pieceName: string): string {
    return mcpUtils.normalizePieceName(pieceName) ?? pieceName
}

function parseActionInput(toolInput: Record<string, unknown>): ActionInput {
    return z.object({ pieceName: z.string(), actionName: z.string(), input: z.record(z.string(), z.unknown()).optional() }).parse(toolInput)
}

function parseCodeInput(toolInput: Record<string, unknown>): CodeInput {
    return z.object({
        code: z.string(),
        packageJson: z.string().optional(),
        inputFileIds: z.array(z.string()).optional(),
        input: z.record(z.string(), z.unknown()).optional(),
    }).parse(toolInput)
}

function parseJson({ text }: { text: string }): { data: unknown } {
    const { data } = tryCatchSync(() => JSON.parse(text))
    return { data: data ?? undefined }
}

function textResult({ text }: { text: string }): McpToolResult {
    return { content: [{ type: 'text', text }] }
}

async function listConversationConnections({ platformId, userId, conversationId, pieceName, log }: { platformId: string, userId: string, conversationId: string, pieceName: string, log: FastifyBaseLogger }): Promise<ConnectionOption[]> {
    const normalized = normalizePiece(pieceName)
    const stored = await chatStore.getAvailableConnections({ conversationId, pieceName: normalized })
    if (stored.length > 0) {
        return stored
    }
    const projects = await chatService.listAccessibleProjects({ platformId, userId, log })
    const connections = await findConnectionOptions({ platformId, projects, pieceName: normalized, log })
    await chatStore.setAvailableConnections({ conversationId, pieceName: normalized, connections })
    return connections
}

async function listPinnedConnection({ platformId, projectId, externalId, pieceName, log }: { platformId: string, projectId: string, externalId: string, pieceName: string, log: FastifyBaseLogger }): Promise<ConnectionOption[]> {
    const project = await projectService(log).getOne(projectId)
    if (isNil(project) || project.platformId !== platformId) {
        return []
    }
    return findConnectionOptions({ platformId, projects: [project], pieceName: normalizePiece(pieceName), externalIds: [externalId], log })
}

export { executeCrossProjectTool, listConversationConnections, listPinnedConnection }

type ToolScope = {
    platformId: string
    userId: string
    conversationId?: string
    log: FastifyBaseLogger
}

type ExecuteToolParams = ToolScope & {
    source?: AgentRunSource
    toolName: string
    toolInput: Record<string, unknown>
}

type ActionInput = {
    pieceName: string
    actionName: string
    input?: Record<string, unknown>
}

type CodeInput = {
    code: string
    packageJson?: string
    inputFileIds?: string[]
    input?: Record<string, unknown>
}

type ProducedFile = {
    fileId: string
    url: string
    mediaType: string
    fileName: string
    byteSize: number
}
