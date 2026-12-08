import { ActivepiecesError, ApId, ErrorCode, Permission } from '@activepieces/core-utils'
import { AgentRunListItem, ListAgentRunsRequest, PrincipalType } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { ProjectResourceType } from '../../core/security/authorization/common'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { agentRunService, RunAgentRequest } from './agent-run.service'

export const agentRunsController: FastifyPluginAsyncZod = async (app) => {
    app.post('/runs', StartRunRoute, async (request) => {
        const { principal } = request
        if (principal.type !== PrincipalType.ENGINE) {
            throw new ActivepiecesError({ code: ErrorCode.AUTHORIZATION, params: { message: 'Only a running flow can start an agent run' } })
        }
        return agentRunService(request.log).start({ projectId: principal.projectId, platformId: principal.platform.id, request: request.body })
    })
}

export const agentRunHistoryController: FastifyPluginAsyncZod = async (app) => {
    app.get('/conversations/runs', ListRunsRoute, async (request) => {
        const { userId, platformId } = userScopeOf(request.principal)
        return agentRunService(request.log).listRuns({ ...request.query, projectId: request.query.projectId, userId, platformId, cursor: request.query.cursor ?? null, limit: request.query.limit })
    })

    app.get('/conversations/runs/:id', GetRunRoute, async (request): Promise<AgentRunListItem> => {
        const { userId, platformId } = userScopeOf(request.principal)
        return agentRunService(request.log).getRun({ id: request.params.id, projectId: request.query.projectId, userId, platformId })
    })
}

function userScopeOf(principal: { type: PrincipalType, id: string, platform: { id: string } }): { platformId: string, userId: string } {
    if (principal.type !== PrincipalType.USER) {
        throw new ActivepiecesError({ code: ErrorCode.AUTHORIZATION, params: { message: 'Agent runs can only be read by users' } })
    }
    return { platformId: principal.platform.id, userId: principal.id }
}

const StartRunRoute = {
    config: { security: securityAccess.engine() },
    schema: { body: RunAgentRequest },
}

const ListRunsRoute = {
    config: { security: securityAccess.project([PrincipalType.USER], Permission.READ_AGENT, { type: ProjectResourceType.QUERY }) },
    schema: { querystring: ListAgentRunsRequest },
}

const GetRunRoute = {
    config: { security: securityAccess.project([PrincipalType.USER], Permission.READ_AGENT, { type: ProjectResourceType.QUERY }) },
    schema: { params: z.object({ id: ApId }), querystring: z.object({ projectId: ApId }) },
}
