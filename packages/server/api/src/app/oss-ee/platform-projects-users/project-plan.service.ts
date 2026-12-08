import { apId, isNil } from '@activepieces/core-utils'
import { PiecesFilterType, ProjectId, ProjectPlan } from '@activepieces/shared'
import { repoFactory } from '../../core/db/repo-factory'
import { ProjectPlanEntity } from './platform-projects-users.entities'

const projectPlanRepo = repoFactory<ProjectPlan>(ProjectPlanEntity)

// Billing is out of scope; the default row caps nothing.
const DEFAULT_PLAN = {
    name: 'default',
    pieces: [],
    piecesFilterType: PiecesFilterType.NONE,
    locked: false,
    activeFlowsLimit: null,
}

export const projectPlanService = {
    async getOrCreate({ projectId }: { projectId: ProjectId }): Promise<ProjectPlan> {
        const existing = await projectPlanRepo().findOneBy({ projectId })
        if (!isNil(existing)) {
            return existing
        }
        await projectPlanRepo()
            .createQueryBuilder()
            .insert()
            .values({ ...DEFAULT_PLAN, id: apId(), projectId })
            .orIgnore()
            .execute()
        return projectPlanRepo().findOneByOrFail({ projectId })
    },

    async getManyByProjectIds({ projectIds }: { projectIds: ProjectId[] }): Promise<Map<ProjectId, ProjectPlan>> {
        const plans = new Map<ProjectId, ProjectPlan>()
        if (projectIds.length === 0) {
            return plans
        }
        const rows = await projectPlanRepo().createQueryBuilder('plan').where('plan."projectId" IN (:...projectIds)', { projectIds }).getMany()
        for (const row of rows) {
            plans.set(row.projectId, row)
        }
        const missing = projectIds.filter((id) => !plans.has(id))
        for (const projectId of missing) {
            plans.set(projectId, await this.getOrCreate({ projectId }))
        }
        return plans
    },

    async update({ projectId, ...changes }: UpdateParams): Promise<void> {
        await this.getOrCreate({ projectId })
        await projectPlanRepo().update({ projectId }, changes)
    },
}

type UpdateParams = {
    projectId: ProjectId
    pieces?: string[]
    piecesFilterType?: PiecesFilterType
    activeFlowsLimit?: number | null
}
