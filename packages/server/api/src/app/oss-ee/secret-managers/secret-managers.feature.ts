import { OssEeFeature } from '../oss-ee-feature'
import { ossEeSecretManagersModule } from './secret-managers.module'

export const secretManagersFeature: OssEeFeature = {
    name: 'secret-managers',
    register: async ({ app }) => {
        await app.register(ossEeSecretManagersModule)
    },
}
