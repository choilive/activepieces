import { createHash } from 'node:crypto'
import { ActivepiecesError, ErrorCode, isNil } from '@activepieces/core-utils'
import { safeHttp } from '@activepieces/server-utils'
import { SAMLAuthnProviderConfig } from '@activepieces/shared'
import * as validator from '@authenio/samlify-node-xmllint'
import * as samlify from 'samlify'

samlify.setSchemaValidator(validator)

const SP_ENTITY_ID = 'Activepieces'
const clientCache = new Map<string, CachedClient>()

async function createLoginUrl({ platformId, config, acsUrl }: CreateLoginUrlParams): Promise<string> {
    const { sp, idp } = await getClient({ platformId, config, acsUrl })
    const { context } = sp.createLoginRequest(idp, 'redirect')
    const url = new URL(context)
    url.searchParams.set('RelayState', platformId)
    return url.toString()
}

async function parseResponse({ platformId, config, acsUrl, samlResponse }: ParseResponseParams): Promise<Record<string, string | string[]>> {
    const { sp, idp } = await getClient({ platformId, config, acsUrl })
    const result = await sp.parseLoginResponse(idp, 'post', { body: { SAMLResponse: samlResponse } })
        .catch((error: unknown) => {
            throw invalid(error instanceof Error ? error.message : 'Invalid SAML response')
        })
    const audience = result.extract.audience
    const audiences = Array.isArray(audience) ? audience : [audience]
    if (!audiences.includes(SP_ENTITY_ID)) {
        throw invalid('SAML response audience does not match')
    }
    return result.extract.attributes ?? {}
}

function invalidate(platformId: string): void {
    clientCache.delete(platformId)
}

// Keyed by a hash of the config so another server's config change never serves a stale client.
async function getClient({ platformId, config, acsUrl }: CreateLoginUrlParams): Promise<Client> {
    const hash = createHash('sha256').update(JSON.stringify({ config, acsUrl })).digest('hex')
    const cached = clientCache.get(platformId)
    if (!isNil(cached) && cached.hash === hash) {
        return cached.client
    }
    const metadata = await loadMetadata(config.idpMetadata)
    const client = buildClient({ metadata, certificate: config.idpCertificate, acsUrl })
    clientCache.set(platformId, { hash, client })
    return client
}

async function loadMetadata(idpMetadata: string): Promise<string> {
    const trimmed = idpMetadata.trim()
    if (!/^https?:\/\//i.test(trimmed)) {
        return trimmed
    }
    const response = await safeHttp.axios.get<string>(trimmed, { timeout: 10000, responseType: 'text' })
    return response.data
}

function buildClient({ metadata, certificate, acsUrl }: { metadata: string, certificate: string, acsUrl: string }): Client {
    const parsedIdp = samlify.IdentityProvider({ metadata })
    const ssoLocation = parsedIdp.entityMeta.getSingleSignOnService(samlify.Constants.namespace.binding.redirect)
    if (typeof ssoLocation !== 'string') {
        throw invalid('IdP metadata has no HTTP-Redirect single sign-on service')
    }
    // The admin-supplied certificate is authoritative for signature verification.
    const idp = samlify.IdentityProvider({
        entityID: parsedIdp.entityMeta.getEntityID(),
        singleSignOnService: [{ Binding: samlify.Constants.namespace.binding.redirect, Location: ssoLocation }],
        signingCert: certificate,
    })
    const sp = samlify.ServiceProvider({
        entityID: SP_ENTITY_ID,
        assertionConsumerService: [{ Binding: samlify.Constants.namespace.binding.post, Location: acsUrl }],
        authnRequestsSigned: false,
        wantAssertionsSigned: true,
    })
    return { sp, idp }
}

function invalid(message: string): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.INVALID_SAML_RESPONSE,
        params: { message },
    })
}

export const samlClient = { createLoginUrl, parseResponse, invalidate, spEntityId: SP_ENTITY_ID }

type Client = {
    sp: samlify.ServiceProviderInstance
    idp: samlify.IdentityProviderInstance
}

type CachedClient = {
    hash: string
    client: Client
}

type CreateLoginUrlParams = {
    platformId: string
    config: SAMLAuthnProviderConfig
    acsUrl: string
}

type ParseResponseParams = CreateLoginUrlParams & {
    samlResponse: string
}
