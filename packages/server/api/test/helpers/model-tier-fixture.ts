import { isNil } from '@activepieces/core-utils'
import { ModelTier, ModelTierReader, ModelTierSurface } from '@activepieces/server-utils'

function readerOf({ tiers, defaultTierId }: { tiers: ModelTier[], defaultTierId: string }): ModelTierReader {
    const byId = new Map(tiers.map((tier) => [tier.id, tier]))
    const defaultTier = byId.get(defaultTierId) ?? tiers[0]
    return {
        tiers,
        defaultTierId,
        fastTierId: 'fast',
        findTier: ({ tierId }) => byId.get(tierId),
        resolveTier: ({ tierId }) => (isNil(tierId) ? undefined : byId.get(tierId)) ?? defaultTier,
    }
}

export const publishedTierReaders: Record<ModelTierSurface, ModelTierReader> = {
    flow: readerOf({
        tiers: [
            { id: 'fast', label: 'Fast', modelId: 'anthropic/claude-haiku-4.5', thinkingBudget: 1024 },
            { id: 'smart', label: 'Smart', modelId: 'anthropic/claude-sonnet-4.6', thinkingBudget: 4096 },
            { id: 'deep', label: 'Deep', modelId: 'anthropic/claude-fable-5.1', thinkingBudget: 16384 },
        ],
        defaultTierId: 'smart',
    }),
    chat: readerOf({
        tiers: [
            { id: 'fast', label: 'Fast', modelId: 'anthropic/claude-haiku-4.5', thinkingBudget: 1024 },
            { id: 'smart', label: 'Smart', modelId: 'anthropic/claude-sonnet-4.5', thinkingBudget: 4096 },
            { id: 'turbo', label: 'Turbo', modelId: 'anthropic/claude-fable-5.1', thinkingBudget: 16384 },
        ],
        defaultTierId: 'smart',
    }),
}

export const publishedModelTierCatalog = {
    warmUp: async (): Promise<void> => undefined,
    current: (surface: ModelTierSurface): ModelTierReader => publishedTierReaders[surface],
}
