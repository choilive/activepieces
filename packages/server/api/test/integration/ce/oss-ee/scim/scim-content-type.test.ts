import { FastifyInstance } from 'fastify'
import { StatusCodes } from 'http-status-codes'
import { initializeDatabase } from '../../../../../src/app/database'
import { databaseConnection } from '../../../../../src/app/database/database-connection'
import { setupServer } from '../../../../../src/app/server'
import { createMockApiKey, mockAndSaveBasicSetup } from '../../../../helpers/mocks'

let app: FastifyInstance | null = null

beforeAll(async () => {
    await initializeDatabase({ runMigrations: false })
    app = await setupServer()
})

afterAll(async () => {
    await databaseConnection().destroy()
    await app?.close()
})

describe('SCIM content type and errors', () => {
    it('accepts application/scim+json with charset and returns SCIM errors', async () => {
        const { mockPlatform } = await mockAndSaveBasicSetup({ plan: { scimEnabled: true } })
        const apiKey = createMockApiKey({ platformId: mockPlatform.id })
        await databaseConnection().getRepository('api_key').save(apiKey)
        const headers = { authorization: `Bearer ${apiKey.value}`, 'content-type': 'application/scim+json; charset=utf-8' }

        const created = await app?.inject({
            method: 'POST',
            url: '/api/v1/scim/v2/Groups',
            headers,
            body: JSON.stringify({ schemas: ['urn:ietf:params:scim:schemas:core:2.0:Group'], displayName: 'g' }),
        })
        expect(created?.statusCode).toBe(StatusCodes.CREATED)

        const malformed = await app?.inject({ method: 'POST', url: '/api/v1/scim/v2/Groups', headers, body: '{nope' })
        expect(malformed?.statusCode).toBe(StatusCodes.BAD_REQUEST)

        const missing = await app?.inject({ method: 'GET', url: '/api/v1/scim/v2/Users/unknown', headers })
        expect(missing?.statusCode).toBe(StatusCodes.NOT_FOUND)
        expect(missing?.json().schemas).toContain('urn:ietf:params:scim:api:messages:2.0:Error')
        expect(missing?.json().status).toBe('404')
    })
})
