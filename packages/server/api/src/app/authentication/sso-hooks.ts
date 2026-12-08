import { domainHelper } from '../helper/domain-helper'
import { hooksFactory } from '../helper/hooks-factory'

// Default is the Community behaviour.
export const ssoHooks = hooksFactory.create<SsoHooks>(() => ({
    getThirdPartyRedirectUrl(): Promise<string> {
        return domainHelper.getPublicUrl({ path: '/redirect' })
    },
    invalidateSamlClientCache(): void {
        // no cache to drop until the SAML implementation registers itself
    },
}))

export type SsoHooks = {
    getThirdPartyRedirectUrl(): Promise<string>
    invalidateSamlClientCache(platformId: string): void
}
