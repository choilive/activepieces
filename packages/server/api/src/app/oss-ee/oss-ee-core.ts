import { isNil } from '@activepieces/core-utils'
import { FastifyInstance } from 'fastify'
import { flagHooks } from '../flags/flags.hooks'
import { pieceUpgradeModule } from '../flows/flow-version/piece-upgrade.module'
import { domainHelper } from '../helper/domain-helper'
import { resumePageHooks } from '../waitpoints/resume-page-hooks'
import { embedSubdomainService } from './embed-subdomain/embed-subdomain.service'
import { ossEeFlags } from './flags/oss-ee-flags.hooks'
import { ossEeAppearanceHelper } from './helper/appearance/appearance-helper'

// Cross-cutting pieces every feature relies on; runs before the per-feature registrations.
// projectHooks is intentionally left to platform-projects-users (it needs project members and roles).
async function register({ app }: { app: FastifyInstance }): Promise<void> {
    await app.register(pieceUpgradeModule)
    flagHooks.set(ossEeFlags.hooks)
    resumePageHooks.set((log) => ({
        getTheme: ({ platformId }) => ossEeAppearanceHelper.getTheme({ platformId, log }),
        getPublicApiBaseUrl: async ({ platformId }) => {
            const subdomain = await embedSubdomainService(log).getActiveForPlatform({ platformId })
            return isNil(subdomain) ? domainHelper.getPublicApiUrl({ path: '' }) : `https://${subdomain.hostname}/api`
        },
    }))
}

export const ossEeCore = { register }
