import { ActivepiecesError, ErrorCode } from '@activepieces/core-utils'
import { PlatformWithoutSensitiveData, WorkerToApiContract } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { hooksFactory } from '../helper/hooks-factory'

export const chatHooks = hooksFactory.create<ChatHooks>(() => ({
    rpcHandlers(): ChatRpcHandlers {
        throw new ActivepiecesError({
            code: ErrorCode.FEATURE_DISABLED,
            params: { message: 'Chat is not available' },
        })
    },
    async resolveChatEnabledForUser(): Promise<boolean> {
        return false
    },
}))

export type ChatRpcHandlers = Pick<WorkerToApiContract,
'getAgentConfig' | 'saveAgentMessages' | 'beginAgentTask' | 'finishAgentTask' | 'saveAgentFile' | 'readAgentFile' | 'updateAgentProgress' | 'heartbeatAgentConversation' | 'agentCreditsLeft' | 'updateProjectContext' |
'executeAgentTool' | 'executePieceTool' | 'executeKnowledgeBaseTool' | 'executeFlowTool' | 'updateFlowStepProgress' | 'resumeFlowStep' | 'sendAgentEmail' |
'getPersonalizationConfig' | 'getPersonalizationPrefillConfig' | 'savePersonalizationResult' | 'savePersonalizationPrefill' | 'sendPersonalizationProgress'>

export type ChatHooks = {
    rpcHandlers(log: FastifyBaseLogger): ChatRpcHandlers
    resolveChatEnabledForUser(params: { userId: string, platform: PlatformWithoutSensitiveData, isEmbedded: boolean }): Promise<boolean>
}
