import { ActivepiecesError, ErrorCode, isNil } from '@activepieces/core-utils'
import { AgentConfigResponse, AgentConversationStatus, BeginAgentTaskResponse, ExecuteAgentToolResponse, ExecuteFlowToolResponse, ExecuteKnowledgeBaseToolResponse, ExecutePieceToolResponse, PersistedAgentMessage, PersistedAgentMessageSchema, PersistedAgentPartType, PersistedAgentRole, PersonalizationConfigResponse, PersonalizationPrefillConfigResponse, ReadFlowStepFileResponse, SaveAgentFileResponse, SendAgentEmailResponse } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { z } from 'zod'
import { aiProviderService } from '../../ai/ai-provider-service'
import { ChatRpcHandlers } from '../../chat/chat-hooks'
import { userService } from '../../user/user-service'
import { ossEeEmailService } from '../helper/email/email-service'
import { chatAgentActions } from './chat-agent-actions'
import { chatAgentConfig } from './chat-agent-config'
import { chatAgentTasks } from './chat-agent-tasks'
import { chatFiles } from './chat-files'
import { chatFlowStep } from './chat-flow-step'
import { chatPersonalization } from './chat-personalization'
import { chatStore } from './chat-store'
import { executeCrossProjectTool } from './chat-tools'
import { jsonColumn } from './chat.entities'
import { chatService } from './chat.service'

const MessagesSchema = z.array(z.record(z.string(), z.unknown()))
const UiMessagesSchema = z.array(PersistedAgentMessageSchema)

export const ossEeChatRpcHandlers = (log: FastifyBaseLogger): ChatRpcHandlers => ({
    async getAgentConfig(request): Promise<AgentConfigResponse> {
        return chatAgentConfig.getAgentConfig({ request, log })
    },

    async updateAgentProgress({ conversationId, runId, uiMessages, messages, turn }): Promise<void> {
        const repo = chatService.conversationRepo()
        const stored = await repo.findOneBy({ id: conversationId })
        if (isNil(stored)) {
            return
        }
        chatService.assertRunCurrent({ conversation: stored, runId })
        if (!isNil(turn)) {
            await repo.update(
                { id: conversationId, ...fence({ runId }) },
                {
                    messages: jsonColumn(MessagesSchema.parse([...stored.messages.slice(0, turn.baseMessageCount), ...turn.messages])),
                    uiMessages: jsonColumn(UiMessagesSchema.parse([...(stored.uiMessages ?? []).slice(0, turn.baseUiMessageCount), ...turn.uiMessages])),
                },
            )
            return
        }
        await repo.update(
            { id: conversationId, ...fence({ runId }) },
            {
                ...(uiMessages === undefined ? {} : { uiMessages: jsonColumn(UiMessagesSchema.parse(uiMessages)) }),
                ...(messages === undefined ? {} : { messages: jsonColumn(MessagesSchema.parse(messages)) }),
            },
        )
    },

    async saveAgentMessages({ conversationId, runId, messages, uiMessages, title, modelName, failure }): Promise<void> {
        const repo = chatService.conversationRepo()
        const stored = await repo.findOneBy({ id: conversationId })
        if (isNil(stored)) {
            return
        }
        chatService.assertRunCurrent({ conversation: stored, runId, allowFinished: true })
        const turnFailed = messages.length === 0 && uiMessages.length === 0
        const aborted = messages.length < stored.messages.length
        const content = turnFailed || aborted
            ? unsavedUserMessage({ stored, userMessage: failure?.userMessage })
            : { messages: jsonColumn(MessagesSchema.parse(messages)), uiMessages: jsonColumn(UiMessagesSchema.parse(uiMessages)) }
        await repo.update(
            { id: conversationId, ...fence({ runId }) },
            {
                ...content,
                status: turnFailed ? AgentConversationStatus.ERROR : AgentConversationStatus.IDLE,
                activeRunId: null,
                ...(title === undefined ? {} : { title }),
                ...(modelName === undefined ? {} : { modelName }),
            },
        )
        await chatStore.clearPendingGate({ conversationId })
    },

    async heartbeatAgentConversation({ conversationId, runId }): Promise<void> {
        const stored = await chatService.conversationRepo().findOneBy({ id: conversationId })
        if (isNil(stored)) {
            return
        }
        chatService.assertRunCurrent({ conversation: stored, runId })
        await chatService.conversationRepo().update(
            { id: conversationId, status: AgentConversationStatus.STREAMING, ...fence({ runId }) },
            { updated: new Date().toISOString() },
        )
    },

    async updateProjectContext({ conversationId, runId, projectId }): Promise<void> {
        const conversation = await chatService.conversationRepo().findOneBy({ id: conversationId })
        if (isNil(conversation)) {
            return
        }
        chatService.assertRunCurrent({ conversation, runId })
        await chatService.updateProject({ id: conversationId, platformId: conversation.platformId, projectId, runId, log })
    },

    async saveAgentFile({ platformId, projectId, data, mediaType, fileName }): Promise<SaveAgentFileResponse> {
        return chatFiles.save({ platformId, projectId, data, mediaType, fileName, log })
    },

    async readAgentFile({ platformId, fileId }): Promise<ReadFlowStepFileResponse> {
        const file = await chatFiles.load({ platformId, fileId, log })
        if (isNil(file)) {
            throw new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'file', entityId: fileId } })
        }
        return { data: file.data, mimeType: file.mimeType, fileName: file.name }
    },

    async agentCreditsLeft({ platformId, conversationId, pendingCredits }): Promise<number | null> {
        const conversation = await chatService.conversationRepo().findOneBy({ id: conversationId, platformId })
        if (isNil(conversation)) {
            return null
        }
        const provider = await aiProviderService(log).getChatProvider({ platformId, scope: chatService.providerScope({ projectId: conversation.projectId }) })
        if (isNil(provider)) {
            return null
        }
        const remaining = await chatService.creditsRemaining({ platformId, provider: provider.provider, log })
        return isNil(remaining) ? null : remaining - pendingCredits
    },

    async executeAgentTool({ toolName, toolInput, platformId, userId, conversationId, source }): Promise<ExecuteAgentToolResponse> {
        return executeCrossProjectTool({ toolName, toolInput, platformId, userId, conversationId, source, log })
    },

    async sendAgentEmail({ platformId, userId, to, subject, body, gateId }): Promise<SendAgentEmailResponse> {
        const user = await userService(log).getMetaInformation({ id: userId })
        if (user.platformId !== platformId) {
            throw new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'user', entityId: userId } })
        }
        const emailService = ossEeEmailService(log)
        if (!emailService.isSmtpConfigured()) {
            return { sent: false, message: 'Email is not configured on this platform.' }
        }
        const approved = !isNil(gateId) && (await chatStore.getGateDecision({ gateId, userId }))?.approved === true
        const blockedRecipients = approved ? [] : to.filter((recipient) => recipient.toLowerCase() !== user.email.toLowerCase())
        if (blockedRecipients.length > 0) {
            return { sent: false, message: 'Sending to other recipients requires the user to approve the email first.', blockedRecipients }
        }
        await Promise.all(to.map((recipient) => emailService.send({
            platformId,
            to: recipient,
            template: 'chat-notification',
            variables: { subject, body, senderName: `${user.firstName} ${user.lastName}`.trim(), senderEmail: user.email },
        })))
        return { sent: true, message: `Email sent to ${to.join(', ')}.` }
    },

    async beginAgentTask(request): Promise<BeginAgentTaskResponse> {
        return chatAgentTasks.begin(request)
    },

    async finishAgentTask(request): Promise<void> {
        return chatAgentTasks.finish(request)
    },

    async executePieceTool(request): Promise<ExecutePieceToolResponse> {
        return chatAgentActions.executePieceTool({ request, log })
    },

    async executeKnowledgeBaseTool(request): Promise<ExecuteKnowledgeBaseToolResponse> {
        return chatAgentActions.executeKnowledgeBaseTool({ request, log })
    },

    async executeFlowTool(request): Promise<ExecuteFlowToolResponse> {
        return chatAgentActions.executeFlowTool({ request, log })
    },

    async updateFlowStepProgress(request): Promise<void> {
        return chatFlowStep.updateProgress(request)
    },

    async resumeFlowStep(request): Promise<void> {
        return chatFlowStep.resume({ ...request, log })
    },

    async getPersonalizationConfig(request): Promise<PersonalizationConfigResponse> {
        return chatPersonalization.claimConfig({ ...request, log })
    },

    async getPersonalizationPrefillConfig(): Promise<PersonalizationPrefillConfigResponse> {
        return { email: null, apolloApiKey: null }
    },

    async savePersonalizationResult(request): Promise<void> {
        return chatPersonalization.saveResult({ ...request, log })
    },

    async savePersonalizationPrefill(request): Promise<void> {
        return chatPersonalization.sendPrefill(request)
    },

    async sendPersonalizationProgress(request): Promise<void> {
        return chatPersonalization.sendProgress(request)
    },
})

function fence({ runId }: { runId?: string }): { activeRunId?: string } {
    return isNil(runId) ? {} : { activeRunId: runId }
}

function unsavedUserMessage({ stored, userMessage }: { stored: { messages: unknown[], uiMessages: PersistedAgentMessage[] | null }, userMessage: string | undefined }): { messages?: Json, uiMessages?: Json } {
    if (isNil(userMessage)) {
        return {}
    }
    const last = stored.messages[stored.messages.length - 1]
    const alreadyStored = typeof last === 'object' && last !== null && 'role' in last && last.role === 'user'
    if (alreadyStored) {
        return {}
    }
    const uiMessage: PersistedAgentMessage = { role: PersistedAgentRole.USER, parts: [{ type: PersistedAgentPartType.TEXT, text: userMessage }] }
    return {
        messages: jsonColumn(MessagesSchema.parse([...stored.messages, { role: 'user', content: userMessage }])),
        uiMessages: jsonColumn(UiMessagesSchema.parse([...(stored.uiMessages ?? []), uiMessage])),
    }
}

type Json = ReturnType<typeof jsonColumn>
