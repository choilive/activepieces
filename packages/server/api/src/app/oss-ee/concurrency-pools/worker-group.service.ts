import { FastifyBaseLogger } from 'fastify'

// Community has no worker groups: shared queue, no canary.
export const ossEeWorkerGroupService = (_log: FastifyBaseLogger): WorkerGroupService => ({
    async isWorkerGroupsEnabled(_params: { platformId: string }): Promise<boolean> {
        return false
    },
    async getWorkerGroupId(_params: { platformId: string }): Promise<string | null> {
        return null
    },
    async getWorkerGroupPlatformId(_params: { workerGroupId: string }): Promise<string | null> {
        return null
    },
    async isCanaryPlatform(_params: { platformId: string }): Promise<boolean> {
        return false
    },
})

export type WorkerGroupService = {
    isWorkerGroupsEnabled(params: { platformId: string }): Promise<boolean>
    getWorkerGroupId(params: { platformId: string }): Promise<string | null>
    getWorkerGroupPlatformId(params: { workerGroupId: string }): Promise<string | null>
    isCanaryPlatform(params: { platformId: string }): Promise<boolean>
}
