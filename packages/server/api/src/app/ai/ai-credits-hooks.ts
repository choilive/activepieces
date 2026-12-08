import { ActivepiecesError, ErrorCode, PlatformId } from '@activepieces/core-utils'
import { ActivePiecesProviderAuthConfig } from '@activepieces/shared'
import { hooksFactory } from '../helper/hooks-factory'

// Managed AI credits are billing: only the licensed editions provision keys.
export const aiCreditsHooks = hooksFactory.create<AiCreditsHooks>(_log => ({
    provisionActivepiecesKey: async () => {
        throw new ActivepiecesError({
            code: ErrorCode.FEATURE_DISABLED,
            params: { message: 'Managed AI credits are not available in this edition' },
        })
    },
    revokeActivepiecesKey: async () => undefined,
}))

export type AiCreditsHooks = {
    provisionActivepiecesKey(params: { platformId: PlatformId }): Promise<ActivePiecesProviderAuthConfig>
    revokeActivepiecesKey(params: { hash: string }): Promise<void>
}
