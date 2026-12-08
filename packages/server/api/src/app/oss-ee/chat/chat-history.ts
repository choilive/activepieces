import { isNil, isObject } from '@activepieces/core-utils'
import { AgentHistoryMessage, AgentHistoryToolCall, agentPersistenceUtils } from '@activepieces/shared'

// Conversations written before uiMessages existed only have the LLM history; rebuild what the UI can show from it.
function reconstructHistory({ messages }: { messages: Record<string, unknown>[] }): AgentHistoryMessage[] {
    const history: AgentHistoryMessage[] = []
    const callsById = new Map<string, AgentHistoryToolCall>()
    for (const message of messages) {
        if (message['role'] === 'user') {
            history.push({ role: 'user', content: textOf(message['content']) })
        }
        else if (message['role'] === 'assistant') {
            const parts = partsOf(message['content'])
            const toolCalls = parts.filter((part) => part['type'] === 'tool-call').map(toToolCall)
            toolCalls.forEach((call) => callsById.set(call.toolCallId, call))
            const thoughts = parts.filter((part) => part['type'] === 'reasoning').map((part) => stringOf(part['text'])).join('')
            history.push({
                role: 'assistant',
                content: textOf(message['content']),
                ...(thoughts.length > 0 ? { thoughts } : {}),
                ...(toolCalls.length > 0 ? { toolCalls } : {}),
            })
        }
        else if (message['role'] === 'tool') {
            partsOf(message['content']).filter((part) => part['type'] === 'tool-result').forEach((part) => {
                const call = callsById.get(stringOf(part['toolCallId']))
                if (isNil(call)) {
                    return
                }
                call.output = stringify(agentPersistenceUtils.unwrapToolOutput(part['output']))
                call.status = isErrorOutput(part['output']) ? 'error' : 'completed'
            })
        }
    }
    return history
}

function partsOf(content: unknown): Record<string, unknown>[] {
    return Array.isArray(content) ? content.filter(isObject) : []
}

function textOf(content: unknown): string {
    if (typeof content === 'string') {
        return content
    }
    return partsOf(content).filter((part) => part['type'] === 'text').map((part) => stringOf(part['text'])).join('')
}

function toToolCall(part: Record<string, unknown>): AgentHistoryToolCall {
    return {
        toolCallId: stringOf(part['toolCallId']),
        title: stringOf(part['toolName']),
        status: 'completed',
        ...(isObject(part['input']) ? { input: part['input'] } : {}),
    }
}

function isErrorOutput(output: unknown): boolean {
    return isObject(output) && (output['type'] === 'error-text' || output['type'] === 'error-json')
}

function stringOf(value: unknown): string {
    return typeof value === 'string' ? value : ''
}

function stringify(value: unknown): string {
    return typeof value === 'string' ? value : JSON.stringify(value) ?? ''
}

export const chatHistory = { reconstructHistory }
