import { Permission, SeekPage } from '@activepieces/core-utils'
import { ConfigureRepoRequest, GitRepoWithoutSensitiveData, PrincipalType, PushGitRepoRequest, SERVICE_KEY_SECURITY_OPENAPI } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { ProjectResourceType } from '../../../core/security/authorization/common'
import { securityAccess } from '../../../core/security/authorization/fastify-security'
import { paginationHelper } from '../../../helper/pagination/pagination-utils'
import { ossEeAuthorization } from '../../authorization/oss-ee-authorization'
import { gitRepoEntity } from '../project-releases.entities'
import { gitRepoService, removeSensitiveData } from './git-sync.service'

const gitRepoModule: FastifyPluginAsyncZod = async (app) => {
    await app.register(gitRepoController, { prefix: '/v1/git-repos' })
}

const gitRepoController: FastifyPluginAsyncZod = async (fastify) => {
    fastify.addHook('preHandler', ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.environmentsEnabled))

    fastify.get('/', ListRequest, async (request) => {
        const gitRepo = await gitRepoService(request.log).getOneByProject({ projectId: request.projectId })
        return paginationHelper.createPage(gitRepo ? [removeSensitiveData(gitRepo)] : [], null)
    })

    fastify.post('/', ConfigureRequest, async (request, reply) => {
        const gitRepo = await gitRepoService(request.log).upsert({ request: request.body })
        return reply.status(StatusCodes.CREATED).send(gitRepo)
    })

    fastify.delete('/:id', DeleteRequest, async (request, reply) => {
        await gitRepoService(request.log).delete({ id: request.params.id, projectId: request.projectId })
        return reply.status(StatusCodes.NO_CONTENT).send()
    })

    fastify.post('/:id/push', PushRequest, async (request, reply) => {
        const gitRepo = await gitRepoService(request.log).getOneOrThrow({ id: request.params.id, projectId: request.projectId })
        await gitRepoService(request.log).push({
            gitRepo,
            userId: request.principal.type === PrincipalType.USER ? request.principal.id : null,
            request: request.body,
        })
        return reply.status(StatusCodes.OK).send()
    })
}

const ListRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], Permission.READ_PROJECT_RELEASE, {
            type: ProjectResourceType.QUERY,
        }),
    },
    schema: {
        tags: ['git-repos'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'List git repositories',
        querystring: z.object({ projectId: z.string() }),
        response: {
            [StatusCodes.OK]: SeekPage(GitRepoWithoutSensitiveData),
        },
    },
}

const ConfigureRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], Permission.WRITE_PROJECT_RELEASE, {
            type: ProjectResourceType.BODY,
        }),
    },
    schema: {
        tags: ['git-repos'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Upsert a git repository information for a project',
        body: ConfigureRepoRequest,
        response: {
            [StatusCodes.CREATED]: GitRepoWithoutSensitiveData,
        },
    },
}

const DeleteRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], Permission.WRITE_PROJECT_RELEASE, {
            type: ProjectResourceType.TABLE,
            tableName: gitRepoEntity,
        }),
    },
    schema: {
        tags: ['git-repos'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Delete a git repository information',
        params: z.object({ id: z.string() }),
    },
}

const PushRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], Permission.WRITE_PROJECT_RELEASE, {
            type: ProjectResourceType.TABLE,
            tableName: gitRepoEntity,
        }),
    },
    schema: {
        tags: ['git-repos'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Push changes to a git repository',
        params: z.object({ id: z.string() }),
        body: PushGitRepoRequest,
    },
}

export { gitRepoModule }
