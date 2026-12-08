import {
    CreatePlatformEventDestinationRequestBody,
    ListPlatformEventDestinationsRequestBody,
    PrincipalType,
    TestPlatformEventDestinationRequestBody,
    UpdatePlatformEventDestinationRequestBody,
} from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { eventDestinationService } from '../../event-destinations/event-destinations.service'

const DEFAULT_LIST_LIMIT = 100

export const platformWebhooksController: FastifyPluginAsyncZod = async (app) => {
    app.post('/', CreateRequest, async (request) => {
        return eventDestinationService(request.log).create({ request: request.body, platformId: request.principal.platform.id })
    })

    app.get('/', ListRequest, async (request) => {
        const { cursor, limit } = request.query
        return eventDestinationService(request.log).list({
            platformId: request.principal.platform.id,
            cursorRequest: cursor ?? null,
            limit: limit ?? DEFAULT_LIST_LIMIT,
        })
    })

    app.patch('/:id', UpdateRequest, async (request) => {
        return eventDestinationService(request.log).update({
            id: request.params.id,
            platformId: request.principal.platform.id,
            request: request.body,
        })
    })

    app.delete('/:id', DeleteRequest, async (request) => {
        await eventDestinationService(request.log).delete({
            id: request.params.id,
            platformId: request.principal.platform.id,
        })
    })

    app.post('/test', TestRequest, async (request) => {
        const { url, event } = request.body
        await eventDestinationService(request.log).test({
            platformId: request.principal.platform.id,
            url,
            event,
        })
    })
}

const security = securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE])

const CreateRequest = {
    config: { security },
    schema: {
        tags: ['event-destinations'],
        body: CreatePlatformEventDestinationRequestBody,
    },
}

const ListRequest = {
    config: { security },
    schema: {
        tags: ['event-destinations'],
        description: 'List event destinations',
        querystring: ListPlatformEventDestinationsRequestBody,
    },
}

const UpdateRequest = {
    config: { security },
    schema: {
        tags: ['event-destinations'],
        params: z.object({ id: z.string() }),
        body: UpdatePlatformEventDestinationRequestBody,
    },
}

const DeleteRequest = {
    config: { security },
    schema: {
        tags: ['event-destinations'],
        params: z.object({ id: z.string() }),
    },
}

const TestRequest = {
    config: { security },
    schema: {
        tags: ['event-destinations'],
        body: TestPlatformEventDestinationRequestBody,
    },
}
