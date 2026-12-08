import { OssEeFeature } from '../oss-ee-feature'
import { embedSubdomainModule } from './embed-subdomain.controller'
import { embedSubdomainHooks } from './embed-subdomain.hooks'
import { embedSubdomainService } from './embed-subdomain.service'

export const embedSubdomainFeature: OssEeFeature = {
    name: 'embed-subdomain',
    register: async ({ app }): Promise<void> => {
        embedSubdomainHooks.set(embedSubdomainService)
        await app.register(embedSubdomainModule)
    },
}
