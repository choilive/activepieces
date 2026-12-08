import { ActivepiecesError, apId, ErrorCode, isNil } from '@activepieces/core-utils'
import { apDayjsDuration } from '@activepieces/server-utils'
import { ConcurrencyPool } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { repoFactory } from '../../core/db/repo-factory'
import { getConcurrencyPoolLimitKey, getProjectConcurrencyPoolKey } from '../../database/redis/keys'
import { distributedStore } from '../../database/redis-connections'
import { projectRepo } from '../../project/project-repo'
import { ConcurrencyPoolEntity } from './concurrency-pools.entities'

const NO_POOL_SENTINEL = '__none__'
const NO_POOL_TTL_SECONDS = apDayjsDuration(5, 'minute').asSeconds()
const PROJECT_POOL_KEY_PREFIX = 'project:'

const concurrencyPoolRepo = repoFactory(ConcurrencyPoolEntity)

export const concurrencyPoolService = (_log: FastifyBaseLogger) => ({
    async upsertPool({ platformId, key, maxConcurrentJobs }: UpsertPoolParams): Promise<{ poolId: string }> {
        if (!isNil(maxConcurrentJobs)) {
            assertValidLimit(maxConcurrentJobs)
        }
        const repo = concurrencyPoolRepo()
        const existingBefore = await repo.findOneBy({ platformId, key })
        if (isNil(existingBefore)) {
            if (isNil(maxConcurrentJobs)) {
                throw new ActivepiecesError({
                    code: ErrorCode.VALIDATION,
                    params: { message: 'maxConcurrentJobs is required to create a concurrency pool' },
                })
            }
            await repo.createQueryBuilder()
                .insert()
                .values({ id: apId(), platformId, key, maxConcurrentJobs })
                .orIgnore()
                .execute()
        }
        const pool = await repo.findOneByOrFail({ platformId, key })
        if (!isNil(maxConcurrentJobs) && pool.maxConcurrentJobs !== maxConcurrentJobs) {
            await repo.update({ id: pool.id }, { maxConcurrentJobs })
        }
        await distributedStore.put(getConcurrencyPoolLimitKey(pool.id), maxConcurrentJobs ?? pool.maxConcurrentJobs)
        return { poolId: pool.id }
    },

    async getProjectPoolId(projectId: string): Promise<string | null> {
        const cached = await distributedStore.get<string>(getProjectConcurrencyPoolKey(projectId))
        if (!isNil(cached)) {
            return cached === NO_POOL_SENTINEL ? null : cached
        }
        const project = await projectRepo().findOne({ select: ['id', 'poolId'], where: { id: projectId } })
        const poolId = project?.poolId ?? null
        if (isNil(poolId)) {
            await distributedStore.put(getProjectConcurrencyPoolKey(projectId), NO_POOL_SENTINEL, NO_POOL_TTL_SECONDS)
            return null
        }
        await distributedStore.put(getProjectConcurrencyPoolKey(projectId), poolId)
        return poolId
    },

    async getPoolLimit(poolId: string): Promise<number | null> {
        const cached = await distributedStore.get<number>(getConcurrencyPoolLimitKey(poolId))
        if (!isNil(cached)) {
            return cached
        }
        const pool = await concurrencyPoolRepo().findOneBy({ id: poolId })
        if (isNil(pool)) {
            return null
        }
        await distributedStore.put(getConcurrencyPoolLimitKey(poolId), pool.maxConcurrentJobs)
        return pool.maxConcurrentJobs
    },

    async assignProject({ projectId, poolId }: { projectId: string, poolId: string | null }): Promise<void> {
        const project = await projectRepo().findOneByOrFail({ id: projectId })
        if (isNil(poolId)) {
            await projectRepo().update({ id: projectId }, { poolId: null })
            await distributedStore.delete(getProjectConcurrencyPoolKey(projectId))
            return
        }
        const pool = await concurrencyPoolRepo().findOneByOrFail({ id: poolId })
        if (pool.platformId !== project.platformId) {
            throw new ActivepiecesError({
                code: ErrorCode.VALIDATION,
                params: { message: 'Concurrency pool and project belong to different platforms' },
            })
        }
        await projectRepo().update({ id: projectId }, { poolId })
        await distributedStore.put(getProjectConcurrencyPoolKey(projectId), poolId)
    },

    // undefined: no change. null: unassign. N: dedicated per-project pool with limit N.
    async setProjectLimit({ projectId, platformId, maxConcurrentJobs }: SetProjectLimitParams): Promise<void> {
        if (maxConcurrentJobs === undefined) {
            return
        }
        await projectRepo().update({ id: projectId, platformId }, { maxConcurrentJobs })
        if (maxConcurrentJobs === null) {
            await this.assignProject({ projectId, poolId: null })
            return
        }
        const { poolId } = await this.upsertPool({ platformId, key: `${PROJECT_POOL_KEY_PREFIX}${projectId}`, maxConcurrentJobs })
        await this.assignProject({ projectId, poolId })
    },
})

function assertValidLimit(maxConcurrentJobs: number): void {
    const parsed = ConcurrencyPool.shape.maxConcurrentJobs.safeParse(maxConcurrentJobs)
    if (!parsed.success) {
        throw new ActivepiecesError({
            code: ErrorCode.VALIDATION,
            params: { message: 'maxConcurrentJobs must be a positive integer' },
        })
    }
}

type UpsertPoolParams = {
    platformId: string
    key: string
    maxConcurrentJobs?: number
}

type SetProjectLimitParams = {
    projectId: string
    platformId: string
    maxConcurrentJobs: number | null | undefined
}
