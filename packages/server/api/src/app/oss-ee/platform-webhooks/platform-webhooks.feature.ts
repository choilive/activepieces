import { eventDestinationHooks } from '../../event-destinations/event-destinations-hooks'
import { eventDestinationService } from '../../event-destinations/event-destinations.service'
import { OssEeFeature } from '../oss-ee-feature'
import { ossEePlanService } from '../platform/platform-plan.service'
import { platformWebhooksModule } from './platform-webhooks.module'

export const platformWebhooksFeature: OssEeFeature = {
    name: 'platform-webhooks',
    register: async ({ app }) => {
        // Each setup() call adds another listener pair, so it must run exactly once per process.
        eventDestinationService(app.log).setup()
        eventDestinationHooks.set(() => ({
            doesPlatformHaveEventStreamingEnabled: async ({ platformId }) => {
                const plan = await ossEePlanService.getOrCreateForPlatform({ platformId })
                return plan.eventStreamingEnabled
            },
            fetchPlatformIdsWithEventStreamingEnabled: ossEePlanService.findPlatformIdsWithEventStreaming,
        }))
        await app.register(platformWebhooksModule)
    },
}
