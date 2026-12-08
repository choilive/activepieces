import { SCIM_ERROR_SCHEMA, ScimError } from '@activepieces/shared'
import { StatusCodes } from 'http-status-codes'

class ScimRequestError extends ScimError {
    scimType: string | undefined

    constructor({ status, detail, scimType }: { status: number, detail: string, scimType?: string }) {
        super(status, detail)
        this.scimType = scimType
    }

    override toString(): string {
        return JSON.stringify({
            schemas: [SCIM_ERROR_SCHEMA],
            status: String(this.status),
            detail: this.detail,
            ...(this.scimType ? { scimType: this.scimType } : {}),
        })
    }
}

const scimErrors = {
    notFound: ({ resource, id }: { resource: 'User' | 'Group', id: string }): ScimRequestError => new ScimRequestError({
        status: StatusCodes.NOT_FOUND,
        detail: `${resource} ${id} not found`,
    }),
    forbidden: ({ detail }: { detail: string }): ScimRequestError => new ScimRequestError({
        status: StatusCodes.FORBIDDEN,
        detail,
    }),
    conflict: ({ detail }: { detail: string }): ScimRequestError => new ScimRequestError({
        status: StatusCodes.CONFLICT,
        detail,
        scimType: 'uniqueness',
    }),
    invalidPath: ({ detail }: { detail: string }): ScimRequestError => new ScimRequestError({
        status: StatusCodes.BAD_REQUEST,
        detail,
        scimType: 'invalidPath',
    }),
    invalidValue: ({ detail }: { detail: string }): ScimRequestError => new ScimRequestError({
        status: StatusCodes.BAD_REQUEST,
        detail,
        scimType: 'invalidValue',
    }),
}

export { ScimRequestError, scimErrors }
