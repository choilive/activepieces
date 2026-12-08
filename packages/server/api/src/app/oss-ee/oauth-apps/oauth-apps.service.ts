import { ActivepiecesError, apId, ErrorCode, isNil, SeekPage } from '@activepieces/core-utils'
import { OAuthApp, UpsertOAuth2AppRequest } from '@activepieces/shared'
import { repoFactory } from '../../core/db/repo-factory'
import { encryptUtils } from '../../helper/encryption'
import { buildPaginator } from '../../helper/pagination/build-paginator'
import { paginationHelper } from '../../helper/pagination/pagination-utils'
import { Order } from '../../helper/pagination/paginator'
import { oauthAppEntity, OAuthAppWithEncryptedSecret } from './oauth-apps.entities'

const repo = repoFactory(oauthAppEntity)

export const oauthAppsService = {
    async upsert({ platformId, request }: UpsertParams): Promise<OAuthApp> {
        const clientSecret = await encryptUtils.encryptString(request.clientSecret)
        const existing = await repo().findOneBy({ platformId, pieceName: request.pieceName })
        if (isNil(existing)) {
            await repo().insert({
                id: apId(),
                platformId,
                pieceName: request.pieceName,
                clientId: request.clientId,
                clientSecret,
            })
        }
        else {
            await repo().update({ id: existing.id, platformId }, { clientId: request.clientId, clientSecret })
        }
        const saved = await repo().findOneByOrFail({ platformId, pieceName: request.pieceName })
        return toOAuthApp(saved)
    },

    async list({ platformId, limit, cursor }: ListParams): Promise<SeekPage<OAuthApp>> {
        const decodedCursor = paginationHelper.decodeCursor(cursor ?? null)
        const paginator = buildPaginator({
            entity: oauthAppEntity,
            query: {
                limit,
                order: 'DESC',
                orderBy: [{ field: 'created', order: Order.DESC }],
                afterCursor: decodedCursor.nextCursor,
                beforeCursor: decodedCursor.previousCursor,
            },
        })
        const queryBuilder = repo().createQueryBuilder('oauth_app').where({ platformId })
        const { data, cursor: newCursor } = await paginator.paginate(queryBuilder)
        return paginationHelper.createPage<OAuthApp>(data.map(toOAuthApp), newCursor)
    },

    async delete({ id, platformId }: DeleteParams): Promise<void> {
        const existing = await repo().findOneBy({ id, platformId })
        if (isNil(existing)) {
            throw new ActivepiecesError({
                code: ErrorCode.ENTITY_NOT_FOUND,
                params: { entityType: 'OAuthApp', entityId: id },
            })
        }
        await repo().delete({ id, platformId })
    },

    async getWithSecret({ platformId, pieceName }: GetWithSecretParams): Promise<OAuthAppWithSecret | null> {
        const app = await repo().findOneBy({ platformId, pieceName })
        if (isNil(app)) {
            return null
        }
        return {
            ...toOAuthApp(app),
            clientSecret: await encryptUtils.decryptString(app.clientSecret),
        }
    },
}

function toOAuthApp({ id, created, updated, pieceName, platformId, clientId }: OAuthAppWithEncryptedSecret): OAuthApp {
    return { id, created, updated, pieceName, platformId, clientId }
}

type UpsertParams = {
    platformId: string
    request: UpsertOAuth2AppRequest
}

type ListParams = {
    platformId: string
    limit?: number
    cursor?: string
}

type DeleteParams = {
    id: string
    platformId: string
}

type GetWithSecretParams = {
    platformId: string
    pieceName: string
}

export type OAuthAppWithSecret = OAuthApp & {
    clientSecret: string
}
