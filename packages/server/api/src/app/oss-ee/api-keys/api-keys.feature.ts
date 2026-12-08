import { OssEeFeature } from '../oss-ee-feature'
import { apiKeysController } from './api-keys.controller'

export const apiKeysFeature: OssEeFeature = {
    name: 'api-keys',
    register: async ({ app }) => {
        await app.register(apiKeysController, { prefix: '/v1/api-keys' })
    },
}
