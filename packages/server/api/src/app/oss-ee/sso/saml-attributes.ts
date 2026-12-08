import { ActivepiecesError, ErrorCode, isNil } from '@activepieces/core-utils'
import { SAMLAttributeMapping } from '@activepieces/shared'

const DEFAULT_KEYS: Record<keyof SAMLAttributeMapping, string[]> = {
    email: ['email', 'emailaddress', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'],
    firstName: ['firstName', 'givenname', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/givenname'],
    lastName: ['lastName', 'surname', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/surname'],
}

const FIELDS: (keyof SAMLAttributeMapping)[] = ['email', 'firstName', 'lastName']

function resolveSamlAttributes({ attributes, attributeMapping }: ResolveParams): ResolvedSamlAttributes {
    if (isNil(attributes)) {
        throw invalid('SAML response has no attributes. Configure attributeMapping or add the email, firstName and lastName attributes on the IdP.')
    }
    const resolved = FIELDS.map((field) => {
        const custom = attributeMapping?.[field]?.trim()
        const keys = isNil(custom) || custom.length === 0 ? DEFAULT_KEYS[field] : [custom, ...DEFAULT_KEYS[field]]
        return { field, value: findValue({ attributes, keys }) }
    })
    const missing = resolved.filter(({ value }) => isNil(value)).map(({ field }) => field)
    if (missing.length > 0) {
        throw invalid(`Missing SAML attributes: ${missing.join(', ')}. Received attributes: ${Object.keys(attributes).join(', ')}. Set attributeMapping on the SAML configuration to map them.`)
    }
    const byField = Object.fromEntries(resolved.map(({ field, value }) => [field, value ?? '']))
    return {
        email: byField['email'] ?? '',
        firstName: byField['firstName'] ?? '',
        lastName: byField['lastName'] ?? '',
    }
}

function findValue({ attributes, keys }: { attributes: SamlAttributeBag, keys: string[] }): string | null {
    for (const key of keys) {
        const entry = Object.entries(attributes).find(([attributeKey]) => matches({ attributeKey, key }))
        const value = normalize(entry?.[1])
        if (!isNil(value)) {
            return value
        }
    }
    return null
}

function matches({ attributeKey, key }: { attributeKey: string, key: string }): boolean {
    if (key.includes('://')) {
        return attributeKey === key
    }
    return attributeKey.toLowerCase() === key.toLowerCase()
}

function normalize(value: SamlAttributeValue | undefined): string | null {
    const single = Array.isArray(value) ? value[0] : value
    if (isNil(single) || typeof single !== 'string') {
        return null
    }
    const trimmed = single.trim()
    return trimmed.length === 0 ? null : trimmed
}

function invalid(message: string): ActivepiecesError {
    return new ActivepiecesError({
        code: ErrorCode.INVALID_SAML_RESPONSE,
        params: { message },
    })
}

export const samlAttributes = { resolveSamlAttributes }

type SamlAttributeValue = string | null | undefined | (string | null | undefined)[]
type SamlAttributeBag = Record<string, SamlAttributeValue>

type ResolveParams = {
    attributes: SamlAttributeBag | null | undefined
    attributeMapping?: SAMLAttributeMapping
}

type ResolvedSamlAttributes = {
    email: string
    firstName: string
    lastName: string
}
