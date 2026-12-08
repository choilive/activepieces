import { SeekPage } from '@activepieces/core-utils'
import { ApplicationEvent, ListAuditEventsRequest, PrincipalType, SERVICE_KEY_SECURITY_OPENAPI } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { ossEeAuthorization } from '../authorization/oss-ee-authorization'
import { auditLogsService } from './audit-logs.service'

export const auditLogsController: FastifyPluginAsyncZod = async (app) => {
    app.get('/', ListAuditEventsRoute, async (request): Promise<SeekPage<ApplicationEvent>> => {
        return auditLogsService.list({
            platformId: request.principal.platform.id,
            request: request.query,
        })
    })
}

const ListAuditEventsRoute = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    preHandler: [ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.auditLogEnabled)],
    schema: {
        querystring: ListAuditEventsRequest,
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        response: {
            [StatusCodes.OK]: SeekPage(ApplicationEvent),
        },
    },
}
