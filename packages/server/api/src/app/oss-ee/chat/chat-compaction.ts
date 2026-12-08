import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { createLanguageModel } from '@activepieces/ai-providers'
import { ActivepiecesError, AiProviderCredentials, ErrorCode, isNil, isObject, tryCatch } from '@activepieces/core-utils'
import { agentAiUtils } from '@activepieces/server-utils'
import { aiProviderUtils } from '@activepieces/shared'
import { generateText, ModelMessage } from 'ai'
import { FastifyBaseLogger } from 'fastify'

const COMPACTION_PROMPT_PATH = path.resolve(process.cwd(), 'packages/server/api/src/assets/prompts/chat-compaction-prompt.md')
const MIN_MESSAGES_TO_COMPACT = 10
const RECENT_MESSAGES_TO_KEEP = 5
const CONTEXT_BUDGET_RATIO = 0.7
const MAX_SUMMARY_INPUT_CHARS = 400_000

function toModelMessages({ raw }: { raw: unknown[] }): ModelMessage[] {
    return raw.filter(isModelMessage)
}

function isModelMessage(value: unknown): value is ModelMessage {
    return isObject(value) && (value['role'] === 'user' || value['role'] === 'assistant' || value['role'] === 'tool' || value['role'] === 'system')
}

// Returns the messages to send to the LLM plus the (possibly refreshed) summary state to persist.
async function prepare({ messages, summary, summarizedUpToIndex, systemPromptLength, model, log }: {
    messages: ModelMessage[]
    summary: string | null
    summarizedUpToIndex: number | null
    systemPromptLength: number
    model: CompactionModel
    log: FastifyBaseLogger
}): Promise<PrepareResult> {
    const maxContextTokens = aiProviderUtils.getMaxContextTokens({ provider: model.credentials.provider })
    const budget = maxContextTokens * CONTEXT_BUDGET_RATIO
    const estimate = (candidate: ModelMessage[]): number => agentAiUtils.estimateTokenCount({ messages: candidate, systemPromptLength })

    let state = { summary, upTo: summarizedUpToIndex ?? 0 }
    const unsummarized = messages.length - state.upTo
    if (unsummarized >= MIN_MESSAGES_TO_COMPACT && estimate(buildPayload({ messages, ...state })) > budget) {
        const compacted = await compact({ messages, ...state, model, log })
        state = compacted ?? state
    }

    const recent = dropLeadingToolMessages({ messages: messages.slice(state.upTo) })
    const prefix = isNil(state.summary) ? [] : [summaryMessage({ summary: state.summary })]
    let window = recent
    while (window.length > 1 && estimate(clearStale({ messages: [...prefix, ...window] })) > budget) {
        window = dropLeadingToolMessages({ messages: window.slice(1) })
    }
    const payload = clearStale({ messages: [...prefix, ...window] })
    if (estimate(payload) > budget && window.length <= 1) {
        throw new ActivepiecesError({ code: ErrorCode.CHAT_CONTEXT_LIMIT_EXCEEDED, params: {} })
    }
    return { payload, summary: state.summary, summarizedUpToIndex: state.upTo }
}

async function compact({ messages, summary, upTo, model, log }: {
    messages: ModelMessage[]
    summary: string | null
    upTo: number
    model: CompactionModel
    log: FastifyBaseLogger
}): Promise<{ summary: string, upTo: number } | null> {
    let split = messages.length - RECENT_MESSAGES_TO_KEEP
    while (split > upTo && messages[split]?.role === 'tool') {
        split--
    }
    if (split <= upTo) {
        return null
    }
    const transcript = JSON.stringify(messages.slice(upTo, split)).slice(0, MAX_SUMMARY_INPUT_CHARS)
    const { data, error } = await tryCatch(async () => generateText({
        model: createLanguageModel({ credentials: model.credentials, modelId: model.modelId }),
        system: await readFile(COMPACTION_PROMPT_PATH, 'utf-8'),
        prompt: `${isNil(summary) ? '' : `Previous summary:\n${summary}\n\n`}Conversation to summarize:\n${transcript}`,
    }))
    if (error || data.text.trim().length === 0) {
        log.warn({ error }, '[chatCompaction#compact] Summarization failed, continuing without compaction')
        return null
    }
    return { summary: data.text, upTo: split }
}

function buildPayload({ messages, summary, upTo }: { messages: ModelMessage[], summary: string | null, upTo: number }): ModelMessage[] {
    if (isNil(summary)) {
        return messages
    }
    return [summaryMessage({ summary }), ...dropLeadingToolMessages({ messages: messages.slice(upTo) })]
}

function summaryMessage({ summary }: { summary: string }): ModelMessage {
    return { role: 'user', content: `[Previous conversation summary]\n${summary}` }
}

function clearStale({ messages }: { messages: ModelMessage[] }): ModelMessage[] {
    return agentAiUtils.collapseStaleToolOutputs({ messages })
}

function dropLeadingToolMessages({ messages }: { messages: ModelMessage[] }): ModelMessage[] {
    const firstNonTool = messages.findIndex((message) => message.role !== 'tool')
    return firstNonTool === -1 ? [] : messages.slice(firstNonTool)
}

export const chatCompaction = {
    toModelMessages,
    prepare,
}

export type CompactionModel = {
    credentials: AiProviderCredentials
    modelId: string
}

export type PrepareResult = {
    payload: ModelMessage[]
    summary: string | null
    summarizedUpToIndex: number
}
