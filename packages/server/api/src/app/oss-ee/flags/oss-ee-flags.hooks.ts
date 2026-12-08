import { isNil } from '@activepieces/core-utils'
import { ApEdition, ApFlagId } from '@activepieces/shared'
import { FlagsServiceHooks } from '../../flags/flags.hooks'
import { system } from '../../helper/system/system'
import { AppSystemProp } from '../../helper/system/system-props'
import { platformUtils } from '../../platform/platform.utils'
import { embedSubdomainService } from '../embed-subdomain/embed-subdomain.service'
import { ossEeAppearanceHelper } from '../helper/appearance/appearance-helper'
import { ssoService, ssoUtils } from '../sso/sso.service'

// Feature agents that need to expose more flags (e.g. SSO providers) extend this object.
const ossEeFlagsHooks: FlagsServiceHooks = {
    async modify({ flags, request }) {
        const platformId = await platformUtils.getPlatformIdForRequest(request)
        const platform = await ossEeAppearanceHelper.findPlatform({ platformId, log: request.log })
        const theme = await ossEeAppearanceHelper.getTheme({ platformId: platform?.id ?? null, log: request.log })
        const subdomain = isNil(platform) ? null : await embedSubdomainService(request.log).getActiveForPlatform({ platformId: platform.id })
        return {
            ...flags,
            // ee/cloud run the Community code path; the web must not show billing/cloud-only UI backed by routes that no longer exist.
            [ApFlagId.EDITION]: ApEdition.COMMUNITY,
            [ApFlagId.THEME]: theme,
            [ApFlagId.EMAIL_AUTH_ENABLED]: platform?.emailAuthEnabled ?? true,
            [ApFlagId.THIRD_PARTY_AUTH_PROVIDERS_TO_SHOW_MAP]: await ssoService(request.log).getProvidersToShow({ platformId: platform?.id ?? null }),
            [ApFlagId.SAML_AUTH_ACS_URL]: await ssoUtils.getAcsUrl(),
            [ApFlagId.SHOW_ALERTS]: true,
            [ApFlagId.SHOW_PROJECT_MEMBERS]: true,
            [ApFlagId.PRIVATE_PIECES_ENABLED]: true,
            [ApFlagId.ALLOWED_EMBED_ORIGINS]: system.getList(AppSystemProp.ALLOWED_EMBED_ORIGINS).filter(isExactOrigin),
            ...(isNil(subdomain) ? {} : {
                [ApFlagId.EMBED_SUBDOMAIN_URL]: `https://${subdomain.hostname}/`,
                [ApFlagId.WEBHOOK_URL_PREFIX]: `https://${subdomain.hostname}/api/v1/webhooks`,
            }),
        }
    },
}

function isExactOrigin(value: string): boolean {
    try {
        return new URL(value).origin === value
    }
    catch {
        return false
    }
}

export const ossEeFlags = { hooks: ossEeFlagsHooks }
