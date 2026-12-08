import { PlatformId } from '@activepieces/core-utils'
import { PlatformPlanLimits, PlatformUsage } from '@activepieces/shared'
import { hooksFactory } from '../helper/hooks-factory'

export const platformPlanHooks = hooksFactory.create<PlatformPlanHooks>(_log => ({
    getOrCreateForPlatform: async () => {
        throw new Error('platformPlanHooks.getOrCreateForPlatform is not registered')
    },
    update: async () => undefined,
    getUsage: async () => undefined,
    isCloudNonEnterprisePlan: async () => false,
    deleteStripeCustomer: async () => undefined,
}))

export type PlatformPlanHooks = {
    getOrCreateForPlatform(platformId: PlatformId): Promise<PlatformPlanLimits>
    update(params: { platformId: PlatformId } & Partial<PlatformPlanLimits>): Promise<void>
    getUsage(platformId: PlatformId): Promise<PlatformUsage | undefined>
    isCloudNonEnterprisePlan(platformId: PlatformId): Promise<boolean>
    deleteStripeCustomer(platformId: PlatformId): Promise<void>
}
