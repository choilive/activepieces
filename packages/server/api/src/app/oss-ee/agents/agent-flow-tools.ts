import { isNil } from '@activepieces/core-utils'
import { AgentTool, AgentToolType, FlowStatus, FlowTriggerType, FlowVersionState, MCP_TRIGGER_PIECE_NAME, ResolvedAgentFlowTool } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { z } from 'zod'
import { flowService } from '../../flows/flow/flow.service'
import { extractMcpTriggerInput } from '../../mcp/mcp-server-builder'
import { mcpToolInput } from '../../mcp/mcp-tool-input'

async function resolveFlowTools({ tools, projectId, log }: { tools: AgentTool[], projectId: string, log: FastifyBaseLogger }): Promise<ResolvedAgentFlowTool[]> {
    const flowTools = tools.flatMap((tool) => tool.type === AgentToolType.FLOW ? [tool] : [])
    if (flowTools.length === 0) {
        return []
    }
    const page = await flowService(log).list({
        projectIds: [projectId],
        cursorRequest: null,
        externalIds: flowTools.map((tool) => tool.externalFlowId),
        versionState: FlowVersionState.LOCKED,
        includeTriggerSource: false,
    })
    return flowTools.flatMap((tool): ResolvedAgentFlowTool[] => {
        const flow = page.data.find((candidate) => candidate.externalId === tool.externalFlowId)
        const trigger = flow?.version.trigger
        const isRunnable = !isNil(flow) && flow.status === FlowStatus.ENABLED && trigger?.type === FlowTriggerType.PIECE && trigger.settings.pieceName === MCP_TRIGGER_PIECE_NAME
        if (!isRunnable) {
            log.warn({ flow: { externalId: tool.externalFlowId }, project: { id: projectId } }, '[agentFlowTools#resolveFlowTools] Dropping a flow tool that is not an enabled, published MCP flow')
            return []
        }
        const { toolDescription, mcpInputs, returnsResponse } = extractMcpTriggerInput(flow)
        return [{
            toolName: tool.toolName,
            flowId: flow.id,
            flowVersionId: flow.version.id,
            description: toolDescription,
            inputSchema: z.toJSONSchema(z.object(mcpToolInput.modelInputShape({ properties: mcpInputs })), { io: 'input', unrepresentable: 'any' }),
            returnsResponse,
        }]
    })
}

export const agentFlowTools = { resolveFlowTools }
