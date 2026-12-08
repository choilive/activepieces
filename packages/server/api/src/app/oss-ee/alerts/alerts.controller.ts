import { ApId, Permission, SeekPage } from '@activepieces/core-utils'
import { Alert, CreateAlertParams, ListAlertsParams, PrincipalType } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { ProjectResourceType } from '../../core/security/authorization/common'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { alertEntity } from './alerts.entities'
import { ossEeAlertsService } from './alerts.service'

export const alertsController: FastifyPluginAsyncZod = async (app) => {
    app.get('/', ListAlertsRequest, async (request): Promise<SeekPage<Alert>> => {
        return ossEeAlertsService(request.log).list({
            projectId: request.query.projectId,
            cursor: request.query.cursor,
            limit: request.query.limit,
        })
    })

    app.post('/', CreateAlertRequest, async (request): Promise<Alert> => {
        return ossEeAlertsService(request.log).add({
            projectId: request.body.projectId,
            channel: request.body.channel,
            receiver: request.body.receiver,
        })
    })

    app.delete('/:id', DeleteAlertRequest, async (request, reply) => {
        await ossEeAlertsService(request.log).delete({
            id: request.params.id,
            projectId: request.projectId,
        })
        return reply.status(StatusCodes.OK).send()
    })
}

const ListAlertsRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER], Permission.READ_ALERT, { type: ProjectResourceType.QUERY }),
    },
    schema: {
        querystring: ListAlertsParams,
    },
}

const CreateAlertRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER], Permission.WRITE_ALERT, { type: ProjectResourceType.BODY }),
    },
    schema: {
        body: CreateAlertParams,
    },
}

const DeleteAlertRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER], Permission.WRITE_ALERT, {
            type: ProjectResourceType.TABLE,
            tableName: alertEntity,
        }),
    },
    schema: {
        params: z.object({ id: ApId }),
    },
}
