import { isNil, SeekPage } from '@activepieces/core-utils'
import { ApplicationEvent, ListAuditEventsRequest } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { Repository } from 'typeorm'
import { databaseConnection } from '../../database/database-connection'
import { buildPaginator } from '../../helper/pagination/build-paginator'
import { paginationHelper } from '../../helper/pagination/pagination-utils'
import { auditEventEntity, AuditEventSchema } from './audit-logs.entities'

const auditEventRepo = (): Repository<AuditEventSchema> => databaseConnection().getRepository(auditEventEntity)

export const auditLogsService = {
    userEventListener: (log: FastifyBaseLogger) => (event: ApplicationEvent): void => {
        persist({ event, log })
    },
    workerEventListener: (log: FastifyBaseLogger) => (_projectId: string, event: ApplicationEvent): void => {
        persist({ event, log })
    },
    async list({ platformId, request }: ListParams): Promise<SeekPage<ApplicationEvent>> {
        const decodedCursor = paginationHelper.decodeCursor(request.cursor ?? null)
        const paginator = buildPaginator({
            entity: auditEventEntity,
            query: {
                limit: request.limit ?? DEFAULT_PAGE_SIZE,
                afterCursor: decodedCursor.nextCursor,
                beforeCursor: decodedCursor.previousCursor,
            },
        })
        const queryBuilder = auditEventRepo()
            .createQueryBuilder('audit_event')
            .where('audit_event."platformId" = :platformId', { platformId })
        if (!isNil(request.action) && request.action.length > 0) {
            queryBuilder.andWhere('audit_event.action IN (:...actions)', { actions: request.action })
        }
        if (!isNil(request.projectId) && request.projectId.length > 0) {
            queryBuilder.andWhere('audit_event."projectId" IN (:...projectIds)', { projectIds: request.projectId })
        }
        if (!isNil(request.userId) && request.userId.length > 0) {
            queryBuilder.andWhere('audit_event."userId" IN (:...userIds)', { userIds: request.userId })
        }
        if (!isNil(request.createdAfter)) {
            queryBuilder.andWhere('audit_event.created >= :createdAfter', { createdAfter: request.createdAfter })
        }
        if (!isNil(request.createdBefore)) {
            queryBuilder.andWhere('audit_event.created <= :createdBefore', { createdBefore: request.createdBefore })
        }
        const { data, cursor } = await paginator.paginate(queryBuilder)
        return paginationHelper.createPage<ApplicationEvent>(data, cursor)
    },
}

function persist({ event, log }: { event: ApplicationEvent, log: FastifyBaseLogger }): void {
    // The event bus calls listeners without await/catch, so failures must never escape.
    auditEventRepo().save(event).catch((error: unknown) => {
        log.error({ error, action: event.action }, '[auditLogsService#persist] failed to save audit event')
    })
}

const DEFAULT_PAGE_SIZE = 10

type ListParams = {
    platformId: string
    request: ListAuditEventsRequest
}
