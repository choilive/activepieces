import { ActivepiecesError, apId, ApId, ErrorCode, SeekPage } from '@activepieces/core-utils'
import { wideEvent } from '@activepieces/server-utils'
import { AppConnectionScope, AppConnectionWithoutSensitiveData, ApplicationEventName, ListGlobalConnectionsRequestQuery, PrincipalType, SERVICE_KEY_SECURITY_OPENAPI, UpdateGlobalConnectionValueRequestBody, UpsertGlobalConnectionRequestBody } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { appConnectionService } from '../../app-connection/app-connection-service/app-connection-service'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { applicationEvents } from '../../helper/application-events'
import { auditEvents } from '../../helper/audit-events'
import { securityHelper } from '../../helper/security-helper'
import { ossEeAuthorization } from '../authorization/oss-ee-authorization'

const DEFAULT_PAGE_SIZE = 10

const globalConnectionsModule: FastifyPluginAsyncZod = async (app) => {
    app.addHook('preHandler', ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.globalConnectionsEnabled))
    await app.register(globalConnectionsController, { prefix: '/v1/global-connections' })
}

const globalConnectionsController: FastifyPluginAsyncZod = async (app) => {
    app.post('/', UpsertRequest, async (request, reply) => {
        const ownerId = await securityHelper.getUserIdFromRequest(request)
        const connection = await appConnectionService(request.log).upsert({
            platformId: request.principal.platform.id,
            projectIds: request.body.projectIds,
            externalId: request.body.externalId ?? apId(),
            displayName: request.body.displayName,
            pieceName: request.body.pieceName,
            pieceVersion: request.body.pieceVersion,
            type: request.body.type,
            value: request.body.value,
            metadata: request.body.metadata,
            preSelectForNewProjects: request.body.preSelectForNewProjects,
            scope: AppConnectionScope.PLATFORM,
            ownerId,
        })
        applicationEvents(request.log).sendUserEvent(request, {
            action: ApplicationEventName.CONNECTION_UPSERTED,
            data: { connection },
        })
        await reply.status(StatusCodes.CREATED).send(connection)
    })

    app.post('/:id', UpdateRequest, async (request) => {
        const platformId = request.principal.platform.id
        await getGlobalConnectionOrThrow({ id: request.params.id, platformId, log: request.log })
        return appConnectionService(request.log).update({
            id: request.params.id,
            platformId,
            scope: AppConnectionScope.PLATFORM,
            projectIds: null,
            request: {
                displayName: request.body.displayName,
                projectIds: request.body.projectIds ?? null,
                metadata: request.body.metadata,
                preSelectForNewProjects: request.body.preSelectForNewProjects,
            },
        })
    })

    app.get('/', ListRequest, async (request): Promise<SeekPage<AppConnectionWithoutSensitiveData>> => {
        const platformId = request.principal.platform.id
        const { displayName, pieceName, status, cursor, limit } = request.query
        const connections = await appConnectionService(request.log).list({
            platformId,
            projectId: null,
            scope: AppConnectionScope.PLATFORM,
            pieceNames: pieceName,
            displayName,
            status,
            cursorRequest: cursor ?? null,
            limit: limit ?? DEFAULT_PAGE_SIZE,
            externalIds: undefined,
        })
        const page: SeekPage<AppConnectionWithoutSensitiveData> = {
            ...connections,
            data: connections.data.map(appConnectionService(request.log).removeSensitiveData),
        }
        wideEvent.audit(auditEvents.globalConnectionListed({
            actor: auditEvents.actorFromPrincipal(request.principal),
            target: { type: 'platform', id: platformId, connectionCount: page.data.length },
        }))
        return page
    })

    app.delete('/:id', DeleteRequest, async (request, reply) => {
        const platformId = request.principal.platform.id
        const connection = await getGlobalConnectionOrThrow({ id: request.params.id, platformId, log: request.log })
        await appConnectionService(request.log).delete({
            id: request.params.id,
            platformId,
            scope: AppConnectionScope.PLATFORM,
            projectId: null,
        })
        applicationEvents(request.log).sendUserEvent(request, {
            action: ApplicationEventName.CONNECTION_DELETED,
            data: { connection },
        })
        await reply.status(StatusCodes.NO_CONTENT).send()
    })
}

async function getGlobalConnectionOrThrow({ id, platformId, log }: GetGlobalConnectionParams): Promise<AppConnectionWithoutSensitiveData> {
    const connection = await appConnectionService(log).getOneOrThrowWithoutValue({ id, platformId, projectId: null })
    if (connection.scope !== AppConnectionScope.PLATFORM) {
        throw new ActivepiecesError({
            code: ErrorCode.ENTITY_NOT_FOUND,
            params: { entityType: 'AppConnection', entityId: id },
        })
    }
    return connection
}

const adminOnly = securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE])

const UpsertRequest = {
    config: { security: adminOnly },
    schema: {
        tags: ['global-connections'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Upsert a global connection',
        body: UpsertGlobalConnectionRequestBody,
    },
}

const UpdateRequest = {
    config: { security: adminOnly },
    schema: {
        tags: ['global-connections'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Update a global connection',
        params: z.object({ id: ApId }),
        body: UpdateGlobalConnectionValueRequestBody,
    },
}

const ListRequest = {
    config: { security: adminOnly },
    schema: {
        tags: ['global-connections'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'List global connections',
        querystring: ListGlobalConnectionsRequestQuery,
    },
}

const DeleteRequest = {
    config: { security: adminOnly },
    schema: {
        tags: ['global-connections'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Delete a global connection',
        params: z.object({ id: ApId }),
    },
}

type GetGlobalConnectionParams = {
    id: string
    platformId: string
    log: FastifyBaseLogger
}

export { globalConnectionsModule }
