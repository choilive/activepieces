import { OssEeFeature } from '../oss-ee-feature'
import { scimModule } from './scim.module'

export const scimFeature: OssEeFeature = {
    name: 'scim',
    register: async ({ app }) => {
        await app.register(scimModule, { prefix: '/v1/scim/v2' })
    },
}
