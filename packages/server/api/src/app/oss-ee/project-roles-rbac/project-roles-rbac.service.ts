import { ActivepiecesError, apId, ErrorCode, isNil, PlatformId, ProjectRole, RoleType, SeekPage, spreadIfDefined } from '@activepieces/core-utils'
import { DefaultProjectRole, InvitationType } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { IsNull } from 'typeorm'
import { repoFactory } from '../../core/db/repo-factory'
import { transaction } from '../../core/db/transaction'
import { paginationHelper } from '../../helper/pagination/pagination-utils'
import { projectMemberService } from '../project-members/project-members.service'
import { ProjectRoleEntity } from './project-roles-rbac.entities'

const projectRoleRepo = repoFactory(ProjectRoleEntity)

const projectRoleService = (log: FastifyBaseLogger): ProjectRoleService => ({
    async list({ platformId }) {
        const roles = await projectRoleRepo().find({
            where: [{ platformId: IsNull() }, { platformId }],
            order: { created: 'ASC' },
        })
        const sorted = [...roles].sort((a, b) => defaultRank(a) - defaultRank(b))
        const withCount = await Promise.all(sorted.map(async (role) => ({
            ...role,
            userCount: await projectMemberService(log).countByRole({ platformId, projectRoleId: role.id }),
        })))
        return paginationHelper.createPage<ProjectRole>(withCount, null)
    },

    async getOneOrThrowById({ id }) {
        const role = await projectRoleRepo().findOneBy({ id })
        if (isNil(role)) {
            throw entityNotFound({ id })
        }
        return role
    },

    async getVisibleOrThrow({ id, platformId }) {
        const role = await projectRoleRepo().findOne({
            where: [{ id, platformId: IsNull() }, { id, platformId }],
        })
        if (isNil(role)) {
            throw entityNotFound({ id })
        }
        return role
    },

    async getOneOrThrow({ name, platformId }) {
        const candidates = await projectRoleRepo().find({
            where: [{ name, platformId: IsNull() }, { name, platformId }],
        })
        const [role] = [...candidates].sort((a, b) => Number(isNil(a.platformId)) - Number(isNil(b.platformId)))
        if (isNil(role)) {
            throw entityNotFound({ id: name })
        }
        return role
    },

    async create({ platformId, name, permissions }) {
        await assertNameAvailable({ name, platformId })
        const saved = await projectRoleRepo().save({
            id: apId(),
            name,
            permissions,
            platformId,
            type: RoleType.CUSTOM,
        })
        return projectRoleRepo().findOneByOrFail({ id: saved.id })
    },

    async update({ id, platformId, name, permissions }) {
        const role = await projectRoleRepo().findOneBy({ id, platformId })
        if (isNil(role)) {
            throw entityNotFound({ id })
        }
        if (!isNil(name)) {
            await assertNameAvailable({ name, platformId, excludeId: id })
        }
        await projectRoleRepo().update({ id, platformId }, {
            ...spreadIfDefined('name', name),
            ...spreadIfDefined('permissions', permissions),
        })
        return projectRoleRepo().findOneByOrFail({ id, platformId })
    },

    async deleteByName({ name, platformId }) {
        const role = await projectRoleRepo().createQueryBuilder('projectRole')
            .where('LOWER(projectRole.name) = LOWER(:name)', { name })
            .andWhere('projectRole.platformId = :platformId', { platformId })
            .getOne()
        if (isNil(role)) {
            throw entityNotFound({ id: name })
        }
        // A platform invite outlives its project role; the invitation FK would otherwise cascade-delete it.
        await transaction(async (entityManager) => {
            await entityManager.getRepository('user_invitation').update(
                { type: InvitationType.PLATFORM, projectRoleId: role.id },
                { projectId: null, projectRoleId: null },
            )
            await projectRoleRepo(entityManager).delete({ id: role.id, platformId })
        })
        return role
    },
})

async function assertNameAvailable({ name, platformId, excludeId }: { name: string, platformId: PlatformId, excludeId?: string }): Promise<void> {
    const query = projectRoleRepo().createQueryBuilder('projectRole')
        .where('LOWER(projectRole.name) = LOWER(:name)', { name })
        .andWhere('(projectRole.platformId IS NULL OR projectRole.platformId = :platformId)', { platformId })
    if (!isNil(excludeId)) {
        query.andWhere('projectRole.id != :excludeId', { excludeId })
    }
    if (await query.getExists()) {
        throw new ActivepiecesError({
            code: ErrorCode.VALIDATION,
            params: { message: 'Role name already exists' },
        })
    }
}

function defaultRank(role: ProjectRole): number {
    const names: string[] = Object.values(DefaultProjectRole)
    const index = names.indexOf(role.name)
    return role.type === RoleType.DEFAULT && index !== -1 ? index : names.length
}

function entityNotFound({ id }: { id: string }): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.ENTITY_NOT_FOUND,
        params: { entityType: 'project_role', entityId: id },
    })
}

export { projectRoleRepo, projectRoleService }

type ProjectRoleService = {
    list: (params: { platformId: PlatformId }) => Promise<SeekPage<ProjectRole>>
    getOneOrThrowById: (params: { id: string }) => Promise<ProjectRole>
    getVisibleOrThrow: (params: { id: string, platformId: PlatformId }) => Promise<ProjectRole>
    getOneOrThrow: (params: { name: string, platformId: PlatformId }) => Promise<ProjectRole>
    create: (params: { platformId: PlatformId, name: string, permissions: string[] }) => Promise<ProjectRole>
    update: (params: { id: string, platformId: PlatformId, name?: string, permissions?: string[] }) => Promise<ProjectRole>
    deleteByName: (params: { name: string, platformId: PlatformId }) => Promise<ProjectRole>
}
