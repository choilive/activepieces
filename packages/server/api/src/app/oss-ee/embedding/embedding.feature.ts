import { OssEeFeature } from '../oss-ee-feature'
import { managedAuthnModule } from './managed-authn.controller'
import { signingKeyModule } from './signing-key.controller'

export const embeddingFeature: OssEeFeature = {
    name: 'embedding',
    register: async ({ app }) => {
        await app.register(signingKeyModule)
        await app.register(managedAuthnModule)
    },
}
