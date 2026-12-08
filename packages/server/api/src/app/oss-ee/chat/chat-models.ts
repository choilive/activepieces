import { ActivepiecesError, AIProviderName, ErrorCode, isNil } from '@activepieces/core-utils'
import { ACTIVEPIECES_CHAT_TIERS, GetProviderConfigResponse } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { ProviderScope } from '../../ai/ai-key-scope'
import { aiProviderService } from '../../ai/ai-provider-service'

const BYOK_TIER_MODELS: Partial<Record<AIProviderName, Record<TierId, string>>> = {
    [AIProviderName.OPENAI]: { fast: 'gpt-5.4-mini', smart: 'gpt-5.5', premium: 'gpt-5.5' },
    [AIProviderName.ANTHROPIC]: { fast: 'claude-haiku-4-5', smart: 'claude-sonnet-4-6', premium: 'claude-opus-4-7' },
    [AIProviderName.GOOGLE]: { fast: 'gemini-2.5-flash', smart: 'gemini-2.5-pro', premium: 'gemini-3.1-pro-preview' },
}

async function resolveModelId({ provider, tierId, scope, log }: { provider: GetProviderConfigResponse, tierId: TierId, scope: ProviderScope, log: FastifyBaseLogger }): Promise<string> {
    const tier = ACTIVEPIECES_CHAT_TIERS.find((candidate) => candidate.id === tierId) ?? ACTIVEPIECES_CHAT_TIERS[0]
    if (provider.provider === AIProviderName.ACTIVEPIECES || provider.provider === AIProviderName.OPENROUTER) {
        return tier.modelId
    }
    const mapped = BYOK_TIER_MODELS[provider.provider]?.[tierId]
    if (!isNil(mapped)) {
        return mapped
    }
    const models = await aiProviderService(log).listModels({ platformId: provider.platformId, provider: provider.provider, scope })
    const first = models[0]
    if (isNil(first)) {
        throw new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'ChatAiModel' } })
    }
    return first.id
}

export const chatModels = {
    resolveModelId,
}

export type TierId = typeof ACTIVEPIECES_CHAT_TIERS[number]['id']
