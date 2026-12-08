import { ActivepiecesError, ErrorCode, isNil, PlatformId, ProjectId, SeekPage, spreadIfDefined, UserId } from '@activepieces/core-utils'
import { apDayjs } from '@activepieces/server-utils'
import { ApEdition, CreatePlatformProjectRequest, FlowStatus, PlatformRole, ProjectPlan, ProjectType, ProjectWithLimits, ProjectWithLimitsWithPlatform, UpdateProjectPlatformRequest, User, UserStatus } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { Brackets, SelectQueryBuilder } from 'typeorm'
import { repoFactory } from '../../core/db/repo-factory'
import { transaction } from '../../core/db/transaction'
import { buildPaginator } from '../../helper/pagination/build-paginator'
import { paginationHelper } from '../../helper/pagination/pagination-utils'
import { Order } from '../../helper/pagination/paginator'
import { system } from '../../helper/system/system'
import { SystemJobName } from '../../helper/system-jobs/common'
import { systemJobsSchedule } from '../../helper/system-jobs/system-job'
import { platformService } from '../../platform/platform.service'
import { ProjectEntity } from '../../project/project-entity'
import { applyProjectsAccessFilters, projectRepo, projectService } from '../../project/project-service'
import { userRepo, userService } from '../../user/user-service'
import { agentEntity } from '../agents/agents.entities'
import { concurrencyPoolService } from '../concurrency-pools/concurrency-pools.service'
import { globalConnectionsService } from '../global-connections/global-connections.service'
import { projectPlanService } from './project-plan.service'

const agentRepo = repoFactory(agentEntity)
const DEFAULT_PAGE_SIZE = 10

export const platformProjectsUsersService = (log: FastifyBaseLogger) => ({
    async list(params: ListParams): Promise<SeekPage<ProjectWithLimits>> {
        const scope = await resolveVisibilityScope({ log, ...params })
        if (isNil(scope)) {
            return paginationHelper.createPage<ProjectWithLimits>([], null)
        }
        const decodedCursor = paginationHelper.decodeCursor(params.cursor)
        const paginator = buildPaginator({
            entity: ProjectEntity,
            query: {
                limit: params.limit ?? DEFAULT_PAGE_SIZE,
                afterCursor: decodedCursor.nextCursor,
                beforeCursor: decodedCursor.previousCursor,
                orderBy: [
                    { field: 'type', order: Order.ASC },
                    { field: 'displayName', order: Order.ASC },
                    { field: 'id', order: Order.ASC },
                ],
            },
        })
        const query = buildVisibleProjectsQuery({ platformId: params.platformId, scope, filters: params })
        const { data, cursor } = await paginator.paginate(query)
        const enriched = await enrich({ log, platformId: params.platformId, projects: data })
        return paginationHelper.createPage<ProjectWithLimits>(enriched, cursor)
    },

    async listForIdentity({ identityId }: { identityId: string }): Promise<ProjectWithLimitsWithPlatform[]> {
        const memberships = await platformService(log).listPlatformMembershipsForIdentity({ identityId })
        const platforms = memberships.map((membership) => membership.platform)
        const entries = await Promise.all(platforms.map(async (platform) => {
            const user = await userService(log).getOneByIdentityAndPlatform({ identityId, platformId: platform.id })
            if (isNil(user)) {
                return null
            }
            const query = buildVisibleProjectsQuery({
                platformId: platform.id,
                scope: { type: 'user', user },
                filters: {},
            }).orderBy('project.type', 'ASC').addOrderBy('project.displayName', 'ASC').addOrderBy('project.id', 'ASC')
            const projects = await enrich({ log, platformId: platform.id, projects: await query.getMany() })
            return { platformId: platform.id, platformName: platform.name, isOwner: platform.ownerId === user.id, projects }
        }))
        return entries.filter((entry) => !isNil(entry))
    },

    async getOneOrThrow({ id, platformId }: { id: ProjectId, platformId: PlatformId }): Promise<ProjectWithLimits> {
        const project = await projectRepo().findOneBy({ id, platformId })
        if (isNil(project)) {
            throw notFound(id)
        }
        const [enriched] = await enrich({ log, platformId, projects: [project] })
        return enriched
    },

    async create({ platformId, caller, request }: CreateParams): Promise<ProjectWithLimits> {
        const platform = await platformService(log).getOneWithPlanOrThrow(platformId)
        await assertCanCreateTeamProject({ platformId, plan: platform.plan })
        if (!isNil(request.externalId) && request.externalId !== '') {
            const existing = await projectService(log).getByPlatformIdAndExternalId({ platformId, externalId: request.externalId })
            if (!isNil(existing)) {
                throw new ActivepiecesError({
                    code: ErrorCode.PROJECT_EXTERNAL_ID_ALREADY_EXISTS,
                    params: { externalId: request.externalId },
                })
            }
        }
        const project = await projectService(log).create({
            displayName: request.displayName,
            ownerId: caller.type === 'user' ? caller.userId : platform.ownerId,
            platformId,
            type: ProjectType.TEAM,
            ...spreadIfDefined('externalId', request.externalId === '' ? null : request.externalId),
            ...spreadIfDefined('metadata', request.metadata),
            postCreateContext: { alertReceiverEmail: request.alertReceiverEmail },
        })
        if (!isNil(request.maxConcurrentJobs)) {
            await concurrencyPoolService(log).setProjectLimit({
                projectId: project.id,
                platformId,
                maxConcurrentJobs: request.maxConcurrentJobs,
            })
        }
        await globalConnectionsService.assignToProject({ log, projectId: project.id, platformId, externalIds: request.globalConnectionExternalIds })
        return this.getOneOrThrow({ id: project.id, platformId })
    },

    async update({ id, platformId, isPrivileged, request }: UpdateParams): Promise<ProjectWithLimits> {
        const project = await projectRepo().findOneBy({ id, platformId })
        if (isNil(project)) {
            throw notFound(id)
        }
        const planChanges = isPrivileged ? request.plan : undefined
        if (!isNil(planChanges) && planChanges.activeFlowsLimit !== undefined && planChanges.activeFlowsLimit !== null) {
            await assertActiveFlowsLimitFitsCurrentUsage({ projectId: id, activeFlowsLimit: planChanges.activeFlowsLimit })
        }

        const common = {
            ...spreadIfDefined('displayName', request.displayName),
            ...spreadIfDefined('icon', request.icon),
            ...spreadIfDefined('releasesEnabled', request.releasesEnabled),
            ...spreadIfDefined('notifyFlowOwnerOnFailure', request.notifyFlowOwnerOnFailure),
            ...spreadIfDefined('metadata', request.metadata),
            ...spreadIfDefined('sensitive', request.sensitive),
        }
        const isDefault = isPrivileged ? request.isDefault : undefined
        if (isDefault === true) {
            await assertDefaultProjectsAvailable({ log, platformId })
        }
        const privileged = isPrivileged ? {
            ...spreadIfDefined('isDefault', isDefault),
            ...spreadIfDefined('externalId', request.externalId),
            ...(request.executionDataRetentionDays !== undefined ? { executionDataRetentionDays: request.executionDataRetentionDays } : {}),
        } : {}
        await projectService(log).update(id, { type: project.type, ...common, ...privileged })

        if (isPrivileged && request.maxConcurrentJobs !== undefined) {
            await concurrencyPoolService(log).setProjectLimit({
                projectId: id,
                platformId,
                maxConcurrentJobs: request.maxConcurrentJobs,
            })
        }
        if (!isNil(planChanges)) {
            await projectPlanService.update({
                projectId: id,
                ...spreadIfDefined('pieces', planChanges.pieces),
                ...spreadIfDefined('piecesFilterType', planChanges.piecesFilterType),
                ...(planChanges.activeFlowsLimit !== undefined ? { activeFlowsLimit: planChanges.activeFlowsLimit } : {}),
            })
        }
        if (isPrivileged) {
            await globalConnectionsService.assignToProject({ log, projectId: id, platformId, externalIds: request.globalConnectionExternalIds })
        }
        return this.getOneOrThrow({ id, platformId })
    },

    async markForDeletion({ id, platformId, refuseDefault }: { id: ProjectId, platformId: PlatformId, refuseDefault?: boolean }): Promise<void> {
        const project = await projectRepo().findOneBy({ id, platformId })
        if (isNil(project)) {
            throw notFound(id)
        }
        const protectDefault = refuseDefault === true && await defaultProjectsAvailable({ log, platformId })
        // The isDefault condition is part of the delete itself so a concurrent "make default" cannot slip between check and delete.
        const deleted = await projectRepo().createQueryBuilder()
            .softDelete()
            .where(protectDefault ? { id, platformId, isDefault: false } : { id, platformId })
            .returning('id')
            .execute()
        const rowsDeleted = Array.isArray(deleted.raw) ? deleted.raw.length : 0
        if (protectDefault && rowsDeleted === 0) {
            throw new ActivepiecesError({
                code: ErrorCode.VALIDATION,
                params: { message: 'A default project cannot be deleted from the app. Remove it from the defaults first.' },
            })
        }
        await scheduleHardDelete({ log, projectId: id, platformId })
    },

    async deletePersonalProjectForUser({ userId, platformId }: { userId: UserId, platformId: PlatformId }): Promise<void> {
        await reassignAgentsOwnedBy({ log, userId, platformId })
        const project = await projectRepo().findOneBy({ ownerId: userId, platformId, type: ProjectType.PERSONAL })
        if (isNil(project)) {
            return
        }
        const platform = await platformService(log).getOneOrThrow(platformId)
        // fk_project_owner_id is RESTRICT: the user row can only be deleted once the project has another owner.
        await transaction(async (entityManager) => {
            await projectRepo(entityManager).update({ id: project.id }, { ownerId: platform.ownerId })
            await projectRepo(entityManager).softDelete({ id: project.id })
        })
        await scheduleHardDelete({ log, projectId: project.id, platformId })
    },

    async countEnabledFlows({ projectId }: { projectId: ProjectId }): Promise<number> {
        return countEnabledFlowsForProject({ projectId })
    },
})

async function defaultProjectsAvailable({ log, platformId }: { log: FastifyBaseLogger, platformId: PlatformId }): Promise<boolean> {
    if (system.getEdition() === ApEdition.COMMUNITY) {
        return true
    }
    const { plan } = await platformService(log).getOneWithPlanOrThrow(platformId)
    return plan.projectRolesEnabled
}

async function assertDefaultProjectsAvailable({ log, platformId }: { log: FastifyBaseLogger, platformId: PlatformId }): Promise<void> {
    if (!await defaultProjectsAvailable({ log, platformId })) {
        throw new ActivepiecesError({
            code: ErrorCode.FEATURE_DISABLED,
            params: { message: 'Default projects need project roles, which are not enabled for this platform' },
        })
    }
}

// fk_agent_owner_id has no ON DELETE action, so agents must move to another owner before the user row goes.
async function reassignAgentsOwnedBy({ log, userId, platformId }: { log: FastifyBaseLogger, userId: UserId, platformId: PlatformId }): Promise<void> {
    const platform = await platformService(log).getOneOrThrow(platformId)
    await agentRepo().query(
        `UPDATE "agent" SET "ownerId" = CASE WHEN "project"."ownerId" = $1 THEN $2 ELSE "project"."ownerId" END
         FROM "project" WHERE "agent"."projectId" = "project"."id" AND "agent"."ownerId" = $1`,
        [userId, platform.ownerId],
    )
}

async function resolveVisibilityScope({ log, platformId, caller, externalUserId }: ResolveScopeParams): Promise<VisibilityScope | null> {
    if (!isNil(externalUserId)) {
        if (caller.type !== 'service') {
            throw new ActivepiecesError({
                code: ErrorCode.AUTHORIZATION,
                params: { message: 'externalUserId can only be used with an API key' },
            })
        }
        const target = await userService(log).getByPlatformAndExternalId({ platformId, externalId: externalUserId })
        if (isNil(target)) {
            return null
        }
        return { type: 'targeted', user: target }
    }
    if (caller.type === 'service') {
        return { type: 'all' }
    }
    const user = await userService(log).getOneOrFail({ id: caller.userId })
    return { type: 'user', user }
}

function buildVisibleProjectsQuery({ platformId, scope, filters }: BuildQueryParams): SelectQueryBuilder<ProjectSchemaType> {
    const query = projectRepo()
        .createQueryBuilder('project')
        .where('project."platformId" = :platformId', { platformId })
        .andWhere('project.deleted IS NULL')
    if (!isNil(filters.externalId)) {
        query.andWhere('project."externalId" = :externalId', { externalId: filters.externalId })
    }
    if (!isNil(filters.displayName) && filters.displayName !== '') {
        query.andWhere('project."displayName" ILIKE :displayName', { displayName: `%${filters.displayName}%` })
    }
    if (!isNil(filters.types) && filters.types.length > 0) {
        query.andWhere('project.type IN (:...types)', { types: filters.types })
    }
    applyScope({ query, platformId, scope })
    return query
}

function applyScope({ query, platformId, scope }: { query: SelectQueryBuilder<ProjectSchemaType>, platformId: PlatformId, scope: VisibilityScope }): void {
    switch (scope.type) {
        case 'all':
            return
        case 'targeted':
            void applyProjectsAccessFilters(query, { platformId, userId: scope.user.id, isPrivileged: false })
            return
        case 'user': {
            const { user } = scope
            if (user.platformRole === PlatformRole.ADMIN) {
                return
            }
            if (user.platformRole === PlatformRole.OPERATOR) {
                query.andWhere(new Brackets((qb) => {
                    qb.where('project.type = :teamType', { teamType: ProjectType.TEAM })
                        .orWhere('project."ownerId" = :operatorId', { operatorId: user.id })
                }))
                return
            }
            void applyProjectsAccessFilters(query, { platformId, userId: user.id, isPrivileged: false })
        }
    }
}

async function enrich({ platformId, projects }: { log: FastifyBaseLogger, platformId: PlatformId, projects: ProjectSchemaType[] }): Promise<ProjectWithLimits[]> {
    if (projects.length === 0) {
        return []
    }
    const projectIds = projects.map((project) => project.id)
    const [plans, flowCounts, userCounts] = await Promise.all([
        projectPlanService.getManyByProjectIds({ projectIds }),
        countFlowsByProject({ projectIds }),
        countUsersByProject({ platformId, projectIds }),
    ])
    return projects.map((project) => {
        const { deleted: _deleted, ...rest } = project
        const flows = flowCounts.get(project.id)
        const users = userCounts.get(project.id)
        return {
            ...rest,
            plan: plans.get(project.id) as ProjectPlan,
            analytics: {
                totalFlows: flows?.total ?? 0,
                activeFlows: flows?.active ?? 0,
                totalUsers: users?.total ?? 0,
                activeUsers: users?.active ?? 0,
            },
        }
    })
}

async function countFlowsByProject({ projectIds }: { projectIds: ProjectId[] }): Promise<Map<ProjectId, { total: number, active: number }>> {
    const rows: { projectId: string, total: string, active: string }[] = await projectRepo().manager.query(
        'SELECT "projectId", COUNT(*) AS total, SUM(CASE WHEN status = $2 THEN 1 ELSE 0 END) AS active FROM flow WHERE "projectId" = ANY($1) GROUP BY "projectId"',
        [projectIds, FlowStatus.ENABLED],
    )
    return new Map(rows.map((row) => [row.projectId, { total: Number(row.total), active: Number(row.active) }]))
}

async function countUsersByProject({ platformId, projectIds }: { platformId: PlatformId, projectIds: ProjectId[] }): Promise<Map<ProjectId, { total: number, active: number }>> {
    const admins = await userRepo().find({ where: { platformId, platformRole: PlatformRole.ADMIN }, select: { id: true, status: true } })
    const members: { projectId: string, userId: string, status: UserStatus }[] = await projectRepo().manager.query(
        'SELECT pm."projectId", u.id AS "userId", u.status FROM project_member pm JOIN "user" u ON u.id = pm."userId" WHERE pm."platformId" = $1 AND pm."projectId" = ANY($2)',
        [platformId, projectIds],
    )
    const adminIds = new Set(admins.map((admin) => admin.id))
    const activeAdmins = admins.filter((admin) => admin.status === UserStatus.ACTIVE).length
    return new Map(projectIds.map((projectId) => {
        const projectMembers = members.filter((member) => member.projectId === projectId && !adminIds.has(member.userId))
        const uniqueMembers = new Map(projectMembers.map((member) => [member.userId, member.status]))
        const activeMembers = [...uniqueMembers.values()].filter((status) => status === UserStatus.ACTIVE).length
        return [projectId, { total: admins.length + uniqueMembers.size, active: activeAdmins + activeMembers }]
    }))
}

async function countEnabledFlowsForProject({ projectId }: { projectId: ProjectId }): Promise<number> {
    const counts = await countFlowsByProject({ projectIds: [projectId] })
    return counts.get(projectId)?.active ?? 0
}

async function assertCanCreateTeamProject({ platformId, plan }: { platformId: PlatformId, plan: { projectsLimit?: number | null, billedTeamProjectsLimit?: number | null } }): Promise<void> {
    const teamLimit = plan.billedTeamProjectsLimit
    // 0 is the unlimited default of rows created without billing.
    if (!isNil(teamLimit) && teamLimit > 0 && await projectRepo().countBy({ platformId, type: ProjectType.TEAM }) >= teamLimit) {
        throw new ActivepiecesError({
            code: ErrorCode.FEATURE_DISABLED,
            params: { message: `Maximum limit of ${teamLimit} team project(s) reached for this plan` },
        })
    }
    if (!isNil(plan.projectsLimit)) {
        const total = await projectRepo().countBy({ platformId })
        if (total >= plan.projectsLimit) {
            throw new ActivepiecesError({
                code: ErrorCode.FEATURE_DISABLED,
                params: { message: 'The platform reached its projects limit' },
            })
        }
    }
}

async function assertActiveFlowsLimitFitsCurrentUsage({ projectId, activeFlowsLimit }: { projectId: ProjectId, activeFlowsLimit: number }): Promise<void> {
    const enabledFlows = await countEnabledFlowsForProject({ projectId })
    if (activeFlowsLimit < enabledFlows) {
        throw new ActivepiecesError({
            code: ErrorCode.VALIDATION,
            params: {
                message: `The project currently has ${enabledFlows} active flows, which is more than the new limit of ${activeFlowsLimit}. Disable some flows first.`,
            },
        })
    }
}

async function scheduleHardDelete({ log, projectId, platformId }: { log: FastifyBaseLogger, projectId: ProjectId, platformId: PlatformId }): Promise<void> {
    await systemJobsSchedule(log).upsertJob({
        job: {
            name: SystemJobName.HARD_DELETE_PROJECT,
            data: { projectId, platformId, preDeletedFlowIds: [] },
            jobId: hardDeleteJobId({ projectId }),
        },
        schedule: {
            type: 'one-time',
            date: apDayjs(),
        },
        customConfig: {
            attempts: 25,
            backoff: {
                type: 'fixed',
                delay: 60000,
            },
        },
    })
}

function hardDeleteJobId({ projectId }: { projectId: ProjectId }): string {
    return `hard-delete-project-${projectId}`
}

function notFound(id: ProjectId): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.ENTITY_NOT_FOUND,
        params: { entityId: id, entityType: 'project' },
    })
}

export const platformProjectsUsersJobIds = { hardDelete: hardDeleteJobId }

type ProjectSchemaType = Awaited<ReturnType<ReturnType<typeof projectRepo>['findOneByOrFail']>>

type Caller = { type: 'service' } | { type: 'user', userId: UserId }

type VisibilityScope =
    | { type: 'all' }
    | { type: 'targeted', user: User }
    | { type: 'user', user: User }

type ListFilters = {
    externalId?: string
    displayName?: string
    types?: ProjectType[]
}

type ListParams = ListFilters & {
    platformId: PlatformId
    caller: Caller
    externalUserId?: string
    limit?: number
    cursor?: string
}

type ResolveScopeParams = {
    log: FastifyBaseLogger
    platformId: PlatformId
    caller: Caller
    externalUserId?: string
}

type BuildQueryParams = {
    platformId: PlatformId
    scope: VisibilityScope
    filters: ListFilters
}

type CreateParams = {
    platformId: PlatformId
    caller: Caller
    request: CreatePlatformProjectRequest
}

type UpdateParams = {
    id: ProjectId
    platformId: PlatformId
    isPrivileged: boolean
    request: UpdateProjectPlatformRequest
}
