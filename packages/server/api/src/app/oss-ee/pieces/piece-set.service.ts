import { ActivepiecesError, apId, ErrorCode, isNil, PlatformId, ProjectId, SeekPage, tryCatch } from '@activepieces/core-utils'
import { CreatePieceSetRequestBody, FlowVersion, PieceSet, Project, RequiredActionsCheckResult, requiredActionsUtil, UpdatePieceSetRequestBody } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { EntityManager, In, QueryFailedError } from 'typeorm'
import { repoFactory } from '../../core/db/repo-factory'
import { distributedLock } from '../../database/redis-connections'
import { buildPaginator } from '../../helper/pagination/build-paginator'
import { paginationHelper } from '../../helper/pagination/pagination-utils'
import { pieceMetadataService } from '../../pieces/metadata/piece-metadata-service'
import { platformService } from '../../platform/platform.service'
import { ProjectEntity } from '../../project/project-entity'
import { pieceSetConfig } from './piece-set-config'
import { pieceSetEntity } from './pieces.entities'

const pieceSetRepo = repoFactory(pieceSetEntity)
const projectRepo = repoFactory(ProjectEntity)

const DEFAULT_KEY = 'default'
const POSTGRES_UNIQUE_VIOLATION = '23505'

export const pieceSetService = (log: FastifyBaseLogger) => ({
    async list({ platformId, cursor, limit, name }: ListParams): Promise<SeekPage<PieceSet>> {
        const decodedCursor = paginationHelper.decodeCursor(cursor ?? null)
        const paginator = buildPaginator({
            entity: pieceSetEntity,
            query: {
                limit,
                order: 'DESC',
                afterCursor: decodedCursor.nextCursor,
                beforeCursor: decodedCursor.previousCursor,
            },
        })
        const queryBuilder = pieceSetRepo().createQueryBuilder('piece_set').where({ platformId })
        if (!isNil(name) && name !== '') {
            queryBuilder.andWhere('piece_set.name ILIKE :pattern', { pattern: `%${name.replaceAll('\\', '\\\\')}%` })
        }
        const { data, cursor: nextCursor } = await paginator.paginate(queryBuilder)
        return paginationHelper.createPage<PieceSet>(data, nextCursor)
    },

    async create({ platformId, request }: { platformId: PlatformId, request: CreatePieceSetRequestBody }): Promise<PieceSet> {
        const key = isNil(request.key) || request.key === '' ? generateKey({ name: request.name }) : request.key
        return insertPieceSet({ platformId, name: request.name, key, config: pieceSetConfig.emptyConfig() })
    },

    async findById({ id, platformId }: { id: string, platformId: PlatformId }): Promise<PieceSet | null> {
        return pieceSetRepo().findOneBy({ id, platformId })
    },

    async getOneOrThrow({ id, platformId }: { id: string, platformId: PlatformId }): Promise<PieceSet> {
        const pieceSet = await this.findById({ id, platformId })
        if (isNil(pieceSet)) {
            throw new ActivepiecesError({
                code: ErrorCode.ENTITY_NOT_FOUND,
                params: { entityType: 'PieceSet', entityId: id, message: 'Piece set not found' },
            })
        }
        return pieceSet
    },

    async update({ id, platformId, request }: { id: string, platformId: PlatformId, request: UpdatePieceSetRequestBody }): Promise<PieceSet> {
        const current = await this.getOneOrThrow({ id, platformId })
        const name = request.name ?? current.name
        const excluded = requiredActionsUtil.findExcludedRequiredActions({
            config: pieceSetConfig.applyUpdate({ current: current.config, request: { ...request, requiredActions: undefined } }),
            requiredActions: request.requiredActions?.actions ?? {},
        })
        if (Object.keys(excluded).length > 0) {
            throw validationError(requiredActionsUtil.buildExcludedRequiredActionsErrorMessage(excluded))
        }
        const { data, error } = await tryCatch(() => pieceSetRepo().update({ id, platformId }, {
            name,
            key: request.key === '' ? generateKey({ name }) : request.key ?? current.key,
            config: pieceSetConfig.applyUpdate({ current: current.config, request }),
        }))
        if (error) {
            throw translateUniqueViolation(error)
        }
        log.debug({ pieceSet: { id }, affected: data.affected }, '[pieceSetService#update]')
        return this.getOneOrThrow({ id, platformId })
    },

    async delete({ id, platformId }: { id: string, platformId: PlatformId }): Promise<void> {
        const pieceSet = await this.getOneOrThrow({ id, platformId })
        if (pieceSet.isDefault) {
            throw validationError('The default piece set cannot be deleted')
        }
        const defaultSet = await this.getOrCreateDefault({ platformId })
        await pieceSetRepo().manager.transaction(async (manager: EntityManager) => {
            await projectRepo(manager).update({ platformId, pieceSetId: id }, { pieceSetId: defaultSet.id })
            await pieceSetRepo(manager).delete({ id, platformId })
        })
    },

    async duplicate({ id, platformId, name }: { id: string, platformId: PlatformId, name: string }): Promise<PieceSet> {
        const source = await this.getOneOrThrow({ id, platformId })
        return insertPieceSet({
            platformId,
            name,
            key: generateKey({ name }),
            config: structuredClone(source.config),
        })
    },

    async assignProjects({ id, platformId, projectIds }: { id: string, platformId: PlatformId, projectIds: ProjectId[] }): Promise<void> {
        await this.getOneOrThrow({ id, platformId })
        const uniqueIds = [...new Set(projectIds)]
        const count = await projectRepo().countBy({ id: In(uniqueIds), platformId })
        if (count !== uniqueIds.length) {
            throw new ActivepiecesError({
                code: ErrorCode.ENTITY_NOT_FOUND,
                params: { entityType: 'Project', message: 'One or more projects were not found' },
            })
        }
        await projectRepo().update({ id: In(uniqueIds), platformId }, { pieceSetId: id })
    },

    async removeProject({ id, platformId, projectId }: { id: string, platformId: PlatformId, projectId: ProjectId }): Promise<void> {
        const pieceSet = await this.getOneOrThrow({ id, platformId })
        if (pieceSet.isDefault) {
            throw validationError('Projects cannot be removed from the default piece set')
        }
        const defaultSet = await this.getOrCreateDefault({ platformId })
        await projectRepo().update({ id: projectId, platformId, pieceSetId: id }, { pieceSetId: defaultSet.id })
    },

    async getForProject({ projectId, platformId }: { projectId: ProjectId, platformId: PlatformId }): Promise<PieceSet> {
        const project = await projectRepo().findOneBy({ id: projectId, platformId })
        if (!isNil(project?.pieceSetId)) {
            const assigned = await this.findById({ id: project.pieceSetId, platformId })
            if (!isNil(assigned)) {
                return assigned
            }
        }
        return this.getOrCreateDefault({ platformId })
    },

    async findMissingRequiredActions({ projectId, platformId, flowVersion }: { projectId: ProjectId, platformId: PlatformId, flowVersion: FlowVersion }): Promise<RequiredActionsCheckResult | null> {
        const platform = await platformService(log).getOneWithPlanOrThrow(platformId)
        if (!platform.plan.managePiecesEnabled) {
            return null
        }
        const { config } = await this.getForProject({ projectId, platformId })
        const pieceNames = Object.keys(config.requiredActions.actions)
        if (pieceNames.length === 0) {
            return null
        }
        const entries = await Promise.all(pieceNames.map(async (pieceName) => {
            const piece = await pieceMetadataService(log).get({ name: pieceName, platformId })
            const actionNames = config.requiredActions.actions[pieceName] ?? []
            const existence = Object.fromEntries(actionNames.map((actionName) => {
                const action = piece?.actions[actionName]
                return [actionName, !isNil(action) && action.audience !== 'ai']
            }))
            return [pieceName, existence] as const
        }))
        const result = requiredActionsUtil.checkRequiredActionsExistInFlowVersion({
            requiredActions: config.requiredActions,
            flowVersion,
            actionExists: Object.fromEntries(entries),
        })
        return result.passed ? null : result
    },

    async getOrCreateDefault({ platformId }: { platformId: PlatformId }): Promise<PieceSet> {
        const existing = await findDefault({ platformId })
        if (!isNil(existing)) {
            return existing
        }
        return distributedLock(log).runExclusive({
            key: `piece-set-default:${platformId}`,
            timeoutInSeconds: 30,
            fn: async () => {
                const found = await findDefault({ platformId })
                if (!isNil(found)) {
                    return found
                }
                const keyTaken = !isNil(await this.findByKey({ platformId, key: DEFAULT_KEY }))
                const { data, error } = await tryCatch(() => insertPieceSet({
                    platformId,
                    name: 'Default',
                    key: keyTaken ? generateKey({ name: 'default' }) : DEFAULT_KEY,
                    config: pieceSetConfig.emptyConfig(),
                    isDefault: true,
                }))
                if (error) {
                    const raced = await findDefault({ platformId })
                    if (!isNil(raced)) {
                        return raced
                    }
                    throw error
                }
                return data
            },
        })
    },

    async findByKey({ platformId, key }: { platformId: PlatformId, key: string }): Promise<PieceSet | null> {
        return pieceSetRepo().findOneBy({ platformId, key })
    },

    async assignProject({ projectId, platformId, pieceSetId }: { projectId: ProjectId, platformId: PlatformId, pieceSetId: string }): Promise<void> {
        await projectRepo().update({ id: projectId, platformId }, { pieceSetId })
    },

    async assignDefaultOnProjectCreated({ project }: { project: Pick<Project, 'id' | 'platformId'> }): Promise<void> {
        const platform = await platformService(log).getOneWithPlanOrThrow(project.platformId)
        if (!platform.plan.managePiecesEnabled) {
            return
        }
        const defaultSet = await this.getOrCreateDefault({ platformId: project.platformId })
        await this.assignProject({ projectId: project.id, platformId: project.platformId, pieceSetId: defaultSet.id })
    },
})

async function findDefault({ platformId }: { platformId: PlatformId }): Promise<PieceSet | null> {
    return pieceSetRepo().findOneBy({ platformId, isDefault: true })
}

async function insertPieceSet({ platformId, name, key, config, isDefault }: InsertParams): Promise<PieceSet> {
    const { data, error } = await tryCatch(() => pieceSetRepo().save({
        id: apId(),
        platformId,
        name,
        key,
        isDefault: isDefault ?? false,
        generatedForProjectId: null,
        config,
    }))
    if (error) {
        throw translateUniqueViolation(error)
    }
    return data
}

function generateKey({ name }: { name: string }): string {
    const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    return `${base === '' ? 'piece-set' : base}-${apId().slice(0, 8)}`
}

function translateUniqueViolation(error: unknown): unknown {
    if (!(error instanceof QueryFailedError)) {
        return error
    }
    const driverError: unknown = error.driverError
    const isUnique = typeof driverError === 'object' && driverError !== null && 'code' in driverError && driverError.code === POSTGRES_UNIQUE_VIOLATION
    return isUnique ? validationError('A piece set with this key already exists') : error
}

function validationError(message: string): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.VALIDATION,
        params: { message },
    })
}

type ListParams = {
    platformId: PlatformId
    cursor?: string
    limit: number
    name?: string
}

type InsertParams = {
    platformId: PlatformId
    name: string
    key: string
    config: PieceSet['config']
    isDefault?: boolean
}
