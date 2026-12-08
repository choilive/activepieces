import {
    CreatePlatformEventDestinationRequestBody,
    ListPlatformEventDestinationsRequestBody,
    PrincipalType,
    TestPlatformEventDestinationRequestBody,
    TestPlatformEventDestinationResponse,
    UpdatePlatformEventDestinationRequestBody,
} from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { eventDestinationTestRateLimit } from '../../core/security/rate-limit'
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

    app.post('/test', TestRequest, async (request) => {
        const { url, event, headers, format } = request.body
        return eventDestinationService(request.log).test({
            platformId: request.principal.platform.id,
            projectId: undefined,
            url,
            event,
            headers,
            format,
        })
    })

    app.post('/:id', UpdateRequest, async (request) => {
        return eventDestinationService(request.log).update({
            id: request.params.id,
            platformId: request.principal.platform.id,
            request: request.body,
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
    config: { security, rateLimit: eventDestinationTestRateLimit },
    schema: {
        tags: ['event-destinations'],
        body: TestPlatformEventDestinationRequestBody,
        response: { 200: TestPlatformEventDestinationResponse },
        TestPlatformEventDestinationResponse,
    },
}
