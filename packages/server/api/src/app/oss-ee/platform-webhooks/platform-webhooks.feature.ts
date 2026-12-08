import { eventDestinationService } from '../../event-destinations/event-destinations.service'
import { OssEeFeature } from '../oss-ee-feature'
import { platformWebhooksModule } from './platform-webhooks.module'

export const platformWebhooksFeature: OssEeFeature = {
    name: 'platform-webhooks',
    register: async ({ app }) => {
        // Each setup() call adds another listener pair, so it must run exactly once per process.
        eventDestinationService(app.log).setup()
        await app.register(platformWebhooksModule)
    },
}
