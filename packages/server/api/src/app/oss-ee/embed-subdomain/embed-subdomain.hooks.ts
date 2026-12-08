import { EmbedSubdomain } from '@activepieces/shared'
import { hooksFactory } from '../../helper/hooks-factory'

const embedSubdomainHooks = hooksFactory.create<EmbedSubdomainHooks>(() => ({
    async getByHostname(): Promise<null> {
        return null
    },
}))

export { embedSubdomainHooks }

export type EmbedSubdomainHooks = {
    getByHostname: (params: { hostname: string }) => Promise<EmbedSubdomain | null>
}
