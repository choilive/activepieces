import { OssEeFeature } from '../oss-ee-feature'
import { globalConnectionsModule } from './global-connections.module'

// PLATFORM_OAUTH2 claim/refresh is registered by the oauth-apps feature (it owns the oauth_app table).
export const globalConnectionsFeature: OssEeFeature = {
    name: 'global-connections',
    register: async ({ app }) => {
        await app.register(globalConnectionsModule)
    },
}
