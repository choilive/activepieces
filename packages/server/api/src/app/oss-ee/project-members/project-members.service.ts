import { ActivepiecesError, apId, Cursor, ErrorCode, isNil, Permission, PlatformId, ProjectId, ProjectRole, RoleType, SeekPage, spreadIfDefined, UserId } from '@activepieces/core-utils'
import { DefaultProjectRole, PlatformRole, ProjectMember, ProjectMemberWithUser, ProjectType, UserStatus } from '@activepieces/shared'
import dayjs from 'dayjs'
import { FastifyBaseLogger } from 'fastify'
import { In, IsNull, Repository } from 'typeorm'
import { repoFactory } from '../../core/db/repo-factory'
import { databaseConnection } from '../../database/database-connection'
import { buildPaginator } from '../../helper/pagination/build-paginator'
import { paginationHelper } from '../../helper/pagination/pagination-utils'
import { projectRepo } from '../../project/project-repo'
import { UserEntity } from '../../user/user-entity'
import { ProjectMemberEntity, ProjectMemberSchema } from './project-members.entities'

const projectMemberRepo = repoFactory(ProjectMemberEntity)
const userRepo = repoFactory(UserEntity)

function projectRoleRepo(): Repository<ProjectRole> {
    return databaseConnection().getRepository<ProjectRole>('project_role')
}

const projectMemberService = (_log: FastifyBaseLogger): ProjectMemberService => ({
    async list({ platformId, projectId, projectRoleId, cursorRequest, limit, includeLastProjectFlag }: ListParams): Promise<SeekPage<ProjectMemberWithUser>> {
        const decodedCursor = paginationHelper.decodeCursor(cursorRequest)
        const paginator = buildPaginator({
            entity: ProjectMemberEntity,
            query: {
                limit,
                order: 'ASC',
                afterCursor: decodedCursor.nextCursor,
                beforeCursor: decodedCursor.previousCursor,
            },
        })
        const queryBuilder = projectMemberRepo().createQueryBuilder('project_member')
            .innerJoinAndSelect('project_member.user', 'user')
            .innerJoinAndSelect('user.identity', 'identity')
            .innerJoinAndSelect('project_member.projectRole', 'projectRole')
            .innerJoinAndSelect('project_member.project', 'project')
            .where({
                platformId,
                ...spreadIfDefined('projectId', projectId),
                ...spreadIfDefined('projectRoleId', projectRoleId),
            })
        const { data, cursor } = await paginator.paginate(queryBuilder)
        const members = data.flatMap(toMemberWithUser)
        if (!includeLastProjectFlag) {
            return paginationHelper.createPage<ProjectMemberWithUser>(members, cursor)
        }
        const withoutOtherProject = await this.findUsersWithoutOtherProject({
            platformId,
            members: members.map((member) => ({ userId: member.userId, projectId: member.projectId })),
        })
        const flagged = members.map((member) => ({ ...member, isLastProject: withoutOtherProject.has(`${member.userId}:${member.projectId}`) }))
        return paginationHelper.createPage<ProjectMemberWithUser>(flagged, cursor)
    },

    async findUsersWithoutOtherProject({ platformId, members }: { platformId: PlatformId, members: MemberRef[] }): Promise<Set<string>> {
        if (members.length === 0) {
            return new Set()
        }
        const userIds = [...new Set(members.map((member) => member.userId))]
        const users = await userRepo().findBy({ id: In(userIds), platformId })
        const restricted = new Set(users
            .filter((user) => user.platformRole === PlatformRole.MEMBER && user.status !== UserStatus.INACTIVE)
            .map((user) => user.id))
        const candidates = members.filter((member) => restricted.has(member.userId))
        if (candidates.length === 0) {
            return new Set()
        }
        const candidateIds = [...restricted]
        const memberships = await projectMemberRepo().createQueryBuilder('project_member')
            .innerJoin('project_member.project', 'project')
            .where('project_member.userId IN (:...candidateIds)', { candidateIds })
            .andWhere('project_member.platformId = :platformId', { platformId })
            .andWhere('project.deleted IS NULL')
            .select(['project_member.userId', 'project_member.projectId'])
            .getMany()
        const personal = await projectRepo().find({
            where: { platformId, type: ProjectType.PERSONAL, ownerId: In(candidateIds), deleted: IsNull() },
            select: { id: true, ownerId: true },
        })
        const visible = [
            ...memberships.map((membership) => ({ userId: membership.userId, projectId: membership.projectId })),
            ...personal.map((project) => ({ userId: project.ownerId, projectId: project.id })),
        ]
        return new Set(candidates
            .filter((candidate) => !visible.some((entry) => entry.userId === candidate.userId && entry.projectId !== candidate.projectId))
            .map((candidate) => `${candidate.userId}:${candidate.projectId}`))
    },

    async countByRole({ platformId, projectRoleId }: { platformId: PlatformId, projectRoleId: string }): Promise<number> {
        return projectMemberRepo().countBy({ platformId, projectRoleId })
    },

    async getIdsOfProjects({ userId, platformId }: { userId: UserId, platformId: PlatformId }): Promise<ProjectId[]> {
        const members = await projectMemberRepo().find({ where: { userId, platformId }, select: { projectId: true } })
        return members.map((member) => member.projectId)
    },

    async getOneOrThrow({ id }: { id: string }): Promise<ProjectMember> {
        const member = await projectMemberRepo().findOneBy({ id })
        if (isNil(member)) {
            throw new ActivepiecesError({
                code: ErrorCode.ENTITY_NOT_FOUND,
                params: { entityType: 'project_member', entityId: id },
            })
        }
        return member
    },

    async getRole({ projectId, userId }: { projectId: ProjectId, userId: UserId }): Promise<ProjectRole | null> {
        const project = await projectRepo().findOneBy({ id: projectId, deleted: IsNull() })
        if (isNil(project)) {
            return null
        }
        const user = await userRepo().findOneBy({ id: userId })
        if (isNil(user)) {
            return null
        }
        // A membership row grants its role even across platforms; platform roles and ownership only count on the project's own platform.
        const samePlatform = user.platformId === project.platformId
        if (samePlatform && (user.platformRole === PlatformRole.ADMIN || project.ownerId === userId)) {
            return getDefaultRole({ name: DefaultProjectRole.ADMIN })
        }
        const membership = await projectMemberRepo().findOne({
            where: { projectId, userId },
            relations: { projectRole: true },
        })
        if (!isNil(membership?.projectRole)) {
            return membership.projectRole
        }
        if (samePlatform && user.platformRole === PlatformRole.OPERATOR) {
            return getDefaultRole({ name: DefaultProjectRole.EDITOR })
        }
        return null
    },

    async listProjectIdsWithPermission({ userId, platformId, permission }: { userId: UserId, platformId: PlatformId, permission: Permission }): Promise<ProjectId[]> {
        const members = await projectMemberRepo().createQueryBuilder('project_member')
            .innerJoin('project_member.projectRole', 'projectRole')
            .where({ userId, platformId })
            .andWhere(':permission = ANY(projectRole.permissions)', { permission })
            .select(['project_member.projectId'])
            .getMany()
        return members.map((member) => member.projectId)
    },

    async hasPermissionOnAnyProject({ userId, platformId, permission }: { userId: UserId, platformId: PlatformId, permission: Permission }): Promise<boolean> {
        return projectMemberRepo().createQueryBuilder('project_member')
            .innerJoin('project_member.projectRole', 'projectRole')
            .where({ userId, platformId })
            .andWhere(':permission = ANY(projectRole.permissions)', { permission })
            .getExists()
    },

    async upsert({ projectId, userId, projectRoleName }: { projectId: ProjectId, userId: UserId, projectRoleName: string }): Promise<ProjectMember> {
        const project = await projectRepo().findOneBy({ id: projectId, deleted: IsNull() })
        if (isNil(project)) {
            throw new ActivepiecesError({
                code: ErrorCode.ENTITY_NOT_FOUND,
                params: { entityType: 'project', entityId: projectId },
            })
        }
        const role = await findRoleByNameOrThrow({ name: projectRoleName, platformId: project.platformId })
        await projectMemberRepo().createQueryBuilder()
            .insert()
            .values({
                id: apId(),
                projectId,
                userId,
                platformId: project.platformId,
                projectRoleId: role.id,
                updated: dayjs().toISOString(),
            })
            .orUpdate(['projectRoleId', 'updated'], ['projectId', 'userId', 'platformId'])
            .execute()
        return projectMemberRepo().findOneByOrFail({ projectId, userId, platformId: project.platformId })
    },

    async update({ id, projectId, platformId, projectRoleName }: { id: string, projectId: ProjectId, platformId: PlatformId, projectRoleName: string }): Promise<ProjectMember> {
        const member = await projectMemberRepo().findOneBy({ id, projectId })
        if (isNil(member)) {
            throw new ActivepiecesError({
                code: ErrorCode.ENTITY_NOT_FOUND,
                params: { entityType: 'project_member', entityId: id },
            })
        }
        const role = await findRoleByNameOrThrow({ name: projectRoleName, platformId })
        await projectMemberRepo().update({ id, projectId }, { projectRoleId: role.id, updated: dayjs().toISOString() })
        return projectMemberRepo().findOneByOrFail({ id, projectId })
    },

    async delete({ id, projectId }: { id: string, projectId: ProjectId }): Promise<void> {
        await projectMemberRepo().delete({ id, projectId })
    },
})

async function getDefaultRole({ name }: { name: DefaultProjectRole }): Promise<ProjectRole> {
    const role = await projectRoleRepo().findOneBy({ name, type: RoleType.DEFAULT })
    if (isNil(role)) {
        throw new ActivepiecesError({
            code: ErrorCode.ENTITY_NOT_FOUND,
            params: { entityType: 'project_role', entityId: name },
        })
    }
    return role
}

async function findRoleByNameOrThrow({ name, platformId }: { name: string, platformId: PlatformId }): Promise<ProjectRole> {
    const candidates = await projectRoleRepo().createQueryBuilder('projectRole')
        .where('LOWER(projectRole.name) = LOWER(:name)', { name })
        .andWhere('(projectRole.platformId IS NULL OR projectRole.platformId = :platformId)', { platformId })
        .getMany()
    const rank = (role: ProjectRole): number => (role.name === name ? 0 : 2) + (role.type === RoleType.CUSTOM ? 0 : 1)
    const [best] = [...candidates].sort((a, b) => rank(a) - rank(b))
    if (isNil(best)) {
        throw new ActivepiecesError({
            code: ErrorCode.ENTITY_NOT_FOUND,
            params: { entityType: 'project_role', entityId: name },
        })
    }
    return best
}

function toMemberWithUser(member: ProjectMemberSchema): ProjectMemberWithUser[] {
    const { user, projectRole, project, ...rest } = member
    const identity = user?.identity
    if (isNil(user) || isNil(identity) || isNil(projectRole) || isNil(project)) {
        return []
    }
    return [{
        ...rest,
        user: {
            id: user.id,
            email: identity.email,
            firstName: identity.firstName,
            lastName: identity.lastName,
            platformId: user.platformId,
            platformRole: user.platformRole,
            status: user.status,
            externalId: user.externalId,
            created: user.created,
            updated: user.updated,
            lastActiveDate: user.lastActiveDate,
            imageUrl: identity.imageUrl,
        },
        projectRole,
        project: { id: project.id, displayName: project.displayName },
    }]
}

export { projectMemberRepo, projectMemberService }

type ListParams = {
    platformId: PlatformId
    projectId?: ProjectId
    projectRoleId?: string
    cursorRequest: Cursor | null
    limit: number
    includeLastProjectFlag?: boolean
}

type MemberRef = { userId: UserId, projectId: ProjectId }

type ProjectMemberService = {
    list: (params: ListParams) => Promise<SeekPage<ProjectMemberWithUser>>
    findUsersWithoutOtherProject: (params: { platformId: PlatformId, members: MemberRef[] }) => Promise<Set<string>>
    countByRole: (params: { platformId: PlatformId, projectRoleId: string }) => Promise<number>
    getIdsOfProjects: (params: { userId: UserId, platformId: PlatformId }) => Promise<ProjectId[]>
    getOneOrThrow: (params: { id: string }) => Promise<ProjectMember>
    getRole: (params: { projectId: ProjectId, userId: UserId }) => Promise<ProjectRole | null>
    hasPermissionOnAnyProject: (params: { userId: UserId, platformId: PlatformId, permission: Permission }) => Promise<boolean>
    listProjectIdsWithPermission: (params: { userId: UserId, platformId: PlatformId, permission: Permission }) => Promise<ProjectId[]>
    upsert: (params: { projectId: ProjectId, userId: UserId, projectRoleName: string }) => Promise<ProjectMember>
    update: (params: { id: string, projectId: ProjectId, platformId: PlatformId, projectRoleName: string }) => Promise<ProjectMember>
    delete: (params: { id: string, projectId: ProjectId }) => Promise<void>
}
