import { PlatformId, ProjectId } from '@activepieces/core-utils'
import { hooksFactory } from '../../helper/hooks-factory'

export const activeFlowsLimitHooks = hooksFactory.create<ActiveFlowsLimitHooks>(_log => ({
    assertNotExceeded: async () => undefined,
}))

export type ActiveFlowsLimitHooks = {
    assertNotExceeded(params: { platformId: PlatformId, projectId: ProjectId }): Promise<void>
}
