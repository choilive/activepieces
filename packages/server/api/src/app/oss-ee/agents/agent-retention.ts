import { AgentRunSource } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { repoFactory } from '../../core/db/repo-factory'
import { executionDataRetention } from '../../helper/retention/execution-data-retention'
import { chatConversationEntity } from '../chat/chat.entities'

const conversationRepo = repoFactory(chatConversationEntity)

async function sweep({ log }: { log: FastifyBaseLogger }): Promise<void> {
    await executionDataRetention.sweep({
        repo: () => conversationRepo(),
        alias: 'agent_conversation',
        scopeCondition: { condition: 'agent_conversation.source = :source', parameters: { source: AgentRunSource.FLOW_STEP } },
        logLabel: 'agentRunRetention',
        log,
    })
}

export const agentRunRetention = { sweep }
