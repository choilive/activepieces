import { PlatformWithoutSensitiveData } from '@activepieces/shared'

// The shared chatVisibility rule is false for Community, so Community has its own: the plan flag, never for embedded users.
function isChatEnabled({ platform, isEmbedded }: { platform: PlatformWithoutSensitiveData, isEmbedded: boolean }): boolean {
    return platform.plan.chatEnabled && !isEmbedded
}

export const ossEeChatVisibility = { isChatEnabled }
