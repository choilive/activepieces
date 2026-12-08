import { isNil } from '@activepieces/core-utils'
import { apDayjsDuration } from '@activepieces/server-utils'
import { ApEdition, PlatformPlan } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { repoFactory } from '../../core/db/repo-factory'
import { distributedStore } from '../../database/redis-connections'
import { system } from '../../helper/system/system'
import { platformPlanEntity } from '../platform/platform-plan.entity'

const platformPlanRepo = repoFactory<PlatformPlan>(platformPlanEntity)

// Worker groups follow the plan row; nothing in Community switches them on, so the shared queue stays the default.
export const ossEeWorkerGroupService = (log: FastifyBaseLogger): WorkerGroupService => ({
    async isWorkerGroupsEnabled({ platformId }: { platformId: string }): Promise<boolean> {
        if (system.getEdition() === ApEdition.CLOUD) {
            return false
        }
        const cached = await distributedStore.get<string>(getWorkerGroupsEnabledCacheKey(platformId))
        if (!isNil(cached)) {
            return cached === 'true'
        }
        const plan = await platformPlanRepo().findOne({ select: ['workerGroupsEnabled'], where: { platformId } })
        const enabled = plan?.workerGroupsEnabled ?? false
        await distributedStore.put(getWorkerGroupsEnabledCacheKey(platformId), enabled ? 'true' : 'false', CACHE_TTL_SECONDS)
        return enabled
    },
    async getWorkerGroupId({ platformId }: { platformId: string }): Promise<string | null> {
        const cached = await distributedStore.get<string>(getWorkerGroupCacheKey(platformId))
        if (!isNil(cached)) {
            return cached === NO_WORKER_GROUP_SENTINEL ? null : cached
        }
        const plan = await platformPlanRepo().findOne({ select: ['workerGroupId'], where: { platformId } })
        const groupId = plan?.workerGroupId ?? null
        await distributedStore.put(getWorkerGroupCacheKey(platformId), groupId ?? NO_WORKER_GROUP_SENTINEL, CACHE_TTL_SECONDS)
        return groupId
    },
    async getWorkerGroupPlatformId({ workerGroupId }: { workerGroupId: string }): Promise<string | null> {
        const plan = await platformPlanRepo().findOne({ select: ['platformId'], where: { workerGroupId } })
        return plan?.platformId ?? null
    },
    async isCanaryPlatform({ platformId }: { platformId: string }): Promise<boolean> {
        const groupId = await ossEeWorkerGroupService(log).getWorkerGroupId({ platformId })
        return groupId === CANARY_WORKER_GROUP_ID
    },
})

function getWorkerGroupCacheKey(platformId: string): string {
    return `platform:${platformId}:worker_group_id:v2`
}

function getWorkerGroupsEnabledCacheKey(platformId: string): string {
    return `platform:${platformId}:worker_groups_enabled`
}

const CANARY_WORKER_GROUP_ID = 'canary'
const NO_WORKER_GROUP_SENTINEL = '__none__'
const CACHE_TTL_SECONDS = apDayjsDuration(5, 'minute').asSeconds()

export type WorkerGroupService = {
    isWorkerGroupsEnabled(params: { platformId: string }): Promise<boolean>
    getWorkerGroupId(params: { platformId: string }): Promise<string | null>
    getWorkerGroupPlatformId(params: { workerGroupId: string }): Promise<string | null>
    isCanaryPlatform(params: { platformId: string }): Promise<boolean>
}
