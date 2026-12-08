import { SCIM_LIST_RESPONSE_SCHEMA, ScimListQueryParams, ScimListResponse } from '@activepieces/shared'

const MAX_RESULTS = 100

function resolvePaging({ query }: { query: ScimListQueryParams }): { startIndex: number, count: number } {
    return {
        startIndex: Math.max(query.startIndex ?? 1, 1),
        count: Math.min(Math.max(query.count ?? MAX_RESULTS, 0), MAX_RESULTS),
    }
}

function buildListResponse({ resources, totalResults, startIndex }: { resources: unknown[], totalResults: number, startIndex: number }): ScimListResponse {
    return {
        schemas: [SCIM_LIST_RESPONSE_SCHEMA],
        totalResults,
        startIndex,
        itemsPerPage: resources.length,
        Resources: resources,
    }
}

export const scimPaging = { MAX_RESULTS, resolvePaging, buildListResponse }
