import { ActivepiecesError, apId, connectionTemplate, ErrorCode, isNil, Permission, SeekPage, tryCatch } from '@activepieces/core-utils'
import { Agent, AgentConfig, AgentListSort, AgentMoveLoss, AgentMoveLossKind, AgentMovePreview, AgentSummary, AgentToolType, agentUtils, AgentVisibility, AgentWithUsage, ApplicationEventName, CreateAgentRequest, KnowledgeBaseSourceType, ListAgentsRequest, MoveAgentRequest, Project, ProjectType, UpdateAgentRequest } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { Brackets, EntityManager, In } from 'typeorm'
import { appConnectionService } from '../../app-connection/app-connection-service/app-connection-service'
import { repoFactory } from '../../core/db/repo-factory'
import { transaction } from '../../core/db/transaction'
import { flowService } from '../../flows/flow/flow.service'
import { publishedFlowsUsingAgent } from '../../flows/flow-version/flow-version.service'
import { FolderEntity } from '../../flows/folder/folder.entity'
import { applicationEvents } from '../../helper/application-events'
import { buildPaginator } from '../../helper/pagination/build-paginator'
import { paginationHelper } from '../../helper/pagination/pagination-utils'
import { Order } from '../../helper/pagination/paginator'
import { knowledgeBaseService } from '../../knowledge-base/knowledge-base.service'
import { projectService } from '../../project/project-service'
import { tableService } from '../../tables/table/table.service'
import { userService } from '../../user/user-service'
import { jsonColumn } from '../chat/chat.entities'
import { chatService } from '../chat/chat.service'
import { projectMemberRepo } from '../project-members/project-members.service'
import { AgentAccess, agentAccess } from './agent-access'
import { agentEntity } from './agents.entities'

const DEFAULT_LIST_LIMIT = 20
const USAGE_NAME_LIMIT = 20

const agentRepo = repoFactory(agentEntity)
const folderRepo = repoFactory(FolderEntity)

const agentService = (log: FastifyBaseLogger) => ({
    async getVisibleOrThrow({ id, userId, platformId, permission }: GetVisibleParams): Promise<VisibleAgent> {
        const agent = await agentRepo().findOneBy({ id })
        if (isNil(agent)) {
            throw agentAccess.agentNotFound({ id })
        }
        return assertVisible({ agent, userId, platformId, permission, log })
    },

    async getPublishedByExternalId({ projectId, externalId }: { projectId: string, externalId: string }): Promise<Agent | null> {
        return agentRepo().findOneBy({ projectId, externalId })
    },

    async list({ userId, platformId, request }: { userId: string, platformId: string, request: ListAgentsRequest }): Promise<SeekPage<AgentSummary>> {
        const user = await userService(log).getOneOrFail({ id: userId })
        const projects = await projectService(log).getAllForUser({ platformId, userId, isPrivileged: userService(log).isUserPrivileged(user) })
        const scoped = isNil(request.projectId) ? projects : projects.filter((project) => project.id === request.projectId)
        const accessEntries = await Promise.all(scoped.map(async (project) => [project.id, await agentAccess.resolveForUser({ user, projectId: project.id, log })] as const))
        const readable = accessEntries.filter(([, access]) => access.permissions.includes(Permission.READ_AGENT))
        if (readable.length === 0) {
            return paginationHelper.createPage([], null)
        }
        const adminProjectIds = readable.filter(([, access]) => access.isProjectAdmin).map(([projectId]) => projectId)
        const sort = request.sort ?? AgentListSort.UPDATED
        const decodedCursor = paginationHelper.decodeCursor(request.cursor ?? null)
        const paginator = buildPaginator({
            entity: agentEntity,
            alias: 'agent',
            query: {
                limit: request.limit ?? DEFAULT_LIST_LIMIT,
                orderBy: [orderFor({ sort })],
                afterCursor: decodedCursor.nextCursor,
                beforeCursor: decodedCursor.previousCursor,
            },
        })
        const queryBuilder = agentRepo().createQueryBuilder('agent')
            .where({ projectId: In(readable.map(([projectId]) => projectId)) })
            .andWhere(new Brackets((qb) => {
                qb.where('agent.visibility = :projectVisibility', { projectVisibility: AgentVisibility.PROJECT })
                    .orWhere('agent."ownerId" = :userId', { userId })
                    .orWhere(':userId = ANY(agent."sharedWithUserIds")', { userId })
                if (adminProjectIds.length > 0) {
                    qb.orWhere('agent."projectId" IN (:...adminProjectIds)', { adminProjectIds })
                }
            }))
        if (!isNil(request.search) && request.search.length > 0) {
            queryBuilder.andWhere(new Brackets((qb) => {
                qb.where('agent."displayName" ILIKE :search', { search: `%${escapeLike(request.search ?? '')}%` })
                    .orWhere('agent.description ILIKE :search', { search: `%${escapeLike(request.search ?? '')}%` })
            }))
        }
        const { data, cursor } = await paginator.paginate(queryBuilder)
        const pinFilter = request.connectionExternalIds ?? []
        const filtered = pinFilter.length === 0
            ? data
            : data.filter((agent) => pinnedConnectionExternalIds({ config: agent.published ?? agent.draft }).some((externalId) => pinFilter.includes(externalId)))
        const projectsById = new Map(scoped.map((project) => [project.id, project]))
        return paginationHelper.createPage(filtered.map((agent) => toSummary({ agent, project: projectsById.get(agent.projectId) })), cursor)
    },

    async getOne({ id, userId, platformId, includeUsage }: { id: string, userId: string, platformId: string, includeUsage: boolean }): Promise<AgentWithUsage> {
        const { agent, access } = await this.getVisibleOrThrow({ id, userId, platformId, permission: Permission.READ_AGENT })
        if (!includeUsage) {
            return agent
        }
        const usage = await publishedFlowsUsingAgent({ projectId: agent.projectId, agentExternalId: agent.externalId, nameLimit: USAGE_NAME_LIMIT })
        return { ...agent, publishedFlowsUsingAgent: access.permissions.includes(Permission.READ_FLOW) ? usage : { total: usage.total, names: [], flows: [] } }
    },

    async create({ userId, platformId, request }: { userId: string, platformId: string, request: CreateAgentRequest }): Promise<Agent> {
        const project = await getProjectInPlatformOrThrow({ projectId: request.projectId, platformId, log })
        await assertFolderInProject({ folderId: request.folderId, projectId: project.id })
        const sharedWithUserIds = request.sharedWithUserIds ?? []
        await assertSharesAreMembers({ userIds: sharedWithUserIds, project })
        const agent = await agentRepo().save({
            id: apId(),
            projectId: project.id,
            ownerId: userId,
            externalId: apId(),
            folderId: request.folderId ?? null,
            displayName: request.displayName,
            description: request.description ?? null,
            icon: request.icon,
            color: request.color,
            visibility: request.visibility ?? AgentVisibility.PROJECT,
            sharedWithUserIds,
            draft: request.draft,
            published: null,
        })
        emitEvent({ action: ApplicationEventName.AGENT_CREATED, agent, userId, platformId, log })
        return agent
    },

    async update({ id, userId, platformId, request }: { id: string, userId: string, platformId: string, request: UpdateAgentRequest }): Promise<Agent> {
        const { agent, access, project } = await this.getVisibleOrThrow({ id, userId, platformId, permission: Permission.WRITE_AGENT })
        const changesSharing = !isNil(request.visibility) || !isNil(request.sharedWithUserIds)
        if (changesSharing && !agentAccess.isOwnerOrAdmin({ agent, access })) {
            throw agentAccess.permissionDenied({ access, projectId: agent.projectId })
        }
        if (request.folderId !== undefined) {
            await assertFolderInProject({ folderId: request.folderId, projectId: agent.projectId })
        }
        if (!isNil(request.sharedWithUserIds)) {
            await assertSharesAreMembers({ userIds: request.sharedWithUserIds, project })
        }
        const draft = request.draft ?? agent.draft
        const publishing = request.goLive !== false
        if (publishing) {
            await assertPublishable({ agent, draft, access, project })
        }
        const published = publishing ? draft : agent.published
        await agentRepo().update({ id, projectId: agent.projectId }, {
            ...(request.displayName === undefined ? {} : { displayName: request.displayName }),
            ...(request.description === undefined ? {} : { description: request.description }),
            ...(request.icon === undefined ? {} : { icon: request.icon }),
            ...(request.color === undefined ? {} : { color: request.color }),
            ...(request.visibility === undefined ? {} : { visibility: request.visibility }),
            ...(request.sharedWithUserIds === undefined ? {} : { sharedWithUserIds: request.sharedWithUserIds }),
            ...(request.folderId === undefined ? {} : { folderId: request.folderId }),
            draft: jsonColumn(draft),
            published: jsonColumn(published),
        })
        const updated = await agentRepo().findOneByOrFail({ id, projectId: agent.projectId })
        emitEvent({ action: ApplicationEventName.AGENT_UPDATED, agent: updated, userId, platformId, log })
        if (publishing) {
            emitEvent({ action: ApplicationEventName.AGENT_PUBLISHED, agent: updated, userId, platformId, log })
        }
        return updated
    },

    async publish({ id, userId, platformId }: { id: string, userId: string, platformId: string }): Promise<Agent> {
        const { agent, access, project } = await this.getVisibleOrThrow({ id, userId, platformId, permission: Permission.WRITE_AGENT })
        await assertPublishable({ agent, draft: agent.draft, access, project })
        await agentRepo().update({ id, projectId: agent.projectId }, { published: jsonColumn(agent.draft) })
        const updated = await agentRepo().findOneByOrFail({ id, projectId: agent.projectId })
        emitEvent({ action: ApplicationEventName.AGENT_UPDATED, agent: updated, userId, platformId, log })
        emitEvent({ action: ApplicationEventName.AGENT_PUBLISHED, agent: updated, userId, platformId, log })
        return updated
    },

    async unpublish({ id, userId, platformId }: { id: string, userId: string, platformId: string }): Promise<Agent> {
        const { agent, access } = await this.getVisibleOrThrow({ id, userId, platformId, permission: Permission.WRITE_AGENT })
        await assertNotUsedByPublishedFlow({ agent, permissions: access.permissions })
        await agentRepo().update({ id, projectId: agent.projectId }, { published: null })
        const updated = await agentRepo().findOneByOrFail({ id, projectId: agent.projectId })
        emitEvent({ action: ApplicationEventName.AGENT_UNPUBLISHED, agent: updated, userId, platformId, log })
        return updated
    },

    async delete({ id, userId, platformId }: { id: string, userId: string, platformId: string }): Promise<void> {
        const { agent, access } = await this.getVisibleOrThrow({ id, userId, platformId, permission: Permission.WRITE_AGENT })
        if (!agentAccess.isOwnerOrAdmin({ agent, access })) {
            throw agentAccess.permissionDenied({ access, projectId: agent.projectId })
        }
        await assertNotUsedByPublishedFlow({ agent, permissions: access.permissions })
        await agentRepo().delete({ id, projectId: agent.projectId })
        emitEvent({ action: ApplicationEventName.AGENT_DELETED, agent, userId, platformId, log })
    },

    async movePreview({ id, userId, platformId, targetProjectId }: { id: string, userId: string, platformId: string, targetProjectId: string }): Promise<AgentMovePreview> {
        const { agent, access } = await this.getVisibleOrThrow({ id, userId, platformId, permission: Permission.WRITE_AGENT })
        if (!agentAccess.isOwnerOrAdmin({ agent, access })) {
            throw agentAccess.permissionDenied({ access, projectId: agent.projectId })
        }
        const target = await getProjectInPlatformOrThrow({ projectId: targetProjectId, platformId, log })
        const targetAccess = await agentAccess.resolve({ userId, projectId: target.id, log })
        const [blockedByPublishedFlows, membersLosingAccess, toolsThatStopWorking] = await Promise.all([
            publishedFlowsUsingAgent({ projectId: agent.projectId, agentExternalId: agent.externalId, nameLimit: USAGE_NAME_LIMIT }),
            countSharesLosingAccess({ agent, target }),
            findToolsThatStopWorking({ config: agent.published ?? agent.draft, target, platformId, log }),
        ])
        return {
            blockedByPublishedFlows,
            mayCreateAgentsThere: targetAccess.permissions.includes(Permission.WRITE_AGENT),
            membersLosingAccess,
            toolsThatStopWorking,
        }
    },

    async move({ id, userId, platformId, request }: { id: string, userId: string, platformId: string, request: MoveAgentRequest }): Promise<Agent> {
        const { agent, access } = await this.getVisibleOrThrow({ id, userId, platformId, permission: Permission.WRITE_AGENT })
        if (!agentAccess.isOwnerOrAdmin({ agent, access })) {
            throw agentAccess.permissionDenied({ access, projectId: agent.projectId })
        }
        const target = await getProjectInPlatformOrThrow({ projectId: request.projectId, platformId, log })
        const targetAccess = await agentAccess.resolve({ userId, projectId: target.id, log })
        if (!targetAccess.permissions.includes(Permission.WRITE_AGENT)) {
            throw new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message: 'You cannot create agents in the target project' } })
        }
        await assertNotUsedByPublishedFlow({ agent, permissions: access.permissions })
        if (target.id === agent.projectId) {
            return agent
        }
        const memberIds = await memberIdsOf({ userIds: agent.sharedWithUserIds, project: target })
        const clash = await agentRepo().existsBy({ projectId: target.id, externalId: agent.externalId })
        await transaction(async (entityManager: EntityManager) => {
            await agentRepo(entityManager).update({ id: agent.id }, {
                projectId: target.id,
                folderId: null,
                sharedWithUserIds: memberIds,
                ...(clash ? { externalId: apId() } : {}),
            })
            await chatService.conversationRepo(entityManager).update({ agentId: agent.id, platformId }, { projectId: target.id })
        })
        const moved = await agentRepo().findOneByOrFail({ id: agent.id })
        emitEvent({ action: ApplicationEventName.AGENT_UPDATED, agent: moved, userId, platformId, log })
        return moved
    },
})

async function assertVisible({ agent, userId, platformId, permission, log }: { agent: Agent, userId: string, platformId: string, permission: Permission, log: FastifyBaseLogger }): Promise<VisibleAgent> {
    const project = await projectService(log).getOne(agent.projectId)
    if (isNil(project) || project.platformId !== platformId) {
        throw agentAccess.agentNotFound({ id: agent.id })
    }
    const access = await agentAccess.resolve({ userId, projectId: agent.projectId, log })
    if (!agentAccess.canSee({ agent, access }) || !access.permissions.includes(permission)) {
        throw agentAccess.agentNotFound({ id: agent.id })
    }
    return { agent, access, project }
}

async function assertPublishable({ agent, draft, access, project }: { agent: Agent, draft: AgentConfig, access: AgentAccess, project: Project }): Promise<void> {
    if (!agentUtils.isPublishable(draft)) {
        throw new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message: 'Add instructions before publishing' } })
    }
    if (!isNil(draft.providerConfigId) && isNil(draft.provider)) {
        throw new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message: 'This agent pins an AI key without naming its provider, so no run could resolve it' } })
    }
    if (project.sensitive && !access.permissions.includes(Permission.PUBLISH_SENSITIVE_FLOW_ACCESS)) {
        const usage = await publishedFlowsUsingAgent({ projectId: agent.projectId, agentExternalId: agent.externalId, nameLimit: 1 })
        if (usage.total > 0) {
            throw new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message: 'A published flow runs this agent in a sensitive project, so publishing it needs approval from someone who can publish sensitive flows' } })
        }
    }
}

async function assertNotUsedByPublishedFlow({ agent, permissions }: { agent: Agent, permissions: string[] }): Promise<void> {
    const usage = await publishedFlowsUsingAgent({ projectId: agent.projectId, agentExternalId: agent.externalId, nameLimit: USAGE_NAME_LIMIT })
    if (usage.total === 0) {
        return
    }
    const message = permissions.includes(Permission.READ_FLOW)
        ? `A published flow still uses this agent: ${usage.names.join(', ')}${usage.total > usage.names.length ? ` and ${usage.total - usage.names.length} more` : ''}`
        : `A published flow still uses this agent (${usage.total} ${usage.total === 1 ? 'flow' : 'flows'})`
    throw new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message } })
}

async function getProjectInPlatformOrThrow({ projectId, platformId, log }: { projectId: string, platformId: string, log: FastifyBaseLogger }): Promise<Project> {
    const project = await projectService(log).getOne(projectId)
    if (isNil(project) || project.platformId !== platformId) {
        throw new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'project', entityId: projectId } })
    }
    return project
}

async function assertFolderInProject({ folderId, projectId }: { folderId: string | null | undefined, projectId: string }): Promise<void> {
    if (isNil(folderId)) {
        return
    }
    const exists = await folderRepo().existsBy({ id: folderId, projectId })
    if (!exists) {
        throw new ActivepiecesError({ code: ErrorCode.ENTITY_NOT_FOUND, params: { entityType: 'folder', entityId: folderId } })
    }
}

async function memberIdsOf({ userIds, project }: { userIds: string[], project: Project }): Promise<string[]> {
    if (userIds.length === 0) {
        return []
    }
    const members = await projectMemberRepo().find({ where: { projectId: project.id, userId: In(userIds) }, select: { userId: true } })
    const memberIds = new Set([...members.map((member) => member.userId), project.ownerId])
    return userIds.filter((userId) => memberIds.has(userId))
}

async function assertSharesAreMembers({ userIds, project }: { userIds: string[], project: Project }): Promise<void> {
    const distinctIds = [...new Set(userIds)]
    const memberIds = await memberIdsOf({ userIds: distinctIds, project })
    if (memberIds.length !== distinctIds.length) {
        throw new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message: 'Every shared user must be a member of the project' } })
    }
}

async function countSharesLosingAccess({ agent, target }: { agent: Agent, target: Project }): Promise<number> {
    const memberIds = await memberIdsOf({ userIds: agent.sharedWithUserIds, project: target })
    return agent.sharedWithUserIds.length - memberIds.length
}

async function findToolsThatStopWorking({ config, target, platformId, log }: { config: AgentConfig, target: Project, platformId: string, log: FastifyBaseLogger }): Promise<AgentMoveLoss[]> {
    const losses = await Promise.all(config.tools.map(async (tool): Promise<AgentMoveLoss | null> => {
        switch (tool.type) {
            case AgentToolType.PIECE: {
                const externalId = connectionTemplate.unwrapExternalId(tool.pieceMetadata.predefinedInput?.auth)
                if (isNil(externalId)) {
                    return null
                }
                const connection = await appConnectionService(log).getOne({ projectId: target.id, platformId, externalId })
                return isNil(connection) ? { kind: AgentMoveLossKind.CONNECTION, label: externalId } : null
            }
            case AgentToolType.FLOW: {
                const page = await flowService(log).list({ projectIds: [target.id], cursorRequest: null, limit: 1, externalIds: [tool.externalFlowId] })
                return page.data.length === 0 ? { kind: AgentMoveLossKind.FLOW, label: tool.flowDisplayName ?? tool.externalFlowId } : null
            }
            case AgentToolType.KNOWLEDGE_BASE: {
                const { error } = await tryCatch(async () => {
                    if (tool.sourceType === KnowledgeBaseSourceType.FILE) {
                        await knowledgeBaseService(log).getFileOrThrow({ projectId: target.id, id: tool.sourceId })
                        return
                    }
                    await tableService.getOneOrThrow({ projectId: target.id, id: tool.sourceId })
                })
                return isNil(error) ? null : { kind: AgentMoveLossKind.KNOWLEDGE, label: tool.sourceName }
            }
            case AgentToolType.MCP:
                return null
        }
    }))
    return losses.filter((loss): loss is AgentMoveLoss => !isNil(loss))
}

function pinnedConnectionExternalIds({ config }: { config: AgentConfig }): string[] {
    return config.tools.flatMap((tool) => {
        if (tool.type !== AgentToolType.PIECE) {
            return []
        }
        const externalId = connectionTemplate.unwrapExternalId(tool.pieceMetadata.predefinedInput?.auth)
        return isNil(externalId) ? [] : [externalId]
    })
}

function toSummary({ agent, project }: { agent: Agent, project: Project | undefined }): AgentSummary {
    const { draft, published, ...row } = agent
    const config = published ?? draft
    return {
        ...row,
        isPublished: !isNil(published),
        toolCount: config.tools.length,
        toolPieceNames: [...new Set(config.tools.flatMap((tool) => tool.type === AgentToolType.PIECE ? [tool.pieceMetadata.pieceName] : []))],
        toolTypes: [...new Set(config.tools.map((tool) => tool.type))],
        projectDisplayName: project?.displayName ?? '',
        projectIsPrivate: project?.type === ProjectType.PERSONAL,
    }
}

function orderFor({ sort }: { sort: AgentListSort }): { field: string, order: Order } {
    switch (sort) {
        case AgentListSort.CREATED:
            return { field: 'created', order: Order.DESC }
        case AgentListSort.NAME:
            return { field: 'displayName', order: Order.ASC }
        case AgentListSort.UPDATED:
            return { field: 'updated', order: Order.DESC }
    }
}

function escapeLike(value: string): string {
    return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}

function emitEvent({ action, agent, userId, platformId, log }: { action: AgentEventAction, agent: Agent, userId: string, platformId: string, log: FastifyBaseLogger }): void {
    applicationEvents(log).sendUserEvent(
        { platformId, projectId: agent.projectId, userId },
        { action, data: { agent: { id: agent.id, displayName: agent.displayName } } },
    )
}

export { agentService }

type AgentEventAction = ApplicationEventName.AGENT_CREATED | ApplicationEventName.AGENT_UPDATED | ApplicationEventName.AGENT_DELETED | ApplicationEventName.AGENT_PUBLISHED | ApplicationEventName.AGENT_UNPUBLISHED

type GetVisibleParams = {
    id: string
    userId: string
    platformId: string
    permission: Permission
}

type VisibleAgent = {
    agent: Agent
    access: AgentAccess
    project: Project
}
