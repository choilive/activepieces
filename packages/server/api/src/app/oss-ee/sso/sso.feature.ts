import { ApEdition } from '@activepieces/shared'
import { FastifyInstance } from 'fastify'
import { ssoHooks } from '../../authentication/sso-hooks'
import { verifiedDomainHooks } from '../../authentication/verified-domain-hooks'
import { system } from '../../helper/system/system'
import { OssEeFeature } from '../oss-ee-feature'
import { federatedController } from './federated.controller'
import { samlController } from './saml.controller'
import { ssoService, ssoUtils } from './sso.service'

export const ssoFeature: OssEeFeature = {
    name: 'sso',
    register: async ({ app }: { app: FastifyInstance }) => {
        ssoHooks.set(() => ({
            getThirdPartyRedirectUrl: ssoUtils.getThirdPartyRedirectUrl,
            invalidateSamlClientCache: ssoUtils.invalidateSamlClientCache,
        }))
        if (system.getEdition() === ApEdition.CLOUD) {
            verifiedDomainHooks.set((log) => ({
                findPlatformIdByDomain: ssoService(log).findPlatformIdByVerifiedDomain,
            }))
        }
        await app.register(samlController, { prefix: '/v1/authn/saml' })
        await app.register(federatedController, { prefix: '/v1/authn/federated' })
    },
}
