import { PlatformId, ProjectId, UserId } from '@activepieces/core-utils'
import { hooksFactory } from '../helper/hooks-factory'

export const platformProjectHooks = hooksFactory.create<PlatformProjectHooks>(_log => ({
    deletePersonalProjectForUser: async () => undefined,
    markForDeletion: async () => undefined,
}))

export type PlatformProjectHooks = {
    deletePersonalProjectForUser(params: { userId: UserId, platformId: PlatformId }): Promise<void>
    markForDeletion(params: { id: ProjectId, platformId: PlatformId }): Promise<void>
}
