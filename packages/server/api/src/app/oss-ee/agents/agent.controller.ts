import { ActivepiecesError, ApId, ErrorCode, Permission, SeekPage } from '@activepieces/core-utils'
import { Agent, AgentMovePreview, AgentSummary, AgentWithUsage, CreateAgentRequest, GetAgentRequest, ListAgentsRequest, MoveAgentRequest, PrincipalType, UpdateAgentRequest } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { ProjectResourceType } from '../../core/security/authorization/common'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { agentService } from './agent.service'
import { agentEntity } from './agents.entities'

export const agentController: FastifyPluginAsyncZod = async (app) => {
    app.get('/', ListAgentsRoute, async (request): Promise<SeekPage<AgentSummary>> => {
        return agentService(request.log).list({ ...scopeOf(request.principal), request: request.query })
    })

    app.post('/', CreateAgentRoute, async (request, reply) => {
        const agent: Agent = await agentService(request.log).create({ ...scopeOf(request.principal), request: request.body })
        return reply.status(StatusCodes.CREATED).send(agent)
    })

    app.get('/:id', GetAgentRoute, async (request): Promise<AgentWithUsage> => {
        return agentService(request.log).getOne({ id: request.params.id, ...scopeOf(request.principal), includeUsage: request.query.includeUsage ?? false })
    })

    app.post('/:id', UpdateAgentRoute, async (request): Promise<Agent> => {
        return agentService(request.log).update({ id: request.params.id, ...scopeOf(request.principal), request: request.body })
    })

    app.post('/:id/publish', PublishAgentRoute, async (request): Promise<Agent> => {
        return agentService(request.log).publish({ id: request.params.id, ...scopeOf(request.principal) })
    })

    app.post('/:id/unpublish', PublishAgentRoute, async (request): Promise<Agent> => {
        return agentService(request.log).unpublish({ id: request.params.id, ...scopeOf(request.principal) })
    })

    app.delete('/:id', DeleteAgentRoute, async (request, reply) => {
        await agentService(request.log).delete({ id: request.params.id, ...scopeOf(request.principal) })
        return reply.status(StatusCodes.NO_CONTENT).send()
    })

    app.get('/:id/move-preview', MovePreviewRoute, async (request): Promise<AgentMovePreview> => {
        return agentService(request.log).movePreview({ id: request.params.id, ...scopeOf(request.principal), targetProjectId: request.query.projectId })
    })

    app.post('/:id/move', MoveAgentRoute, async (request): Promise<Agent> => {
        return agentService(request.log).move({ id: request.params.id, ...scopeOf(request.principal), request: request.body })
    })
}

function scopeOf(principal: { type: PrincipalType, id: string, platform: { id: string } }): { platformId: string, userId: string } {
    if (principal.type !== PrincipalType.USER) {
        throw new ActivepiecesError({ code: ErrorCode.AUTHORIZATION, params: { message: 'Agents can only be managed by users' } })
    }
    return { platformId: principal.platform.id, userId: principal.id }
}

const IdParams = z.object({ id: ApId })

function agentRouteSecurity({ permission }: { permission: Permission }) {
    return securityAccess.project([PrincipalType.USER], permission, { type: ProjectResourceType.TABLE, tableName: agentEntity })
}

const ListAgentsRoute = {
    config: { security: securityAccess.publicPlatform([PrincipalType.USER]) },
    schema: { querystring: ListAgentsRequest },
}

const CreateAgentRoute = {
    config: { security: securityAccess.project([PrincipalType.USER], Permission.WRITE_AGENT, { type: ProjectResourceType.BODY }) },
    schema: { body: CreateAgentRequest },
}

const GetAgentRoute = {
    config: { security: agentRouteSecurity({ permission: Permission.READ_AGENT }) },
    schema: { params: IdParams, querystring: GetAgentRequest },
}

const UpdateAgentRoute = {
    config: { security: agentRouteSecurity({ permission: Permission.WRITE_AGENT }) },
    schema: { params: IdParams, body: UpdateAgentRequest },
}

const PublishAgentRoute = {
    config: { security: agentRouteSecurity({ permission: Permission.WRITE_AGENT }) },
    schema: { params: IdParams },
}

const DeleteAgentRoute = {
    config: { security: agentRouteSecurity({ permission: Permission.WRITE_AGENT }) },
    schema: { params: IdParams },
}

const MovePreviewRoute = {
    config: { security: agentRouteSecurity({ permission: Permission.WRITE_AGENT }) },
    schema: { params: IdParams, querystring: z.object({ projectId: ApId }) },
}

const MoveAgentRoute = {
    config: { security: agentRouteSecurity({ permission: Permission.WRITE_AGENT }) },
    schema: { params: IdParams, body: MoveAgentRequest },
}
