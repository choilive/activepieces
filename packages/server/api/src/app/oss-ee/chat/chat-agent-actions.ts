import { createLanguageModel } from '@activepieces/ai-providers'
import { ActivepiecesError, connectionTemplate, ErrorCode, isNil, isObject, tryCatch, tryCatchSync } from '@activepieces/core-utils'
import { AgentActionKind, AgentActionOutcome, AgentConversation, agentToolClassification, ApplicationEventName, ExecuteFlowToolRequest, ExecuteFlowToolResponse, ExecuteKnowledgeBaseToolRequest, ExecuteKnowledgeBaseToolResponse, ExecutePieceToolRequest, ExecutePieceToolResponse, FieldControlMode, FlowStatus, McpToolResult } from '@activepieces/shared'
import { generateText } from 'ai'
import { FastifyBaseLogger } from 'fastify'
import { ProviderScope } from '../../ai/ai-key-scope'
import { aiProviderService } from '../../ai/ai-provider-service'
import { appConnectionService } from '../../app-connection/app-connection-service/app-connection-service'
import { repoFactory } from '../../core/db/repo-factory'
import { flowService } from '../../flows/flow/flow.service'
import { flowRunService } from '../../flows/flow-run/flow-run-service'
import { applicationEvents } from '../../helper/application-events'
import { knowledgeBaseService } from '../../knowledge-base/knowledge-base.service'
import { extractMcpTriggerInput, resolveRunnableFlow, runFlowAsTool } from '../../mcp/mcp-server-builder'
import { executePieceActionRun } from '../../mcp/tools/flow-run-utils'
import { mcpUtils } from '../../mcp/tools/mcp-utils'
import { agentEntity } from '../agents/agents.entities'
import { chatService } from './chat.service'

const SEARCH_LIMIT = 5

const agentRepo = repoFactory(agentEntity)

async function executePieceTool({ request, log }: { request: ExecutePieceToolRequest, log: FastifyBaseLogger }): Promise<ExecutePieceToolResponse> {
    const conversation = await loadConversation({ conversationId: request.conversationId, runId: request.runId })
    const { piece } = request
    const failure = (text: string): ExecutePieceToolResponse => ({ result: failureResult({ text }), resolvedInput: {}, actionDisplayName: piece.actionName })
    if (isNil(conversation.projectId)) {
        return failure('No project is selected for this run.')
    }
    const { projectId, platformId } = conversation
    // TODO(spec): the property schema comes from the latest piece version while execution uses piece.pieceVersion; mcpUtils.lookupPieceComponent has no version parameter
    const lookup = await mcpUtils.lookupPieceComponent({ pieceName: piece.pieceName, componentName: piece.actionName, componentType: 'action', projectId, platformId, log })
    if (lookup.error) {
        return { result: lookup.error, resolvedInput: {}, actionDisplayName: piece.actionName }
    }
    const action = lookup.component
    const pinnedExternalId = connectionTemplate.unwrapExternalId(piece.predefinedInput?.auth) ?? undefined
    const connection = isNil(pinnedExternalId) ? null : await appConnectionService(log).getOneWithoutValue({ projectId, platformId, externalId: pinnedExternalId })
    const pieceNeedsAuth = Array.isArray(lookup.piece.auth) ? lookup.piece.auth.length > 0 : !isNil(lookup.piece.auth)
    if (!isNil(pinnedExternalId) && isNil(connection)) {
        return { result: failureResult({ text: `The connection "${pinnedExternalId}" is not available in this project.` }), resolvedInput: {}, actionDisplayName: action.displayName }
    }
    if (pieceNeedsAuth && action.requireAuth && isNil(pinnedExternalId)) {
        return { result: failureResult({ text: 'Missing auth (connection required): pin a connection for this piece.' }), resolvedInput: {}, actionDisplayName: action.displayName }
    }

    const fields = piece.predefinedInput?.fields ?? {}
    const summaries = mcpUtils.buildPropSummaries(action.props)
    const fixed = Object.fromEntries(summaries.flatMap((prop) => fields[prop.name]?.mode === FieldControlMode.CHOOSE_YOURSELF ? [[prop.name, fields[prop.name]?.value]] : []))
    const decided = summaries.filter((prop) => (fields[prop.name]?.mode ?? FieldControlMode.AGENT_DECIDE) === FieldControlMode.AGENT_DECIDE)
    const inferred = await inferInput({ request, conversationProjectId: projectId, platformId, decided, instruction: request.instruction, actionName: action.displayName, log })
    if (typeof inferred === 'string') {
        return { result: failureResult({ text: inferred }), resolvedInput: fixed, actionDisplayName: action.displayName }
    }
    const input = { ...inferred, ...fixed }

    const result = await executePieceActionRun({
        projectId,
        pieceName: piece.pieceName,
        pieceVersion: piece.pieceVersion,
        actionName: piece.actionName,
        input,
        ...(isNil(pinnedExternalId) ? {} : { connectionExternalId: pinnedExternalId }),
        log,
    })
    const response: ExecutePieceToolResponse = {
        result,
        resolvedInput: input,
        actionDisplayName: action.displayName,
        ...(isNil(connection) ? {} : { connectionLabel: connection.displayName }),
    }
    if (!agentToolClassification.isReadOnlyActionCall({ actionName: piece.actionName, input })) {
        await emitActionEvent({
            conversation,
            action: { kind: AgentActionKind.PIECE, pieceName: piece.pieceName, pieceDisplayName: lookup.piece.displayName, actionName: piece.actionName, displayName: action.displayName },
            outcome: outcomeOf({ result }),
            connection: isNil(connection) ? undefined : { externalId: connection.externalId, label: connection.displayName },
            log,
        })
    }
    return response
}

async function inferInput({ request, conversationProjectId, platformId, decided, instruction, actionName, log }: {
    request: ExecutePieceToolRequest
    conversationProjectId: string
    platformId: string
    decided: { name: string, type: string, required: boolean, displayName: string, description?: string }[]
    instruction: string
    actionName: string
    log: FastifyBaseLogger
}): Promise<Record<string, unknown> | string> {
    if (decided.length === 0) {
        return {}
    }
    const { data, error } = await tryCatch(async () => {
        const scope: ProviderScope = { type: 'project', projectId: conversationProjectId }
        const credentials = isNil(request.provider)
            ? await aiProviderService(log).getChatProvider({ platformId, scope })
            : await aiProviderService(log).getConfigOrThrow({ platformId, provider: request.provider, scope, ...(isNil(request.providerConfigId) ? {} : { configId: request.providerConfigId }) })
        if (isNil(credentials)) {
            throw new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'ChatAiProvider' } })
        }
        return generateText({
            model: createLanguageModel({ credentials, modelId: request.modelId }),
            system: 'You fill in the input of one action from an instruction. Answer with a single JSON object that holds only the listed properties, using the exact property names. Leave out a property you cannot determine. No prose.',
            prompt: `Action: ${actionName}\nInstruction: ${instruction}\nProperties:\n${decided.map((prop) => `- ${prop.name} (${prop.type}${prop.required ? ', required' : ''}): ${prop.description ?? prop.displayName}`).join('\n')}`,
        })
    })
    if (!isNil(error) || isNil(data)) {
        log.warn({ error }, '[chatAgentActions#inferInput] The model could not fill the action input')
        return 'The model could not work out the input for this action.'
    }
    const names = new Set(decided.map((prop) => prop.name))
    const parsed = parseObject({ text: data.text })
    return Object.fromEntries(Object.entries(parsed).filter(([name]) => names.has(name)))
}

async function executeFlowTool({ request, log }: { request: ExecuteFlowToolRequest, log: FastifyBaseLogger }): Promise<ExecuteFlowToolResponse> {
    const conversation = await loadConversation({ conversationId: request.conversationId, runId: request.runId })
    if (isNil(conversation.projectId)) {
        return { result: failureResult({ text: 'No project is selected for this run.' }) }
    }
    const { projectId } = conversation
    const { data: flow } = await tryCatch(() => flowService(log).getOnePopulated({ id: request.flowId, projectId, ...(isNil(request.flowVersionId) ? {} : { versionId: request.flowVersionId }) }))
    if (isNil(flow) || flow.status !== FlowStatus.ENABLED || isNil(flow.publishedVersionId)) {
        return { result: failureResult({ text: 'This flow is not available: it must be enabled and published in this project.' }) }
    }
    const runnable = isNil(request.flowVersionId) ? await resolveRunnableFlow({ flow, projectId, log }) : flow
    const { mcpInputs } = extractMcpTriggerInput(runnable)
    const result = await runFlowAsTool({ flow: runnable, properties: mcpInputs, payload: request.toolInput, returnsResponse: request.returnsResponse, log })
    await emitActionEvent({
        conversation,
        action: { kind: AgentActionKind.FLOW, flowId: runnable.id, displayName: runnable.version.displayName },
        outcome: outcomeOf({ result }),
        log,
    })
    return { result }
}

async function executeKnowledgeBaseTool({ request, log }: { request: ExecuteKnowledgeBaseToolRequest, log: FastifyBaseLogger }): Promise<ExecuteKnowledgeBaseToolResponse> {
    const conversation = await loadConversation({ conversationId: request.conversationId, runId: request.runId })
    if (isNil(conversation.projectId)) {
        return { result: failureResult({ text: 'No project is selected for this run.' }) }
    }
    const { projectId, platformId } = conversation
    await knowledgeBaseService(log).getFileOrThrow({ projectId, id: request.knowledgeBaseFileId })
    const { data: passages, error } = await tryCatch(async () => {
        const embed = await knowledgeBaseService(log).embedderFor({ projectId, platformId })
        const [queryEmbedding] = await embed([request.query])
        return knowledgeBaseService(log).search({ projectId, knowledgeBaseFileIds: [request.knowledgeBaseFileId], queryEmbedding, limit: SEARCH_LIMIT })
    })
    if (!isNil(error) || isNil(passages)) {
        log.warn({ error, project: { id: projectId } }, '[chatAgentActions#executeKnowledgeBaseTool] The knowledge base is unavailable')
        return { result: failureResult({ text: 'The knowledge base cannot be searched right now.' }) }
    }
    const text = passages.length === 0
        ? 'No relevant passage was found.'
        : [...passages].sort((a, b) => b.score - a.score).map((passage, index) => `[${index + 1}] ${passage.content}`).join('\n\n')
    return { result: { content: [{ type: 'text', text }] } }
}

async function loadConversation({ conversationId, runId }: { conversationId: string, runId?: string }): Promise<AgentConversation> {
    const conversation = await chatService.conversationRepo().findOneBy({ id: conversationId })
    if (isNil(conversation)) {
        throw new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'ChatConversation', entityId: conversationId } })
    }
    chatService.assertRunCurrent({ conversation, runId })
    return conversation
}

async function emitActionEvent({ conversation, action, outcome, connection, log }: {
    conversation: AgentConversation
    action: ActionEventData
    outcome: AgentActionOutcome
    connection?: { externalId: string, label?: string }
    log: FastifyBaseLogger
}): Promise<void> {
    const agent = isNil(conversation.agentId) ? null : await agentRepo().findOneBy({ id: conversation.agentId })
    const flowRun = isNil(conversation.flowRunId) || isNil(conversation.projectId) ? null : await flowRunService(log).getOne({ id: conversation.flowRunId, projectId: conversation.projectId })
    applicationEvents(log).sendUserEvent(
        { platformId: conversation.platformId, projectId: conversation.projectId ?? undefined, userId: conversation.userId },
        {
            action: ApplicationEventName.AGENT_ACTION_EXECUTED,
            data: {
                source: conversation.source,
                conversation: { id: conversation.id, source: conversation.source },
                ...(isNil(agent) ? {} : { agent: { id: agent.id, displayName: agent.displayName } }),
                ...(isNil(flowRun) ? {} : { flow: { id: flowRun.flowId, runId: flowRun.id } }),
                action,
                outcome,
                ...(isNil(connection) ? {} : { connection }),
            },
        },
    )
}

function outcomeOf({ result }: { result: McpToolResult }): AgentActionOutcome {
    return result.isError === true ? AgentActionOutcome.FAILED : AgentActionOutcome.SUCCEEDED
}

function parseObject({ text }: { text: string }): Record<string, unknown> {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    const { data } = tryCatchSync(() => JSON.parse(text.slice(start, end + 1)))
    return isObject(data) ? data : {}
}

function failureResult({ text }: { text: string }): McpToolResult {
    return { content: [{ type: 'text', text: `❌ ${text}` }], isError: true }
}

export const chatAgentActions = {
    executePieceTool,
    executeFlowTool,
    executeKnowledgeBaseTool,
}

type ActionEventData =
    | { kind: AgentActionKind.PIECE, pieceName: string, pieceDisplayName: string, actionName: string, displayName: string }
    | { kind: AgentActionKind.FLOW, flowId: string, displayName: string }
