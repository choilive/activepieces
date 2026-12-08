import { ActivepiecesError, ApId, ErrorCode, Permission, SeekPage } from '@activepieces/core-utils'
import {
    AP_MAXIMUM_PROFILE_PICTURE_SIZE,
    CreatePlatformProjectRequest,
    FileType,
    ListProjectRequestForPlatformQueryParams,
    PlatformRole,
    PrincipalType,
    PROFILE_PICTURE_ALLOWED_TYPES,
    Project,
    ProjectType,
    ProjectWithLimits,
    ProjectWithLimitsWithPlatform,
    SERVICE_KEY_SECURITY_OPENAPI,
    UpdateMeRequestBody,
    UpdateMeResponse,
    UpdateProjectPlatformRequest,
    UserWithMetaInformation,
} from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { userIdentityService } from '../../authentication/user-identity/user-identity-service'
import { ProjectResourceType } from '../../core/security/authorization/common'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { fileService } from '../../file/file.service'
import { attachMultipartFieldsToBody } from '../../helper/multipart-body'
import { projectRepo, projectService } from '../../project/project-service'
import { userService } from '../../user/user-service'
import { platformProjectsUsersService } from './platform-projects-users.service'

const platformProjectsUsersModule: FastifyPluginAsyncZod = async (app) => {
    await app.register(projectController, { prefix: '/v1/projects' })
    await app.register(platformSwitcherController, { prefix: '/v1/platforms' })
    await app.register(userController, { prefix: '/v1/users' })
    await app.register(workerProjectController, { prefix: '/v1/worker/project' })
}

const projectController: FastifyPluginAsyncZod = async (app) => {
    app.get('/', ListProjectsRequest, async (request) => {
        const { principal } = request
        return platformProjectsUsersService(request.log).list({
            platformId: principal.platform.id,
            caller: principal.type === PrincipalType.SERVICE ? { type: 'service' } : { type: 'user', userId: principal.id },
            externalId: request.query.externalId,
            externalUserId: request.query.externalUserId,
            displayName: request.query.displayName,
            types: request.query.types,
            limit: request.query.limit,
            cursor: request.query.cursor,
        })
    })

    app.get('/:id', GetProjectRequest, async (request) => {
        return platformProjectsUsersService(request.log).getOneOrThrow({ id: request.params.id, platformId: request.principal.platform.id })
    })

    app.post('/', CreateProjectRequest, async (request, reply) => {
        const { principal } = request
        const project = await platformProjectsUsersService(request.log).create({
            platformId: principal.platform.id,
            caller: principal.type === PrincipalType.SERVICE ? { type: 'service' } : { type: 'user', userId: principal.id },
            request: request.body,
        })
        return reply.status(StatusCodes.CREATED).send(project)
    })

    app.post('/:id', UpdateProjectRequest, async (request) => {
        const { principal } = request
        const isPrivileged = principal.type === PrincipalType.SERVICE || await isPlatformAdmin({ userId: principal.id, platformId: principal.platform.id, log: request.log })
        return platformProjectsUsersService(request.log).update({
            id: request.params.id,
            platformId: principal.platform.id,
            isPrivileged,
            request: request.body,
        })
    })

    app.delete('/:id', DeleteProjectRequest, async (request, reply) => {
        const platformId = request.principal.platform.id
        const project = await projectRepo().findOneBy({ id: request.params.id, platformId })
        if (project?.type === ProjectType.PERSONAL) {
            throw new ActivepiecesError({
                code: ErrorCode.VALIDATION,
                params: { message: 'Personal projects cannot be deleted' },
            })
        }
        await platformProjectsUsersService(request.log).markForDeletion({ id: request.params.id, platformId })
        return reply.status(StatusCodes.NO_CONTENT).send()
    })
}

const platformSwitcherController: FastifyPluginAsyncZod = async (app) => {
    app.get('/', ListPlatformsRequest, async (request) => {
        const user = await userService(request.log).getOneOrFail({ id: request.principal.id })
        return platformProjectsUsersService(request.log).listForIdentity({ identityId: user.identityId })
    })
}

const workerProjectController: FastifyPluginAsyncZod = async (app) => {
    app.get('/', WorkerProjectRequest, async (request) => {
        return projectService(request.log).getOneOrThrow(request.principal.projectId)
    })
}

const userController: FastifyPluginAsyncZod = async (app) => {
    app.get('/:id', GetUserRequest, async (request) => {
        return userService(request.log).getOneByIdAndPlatformIdOrThrow({ id: request.params.id, platformId: request.principal.platform.id })
    })

    app.post('/me', UpdateMeRequest, async (request) => {
        const user = await userService(request.log).getOneOrFail({ id: request.principal.id })
        const imageUrl = await fileService(request.log).uploadPublicAsset({
            file: request.body.profilePicture,
            type: FileType.USER_PROFILE_PICTURE,
            platformId: request.principal.platform.id,
            allowedMimeTypes: PROFILE_PICTURE_ALLOWED_TYPES,
            maxFileSizeInBytes: AP_MAXIMUM_PROFILE_PICTURE_SIZE,
        })
        if (imageUrl) {
            await userIdentityService(request.log).update(user.identityId, { imageUrl })
        }
        return userIdentityService(request.log).getBasicInformation(user.identityId)
    })

    app.delete('/me/profile-picture', DeleteProfilePictureRequest, async (request) => {
        const user = await userService(request.log).getOneOrFail({ id: request.principal.id })
        await userIdentityService(request.log).update(user.identityId, { imageUrl: null })
        return { success: true }
    })
}

async function isPlatformAdmin({ userId, platformId, log }: { userId: string, platformId: string, log: Parameters<typeof userService>[0] }): Promise<boolean> {
    const user = await userService(log).getOneOrFail({ id: userId })
    return user.platformId === platformId && user.platformRole === PlatformRole.ADMIN
}

const WorkerProjectRequest = {
    config: {
        security: securityAccess.engine(),
    },
    schema: {
        response: {
            [StatusCodes.OK]: Project,
        },
    },
}

const ListProjectsRequest = {
    config: {
        security: securityAccess.publicPlatform([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        tags: ['projects'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'List projects',
        querystring: ListProjectRequestForPlatformQueryParams,
        response: {
            [StatusCodes.OK]: SeekPage(ProjectWithLimits),
        },
    },
}

const GetProjectRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], Permission.READ_PROJECT, {
            type: ProjectResourceType.PARAM,
            paramKey: 'id',
        }),
    },
    schema: {
        tags: ['projects'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        params: z.object({ id: z.string() }),
        response: {
            [StatusCodes.OK]: ProjectWithLimits,
        },
    },
}

const CreateProjectRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        tags: ['projects'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Create a team project',
        body: CreatePlatformProjectRequest,
        response: {
            [StatusCodes.CREATED]: ProjectWithLimits,
        },
    },
}

const UpdateProjectRequest = {
    config: {
        security: securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], Permission.WRITE_PROJECT, {
            type: ProjectResourceType.PARAM,
            paramKey: 'id',
        }),
    },
    schema: {
        tags: ['projects'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Update a project',
        params: z.object({ id: ApId }),
        body: UpdateProjectPlatformRequest,
        response: {
            [StatusCodes.OK]: ProjectWithLimits,
        },
    },
}

const DeleteProjectRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        tags: ['projects'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Delete a project',
        params: z.object({ id: ApId }),
        response: {
            [StatusCodes.NO_CONTENT]: z.never(),
        },
    },
}

const ListPlatformsRequest = {
    config: {
        security: securityAccess.unscoped([PrincipalType.USER]),
    },
    schema: {
        response: {
            [StatusCodes.OK]: z.array(ProjectWithLimitsWithPlatform),
        },
    },
}

const GetUserRequest = {
    config: {
        security: securityAccess.publicPlatform([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        tags: ['users'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Get a user by id',
        params: z.object({ id: ApId }),
        response: {
            [StatusCodes.OK]: UserWithMetaInformation,
        },
    },
}

const UpdateMeRequest = {
    config: {
        security: securityAccess.publicPlatform([PrincipalType.USER]),
    },
    preValidation: attachMultipartFieldsToBody,
    schema: {
        body: UpdateMeRequestBody,
        response: {
            [StatusCodes.OK]: UpdateMeResponse,
        },
    },
}

const DeleteProfilePictureRequest = {
    config: {
        security: securityAccess.publicPlatform([PrincipalType.USER]),
    },
    schema: {
        response: {
            [StatusCodes.OK]: z.object({ success: z.boolean() }),
        },
    },
}

export { platformProjectsUsersModule }
