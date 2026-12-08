import { ActivepiecesError, apId, ErrorCode, isNil, Permission, SeekPage } from '@activepieces/core-utils'
import { memoryLock } from '@activepieces/server-utils'
import {
    ApplicationEventName,
    CreateProjectReleaseRequestBody,
    DiffReleaseRequest,
    DiffState,
    FileCompression,
    FileType,
    FlowOperationStatus,
    FlowProjectOperation,
    FlowProjectOperationType,
    FlowSyncError,
    ListProjectReleasesRequest,
    Principal,
    PrincipalType,
    ProjectRelease,
    ProjectReleaseType,
    ProjectState,
    ProjectSyncPlan,
} from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { repoFactory } from '../../../core/db/repo-factory'
import { fileService } from '../../../file/file.service'
import { applicationEvents } from '../../../helper/application-events'
import { buildPaginator } from '../../../helper/pagination/build-paginator'
import { paginationHelper } from '../../../helper/pagination/pagination-utils'
import { projectService } from '../../../project/project-service'
import { userService } from '../../../user/user-service'
import { rbacService } from '../../project-roles-rbac/rbac.service'
import { gitRepoService } from '../git-sync/git-sync.service'
import { projectReleaseEntity } from '../project-releases.entities'
import { projectDiffService } from '../project-state/project-diff.service'
import { projectStateService } from '../project-state/project-state.service'

const projectReleaseRepo = repoFactory(projectReleaseEntity)

const projectReleaseService = (log: FastifyBaseLogger) => ({
    async list({ projectId, request }: { projectId: string, request: ListProjectReleasesRequest }): Promise<SeekPage<ProjectRelease>> {
        const decodedCursor = paginationHelper.decodeCursor(request.cursor ?? null)
        const paginator = buildPaginator({
            entity: projectReleaseEntity,
            query: {
                limit: request.limit ?? DEFAULT_PAGE_SIZE,
                order: 'DESC',
                afterCursor: decodedCursor.nextCursor,
                beforeCursor: decodedCursor.previousCursor,
            },
        })
        const { data, cursor } = await paginator.paginate(projectReleaseRepo().createQueryBuilder('project_release').where({ projectId }))
        const releases = await Promise.all(data.map((release) => withImportedByUser({ release, log })))
        return paginationHelper.createPage(releases, cursor)
    },

    async getOneOrThrow({ id, projectId }: { id: string, projectId: string }): Promise<ProjectRelease> {
        const release = await projectReleaseRepo().findOneBy({ id, projectId })
        if (isNil(release)) {
            throw entityNotFound({ id })
        }
        return withImportedByUser({ release, log })
    },

    async delete({ id, projectId }: { id: string, projectId: string }): Promise<void> {
        const release = await this.getOneOrThrow({ id, projectId })
        await projectReleaseRepo().delete({ id, projectId })
        await fileService(log).delete({ projectId, fileId: release.fileId })
    },

    async diff({ request, platformId, principal }: { request: DiffReleaseRequest, platformId: string, principal: Principal }): Promise<ProjectSyncPlan> {
        const { diffs } = await computeDiff({ request, platformId, principal, log })
        return toSyncPlan({ diffs })
    },

    async create({ request, platformId, userId, principalType, principal }: CreateParams): Promise<ProjectRelease> {
        const { projectId } = request
        return memoryLock.runExclusive({
            key: `project-release:${projectId}`,
            fn: async () => {
                const { diffs } = await computeDiff({ request, platformId, principal, log })
                const selected = filterBySelection({ diffs, selectedFlowsIds: request.selectedFlowsIds ?? null })
                await projectStateService(log).apply({ projectId, platformId, diffs: selected, log })
                const snapshot = await projectStateService(log).getProjectState({ projectId })
                const data = Buffer.from(JSON.stringify(snapshot))
                const file = await fileService(log).save({
                    projectId,
                    platformId,
                    type: FileType.PROJECT_RELEASE,
                    fileName: 'project-release.json',
                    data,
                    size: data.length,
                    compression: FileCompression.NONE,
                })
                const importedBy = principalType === PrincipalType.USER ? userId : null
                const saved = await projectReleaseRepo().save({
                    id: apId(),
                    projectId,
                    name: request.name,
                    description: request.description,
                    type: request.type,
                    fileId: file.id,
                    importedBy,
                })
                const release = await withImportedByUser({ release: saved, log })
                applicationEvents(log).sendUserEvent({ platformId, projectId, userId: importedBy ?? undefined }, {
                    action: ApplicationEventName.PROJECT_RELEASE_CREATED,
                    data: {
                        release: {
                            name: release.name,
                            description: release.description,
                            type: release.type,
                            projectId,
                            importedByUser: release.importedByUser,
                        },
                    },
                })
                return release
            },
        })
    },
})

async function computeDiff({ request, platformId, principal, log }: { request: DiffReleaseRequest | CreateProjectReleaseRequestBody, platformId: string, principal: Principal, log: FastifyBaseLogger }): Promise<{ currentState: ProjectState, diffs: DiffState }> {
    const currentState = await projectStateService(log).getProjectState({ projectId: request.projectId })
    const newState = await resolveNewState({ request, platformId, principal, log })
    const diffs = await projectDiffService.diff({ currentState, newState })
    return { currentState, diffs }
}

async function resolveNewState({ request, platformId, principal, log }: { request: DiffReleaseRequest | CreateProjectReleaseRequestBody, platformId: string, principal: Principal, log: FastifyBaseLogger }): Promise<ProjectState> {
    switch (request.type) {
        case ProjectReleaseType.GIT: {
            const gitRepo = await gitRepoService(log).getOneByProject({ projectId: request.projectId })
            if (isNil(gitRepo)) {
                throw entityNotFound({ id: request.projectId, entityType: 'git_repo' })
            }
            return gitRepoService(log).pull({ gitRepo })
        }
        case ProjectReleaseType.PROJECT: {
            const target = await projectService(log).getOne(request.targetProjectId)
            if (isNil(target) || target.platformId !== platformId) {
                throw new ActivepiecesError({
                    code: ErrorCode.AUTHORIZATION,
                    params: { message: 'Source project does not belong to this platform' },
                })
            }
            if (principal.type === PrincipalType.USER) {
                await rbacService(log).assertPrincipalAccessToProject({ principal, permission: Permission.READ_PROJECT_RELEASE, projectId: target.id })
            }
            return projectStateService(log).getProjectState({ projectId: target.id })
        }
        case ProjectReleaseType.ROLLBACK: {
            const release = await projectReleaseRepo().findOneBy({ id: request.projectReleaseId, projectId: request.projectId })
            if (isNil(release)) {
                throw entityNotFound({ id: request.projectReleaseId })
            }
            return readSnapshot({ release, log })
        }
    }
}

async function readSnapshot({ release, log }: { release: { projectId: string, fileId: string }, log: FastifyBaseLogger }): Promise<ProjectState> {
    const file = await fileService(log).getDataOrThrow({ projectId: release.projectId, fileId: release.fileId, type: FileType.PROJECT_RELEASE })
    const raw: { flows?: unknown[] } = JSON.parse(file.data.toString('utf8'))
    const parsed = ProjectState.parse({
        ...raw,
        flows: (raw.flows ?? []).map((flow) => typeof flow === 'object' && flow !== null ? { operationStatus: FlowOperationStatus.NONE, ...flow } : flow),
    })
    return {
        ...parsed,
        flows: await Promise.all(parsed.flows.map((flow) => projectStateService(log).getFlowState(flow))),
    }
}

function filterBySelection({ diffs, selectedFlowsIds }: { diffs: DiffState, selectedFlowsIds: string[] | null }): DiffState {
    if (selectedFlowsIds === null) {
        return diffs
    }
    const selected = new Set(selectedFlowsIds)
    return {
        ...diffs,
        flows: diffs.flows.filter((operation) => {
            return selected.has(operation.flowState.id)
        }),
    }
}

function toSyncPlan({ diffs }: { diffs: DiffState }): ProjectSyncPlan {
    const flows = diffs.flows.map((operation): FlowProjectOperation => {
        switch (operation.type) {
            case FlowProjectOperationType.CREATE_FLOW:
                return { type: operation.type, flow: { id: operation.flowState.id, displayName: operation.flowState.version.displayName } }
            case FlowProjectOperationType.UPDATE_FLOW:
                return {
                    type: operation.type,
                    flow: { id: operation.flowState.id, displayName: operation.flowState.version.displayName },
                    targetFlow: { id: operation.newFlowState.id, displayName: operation.newFlowState.version.displayName },
                }
            case FlowProjectOperationType.DELETE_FLOW:
                return { type: operation.type, flow: { id: operation.flowState.id, displayName: operation.flowState.version.displayName } }
        }
    })
    const errors: FlowSyncError[] = []
    return { flows, connections: diffs.connections, tables: diffs.tables, errors }
}

async function withImportedByUser({ release, log }: { release: Omit<ProjectRelease, 'importedByUser'>, log: FastifyBaseLogger }): Promise<ProjectRelease> {
    const base: ProjectRelease = {
        id: release.id,
        created: release.created,
        updated: release.updated,
        projectId: release.projectId,
        name: release.name,
        description: release.description,
        importedBy: release.importedBy,
        fileId: release.fileId,
        type: release.type,
    }
    if (isNil(release.importedBy)) {
        return base
    }
    const importedByUser = await userService(log).getMetaInformation({ id: release.importedBy }).catch(() => undefined)
    return { ...base, importedByUser }
}

function entityNotFound({ id, entityType = 'project_release' }: { id: string, entityType?: string }): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.ENTITY_NOT_FOUND,
        params: { entityType, entityId: id },
    })
}

const DEFAULT_PAGE_SIZE = 10

export { projectReleaseService }

type CreateParams = {
    request: CreateProjectReleaseRequestBody
    platformId: string
    userId: string
    principalType: PrincipalType
    principal: Principal
}
