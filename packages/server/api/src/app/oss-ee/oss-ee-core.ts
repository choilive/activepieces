import { FastifyInstance } from 'fastify'
import { flagHooks } from '../flags/flags.hooks'
import { domainHelper } from '../helper/domain-helper'
import { resumePageHooks } from '../waitpoints/resume-page-hooks'
import { ossEeFlags } from './flags/oss-ee-flags.hooks'
import { ossEeAppearanceHelper } from './helper/appearance/appearance-helper'

// Cross-cutting pieces every feature relies on; runs before the per-feature registrations.
// projectHooks is intentionally left to platform-projects-users (it needs project members and roles).
async function register(_params: { app: FastifyInstance }): Promise<void> {
    flagHooks.set(ossEeFlags.hooks)
    resumePageHooks.set((log) => ({
        getTheme: ({ platformId }) => ossEeAppearanceHelper.getTheme({ platformId, log }),
        getPublicApiBaseUrl: async () => domainHelper.getPublicApiUrl({ path: '' }),
    }))
}

export const ossEeCore = { register }
