import { createLanguageModel } from '@activepieces/ai-providers'
import { ActivepiecesError, apId, ErrorCode, isNil, tryCatch, tryCatchSync } from '@activepieces/core-utils'
import { AgentRunSource, GetAgentMemoryResponse, UpdateAgentMemoryRequest } from '@activepieces/shared'
import { generateText } from 'ai'
import { FastifyBaseLogger } from 'fastify'
import { IsNull } from 'typeorm'
import { z } from 'zod'
import { ProviderScope } from '../../ai/ai-key-scope'
import { aiProviderService } from '../../ai/ai-provider-service'
import { repoFactory } from '../../core/db/repo-factory'
import { chatDb } from './chat-db'
import { chatModels } from './chat-models'
import { chatPrompt } from './chat-prompt'
import { userMemoryEntity } from './chat.entities'
import { chatService } from './chat.service'

const MAX_MEMORIES = 200
const MAX_MEMORY_LENGTH = 1000

const memoryRepo = repoFactory(userMemoryEntity)

async function get({ platformId, userId }: Scope): Promise<GetAgentMemoryResponse> {
    const row = await memoryRepo().findOneBy({ platformId, userId })
    return toResponse({ row })
}

async function update({ platformId, userId, request }: Scope & { request: UpdateAgentMemoryRequest }): Promise<GetAgentMemoryResponse> {
    const stored = await memoryRepo().findOneBy({ platformId, userId })
    const memories = isNil(request.memories)
        ? undefined
        : threeWayMerge({ stored: stored?.memories ?? [], base: request.memories.base, next: request.memories.next })
    await save({ platformId, userId, changes: {
        ...(request.instructions === undefined ? {} : { instructions: normalizeInstructions({ value: request.instructions }) }),
        ...(memories === undefined ? {} : { memories: validated({ memories }) }),
    } })
    return get({ platformId, userId })
}

async function importText({ platformId, userId, text, log }: Scope & { text: string, log: FastifyBaseLogger }): Promise<GetAgentMemoryResponse> {
    const raw = await askModel({ platformId, system: await chatPrompt.readPrompt('chat-memory-extraction-prompt.md'), prompt: text, log })
    const parsed = parseJson({ raw, schema: z.object({ instructions: z.string(), memories: z.array(z.string()) }) })
    const stored = await memoryRepo().findOneBy({ platformId, userId })
    const storedInstructions = stored?.instructions?.trim() ?? ''
    const extracted = parsed.instructions.trim()
    const instructions = storedInstructions.length === 0 ? extracted : [storedInstructions, extracted].filter((part) => part.length > 0).join('\n')
    const known = new Set((stored?.memories ?? []).map((memory) => memory.toLowerCase()))
    const added = clean({ memories: parsed.memories }).filter((memory) => !known.has(memory.toLowerCase()))
    await save({
        platformId,
        userId,
        changes: {
            instructions: instructions.length === 0 ? null : instructions,
            memories: validated({ memories: dedupeCaseInsensitive({ memories: [...(stored?.memories ?? []), ...added] }) }),
        },
    })
    return get({ platformId, userId })
}

async function instruct({ platformId, userId, instruction, log }: Scope & { instruction: string, log: FastifyBaseLogger }): Promise<GetAgentMemoryResponse> {
    const stored = await memoryRepo().findOneBy({ platformId, userId })
    const memories = await reconcile({ platformId, current: stored?.memories ?? [], instruction, log })
    await save({ platformId, userId, changes: { memories: validated({ memories }) } })
    return get({ platformId, userId })
}

async function remember({ platformId, userId, memory, log }: Scope & { memory: string, log: FastifyBaseLogger }): Promise<void> {
    const stored = await memoryRepo().findOneBy({ platformId, userId })
    const current = stored?.memories ?? []
    const { data, error } = await tryCatch(() => reconcile({ platformId, current, instruction: memory, log }))
    const memories = error || isNil(data)
        ? dedupeCaseInsensitive({ memories: [...current, ...clean({ memories: [memory] })] })
        : data
    await save({ platformId, userId, changes: { memories: validated({ memories }) } })
}

async function isImportNudgeEligible({ platformId, userId }: Scope): Promise<boolean> {
    const chatCount = await chatService.conversationRepo().countBy({ platformId, userId, source: AgentRunSource.CHAT })
    if (chatCount !== 1) {
        return false
    }
    const row = await memoryRepo().findOneBy({ platformId, userId })
    if (isNil(row)) {
        return true
    }
    return isNil(row.importNudgeShownAt) && (row.instructions ?? '').trim().length === 0 && row.memories.length === 0
}

async function claimImportNudge({ platformId, userId }: Scope): Promise<boolean> {
    if (!await isImportNudgeEligible({ platformId, userId })) {
        return false
    }
    await memoryRepo().createQueryBuilder().insert().values({ id: apId(), platformId, userId, instructions: null, memories: [] }).orIgnore().execute()
    const claimed = await chatDb.updateAndCount({ repo: memoryRepo(), where: { platformId, userId, importNudgeShownAt: IsNull() }, set: { importNudgeShownAt: new Date().toISOString() } })
    return claimed === 1
}

async function promptSection({ platformId, userId }: Scope): Promise<string | null> {
    const row = await memoryRepo().findOneBy({ platformId, userId })
    const instructions = row?.instructions?.trim() ?? ''
    const memories = row?.memories ?? []
    if (instructions.length === 0 && memories.length === 0) {
        return null
    }
    return [
        '## What you know about this user',
        ...(instructions.length === 0 ? [] : [instructions]),
        ...memories.map((memory) => `- ${memory}`),
    ].join('\n')
}

async function reconcile({ platformId, current, instruction, log }: { platformId: string, current: string[], instruction: string, log: FastifyBaseLogger }): Promise<string[]> {
    const raw = await askModel({
        platformId,
        system: await chatPrompt.readPrompt('chat-memory-instruction-prompt.md'),
        prompt: `Current memories:\n${JSON.stringify(current)}\n\nNew input:\n${instruction}`,
        log,
    })
    return clean({ memories: parseJson({ raw, schema: z.object({ memories: z.array(z.string()) }) }).memories })
}

async function askModel({ platformId, system, prompt, log }: { platformId: string, system: string, prompt: string, log: FastifyBaseLogger }): Promise<string> {
    const scope: ProviderScope = { type: 'platform' }
    const provider = await aiProviderService(log).getChatProvider({ platformId, scope })
    if (isNil(provider)) {
        throw new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'ChatAiProvider' } })
    }
    const { data, error } = await tryCatch(async () => {
        const modelId = await chatModels.resolveModelId({ provider, tierId: 'fast', scope, log })
        return generateText({ model: createLanguageModel({ credentials: provider, modelId }), system, prompt })
    })
    if (error || isNil(data)) {
        log.warn({ error }, '[chatMemory#askModel] The model call failed')
        throw invalid({ message: 'The memory could not be updated right now' })
    }
    return data.text
}

function parseJson<T>({ raw, schema }: { raw: string, schema: z.ZodType<T> }): T {
    const start = raw.indexOf('{')
    const end = raw.lastIndexOf('}')
    const { data } = tryCatchSync(() => JSON.parse(raw.slice(start, end + 1)))
    const parsed = schema.safeParse(data)
    if (!parsed.success) {
        throw invalid({ message: 'The model returned an unreadable answer' })
    }
    return parsed.data
}

function threeWayMerge({ stored, base, next }: { stored: string[], base: string[], next: string[] }): string[] {
    const removed = new Set(base.filter((memory) => !next.includes(memory)))
    const added = next.filter((memory) => !base.includes(memory))
    return dedupe({ memories: [...stored.filter((memory) => !removed.has(memory)), ...added] })
}

function validated({ memories }: { memories: string[] }): string[] {
    const cleaned = clean({ memories })
    if (cleaned.length > MAX_MEMORIES || cleaned.some((memory) => memory.length > MAX_MEMORY_LENGTH)) {
        throw invalid({ message: `At most ${MAX_MEMORIES} memories of ${MAX_MEMORY_LENGTH} characters are allowed` })
    }
    return cleaned
}

function clean({ memories }: { memories: string[] }): string[] {
    return dedupe({ memories: memories.map((memory) => memory.trim()).filter((memory) => memory.length > 0) })
}

function dedupe({ memories }: { memories: string[] }): string[] {
    return [...new Set(memories)]
}

function dedupeCaseInsensitive({ memories }: { memories: string[] }): string[] {
    const seen = new Set<string>()
    return memories.filter((memory) => {
        const key = memory.toLowerCase()
        if (seen.has(key)) {
            return false
        }
        seen.add(key)
        return true
    })
}

function normalizeInstructions({ value }: { value: string | null }): string | null {
    const trimmed = value?.trim() ?? ''
    return trimmed.length === 0 ? null : trimmed
}

async function save({ platformId, userId, changes }: Scope & { changes: { instructions?: string | null, memories?: string[] } }): Promise<void> {
    await memoryRepo().createQueryBuilder().insert().values({ id: apId(), platformId, userId, instructions: null, memories: [] }).orIgnore().execute()
    await memoryRepo().update({ platformId, userId }, changes)
}

function toResponse({ row }: { row: { instructions?: string | null, memories: string[] } | null }): GetAgentMemoryResponse {
    return { instructions: row?.instructions ?? null, memories: row?.memories ?? [] }
}

function invalid({ message }: { message: string }): ActivepiecesError {
    return new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message } })
}

export const chatMemory = {
    get,
    update,
    importText,
    instruct,
    remember,
    isImportNudgeEligible,
    claimImportNudge,
    promptSection,
}

type Scope = {
    platformId: string
    userId: string
}
