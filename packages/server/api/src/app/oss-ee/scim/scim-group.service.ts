import { isNil, PlatformId } from '@activepieces/core-utils'
import {
    CreateScimGroupRequest,
    parseScimFilter,
    ProjectType,
    ReplaceScimGroupRequest,
    SCIM_GROUP_SCHEMA,
    ScimGroupMember,
    ScimGroupResource,
    ScimListQueryParams,
    ScimListResponse,
    ScimPatchOperation,
} from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { In } from 'typeorm'
import { z } from 'zod'
import { domainHelper } from '../../helper/domain-helper'
import { system } from '../../helper/system/system'
import { AppSystemProp } from '../../helper/system/system-props'
import { platformService } from '../../platform/platform.service'
import { projectRepo, projectService } from '../../project/project-service'
import { userRepo } from '../../user/user-service'
import { platformProjectsUsersService } from '../platform-projects-users/platform-projects-users.service'
import { ProjectMemberSchema } from '../project-members/project-members.entities'
import { projectMemberRepo, projectMemberService } from '../project-members/project-members.service'
import { scimErrors } from './scim-errors'
import { scimPaging } from './scim-paging'

type GroupRow = NonNullable<Awaited<ReturnType<ReturnType<typeof projectRepo>['findOneBy']>>>

const REMOVE_MEMBER_PATH = /^members\[\s*value\s+eq\s+"([^"]+)"\s*\]$/i
const MembersValue = z.array(ScimGroupMember)
const GroupObjectValue = z.object({
    displayName: z.string().optional(),
    externalId: z.string().optional(),
    members: MembersValue.optional(),
})

export const scimGroupService = (log: FastifyBaseLogger): ScimGroupService => ({
    async list({ platformId, query }: { platformId: PlatformId, query: ScimListQueryParams }): Promise<ScimListResponse> {
        const { startIndex, count } = scimPaging.resolvePaging({ query })
        const builder = projectRepo().createQueryBuilder('project')
            .where('project.platformId = :platformId', { platformId })
            .andWhere('project.type = :type', { type: ProjectType.TEAM })
        if (!isNil(query.filter)) {
            const displayName = parseScimFilter(query.filter, 'displayName')
            if (isNil(displayName)) {
                return scimPaging.buildListResponse({ resources: [], totalResults: 0, startIndex })
            }
            builder.andWhere('LOWER(project.displayName) = :displayName', { displayName })
        }
        const [groups, totalResults] = await builder
            .orderBy('project.created', 'ASC')
            .addOrderBy('project.id', 'ASC')
            .offset(startIndex - 1)
            .limit(count)
            .getManyAndCount()
        return scimPaging.buildListResponse({
            resources: await toResources({ platformId, groups }),
            totalResults,
            startIndex,
        })
    },

    async get({ platformId, id }: { platformId: PlatformId, id: string }): Promise<ScimGroupResource> {
        const group = await findOrThrow({ platformId, id })
        const [resource] = await toResources({ platformId, groups: [group] })
        return resource
    },

    async create({ platformId, request }: { platformId: PlatformId, request: CreateScimGroupRequest }): Promise<ScimGroupResource> {
        if (!isNil(request.externalId)) {
            await assertExternalIdIsFree({ platformId, externalId: request.externalId })
        }
        const platform = await platformService(log).getOneOrThrow(platformId)
        const project = await projectService(log).create({
            displayName: request.displayName,
            externalId: request.externalId,
            ownerId: platform.ownerId,
            platformId,
            type: ProjectType.TEAM,
        })
        await addMembers({ log, platformId, projectId: project.id, members: request.members ?? [] })
        return this.get({ platformId, id: project.id })
    },

    async replace({ platformId, id, request }: { platformId: PlatformId, id: string, request: ReplaceScimGroupRequest }): Promise<ScimGroupResource> {
        const group = await findOrThrow({ platformId, id })
        await updateAttributes({ log, platformId, group, displayName: request.displayName, externalId: request.externalId })
        if (!isNil(request.members)) {
            await setMembers({ log, platformId, projectId: id, members: request.members })
        }
        return this.get({ platformId, id })
    },

    async patch({ platformId, id, operations }: { platformId: PlatformId, id: string, operations: ScimPatchOperation[] }): Promise<ScimGroupResource> {
        const group = await findOrThrow({ platformId, id })
        for (const operation of operations) {
            await applyOperation({ log, platformId, group, operation })
        }
        return this.get({ platformId, id })
    },

    async delete({ platformId, id }: { platformId: PlatformId, id: string }): Promise<void> {
        await findOrThrow({ platformId, id })
        await platformProjectsUsersService(log).markForDeletion({ id, platformId })
    },
})

async function applyOperation({ log, platformId, group, operation }: { log: FastifyBaseLogger, platformId: PlatformId, group: GroupRow, operation: ScimPatchOperation }): Promise<void> {
    const op = operation.op.toLowerCase()
    const projectId = group.id
    const path = operation.path?.trim()
    const removeOne = path?.match(REMOVE_MEMBER_PATH)
    if (removeOne && op === 'remove') {
        await removeMembers({ log, platformId, projectId, userIds: [removeOne[1]] })
        return
    }
    if (isNil(path)) {
        const parsed = GroupObjectValue.safeParse(operation.value)
        if (!parsed.success || op === 'remove') {
            return
        }
        await updateAttributes({ log, platformId, group, displayName: parsed.data.displayName, externalId: parsed.data.externalId })
        if (!isNil(parsed.data.members)) {
            await (op === 'replace' ? setMembers : addMembers)({ log, platformId, projectId, members: parsed.data.members })
        }
        return
    }
    const attribute = path.toLowerCase()
    if (attribute === 'members') {
        const members = MembersValue.safeParse(operation.value)
        if (op === 'remove') {
            await removeMembers({
                log,
                platformId,
                projectId,
                userIds: members.success ? members.data.map((member) => member.value) : await currentUserIds({ platformId, projectId }),
            })
            return
        }
        if (!members.success) {
            throw scimErrors.invalidValue({ detail: 'members must be an array of { value }' })
        }
        await (op === 'replace' ? setMembers : addMembers)({ log, platformId, projectId, members: members.data })
        return
    }
    if (attribute === 'displayname' && typeof operation.value === 'string' && op !== 'remove') {
        await updateAttributes({ log, platformId, group, displayName: operation.value })
        return
    }
    if (attribute === 'externalid' && typeof operation.value === 'string' && op !== 'remove') {
        await updateAttributes({ log, platformId, group, externalId: operation.value })
        return
    }
    throw scimErrors.invalidPath({ detail: `Unsupported path: ${path}` })
}

async function updateAttributes({ log, platformId, group, displayName, externalId }: { log: FastifyBaseLogger, platformId: PlatformId, group: GroupRow, displayName?: string, externalId?: string }): Promise<void> {
    if (!isNil(externalId) && externalId !== group.externalId) {
        await assertExternalIdIsFree({ platformId, externalId })
    }
    if (isNil(displayName) && isNil(externalId)) {
        return
    }
    await projectService(log).update(group.id, { type: ProjectType.TEAM, displayName, externalId })
}

async function findOrThrow({ platformId, id }: { platformId: PlatformId, id: string }): Promise<GroupRow> {
    const group = await projectRepo().findOneBy({ id, platformId, type: ProjectType.TEAM })
    if (isNil(group)) {
        throw scimErrors.notFound({ resource: 'Group', id })
    }
    return group
}

async function assertExternalIdIsFree({ platformId, externalId }: { platformId: PlatformId, externalId: string }): Promise<void> {
    const existing = await projectRepo().findOneBy({ platformId, externalId })
    if (!isNil(existing)) {
        throw scimErrors.conflict({ detail: `A group with externalId ${externalId} already exists` })
    }
}

async function currentUserIds({ platformId, projectId }: { platformId: PlatformId, projectId: string }): Promise<string[]> {
    const rows = await projectMemberRepo().find({ where: { platformId, projectId } })
    return rows.map((row) => row.userId)
}

async function addMembers({ log, platformId, projectId, members }: { log: FastifyBaseLogger, platformId: PlatformId, projectId: string, members: ScimGroupMember[] }): Promise<void> {
    if (members.length === 0) {
        return
    }
    const [validUsers, existing] = await Promise.all([
        userRepo().find({ where: { platformId, id: In(members.map((member) => member.value)) }, select: { id: true } }),
        currentUserIds({ platformId, projectId }),
    ])
    const toAdd = validUsers.map((user) => user.id).filter((userId) => !existing.includes(userId))
    const projectRoleName = system.getOrThrow(AppSystemProp.SCIM_DEFAULT_PROJECT_ROLE)
    for (const userId of toAdd) {
        await projectMemberService(log).upsert({ projectId, userId, projectRoleName })
    }
}

async function removeMembers({ log, platformId, projectId, userIds }: { log: FastifyBaseLogger, platformId: PlatformId, projectId: string, userIds: string[] }): Promise<void> {
    if (userIds.length === 0) {
        return
    }
    const rows = await projectMemberRepo().find({ where: { platformId, projectId, userId: In(userIds) } })
    for (const row of rows) {
        await projectMemberService(log).delete({ id: row.id, projectId })
    }
}

async function setMembers({ log, platformId, projectId, members }: { log: FastifyBaseLogger, platformId: PlatformId, projectId: string, members: ScimGroupMember[] }): Promise<void> {
    const wanted = members.map((member) => member.value)
    const existing = await currentUserIds({ platformId, projectId })
    await removeMembers({ log, platformId, projectId, userIds: existing.filter((userId) => !wanted.includes(userId)) })
    await addMembers({ log, platformId, projectId, members })
}

async function toResources({ platformId, groups }: { platformId: PlatformId, groups: GroupRow[] }): Promise<ScimGroupResource[]> {
    const memberRows: ProjectMemberSchema[] = groups.length === 0 ? [] : await projectMemberRepo().find({
        where: { platformId, projectId: In(groups.map((group) => group.id)) },
        relations: { user: { identity: true } },
    })
    const baseUrl = await domainHelper.getPublicApiUrl({ path: '/v1/scim/v2' })
    return groups.map((group) => ({
        schemas: [SCIM_GROUP_SCHEMA],
        id: group.id,
        ...(isNil(group.externalId) ? {} : { externalId: group.externalId }),
        displayName: group.displayName,
        members: memberRows
            .filter((row) => row.projectId === group.id)
            .map((row) => ({ value: row.userId, display: row.user?.identity?.email })),
        meta: {
            resourceType: 'Group',
            created: group.created,
            lastModified: group.updated,
            location: `${baseUrl}/Groups/${group.id}`,
        },
    }))
}

type ScimGroupService = {
    list: (params: { platformId: PlatformId, query: ScimListQueryParams }) => Promise<ScimListResponse>
    get: (params: { platformId: PlatformId, id: string }) => Promise<ScimGroupResource>
    create: (params: { platformId: PlatformId, request: CreateScimGroupRequest }) => Promise<ScimGroupResource>
    replace: (params: { platformId: PlatformId, id: string, request: ReplaceScimGroupRequest }) => Promise<ScimGroupResource>
    patch: (params: { platformId: PlatformId, id: string, operations: ScimPatchOperation[] }) => Promise<ScimGroupResource>
    delete: (params: { platformId: PlatformId, id: string }) => Promise<void>
}
