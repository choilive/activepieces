import { isNil, PlatformId, tryCatch } from '@activepieces/core-utils'
import { cryptoUtils } from '@activepieces/server-utils'
import {
    CreateScimUserRequest,
    parseScimFilter,
    PlatformRole,
    ReplaceScimUserRequest,
    SCIM_CUSTOM_USER_ATTRIBUTES_SCHEMA,
    SCIM_USER_SCHEMA,
    ScimListQueryParams,
    ScimListResponse,
    ScimPatchOperation,
    ScimUserResource,
    UserIdentityProvider,
    UserStatus,
} from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { z } from 'zod'
import { userIdentityService } from '../../authentication/user-identity/user-identity-service'
import { domainHelper } from '../../helper/domain-helper'
import { platformService } from '../../platform/platform.service'
import { UserSchema } from '../../user/user-entity'
import { userRepo, userService } from '../../user/user-service'
import { ossEeEmailService } from '../helper/email/email-service'
import { scimErrors } from './scim-errors'
import { scimPaging } from './scim-paging'

const CUSTOM_SCHEMA_KEY = SCIM_CUSTOM_USER_ATTRIBUTES_SCHEMA.toLowerCase()

const BooleanLike = z.union([
    z.boolean(),
    z.string().transform((value) => value.toLowerCase()).pipe(z.enum(['true', 'false'])).transform((value) => value === 'true'),
])
const NameValue = z.object({ givenName: z.string().optional(), familyName: z.string().optional() })
const CustomAttributesValue = z.object({ platformRole: z.string().optional() })
const RecordValue = z.record(z.string(), z.unknown())

export const scimUserService = (log: FastifyBaseLogger): ScimUserService => ({
    async list({ platformId, query }: { platformId: PlatformId, query: ScimListQueryParams }): Promise<ScimListResponse> {
        const { startIndex, count } = scimPaging.resolvePaging({ query })
        const builder = userRepo().createQueryBuilder('user')
            .innerJoinAndSelect('user.identity', 'identity')
            .where('user.platformId = :platformId', { platformId })
        if (!isNil(query.filter)) {
            const email = parseScimFilter(query.filter, 'userName')
            if (isNil(email)) {
                return scimPaging.buildListResponse({ resources: [], totalResults: 0, startIndex })
            }
            builder.andWhere('identity.email = :email', { email })
        }
        const [users, totalResults] = await builder
            .orderBy('user.created', 'ASC')
            .addOrderBy('user.id', 'ASC')
            .offset(startIndex - 1)
            .limit(count)
            .getManyAndCount()
        const baseUrl = await getBaseUrl()
        return scimPaging.buildListResponse({
            resources: users.map((user) => toResource({ user, baseUrl })),
            totalResults,
            startIndex,
        })
    },

    async get({ platformId, id }: { platformId: PlatformId, id: string }): Promise<ScimUserResource> {
        const user = await findOrThrow({ platformId, id })
        return toResource({ user, baseUrl: await getBaseUrl() })
    },

    async create({ platformId, request }: { platformId: PlatformId, request: CreateScimUserRequest }): Promise<ScimUserResource> {
        const email = request.userName.toLowerCase().trim()
        if (!isNil(request.externalId)) {
            await assertExternalIdIsFree({ platformId, externalId: request.externalId })
        }
        const existingIdentity = await userIdentityService(log).getIdentityByEmail(email)
        const identity = existingIdentity ?? await userIdentityService(log).create({
            email,
            firstName: request.name?.givenName ?? email.split('@')[0],
            lastName: request.name?.familyName ?? '',
            password: await cryptoUtils.generateRandomPassword(),
            provider: UserIdentityProvider.SAML,
            verified: true,
            trackEvents: false,
            newsLetter: false,
        })
        const existingUser = await userService(log).getOneByIdentityAndPlatform({ identityId: identity.id, platformId })
        if (!isNil(existingUser)) {
            throw scimErrors.conflict({ detail: `User ${email} already exists` })
        }
        const { user: created } = await userService(log).getOrCreateWithProject({ identity, platformId })
        await userService(log).update({
            id: created.id,
            platformId,
            status: request.active === false ? UserStatus.INACTIVE : UserStatus.ACTIVE,
            platformRole: parsePlatformRole({ value: request[SCIM_CUSTOM_USER_ATTRIBUTES_SCHEMA]?.platformRole }) ?? PlatformRole.MEMBER,
            externalId: request.externalId,
        })
        await sendWelcomeEmail({ log, platformId, email })
        return this.get({ platformId, id: created.id })
    },

    async replace({ platformId, id, request }: { platformId: PlatformId, id: string, request: ReplaceScimUserRequest }): Promise<ScimUserResource> {
        // userName is deliberately not applied: identities are shared across platforms.
        await applyChanges({
            log,
            platformId,
            id,
            changes: {
                active: request.active,
                externalId: request.externalId,
                platformRole: parsePlatformRole({ value: request[SCIM_CUSTOM_USER_ATTRIBUTES_SCHEMA]?.platformRole }),
                firstName: request.name?.givenName,
                lastName: request.name?.familyName,
            },
        })
        return this.get({ platformId, id })
    },

    async patch({ platformId, id, operations }: { platformId: PlatformId, id: string, operations: ScimPatchOperation[] }): Promise<ScimUserResource> {
        const changes = operations.reduce<UserChanges>((acc, operation) => {
            if (operation.op.toLowerCase() === 'remove') {
                return acc
            }
            const source = isNil(operation.path) ? RecordValue.safeParse(operation.value).data ?? {} : { [operation.path]: operation.value }
            return { ...acc, ...changesFromRecord({ source }) }
        }, {})
        await applyChanges({ log, platformId, id, changes })
        return this.get({ platformId, id })
    },

    async deactivate({ platformId, id }: { platformId: PlatformId, id: string }): Promise<void> {
        await findOrThrow({ platformId, id })
        if (await isPlatformOwner({ log, platformId, id })) {
            throw scimErrors.forbidden({ detail: 'The platform owner cannot be deprovisioned' })
        }
        await userService(log).update({ id, platformId, status: UserStatus.INACTIVE })
    },
})

function changesFromRecord({ source }: { source: Record<string, unknown> }): UserChanges {
    return Object.entries(source).reduce<UserChanges>((acc, [rawKey, value]) => {
        const key = rawKey.toLowerCase()
        if (key === 'active') {
            const active = BooleanLike.safeParse(value)
            return active.success ? { ...acc, active: active.data } : acc
        }
        if (key === 'externalid' && typeof value === 'string') {
            return { ...acc, externalId: value }
        }
        if (key === 'name') {
            const name = NameValue.safeParse(value)
            return name.success ? { ...acc, firstName: name.data.givenName ?? acc.firstName, lastName: name.data.familyName ?? acc.lastName } : acc
        }
        if (key === 'name.givenname' && typeof value === 'string') {
            return { ...acc, firstName: value }
        }
        if (key === 'name.familyname' && typeof value === 'string') {
            return { ...acc, lastName: value }
        }
        if (key === CUSTOM_SCHEMA_KEY) {
            const custom = CustomAttributesValue.safeParse(value)
            return custom.success ? { ...acc, platformRole: parsePlatformRole({ value: custom.data.platformRole }) ?? acc.platformRole } : acc
        }
        if (key === `${CUSTOM_SCHEMA_KEY}:platformrole` && typeof value === 'string') {
            return { ...acc, platformRole: parsePlatformRole({ value }) }
        }
        return acc
    }, {})
}

function parsePlatformRole({ value }: { value: string | undefined }): PlatformRole | undefined {
    if (isNil(value)) {
        return undefined
    }
    const parsed = z.enum(PlatformRole).safeParse(value)
    if (!parsed.success) {
        throw scimErrors.invalidValue({ detail: `Invalid platformRole: ${value}` })
    }
    return parsed.data
}

async function applyChanges({ log, platformId, id, changes }: { log: FastifyBaseLogger, platformId: PlatformId, id: string, changes: UserChanges }): Promise<void> {
    const user = await findOrThrow({ platformId, id })
    if (!isNil(changes.externalId) && changes.externalId !== user.externalId) {
        await assertExternalIdIsFree({ platformId, externalId: changes.externalId })
    }
    const ownerIsProtected = await isPlatformOwner({ log, platformId, id })
    await userService(log).update({
        id,
        platformId,
        status: isNil(changes.active) || ownerIsProtected ? undefined : changes.active ? UserStatus.ACTIVE : UserStatus.INACTIVE,
        platformRole: ownerIsProtected ? undefined : changes.platformRole,
        externalId: changes.externalId,
    })
    if (!isNil(changes.firstName) || !isNil(changes.lastName)) {
        await userIdentityService(log).update(user.identityId, {
            ...(isNil(changes.firstName) ? {} : { firstName: changes.firstName }),
            ...(isNil(changes.lastName) ? {} : { lastName: changes.lastName }),
        })
    }
}

async function isPlatformOwner({ log, platformId, id }: { log: FastifyBaseLogger, platformId: PlatformId, id: string }): Promise<boolean> {
    const platform = await platformService(log).getOneOrThrow(platformId)
    return platform.ownerId === id
}

async function findOrThrow({ platformId, id }: { platformId: PlatformId, id: string }): Promise<UserSchema> {
    const user = await userRepo().findOne({ where: { id, platformId }, relations: { identity: true } })
    if (isNil(user)) {
        throw scimErrors.notFound({ resource: 'User', id })
    }
    return user
}

async function assertExternalIdIsFree({ platformId, externalId }: { platformId: PlatformId, externalId: string }): Promise<void> {
    const existing = await userRepo().findOneBy({ platformId, externalId })
    if (!isNil(existing)) {
        throw scimErrors.conflict({ detail: `A user with externalId ${externalId} already exists` })
    }
}

async function sendWelcomeEmail({ log, platformId, email }: { log: FastifyBaseLogger, platformId: PlatformId, email: string }): Promise<void> {
    const { error } = await tryCatch(async () => ossEeEmailService(log).send({
        platformId,
        to: email,
        template: 'scim-user-welcome',
        variables: { loginLink: await domainHelper.getPublicUrl({ path: '/sign-in' }) },
    }))
    if (error) {
        log.warn({ error }, 'Failed to send SCIM welcome email')
    }
}

async function getBaseUrl(): Promise<string> {
    return domainHelper.getPublicApiUrl({ path: '/v1/scim/v2' })
}

function toResource({ user, baseUrl }: { user: UserSchema, baseUrl: string }): ScimUserResource {
    return {
        schemas: [SCIM_USER_SCHEMA, SCIM_CUSTOM_USER_ATTRIBUTES_SCHEMA],
        id: user.id,
        ...(isNil(user.externalId) ? {} : { externalId: user.externalId }),
        userName: user.identity.email,
        name: { givenName: user.identity.firstName, familyName: user.identity.lastName },
        emails: [{ value: user.identity.email, primary: true }],
        active: user.status === UserStatus.ACTIVE,
        [SCIM_CUSTOM_USER_ATTRIBUTES_SCHEMA]: { platformRole: user.platformRole },
        meta: {
            resourceType: 'User',
            created: user.created,
            lastModified: user.updated,
            location: `${baseUrl}/Users/${user.id}`,
        },
    }
}

type UserChanges = {
    active?: boolean
    externalId?: string
    platformRole?: PlatformRole
    firstName?: string
    lastName?: string
}

type ScimUserService = {
    list: (params: { platformId: PlatformId, query: ScimListQueryParams }) => Promise<ScimListResponse>
    get: (params: { platformId: PlatformId, id: string }) => Promise<ScimUserResource>
    create: (params: { platformId: PlatformId, request: CreateScimUserRequest }) => Promise<ScimUserResource>
    replace: (params: { platformId: PlatformId, id: string, request: ReplaceScimUserRequest }) => Promise<ScimUserResource>
    patch: (params: { platformId: PlatformId, id: string, operations: ScimPatchOperation[] }) => Promise<ScimUserResource>
    deactivate: (params: { platformId: PlatformId, id: string }) => Promise<void>
}
