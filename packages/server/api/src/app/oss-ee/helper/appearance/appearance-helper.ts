import { isNil } from '@activepieces/core-utils'
import { ApEdition, PlatformWithoutFederatedAuth } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { defaultTheme, generateTheme } from '../../../flags/theme'
import { system } from '../../../helper/system/system'
import { platformService } from '../../../platform/platform.service'
import { ossEePlanService } from '../../platform/platform-plan.service'

// Community has one platform: when the caller does not know which one, use the oldest.
async function getTheme({ platformId, log }: { platformId: string | null, log: FastifyBaseLogger }): Promise<ReturnType<typeof generateTheme>> {
    const platform = await findPlatform({ platformId, log })
    if (isNil(platform)) {
        return defaultTheme
    }
    const plan = await ossEePlanService.getOrCreateForPlatform({ platformId: platform.id })
    if (system.getEdition() !== ApEdition.CLOUD && !plan.customAppearanceEnabled) {
        return defaultTheme
    }
    return generateTheme({
        primaryColor: platform.primaryColor,
        fullLogoUrl: platform.fullLogoUrl,
        favIconUrl: platform.favIconUrl,
        logoIconUrl: platform.logoIconUrl,
        websiteName: platform.name,
        themeColors: platform.themeColors ?? undefined,
    })
}

async function getBranding({ platformId, log }: { platformId: string | null, log: FastifyBaseLogger }): Promise<EmailBranding> {
    const theme = await getTheme({ platformId, log })
    return {
        platformName: theme.websiteName,
        fullLogoUrl: theme.logos.fullLogoUrl,
        primaryColor: theme.colors.primary.default,
        primaryColorLight: theme.colors.primary.light,
    }
}

async function findPlatform({ platformId, log }: { platformId: string | null, log: FastifyBaseLogger }): Promise<PlatformWithoutFederatedAuth | null> {
    if (isNil(platformId)) {
        return platformService(log).getOldestPlatform()
    }
    return platformService(log).getOne(platformId)
}

export const ossEeAppearanceHelper = { getTheme, getBranding, findPlatform }

export type EmailBranding = {
    platformName: string
    fullLogoUrl: string
    primaryColor: string
    primaryColorLight: string
}
