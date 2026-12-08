import { GitPushOperationType } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { hooksFactory } from '../helper/hooks-factory'

// No-op by default: without git sync nothing is pushed. Each edition registers its implementation at startup.
export const projectReleaseHooks = hooksFactory.create<ProjectReleaseHooks>(_log => ({
    async onDeleted() {
        return
    },
}))

export type ProjectReleaseHooks = {
    onDeleted(params: OnDeletedParams): Promise<void>
}

export type OnDeletedParams = {
    type: GitPushOperationType.DELETE_FLOW | GitPushOperationType.DELETE_TABLE
    externalId: string
    userId: string
    projectId: string
    platformId: string
    log: FastifyBaseLogger
}
