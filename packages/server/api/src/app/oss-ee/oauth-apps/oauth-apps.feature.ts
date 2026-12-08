import { setPlatformOAuthService } from '../../app-connection/app-connection-service/oauth2'
import { OssEeFeature } from '../oss-ee-feature'
import { oauthAppsModule } from './oauth-apps.module'
import { ossEePlatformOAuth2Service } from './platform-oauth2.service'

export const oauthAppsFeature: OssEeFeature = {
    name: 'oauth-apps',
    register: async ({ app }) => {
        await app.register(oauthAppsModule)
        setPlatformOAuthService(ossEePlatformOAuth2Service(app.log))
    },
}
