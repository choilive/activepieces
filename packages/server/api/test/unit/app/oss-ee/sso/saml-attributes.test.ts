import { ErrorCode } from '@activepieces/core-utils'
import { samlAttributes } from '../../../../../src/app/oss-ee/sso/saml-attributes'

const { resolveSamlAttributes } = samlAttributes

describe('resolveSamlAttributes', () => {
    it('resolves default keys case-insensitively and flattens arrays', () => {
        expect(resolveSamlAttributes({
            attributes: { Email: ['a@b.com'], GivenName: 'A', surname: ['B'], other: 'x' },
        })).toEqual({ email: 'a@b.com', firstName: 'A', lastName: 'B' })
    })

    it('resolves URI claims', () => {
        expect(resolveSamlAttributes({
            attributes: {
                'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress': 'a@b.com',
                'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/givenname': 'A',
                'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/surname': 'B',
            },
        })).toEqual({ email: 'a@b.com', firstName: 'A', lastName: 'B' })
    })

    it('prefers the custom mapping, falls back to defaults, ignores blank mappings', () => {
        expect(resolveSamlAttributes({
            attributes: { mail: 'm@b.com', email: 'd@b.com', firstName: 'A', lastName: 'B' },
            attributeMapping: { email: 'mail', firstName: '  ', lastName: 'missing' },
        })).toEqual({ email: 'm@b.com', firstName: 'A', lastName: 'B' })
    })

    it('throws listing missing fields and received keys', () => {
        expect(() => resolveSamlAttributes({ attributes: { email: [null], foo: 'x', firstName: '' } })).toThrowError(
            expect.objectContaining({ error: expect.objectContaining({ code: ErrorCode.INVALID_SAML_RESPONSE }) }),
        )
        expect(() => resolveSamlAttributes({ attributes: { foo: 'x' } })).toThrowError(
            expect.objectContaining({ error: expect.objectContaining({ params: { message: expect.stringMatching(/email, firstName, lastName.*foo.*attributeMapping/) } }) }),
        )
        expect(() => resolveSamlAttributes({ attributes: null })).toThrow()
    })
})
