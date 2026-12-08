import { PrincipalType, ProjectReplaceRequest } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { ProjectResourceType } from '../../../core/security/authorization/common'
import { securityAccess } from '../../../core/security/authorization/fastify-security'
import { ossEeAuthorization } from '../../authorization/oss-ee-authorization'
import { projectReplaceService } from './project-replace.service'

const projectReplaceModule: FastifyPluginAsyncZod = async (app) => {
    await app.register(projectReplaceController, { prefix: '/v1/projects' })
}

const projectReplaceController: FastifyPluginAsyncZod = async (fastify) => {
    fastify.addHook('preHandler', ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.environmentsEnabled))

    fastify.post('/:projectId/replace', ReplaceRequest, async (request, reply) => {
        const result = await projectReplaceService(request.log).replace({
            projectId: request.projectId,
            platformId: request.principal.platform.id,
            request: request.body,
        })
        switch (result.kind) {
            case 'IN_PROGRESS':
                return reply.status(StatusCodes.CONFLICT).send({ error: 'REPLACE_IN_PROGRESS' })
            case 'PREFLIGHT_FAILED':
                return reply.status(StatusCodes.UNPROCESSABLE_ENTITY).send({ errors: result.errors })
            case 'INSTALL_FAILED':
                return reply.status(StatusCodes.BAD_GATEWAY).send({ failures: result.failures })
            case 'APPLIED':
                return reply
                    .status(result.response.failed.length === 0 ? StatusCodes.OK : StatusCodes.MULTI_STATUS)
                    .send(result.response)
        }
    })
}

const ReplaceRequest = {
    config: {
        security: securityAccess.project([PrincipalType.SERVICE], undefined, {
            type: ProjectResourceType.PARAM,
        }),
    },
    schema: {
        hide: true,
        description: 'Replace the contents of a project with the given source state',
        params: z.object({ projectId: z.string() }),
        body: ProjectReplaceRequest,
    },
}

export { projectReplaceModule }
