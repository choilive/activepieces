import {
    PrincipalType,
    SCIM_CUSTOM_USER_ATTRIBUTES_SCHEMA,
    SCIM_GROUP_SCHEMA,
    SCIM_LIST_RESPONSE_SCHEMA,
    SCIM_RESOURCE_TYPE_SCHEMA,
    SCIM_SCHEMA_SCHEMA,
    SCIM_SERVICE_PROVIDER_CONFIG_SCHEMA,
    SCIM_USER_SCHEMA,
    ScimListResponse,
} from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { securityAccess } from '../../core/security/authorization/fastify-security'
import { domainHelper } from '../../helper/domain-helper'
import { scimPaging } from './scim-paging'

export const scimDiscoveryController: FastifyPluginAsyncZod = async (app) => {
    app.get('/ServiceProviderConfig', DiscoveryRequest, async () => {
        const baseUrl = await getBaseUrl()
        return {
            schemas: [SCIM_SERVICE_PROVIDER_CONFIG_SCHEMA],
            patch: { supported: true },
            bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 },
            filter: { supported: true, maxResults: scimPaging.MAX_RESULTS },
            changePassword: { supported: false },
            sort: { supported: false },
            etag: { supported: false },
            authenticationSchemes: [{
                type: 'oauthbearertoken',
                name: 'OAuth Bearer Token',
                description: 'Authentication using a platform API key as a Bearer token',
                primary: true,
            }],
            meta: { resourceType: 'ServiceProviderConfig', location: `${baseUrl}/ServiceProviderConfig` },
        }
    })

    app.get('/ResourceTypes', DiscoveryRequest, async () => {
        const baseUrl = await getBaseUrl()
        const resources = [
            {
                schemas: [SCIM_RESOURCE_TYPE_SCHEMA],
                id: 'User',
                name: 'User',
                endpoint: '/Users',
                description: 'User Account',
                schema: SCIM_USER_SCHEMA,
                schemaExtensions: [{ schema: SCIM_CUSTOM_USER_ATTRIBUTES_SCHEMA, required: false }],
                meta: { resourceType: 'ResourceType', location: `${baseUrl}/ResourceTypes/User` },
            },
            {
                schemas: [SCIM_RESOURCE_TYPE_SCHEMA],
                id: 'Group',
                name: 'Group',
                endpoint: '/Groups',
                description: 'Group, mapped to a team project',
                schema: SCIM_GROUP_SCHEMA,
                meta: { resourceType: 'ResourceType', location: `${baseUrl}/ResourceTypes/Group` },
            },
        ]
        return listOf(resources)
    })

    app.get('/Schemas', DiscoveryRequest, async () => {
        const baseUrl = await getBaseUrl()
        const resources = [
            {
                schemas: [SCIM_SCHEMA_SCHEMA],
                id: SCIM_USER_SCHEMA,
                name: 'User',
                description: 'User Account',
                attributes: [
                    attribute({ name: 'userName', type: 'string', required: true, uniqueness: 'server' }),
                    attribute({
                        name: 'name',
                        type: 'complex',
                        subAttributes: [
                            attribute({ name: 'givenName', type: 'string' }),
                            attribute({ name: 'familyName', type: 'string' }),
                            attribute({ name: 'formatted', type: 'string' }),
                        ],
                    }),
                    attribute({
                        name: 'emails',
                        type: 'complex',
                        multiValued: true,
                        subAttributes: [
                            attribute({ name: 'value', type: 'string' }),
                            attribute({ name: 'type', type: 'string' }),
                            attribute({ name: 'primary', type: 'boolean' }),
                        ],
                    }),
                    attribute({ name: 'active', type: 'boolean' }),
                    attribute({ name: 'externalId', type: 'string' }),
                ],
                meta: { resourceType: 'Schema', location: `${baseUrl}/Schemas/${SCIM_USER_SCHEMA}` },
            },
            {
                schemas: [SCIM_SCHEMA_SCHEMA],
                id: SCIM_GROUP_SCHEMA,
                name: 'Group',
                description: 'Group, mapped to a team project',
                attributes: [
                    attribute({ name: 'displayName', type: 'string', required: true }),
                    attribute({
                        name: 'members',
                        type: 'complex',
                        multiValued: true,
                        subAttributes: [
                            attribute({ name: 'value', type: 'string', mutability: 'immutable' }),
                            attribute({ name: 'display', type: 'string', mutability: 'immutable' }),
                            attribute({ name: '$ref', type: 'reference', mutability: 'immutable' }),
                        ],
                    }),
                    attribute({ name: 'externalId', type: 'string' }),
                ],
                meta: { resourceType: 'Schema', location: `${baseUrl}/Schemas/${SCIM_GROUP_SCHEMA}` },
            },
        ]
        return listOf(resources)
    })
}

function attribute({ name, type, multiValued = false, required = false, mutability = 'readWrite', uniqueness = 'none', subAttributes }: AttributeParams): AttributeDefinition {
    return {
        name,
        type,
        multiValued,
        required,
        caseExact: false,
        mutability,
        returned: 'default',
        uniqueness,
        ...(subAttributes ? { subAttributes } : {}),
    }
}

function listOf(resources: unknown[]): ScimListResponse {
    return {
        schemas: [SCIM_LIST_RESPONSE_SCHEMA],
        totalResults: resources.length,
        startIndex: 1,
        itemsPerPage: resources.length,
        Resources: resources,
    }
}

async function getBaseUrl(): Promise<string> {
    return domainHelper.getPublicApiUrl({ path: '/v1/scim/v2' })
}

const DiscoveryRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        hide: true,
    },
}

type AttributeParams = {
    name: string
    type: string
    multiValued?: boolean
    required?: boolean
    mutability?: string
    uniqueness?: string
    subAttributes?: AttributeDefinition[]
}

type AttributeDefinition = {
    name: string
    type: string
    multiValued: boolean
    required: boolean
    caseExact: boolean
    mutability: string
    returned: string
    uniqueness: string
    subAttributes?: AttributeDefinition[]
}
