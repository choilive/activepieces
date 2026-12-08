import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { ActivepiecesError, apId, ErrorCode, isNil, tryCatch } from '@activepieces/core-utils'
import { memoryLock } from '@activepieces/server-utils'
import {
    ConfigureRepoRequest,
    ConnectionState,
    FlowState,
    FolderState,
    GitBranchType,
    GitPushOperationType,
    GitRepo,
    GitRepoWithoutSensitiveData,
    ProjectState,
    PushGitRepoRequest,
    TableState,
} from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { repoFactory } from '../../../core/db/repo-factory'
import { flowRepo } from '../../../flows/flow/flow.repo'
import { flowService } from '../../../flows/flow/flow.service'
import { platformService } from '../../../platform/platform.service'
import { OnDeletedParams as OnDeletedHookParams } from '../../../project-release/project-release-hooks'
import { fieldService } from '../../../tables/field/field.service'
import { tableRepo } from '../../../tables/table/table.service'
import { userService } from '../../../user/user-service'
import { gitRepoEntity } from '../project-releases.entities'
import { projectStateService } from '../project-state/project-state.service'
import { tableStateUtils } from '../project-state/table-state'
import { GitCheckout, gitCli } from './git-cli'

const gitRepoRepo = repoFactory(gitRepoEntity)
const SAFE_FILE_NAME = /^(?!\.{1,2}$)[A-Za-z0-9._-]{1,255}$/
const SERVICE_AUTHOR = { name: 'Activepieces', email: 'noreply@activepieces.com' }
const STATE_FOLDERS = ['flows', 'tables', 'connections', 'folders'] as const

const gitRepoService = (log: FastifyBaseLogger) => ({
    async upsert({ request }: { request: ConfigureRepoRequest }): Promise<GitRepoWithoutSensitiveData> {
        const existing = await gitRepoRepo().findOneBy({ projectId: request.projectId })
        const id = existing?.id ?? apId()
        await gitRepoRepo().upsert({
            id,
            projectId: request.projectId,
            remoteUrl: request.remoteUrl,
            branch: request.branch,
            branchType: request.branchType,
            sshPrivateKey: request.sshPrivateKey,
            slug: request.slug,
        }, ['projectId'])
        const saved = await gitRepoRepo().findOneByOrFail({ projectId: request.projectId })
        return removeSensitiveData(saved)
    },

    async getOneByProject({ projectId }: { projectId: string }): Promise<GitRepo | null> {
        return gitRepoRepo().findOneBy({ projectId })
    },

    async getOneOrThrow({ id, projectId }: { id: string, projectId: string }): Promise<GitRepo> {
        const gitRepo = await gitRepoRepo().findOneBy({ id, projectId })
        if (isNil(gitRepo)) {
            throw new ActivepiecesError({
                code: ErrorCode.ENTITY_NOT_FOUND,
                params: { entityType: 'git_repo', entityId: id },
            })
        }
        return gitRepo
    },

    async delete({ id, projectId }: { id: string, projectId: string }): Promise<void> {
        await gitRepoRepo().delete({ id, projectId })
    },

    async pull({ gitRepo }: { gitRepo: GitRepo }): Promise<ProjectState> {
        return gitCli.withCheckout({
            gitRepo,
            fn: async ({ dir }) => readState({ root: slugRoot({ dir, slug: gitRepo.slug }), log }),
        })
    },

    async push({ gitRepo, userId, request }: PushParams): Promise<void> {
        if (gitRepo.branchType === GitBranchType.PRODUCTION) {
            throw new ActivepiecesError({
                code: ErrorCode.VALIDATION,
                params: { message: 'Cannot push to a repository configured with a production branch' },
            })
        }
        const author = await resolveAuthor({ userId, log })
        await memoryLock.runExclusive({
            key: `git-repo:${gitRepo.id}`,
            fn: () => gitCli.withCheckout({
                gitRepo,
                fn: async (checkout) => {
                    const root = slugRoot({ dir: checkout.dir, slug: gitRepo.slug })
                    await applyPush({ request, root, gitRepo, log })
                    await commitAndPush({ checkout, gitRepo, author, message: request.commitMessage })
                },
            }),
        })
    },

    // Never blocks the deletion of the flow/table: git failures are logged and swallowed.
    async onDeleted({ type, externalId, userId, projectId, platformId }: OnDeletedParams): Promise<void> {
        const gitRepo = await gitRepoRepo().findOneBy({ projectId })
        if (isNil(gitRepo) || gitRepo.branchType !== GitBranchType.DEVELOPMENT) {
            return
        }
        const platform = await platformService(log).getOneWithPlanAndUsageOrThrow(platformId)
        if (!platform.plan.environmentsEnabled) {
            return
        }
        const request: PushGitRepoRequest = type === GitPushOperationType.DELETE_FLOW
            ? { type, commitMessage: `chore: delete flow ${externalId}`, externalFlowIds: [externalId] }
            : { type: GitPushOperationType.DELETE_TABLE, commitMessage: `chore: delete table ${externalId}`, externalTableIds: [externalId] }
        const { error } = await tryCatch(() => this.push({ gitRepo, userId, request }))
        if (error) {
            log.warn({ project: { id: projectId }, error }, 'Failed to sync deletion to git')
        }
    },
})

async function applyPush({ request, root, gitRepo, log }: { request: PushGitRepoRequest, root: string, gitRepo: GitRepo, log: FastifyBaseLogger }): Promise<void> {
    const { projectId } = gitRepo
    switch (request.type) {
        case GitPushOperationType.PUSH_FLOW: {
            const states = await Promise.all(request.externalFlowIds.map((externalId) => getPublishedFlowState({ projectId, externalId, log })))
            await Promise.all(states.map((state) => writeJson({ root, folder: 'flows', externalId: state.externalId, value: state })))
            break
        }
        case GitPushOperationType.DELETE_FLOW: {
            await Promise.all(request.externalFlowIds.map((externalId) => removeFile({ root, folder: 'flows', externalId })))
            break
        }
        case GitPushOperationType.PUSH_TABLE: {
            const states = await Promise.all(request.externalTableIds.map((externalId) => getTableState({ projectId, externalId })))
            await Promise.all(states.map((state) => writeJson({ root, folder: 'tables', externalId: state.externalId, value: state })))
            break
        }
        case GitPushOperationType.DELETE_TABLE: {
            await Promise.all(request.externalTableIds.map((externalId) => removeFile({ root, folder: 'tables', externalId })))
            break
        }
        case GitPushOperationType.PUSH_EVERYTHING: {
            const state = await projectStateService(log).getProjectState({ projectId })
            const publishedExternalIds = new Set((await flowRepo().findBy({ projectId })).filter((flow) => !isNil(flow.publishedVersionId)).map((flow) => flow.externalId))
            await Promise.all(STATE_FOLDERS.map((folder) => rm(join(root, folder), { recursive: true, force: true })))
            await Promise.all([
                ...state.flows.filter((flow) => publishedExternalIds.has(flow.externalId)).map((flow) => writeJson({ root, folder: 'flows', externalId: flow.externalId, value: flow })),
                ...(state.tables ?? []).map((table) => writeJson({ root, folder: 'tables', externalId: table.externalId, value: table })),
                ...(state.connections ?? []).map((connection) => writeJson({ root, folder: 'connections', externalId: connection.externalId, value: connection })),
                ...(state.folders ?? []).map((folder) => writeJson({ root, folder: 'folders', externalId: folder.externalId, value: folder })),
            ])
            break
        }
    }
}

async function getPublishedFlowState({ projectId, externalId, log }: { projectId: string, externalId: string, log: FastifyBaseLogger }): Promise<FlowState> {
    const flow = await flowRepo().findOneBy({ projectId, externalId })
    if (isNil(flow) || isNil(flow.publishedVersionId)) {
        throw new ActivepiecesError({
            code: ErrorCode.VALIDATION,
            params: { message: `Flow ${externalId} does not exist or is not published` },
        })
    }
    const populated = await flowService(log).getOnePopulatedOrThrow({ id: flow.id, projectId, versionId: flow.publishedVersionId })
    return projectStateService(log).getFlowState(populated)
}

async function getTableState({ projectId, externalId }: { projectId: string, externalId: string }): Promise<TableState> {
    const table = await tableRepo().findOneBy({ projectId, externalId })
    if (isNil(table)) {
        throw new ActivepiecesError({
            code: ErrorCode.VALIDATION,
            params: { message: `Table ${externalId} does not exist` },
        })
    }
    const fields = await fieldService.getAll({ projectId, tableId: table.id })
    return tableStateUtils.getTableState({ ...table, fields })
}

async function commitAndPush({ checkout, gitRepo, author, message }: { checkout: GitCheckout, gitRepo: GitRepo, author: Author, message: string }): Promise<void> {
    await checkout.git(['add', '-A', '--', gitRepo.slug])
    const status = await checkout.git(['status', '--porcelain', '--', gitRepo.slug])
    if (status.trim().length === 0) {
        return
    }
    await checkout.git(['-c', `user.name=${author.name}`, '-c', `user.email=${author.email}`, 'commit', '-m', message])
    await checkout.git(['push', '--', 'origin', `HEAD:refs/heads/${gitRepo.branch}`])
}

async function readState({ root, log }: { root: string, log: FastifyBaseLogger }): Promise<ProjectState> {
    const rawFlows = await readJsonFolder({ root, folder: 'flows', log })
    const flows = (await Promise.all(rawFlows.map(async (raw) => {
        const { data, error } = await tryCatch(() => projectStateService(log).getFlowState(FlowState.parse(withDefaultOperationStatus(raw))))
        if (error) {
            log.warn({ error }, 'Skipping unreadable flow file in git repository')
            return []
        }
        return [data]
    }))).flat()
    return {
        flows,
        tables: await parseFolder({ root, folder: 'tables', schema: TableState, log }),
        connections: await parseFolder({ root, folder: 'connections', schema: ConnectionState, log }),
        folders: await parseFolder({ root, folder: 'folders', schema: FolderState, log }),
    }
}

function withDefaultOperationStatus(raw: unknown): unknown {
    if (typeof raw === 'object' && raw !== null && !('operationStatus' in raw)) {
        return { ...raw, operationStatus: 'NONE' }
    }
    return raw
}

async function parseFolder<T>({ root, folder, schema, log }: { root: string, folder: string, schema: { safeParse: (value: unknown) => { success: true, data: T } | { success: false } }, log: FastifyBaseLogger }): Promise<T[]> {
    const raws = await readJsonFolder({ root, folder, log })
    return raws.flatMap((raw) => {
        const parsed = schema.safeParse(raw)
        if (!parsed.success) {
            log.warn({ folder }, 'Skipping unreadable file in git repository')
            return []
        }
        return [parsed.data]
    })
}

async function readJsonFolder({ root, folder, log }: { root: string, folder: string, log: FastifyBaseLogger }): Promise<unknown[]> {
    const { data: files } = await tryCatch(() => readdir(join(root, folder)))
    if (isNil(files)) {
        return []
    }
    const contents = await Promise.all(files.filter((file) => file.endsWith('.json')).map(async (file) => {
        const { data, error } = await tryCatch(async () => JSON.parse(await readFile(join(root, folder, file), 'utf8')))
        if (error) {
            log.warn({ folder, file, error }, 'Skipping file that is not valid JSON')
            return []
        }
        return [data]
    }))
    return contents.flat()
}

async function writeJson({ root, folder, externalId, value }: { root: string, folder: string, externalId: string, value: unknown }): Promise<void> {
    await mkdir(join(root, folder), { recursive: true })
    await writeFile(filePath({ root, folder, externalId }), `${JSON.stringify(value, null, 2)}\n`)
}

async function removeFile({ root, folder, externalId }: { root: string, folder: string, externalId: string }): Promise<void> {
    await rm(filePath({ root, folder, externalId }), { force: true })
}

function filePath({ root, folder, externalId }: { root: string, folder: string, externalId: string }): string {
    if (!SAFE_FILE_NAME.test(externalId)) {
        throw new ActivepiecesError({
            code: ErrorCode.VALIDATION,
            params: { message: `Unsupported external id for git sync: ${externalId}` },
        })
    }
    return join(root, folder, `${externalId}.json`)
}

function slugRoot({ dir, slug }: { dir: string, slug: string }): string {
    const root = resolve(dir, slug)
    if (!SAFE_FILE_NAME.test(slug) || !root.startsWith(`${resolve(dir)}${sep}`)) {
        throw new ActivepiecesError({
            code: ErrorCode.VALIDATION,
            params: { message: 'Invalid git repository slug' },
        })
    }
    return root
}

async function resolveAuthor({ userId, log }: { userId: string | null, log: FastifyBaseLogger }): Promise<Author> {
    if (isNil(userId)) {
        return SERVICE_AUTHOR
    }
    const { data } = await tryCatch(() => userService(log).getMetaInformation({ id: userId }))
    if (isNil(data)) {
        return SERVICE_AUTHOR
    }
    return { name: `${data.firstName} ${data.lastName}`.trim() || data.email, email: data.email }
}

function removeSensitiveData(gitRepo: GitRepo): GitRepoWithoutSensitiveData {
    const { sshPrivateKey: _sshPrivateKey, ...rest } = gitRepo
    return rest
}

export { gitRepoService, removeSensitiveData }

type Author = { name: string, email: string }

type PushParams = {
    gitRepo: GitRepo
    userId: string | null
    request: PushGitRepoRequest
}

type OnDeletedParams = OnDeletedHookParams
