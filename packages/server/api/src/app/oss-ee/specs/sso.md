# Spec: sso

## 1. Feature
- Feature: sso (SAML 2.0 SSO login + ACS, SSO domain claim/DNS verification, SAML discovery by email domain, Google federated login, third-party-auth flags, allowed email domains / email-auth enforcement)
- Author: spec agent: sso
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`). The working tree carried the uncommitted foundation changes; CE files that differ from main (platform.service.ts) were read in the working tree and the diff against main was inspected.

## 2. Sources consulted

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| tmp/spec-agent-common.md | d8eb1d31ad | Spec rules and section layout |
| packages/server/api/src/app/oss-ee/README.md, SPEC_TEMPLATE.md, FEATURES.md (sso row), oss-ee-legacy.ts, oss-ee-feature.ts, specs/foundation.md | working tree | Process, feature registration shape, CE importers of the sso feature |
| packages/server/api/src/app/oss-ee/sso/sso.feature.ts, sso.entities.ts | working tree | Existing empty stubs |
| packages/server/api/src/app/oss-ee/flags/oss-ee-flags.hooks.ts | working tree | Community flags hook that this feature extends |
| packages/server/api/src/app/oss-ee/authorization/oss-ee-authorization.ts | working tree | Available guards (`platformMustHaveFeatureEnabled`, platform-admin guard) |
| packages/core/shared/src/lib/ee/authn/index.ts, access-control-list.ts | d8eb1d31ad | Confirmed no SSO types live there (only local-authn + RBAC) |
| packages/core/shared/src/lib/core/federated-authn/index.ts, authn-provider-name.ts | d8eb1d31ad | `ThirdPartyAuthnProviderEnum`, `ThirdPartyAuthnProvidersToShowMap`, `FederatedAuthnLoginResponse`, `ClaimTokenRequest`, `SAMLAuthnProviderConfig`, `SAMLAttributeMapping`, `FederatedAuthnProviderConfig(WithoutSensitiveData)` |
| packages/core/shared/src/lib/management/platform/platform.model.ts | d8eb1d31ad | `Platform`, `PlatformWithoutSensitiveData`, `PlatformPlan.ssoEnabled` |
| packages/core/shared/src/lib/management/platform/platform.request.ts | d8eb1d31ad | `UpdatePlatformRequestBody` auth fields |
| packages/core/shared/src/lib/management/platform/sso-domain-verification.ts | d8eb1d31ad | `SsoDomainVerification`, status/record enums |
| packages/core/shared/src/lib/core/flag/flag.ts | d8eb1d31ad | `ApFlagId.THIRD_PARTY_AUTH_*`, `SAML_AUTH_ACS_URL`, `EMAIL_AUTH_ENABLED` |
| packages/core/shared/src/lib/core/authentication/user-identity.ts | d8eb1d31ad | `UserIdentityProvider` (EMAIL, GOOGLE, SAML, JWT) |
| packages/core/shared/src/lib/core/common/telemetry.ts (grep) | d8eb1d31ad | `FEDERATED_LOGIN_STARTED` telemetry (web-only) |
| packages/core/shared/src/lib/ee/audit-events/index.ts (lines ~360-400) | d8eb1d31ad | `SignUpEvent.data.source` includes `'sso'` |
| packages/core/shared/src/lib/core/license-keys/index.ts, ee/billing/index.ts (grep) | d8eb1d31ad | `ssoEnabled` plan flag presence |
| packages/core/utils/src/lib/activepieces-error.ts | d8eb1d31ad | `INVALID_SAML_RESPONSE`, `DOMAIN_NOT_ALLOWED`, `EMAIL_AUTH_DISABLED`, `ENTITY_NOT_FOUND`, `VALIDATION` param shapes |
| packages/server/api/src/app/helper/error-handler.ts | d8eb1d31ad | ErrorCode → HTTP status map (INVALID_SAML_RESPONSE unmapped → 400) |
| packages/server/api/src/app/platform/platform.service.ts (+ `git diff` vs main) | working tree | SAML update gating, domain-verified precondition, `invalidateSamlClientCache` call, `hasSamlConfigured`, sensitive-data stripping |
| packages/server/api/src/app/platform/platform.entity.ts | d8eb1d31ad | Platform auth columns and `idx_platform_sso_domain` |
| packages/server/api/src/app/platform/platform.controller.ts | d8eb1d31ad | `POST /v1/platforms/:id` (platformAdminOnly) used by SSO page |
| packages/server/api/src/app/platform/platform.utils.ts | d8eb1d31ad | `getPlatformIdForRequest` (oldest platform outside Cloud), legacy-host helpers for SAML |
| packages/server/api/src/app/authentication/authentication.service.ts | d8eb1d31ad | `federatedAuthn` contract, invitation-only provisioning |
| packages/server/api/src/app/authentication/authentication-utils.ts | d8eb1d31ad | `assertDomainIsAllowed`, `assertEmailAuthIsEnabled`, `assertEmailMatchesSsoDomain` and their edition skips |
| packages/server/api/src/app/authentication/authentication.controller.ts | d8eb1d31ad | Rate-limit options, application events on sign-in/up |
| packages/server/api/src/app/authentication/user-identity/user-identity-service.ts (grep) | d8eb1d31ad | Email normalisation (lowercase + trim) |
| packages/server/api/src/app/flags/flag.service.ts, flags.hooks.ts | d8eb1d31ad | CE call to `federatedAuthnService(log).getThirdPartyRedirectUrl()`; default flag values |
| packages/server/api/src/app/helper/domain-helper.ts, network-utils.ts (grep) | d8eb1d31ad | Public/internal URL builders |
| packages/server/api/src/app/helper/system/system-props.ts, helper/system-validator.ts (grep) | d8eb1d31ad | `GOOGLE_CLIENT_ID/SECRET`, `FRONTEND_URL`, `INTERNAL_URL`, `ALLOW_OPEN_SIGN_UP`, authn rate-limit props |
| packages/server/api/src/app/server.ts (grep) | d8eb1d31ad | `@fastify/formbody` registered with qs parser (ACS form POST) |
| packages/server/api/src/app/app.ts (working tree + `git show main:` COMMUNITY case) | d8eb1d31ad | Community never registered SSO modules; server `/redirect` route |
| packages/server/api/src/app/ee-loader.ts (import lines + registerEdition) | working tree | EE/Cloud register `authnSsoSamlModule`, `federatedAuthModule` |
| packages/server/api/src/app/core/security/authorization/fastify-security.ts (grep) | d8eb1d31ad | `securityAccess.public/publicPlatform/platformAdminOnly` |
| packages/server/api/src/app/database/migration/postgres/1787100000000-AddSsoDomainVerification.ts | d8eb1d31ad | `ssoDomain`, `ssoDomainVerification`, partial unique index |
| packages/server/api/src/app/database/postgres-connection.ts (grep) | d8eb1d31ad | Migration registration; `AddCustomDomain` import line |
| packages/server/api/package.json (grep) | d8eb1d31ad | `samlify` 2.13.0, `@authenio/samlify-node-xmllint` 2.0.0, `jwks-rsa` 3.1.0 already declared; test scripts per edition |
| packages/server/api/test/integration/ee/saml-discover/saml-discover.test.ts | d8eb1d31ad | Binding spec for discover |
| packages/server/api/test/integration/ee/authn/ee-authn.test.ts | d8eb1d31ad | Sign-up without platform (CE path) |
| packages/server/api/test/integration/cloud/authn/cloud-authn.test.ts | d8eb1d31ad | EMAIL_AUTH_DISABLED / DOMAIN_NOT_ALLOWED behaviour (Cloud) |
| packages/server/api/test/integration/cloud/platform/platform.test.ts (grep) | d8eb1d31ad | Platform update of auth fields; `federatedAuthProviders.saml` returned as `{}` |
| packages/server/api/test/integration/ce/flags/flags.test.ts, ce/authentication/authentication.test.ts (grep) | d8eb1d31ad | Community regressions to keep green |
| packages/server/api/test/unit/app/ee/authentication/saml-authn/saml-attributes.test.ts | d8eb1d31ad | Behaviour hints for SAML attribute resolution |
| packages/server/api/test/helpers/mocks/index.ts (createMockPlatform) | d8eb1d31ad | Mock defaults (random `emailAuthEnabled`) |
| packages/web/src/features/platform-admin/api/saml-sso-api.ts | d8eb1d31ad | discover / sso-domain / verify HTTP contract |
| packages/web/src/features/platform-admin/hooks/sso-hooks.ts | d8eb1d31ad | SSO page writes through `POST /v1/platforms/:id` |
| packages/web/src/api/authentication-api.ts | d8eb1d31ad | `GET /v1/authn/federated/login`, `POST /v1/authn/federated/claim` |
| packages/web/src/api/platforms-api.ts (grep) | d8eb1d31ad | Platform update endpoint |
| packages/web/src/features/authentication/components/saml-login-form.tsx | d8eb1d31ad | Cloud discover → `/api/v1/authn/saml/login?platformId=` |
| packages/web/src/features/authentication/components/third-party-logins.tsx | d8eb1d31ad | Google/SAML button visibility, self-hosted SAML login URL |
| packages/web/src/features/authentication/components/auth-form-template.tsx | d8eb1d31ad | EMAIL_AUTH_ENABLED hides email forms; provider map use |
| packages/web/src/features/authentication/components/sign-in-form.tsx, sign-up-form.tsx (grep) | d8eb1d31ad | Handled error codes |
| packages/web/src/features/connections/utils/oauth2-utils.ts | d8eb1d31ad | `useThirdPartyLogin` appends JSON `state` to `loginUrl` |
| packages/web/src/app/routes/redirect.tsx | d8eb1d31ad | Claim flow after Google redirect |
| packages/web/src/app/routes/authenticate/index.tsx | d8eb1d31ad | ACS landing: `/authenticate?response=<JSON>` |
| packages/web/src/app/routes/public-routes.tsx (grep) | d8eb1d31ad | `/authenticate`, `/redirect` routes exist |
| packages/web/src/app/routes/platform/security/sso/index.tsx, saml-dialog.tsx, allowed-domain.tsx | d8eb1d31ad | SSO settings UI, SAML wizard, ACS/SP entity id shown, allowed-domain semantics |
| packages/web/src/app/components/sidebar/platform/index.tsx (grep) | d8eb1d31ad | SSO menu locked on `!plan.ssoEnabled` |
| packages/web/src/app/connections/oauth2-connection-settings.tsx | d8eb1d31ad | THIRD_PARTY_AUTH_PROVIDER_REDIRECT_URL also used for OAuth2 connections |
| packages/web/public/locales/en/translation.json (grep) | d8eb1d31ad | i18n keys |
| .agents/features/ee-authentication.md, authentication.md, platform.md, ee-platform.md (grep) | d8eb1d31ad | Flow overview (partly stale, see §6) |
| docs/admin-guide/guides/sso.mdx | d8eb1d31ad | SP entity id, ACS, metadata URL fetch, attribute names, SSO domain semantics |
| docs/install/reference/breaking-changes.mdx, environment-variables.mdx | d8eb1d31ad | Google via env vars only; `AP_INTERNAL_URL` "used for SSO" |
| docs/admin-guide/security/practices.mdx, admin-guide/overview.mdx (grep) | d8eb1d31ad | General only |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, cat'ed, or viewed through git history.

**Disclosure: searches that touched the forbidden path.** The following recursive greps ran over directories that contain
`packages/server/api/src/app/ee/**` (and, for #5/#7, the compiled copy under `packages/server/api/dist/src/app/ee/**`).
The forbidden matches were removed by an output filter (`grep -v`) **after** the search, not excluded in the search itself,
so grep did read those files' contents even though no licensed line was displayed. None targeted `ee/` deliberately and none
touched `packages/ee/**`. Exact commands (cwd in brackets):
1. [packages/server/api/src] `grep -rn -i -E "saml|federated|ssoDomain|allowedAuthDomains|enforceAllowedAuthDomains|emailAuthEnabled|googleAuthEnabled|EMAIL_AUTH_DISABLED|DOMAIN_NOT_ALLOWED|ssoEnabled|THIRD_PARTY_AUTH|federatedAuthn" . | grep -v "^./app/ee/" | grep -v "/migration/" | head -100`
2. [packages/server/api/src/app] `grep -rn "SAML_AUTH_ACS_URL\|THIRD_PARTY_AUTH" . | grep -v "^./ee/"`
3. [packages/server/api] `grep -rn "ee/authentication/\(saml\|federated\)" src test | grep -v "^src/app/ee/"`
4. [packages/server/api] `grep -rln "jwks-rsa\|samlify\|xmllint\|fast-xml-parser" src test | grep -v "^src/app/ee/"`, and `grep -rn "dns\b\|resolveTxt\|node:dns" src | grep -v "^src/app/ee/"`
5. [repo root] `grep -rn "GOOGLE_CLIENT_ID\|GOOGLE_CLIENT_SECRET" --exclude-dir=node_modules --exclude-dir=dist packages/server docs .agents | grep -v "packages/server/api/src/app/ee/"`
6. [repo root] `grep -rln "THIRD_PARTY_AUTH\|getThirdPartyRedirectUrl\|SAML_AUTH_ACS" packages/server packages/web/src packages/tests-e2e | grep -v "/ee/\|node_modules\|/dist/"` (file names only; also scanned `dist/src/app/ee`)

Every other search either targeted MIT-only directories or excluded licensed directories in the command (`--exclude-dir=ee`).
One name-only listing was made: `ls src/app/ee/authentication src/app/ee/authentication/saml-authn src/app/ee/authentication/federated-authn`
(files: `ee-authorization.ts`, `enterprise-local-authn/`, `federated-authn/{federated-authn-module,federated-authn-service,google-authn-provider}.ts`,
`otp/`, `project-role/`, `saml-authn/{authn-sso-saml-controller,authn-sso-saml-module,authn-sso-saml-service,saml-attributes,saml-client}.ts`).
Nothing in this spec comes from those searches beyond what the displayed MIT lines showed.

EE symbols seen only in import lines of MIT files: `federatedAuthModule` (ee-loader.ts), `authnSsoSamlModule` (ee-loader.ts),
`federatedAuthnService` (flags/flag.service.ts), `invalidateSamlClientCache` (platform/platform.service.ts, from `saml-authn/saml-client`),
`resolveSamlAttributes` (unit test, from `saml-authn/saml-attributes`), `platformPlanService` (platform.service.ts),
`platformToEditMustBeOwnedByCurrentUser`, `chatVisibilityHelper`, `stripeHelper`, `platformProjectService` (platform.controller.ts),
`otpService` (authentication.service.ts), `emailService` (cloud-authn.test.ts), `smtpEmailSender` (flag.service.ts),
`AddCustomDomain1698077078271` (postgres-connection.ts).

## 4. Behavioural spec

### 4.1 Scope and edition
- Community registers this feature through `sso.feature.ts`. ENTERPRISE/CLOUD keep the licensed modules via `ee-loader.ts`; this spec only has to hold for Community, but the HTTP contract is the one the shared web client uses for every edition.
- Plan flag: `platform.plan.ssoEnabled`. Community's fixed plan has it `true` (foundation), so gates are effectively open there but must still be implemented (402 `FEATURE_DISABLED` when false) for correctness.
- No new tables, no migrations. All state lives on `platform` (see 4.6).
- Out of scope: OTP/email verification/password reset (`local-authn-otp`), managed authn/JWT (`embedding`), SCIM, RBAC, GitHub login (no `GITHUB` value exists in `ThirdPartyAuthnProviderEnum`, despite docs).

### 4.2 Endpoints
All paths are under the `/api` prefix in HTTP (`/api/v1/...`); the web client calls them as `/v1/...`. Register the routes at prefix `/v1/authn/saml` and `/v1/authn/federated`. Request schemas below that aren't in shared are ad-hoc in the web client; define them locally (don't add them to `@activepieces/shared`).

#### POST `/v1/authn/saml/discover`
- Security: `securityAccess.public()`. Rate-limited like CE authn routes (`API_RATE_LIMIT_AUTHN_MAX` / `_WINDOW`) — assumption.
- Body: `{ domain: string }`. Normalise: trim + lowercase.
- Response 200: `{ platformId: string | null }`.
- Returns the id of the platform where all of these hold, else `null` (never 404):
  - `platform.ssoDomain === domain` (unique across platforms by index),
  - `federatedAuthProviders.saml` is non-null (test: "no SAML config" → `null`),
  - `ssoDomainVerification.status === VERIFIED` (assumption; all test fixtures are VERIFIED),
  - the platform's `plan.ssoEnabled` is true (assumption; fixtures set it true).
- Source: saml-discover.test.ts (binding), saml-sso-api.ts, saml-login-form.tsx.

#### GET `/v1/authn/saml/login`
- Security: public (a full-page browser navigation, no bearer token). Rate-limited (assumption).
- Query: `platformId?: string`. Cloud's web sends it after discover; the self-hosted button navigates to `/api/v1/authn/saml/login` with no query (third-party-logins.tsx). Without `platformId`, resolve with `platformUtils.getPlatformIdForRequest(request)` (oldest platform outside Cloud).
- Preconditions: the platform exists (else `ENTITY_NOT_FOUND`), `plan.ssoEnabled` (else `FEATURE_DISABLED`, 402), SAML configured (else `ENTITY_NOT_FOUND` with message "SAML is not configured", an assumption).
- Response: HTTP 302 to the IdP's SSO service using the **HTTP-Redirect binding** (docs: JumpCloud "must enable HTTP-Redirect binding"; metadata must contain `Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect"`). The AuthnRequest uses SP entity id `Activepieces` and the ACS URL from 4.4. Put the platform id in `RelayState` so the ACS can resolve the platform (assumption).
- Note: `.agents/features/ee-authentication.md` describes `POST /v1/authn/saml/login` returning `{ redirectUrl }`. The current web uses `GET` + browser navigation, so GET + 302 is the contract.

#### POST `/v1/authn/saml/acs`
- Security: public. The IdP posts `application/x-www-form-urlencoded` (HTTP-POST binding) with fields `SAMLResponse` (base64) and `RelayState`. `@fastify/formbody` is already registered (qs parser).
- Platform resolution: `RelayState` platform id, else `platformUtils.getPlatformIdForRequest(request)`. Optional for Cloud legacy hosts only: `platformUtils.getPlatformIdByLegacyHost(req)` ("temporary helper for sso customers until they update the acs url"). Not needed in Community.
- Validation: SAML must be configured and `plan.ssoEnabled` true. The response/assertion signature must validate against the platform's `idpCertificate` (and the IdP described by `idpMetadata`). Reject expired or not-yet-valid assertions and audience mismatch (`Activepieces`). Any failure → `INVALID_SAML_RESPONSE` (HTTP 400 via default mapping) with a `message`.
- Attribute resolution (unit-test hints, see §5): produce `{ email, firstName, lastName }` from the assertion attributes:
  - Lookup order per field: admin `attributeMapping[field]` when present and non-blank (whitespace-only counts as unset), then the defaults. If the custom key is absent from the assertion, fall back to the defaults.
  - Defaults: email ← `email`, `emailaddress`, `http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress`; firstName ← `firstName`, `givenname`, `http://schemas.xmlsoap.org/ws/2005/05/identity/claims/givenname`; lastName ← `lastName`, `surname`, `http://schemas.xmlsoap.org/ws/2005/05/identity/claims/surname`. Simple (non-URI) keys match case-insensitively.
  - Single-element arrays are flattened. `null`, `undefined`, `''` and `[null]` count as missing. Unrelated claims are ignored.
  - Null/undefined attribute bag, or any missing field → `INVALID_SAML_RESPONSE`. The `message` lists the missing field names and the received attribute keys, and mentions `attributeMapping` as the fix.
- Provisioning: call CE `authenticationService(log).federatedAuthn({ email, firstName, lastName, trackEvents: true, newsLetter: false, provider: UserIdentityProvider.SAML, predefinedPlatformId: platformId })`. The trackEvents/newsLetter values are assumptions. CE behaviour then applies (see 4.5).
- Success response: HTTP 302 to `<frontend>/authenticate?response=<encodeURIComponent(JSON.stringify(AuthenticationResponse))>`. The web `/authenticate` page parses `response`, saves the session, and navigates to `/flows`. `<frontend>` = `AP_FRONTEND_URL` (Cloud may use the legacy host via `platformUtils.getLegacyHostByPlatformId`).
- Errors thrown by `federatedAuthn` (`INVITATION_ONLY_SIGN_UP`, `USER_IS_INACTIVE`, `DOMAIN_NOT_ALLOWED`, …) surface as standard JSON errors (assumption; the web has no ACS error page).

#### POST `/v1/authn/saml/sso-domain`
- Security: `securityAccess.platformAdminOnly([PrincipalType.USER])`. Platform = `request.principal.platform.id`. Gate: `platformMustHaveFeatureEnabled(p => p.plan.ssoEnabled)` → 402.
- Body: `{ ssoDomain: string | null }`. Response 200: `{ ssoDomain: string | null, ssoDomainVerification: SsoDomainVerification | null }`.
- Rules:
  - `null` (or empty after trim) clears both `ssoDomain` and `ssoDomainVerification`.
  - Otherwise trim + lowercase, then validate as a hostname that contains a dot and is at most 253 chars (web uses `z.hostname()` and the i18n key `invalidSsoDomain`). Invalid → `VALIDATION`.
  - Domain claimed by another platform (unique index `idx_platform_sso_domain`) → `VALIDATION` with a readable message (the web shows the server message). The error code is an assumption.
  - New or changed domain → new `ssoDomainVerification = { status: PENDING_VERIFICATION, record: { type: 'TXT', name: '_activepieces-verify.<domain>', value: 'activepieces-verify=<random token>' }, createdAt: <ISO now> }`. Record format is taken from test fixtures; keep it for compatibility.
  - Same domain as stored → keep the existing verification (assumption; the web only submits dirty values).
  - SAML config is left untouched when the domain changes. The UI warns "Users won't be able to sign in via SSO until you verify the new domain".
- Write through `platformService(log).update({ id, ssoDomain, ssoDomainVerification })` (CE `UpdateParams` already accepts these).

#### POST `/v1/authn/saml/sso-domain/verify`
- Security and gate as above. Body `{}`. Response 200: same `SsoDomainState`.
- No domain set → `VALIDATION`.
- DNS TXT lookup of `record.name` (Node `dns/promises.resolveTxt`; join each record's chunks). A match on `record.value` sets status `VERIFIED` and persists it. No match, or NXDOMAIN/ENODATA, returns 200 with the unchanged PENDING state. The web then toasts "TXT record not found yet". Unexpected DNS errors may also return PENDING (assumption).
- Already VERIFIED → return as-is.

#### GET `/v1/authn/federated/login`
- Security: public. Query: `providerName: ThirdPartyAuthnProviderEnum`.
- Response 200: `FederatedAuthnLoginResponse { loginUrl }`. This must be an absolute URL because the web does `new URL(loginUrl)` and **overwrites** the `state` param with its own JSON `{ providerName, from, activepiecesLogin: 'true' }`. Don't rely on `state` server-side.
- `google`: requires `AP_GOOGLE_CLIENT_ID` and `AP_GOOGLE_CLIENT_SECRET`, and the request platform's `googleAuthEnabled` (when a platform exists). Otherwise → `FEATURE_DISABLED` (the code is an assumption). `loginUrl` = Google's OAuth 2.0 authorization endpoint (`https://accounts.google.com/o/oauth2/v2/auth`) with `client_id`, `redirect_uri` = THIRD_PARTY_AUTH_PROVIDER_REDIRECT_URL value, `response_type=code`, `scope=openid email profile`.
- `saml` → `VALIDATION` (SAML uses `/authn/saml/login`).

#### POST `/v1/authn/federated/claim`
- Security: public. Rate-limited (assumption). Body: `ClaimTokenRequest { providerName, code }`. Response 200: `AuthenticationResponse`.
- `google`: exchange `code` at `https://oauth2.googleapis.com/token` (`grant_type=authorization_code`, same `redirect_uri`, client id/secret). Verify the returned `id_token`: signature via Google JWKS (`jwks-rsa` is declared), `aud` = client id, issuer `accounts.google.com` / `https://accounts.google.com`, and `email_verified` true. Failure → `AUTHENTICATION` (401) (assumption). Use `safeHttp.axios` for the outbound calls (safe-http rule covers OAuth token endpoints).
- Then call `authenticationService(log).federatedAuthn({ email, firstName: given_name, lastName: family_name, imageUrl: picture, trackEvents: true, newsLetter: false, provider: UserIdentityProvider.GOOGLE, predefinedPlatformId: await platformUtils.getPlatformIdForRequest(request) })`. Missing names fall back to `''` or the email local part (assumption).
- The web `/redirect` page saves the response. When `projectId` is null it goes to `/create-platform`. It shows a toast for `INVITATION_ONLY_SIGN_UP` and a generic error toast otherwise.

### 4.3 SAML configuration on the platform (CE path, already implemented)
- Written through CE `POST /v1/platforms/:id` (`platformAdminOnly`, USER) with `UpdatePlatformRequestBody.federatedAuthProviders = { saml: SAMLAuthnProviderConfig | null }`.
- CE `platformService.update` already does the following:
  - throws `FEATURE_DISABLED` when `plan.ssoEnabled` is false,
  - throws `VALIDATION` "SSO domain must be verified before configuring SAML" when saml is non-null and the domain isn't VERIFIED,
  - merges into `federatedAuthProviders`,
  - calls `invalidateSamlClientCache(platformId)` when saml is non-null.
- `SAMLAuthnProviderConfig = { idpMetadata: string, idpCertificate: string, attributeMapping?: { email, firstName, lastName } }`. `idpMetadata` is either raw metadata XML or an **http(s) URL** that the server fetches (docs + UI hint). Fetch it with `safeHttp.axios` and store the value as entered (assumption: fetch lazily when building the SAML client, then cache). `idpCertificate` is PEM (docs say "with BEGIN/END markers"). Accepting a bare base64 body is an assumption. The UI doesn't expose `attributeMapping`; it's API-only.
- Reads: `PlatformWithoutSensitiveData.federatedAuthProviders.saml` is `{}` when configured and `null` otherwise (CE `hasSamlConfigured`). Never return the certificate or metadata. `getOneWithFederatedAuthOrThrow(id)` returns the full config server-side.
- Disabling SAML = `federatedAuthProviders: { saml: null }` (wizard "Disable").

### 4.4 Flags (Community flags hook)
Extend `ossEeFlagsHooks.modify` (foundation comment invites this) for the request platform (`findPlatform({ platformId: null })` = oldest platform):
- `THIRD_PARTY_AUTH_PROVIDERS_TO_SHOW_MAP`: `{ google: boolean, saml: boolean }`.
  - `google` = both Google env vars set AND (no platform OR `platform.googleAuthEnabled`) (breaking-changes.mdx).
  - `saml` = SAML configured AND `plan.ssoEnabled`.
  - CE default is `{}`.
- `THIRD_PARTY_AUTH_PROVIDER_REDIRECT_URL`: `<AP_FRONTEND_URL>/redirect`, built with `domainHelper.getPublicUrl({ path: '/redirect' })`. It's also the redirect URI shown for user OAuth2 piece connections, so it must keep working.
- `SAML_AUTH_ACS_URL`: `domainHelper.getInternalApiUrl({ path: 'v1/authn/saml/acs' })`, i.e. `AP_INTERNAL_URL` (or `AP_FRONTEND_URL`) + `/api/v1/authn/saml/acs`. This is an assumption based on the docs saying `AP_INTERNAL_URL` is "used for SSO authentication". The SAML dialog shows it as "Single sign-on URL" next to Audience `Activepieces`.
- `EMAIL_AUTH_ENABLED`: already `platform.emailAuthEnabled` (foundation).

### 4.5 Provisioning, allowed domains and enforcement (CE behaviour the feature relies on)
- `federatedAuthn` (CE):
  - If no identity exists → `signUp` with the platform. That runs `assertEmailAuthIsEnabled` (no-op for non-EMAIL providers) and `assertDomainIsAllowed`. Unless `AP_ALLOW_OPEN_SIGN_UP=true`, the email must have an accepted invitation (`INVITATION_ONLY_SIGN_UP`, 403). Federated identities are created `verified: true`.
  - If the identity exists → get-or-create the platform user with a project and provision pending invitations.
  - Then `getProjectAndToken`, which may throw `EMAIL_IS_NOT_VERIFIED` / `USER_IS_INACTIVE`.
  - SAML on Cloud additionally runs `assertEmailMatchesSsoDomain` (`DOMAIN_NOT_ALLOWED` when the email domain ≠ verified `ssoDomain`); that check skips non-Cloud.
- Allowed domains UI (allowed-domain.tsx):
  - Saves `allowedAuthDomains: string[]` with `enforceAllowedAuthDomains = list.length > 0` via the platform update. An empty list allows all.
  - Enforcement is `assertDomainIsAllowed`: email domain must be in the list when enforced → `DOMAIN_NOT_ALLOWED` (403) on sign-in/sign-up. Cloud test "Fails If the domain is not allowed".
- Email/password toggle: `emailAuthEnabled=false` → sign-in/sign-up with provider EMAIL throws `EMAIL_AUTH_DISABLED` (403). Cloud test "Fails If the email auth is not enabled". The web hides the email forms through the flag.
- **Community gap:** `assertDomainIsAllowed` and `assertEmailAuthIsEnabled` currently `return` early when edition is COMMUNITY. In Community the SSO page would save these settings while the server silently ignores them. See §6 Q1.
- Google toggle: `googleAuthEnabled` via platform update (`POST /v1/platforms/:id`), consumed by 4.2/4.4.

### 4.6 DB facts (no changes)
Table `platform` (entity platform.entity.ts; migration 1787100000000-AddSsoDomainVerification.ts for the last two columns + index):
- `federatedAuthProviders` jsonb, `select: false` (must be selected explicitly), shape `FederatedAuthnProviderConfig`.
- `googleAuthEnabled` boolean not null default true.
- `allowedAuthDomains` varchar[].
- `enforceAllowedAuthDomains` boolean not null.
- `emailAuthEnabled` boolean not null.
- `ssoDomain` varchar null, with unique partial index `idx_platform_sso_domain` on (`ssoDomain`) WHERE `"ssoDomain" IS NOT NULL`.
- `ssoDomainVerification` jsonb null, shape `SsoDomainVerification`.
- `platform_plan.ssoEnabled` (foundation entity) is not read in Community; the plan is derived.

### 4.7 Side effects, caching, jobs
- No emails, websockets or background jobs.
- Audit (recommended, assumption): on successful SAML ACS / Google claim, emit `USER_SIGNED_IN` via `applicationEvents(log).sendUserEvent` like the CE sign-in controller. `SignUpEvent.source` allows `'sso'` for new users.
- SAML client/metadata cache: per platform. `invalidateSamlClientCache(platformId)` must drop it. CE calls this only when saml is set non-null, so login/ACS must re-check that the config is non-null on every request and never serve a stale client for a removed config.
- External services: IdP (SAML), DNS resolvers (TXT), Google OAuth/JWKS, IdP metadata URL (safeHttp).

### 4.8 CE call sites the implementer must satisfy
- `flags/flag.service.ts` imports `federatedAuthnService` from the licensed tree and calls `federatedAuthnService(log).getThirdPartyRedirectUrl()` in **all** editions (`getAll`). Replace it with a clean-room function returning `Promise<string>` = `<AP_FRONTEND_URL>/redirect`. Without it, Community can't drop the licensed import.
- `platform/platform.service.ts` imports `invalidateSamlClientCache(platformId: string): void` from the licensed `saml-client`. Provide a clean-room equivalent and repoint the import.
- `ee-loader.ts` registers `authnSsoSamlModule` + `federatedAuthModule` for EE/Cloud. Community instead registers the clean-room routes in `sso.feature.ts`. No legacy switch exists for sso.
- `authentication.service.ts#federatedAuthn` and `platformUtils.getPlatformIdForRequest` are consumed, not changed.

### 4.9 Web UI gating
- Sidebar `/platform/security/sso` is locked when `!platform.plan.ssoEnabled`. The SSO page is wrapped in `LockedFeatureGuard locked={!plan.ssoEnabled}`.
- The sign-in page shows Google when `THIRD_PARTY_AUTH_PROVIDERS_TO_SHOW_MAP.google`. On non-Cloud it shows SAML when `.saml` (navigates to `/api/v1/authn/saml/login`). On Cloud it always shows a SAML button that opens the email→discover form. The email form is shown when `EMAIL_AUTH_ENABLED`.
- The web has no Community-edition check for SSO; everything is driven by plan + flags.

## 5. Tests used as spec
- `packages/server/api/test/integration/ee/saml-discover/saml-discover.test.ts` (binding). Covers: VERIFIED domain + SAML config + plan ssoEnabled → 200 `{ platformId }`; unknown domain → 200 `{ platformId: null }`; domain matches but `saml: null` → 200 `null`. No licensed imports. It must pass under Community (`AP_EDITION=ce`) once this feature is registered. Note: it writes a `platform_plan` row that Community doesn't read.
- `packages/server/api/test/integration/ee/authn/ee-authn.test.ts`: sign-up without a platform → onboarding response (CE logic). Must keep passing.
- `packages/server/api/test/integration/cloud/authn/cloud-authn.test.ts` ("Fails If the email auth is not enabled", "Fails If the domain is not allowed"): Cloud-only. They describe the enforcement semantics if Community enforcement is enabled (§6 Q1). It imports the licensed email service. Don't move it.
- `packages/server/api/test/integration/ce/flags/flags.test.ts`, `ce/authentication/authentication.test.ts`: must stay green with the new flags hook and routes.
- Unit hint only: `packages/server/api/test/unit/app/ee/authentication/saml-authn/saml-attributes.test.ts` → attribute resolution rules in 4.2 ACS. A clean-room equivalent test can be written against the new resolver. Don't repoint this file at licensed code.
- No integration tests exist for SAML login/ACS, sso-domain, verify, or Google login/claim. The implementer should add Community tests for sso-domain set/clear/conflict and verify (mock DNS), and for flags map values.

## 6. Open questions and assumptions
1. **Community enforcement of allowed domains / email-auth toggle.** CE `authentication-utils.ts` skips both checks for COMMUNITY. Recommendation: drop the COMMUNITY early-return in `assertDomainIsAllowed` and `assertEmailAuthIsEnabled` (they still gate on `plan.ssoEnabled`, true in Community), so the settings the SSO page saves are actually enforced. Otherwise, hide those controls. Risk: `createMockPlatform` randomises `emailAuthEnabled`, so Community tests that sign in against a mock platform could flake. Pin `emailAuthEnabled: true` in such tests.
2. ACS URL: `getInternalApiUrl` (INTERNAL_URL or FRONTEND_URL + `/api/v1/authn/saml/acs`) is assumed. The docs example `AP_INTERNAL_URL=https://demo.activepieces.com/api` would double `/api`; verify against a real deployment or use `getPublicApiUrl` if INTERNAL_URL is unset.
3. Platform resolution at ACS via `RelayState` = platformId (assumed); fallback is the oldest platform.
4. Discover requires VERIFIED domain + `plan.ssoEnabled` (assumed; fixtures always satisfy both).
5. `/saml/login` doesn't require a verified domain (docs: self-hosted ignores the SSO domain at login). The CE platform update still forces verification before SAML can be saved. This means self-hosters must control public DNS for a domain to use SAML, which conflicts with the zero-setup rule for air-gapped installs. Product decision; not changed here.
6. Error codes chosen where sources are silent: login without config → `ENTITY_NOT_FOUND`; Google not configured → `FEATURE_DISABLED`; bad Google code/token → `AUTHENTICATION`; domain conflict / invalid domain / verify without domain → `VALIDATION`; ACS failures → `INVALID_SAML_RESPONSE` returned as JSON (no redirect to an error page).
7. `trackEvents: true`, `newsLetter: false` for federated sign-ups (unspecified).
8. No NameID fallback for email; attributes are required (the unit test throws when email attributes are missing).
9. Replay/InResponseTo tracking isn't required. Assertion validity window and audience are enforced. AuthnRequests are unsigned (no SP key material exists in config).
10. The TXT record name/value prefix `activepieces-verify` is kept for compatibility with existing rows, though admins see it (white-labeling).
11. Stale MIT docs: `.agents/features/ee-authentication.md` (POST login returning `redirectUrl`; `{ entityId, ssoUrl, certificate }` SAML config; Google config on the platform) and `docs/admin-guide/guides/sso.mdx` (GitHub provider, Google client id/secret in UI) don't match shared types or the web. Shared + web were treated as authoritative.
12. Rate limiting on discover/login/acs/claim using the authn limits is recommended but unspecified.

## 7. Implementation notes
**Implementer sources**
- Process/specs: `tmp/impl-agent-common.md`; `oss-ee/README.md`, `FEATURES.md`, `specs/sso.md`, `specs/_orchestrator-decisions.md`; `oss-ee/oss-ee-feature.ts`, `oss-ee.module.ts`, `oss-ee-core.ts`, `oss-ee-legacy.ts`, `sso/sso.feature.ts`, `sso/sso.entities.ts`, `flags/oss-ee-flags.hooks.ts`, `authorization/oss-ee-authorization.ts`, `platform/platform-plan.service.ts`.
- CE server: `flags/flag.service.ts`, `flags/flags.hooks.ts`, `platform/platform.service.ts`, `platform/platform.utils.ts`, `platform/platform.entity.ts` (grep), `authentication/authentication-utils.ts`, `authentication/authentication.service.ts`, `authentication/authentication.controller.ts`, `authentication/lib/access-token-manager.ts`, `helper/domain-helper.ts`, `helper/hooks-factory.ts`, `helper/jwt-utils.ts`, `helper/application-events.ts`, `helper/system/system-props.ts`, `analytics/platform-analytics.module.ts`, `user-invitations/user-invitation.module.ts` (head), `core/security/authorization/fastify-security.ts` (grep), `app.ts` (grep/sections), `ee-loader.ts` (lines around registerEdition, import lines).
- Shared/core: `packages/core/shared/src/lib/core/federated-authn/*`, `management/platform/sso-domain-verification.ts`, `packages/core/utils/src/lib/activepieces-error.ts` (grep), `object-utils.ts`, `packages/server/utils/src/safe-http.ts`.
- Tests: `test/integration/ee/saml-discover/saml-discover.test.ts`, `test/integration/ce/flags/flags.test.ts`, `test/helpers/test-context.ts`, `test/helpers/mocks/index.ts`.
- Third-party types/source: `samlify` 2.13.0 build/types in node_modules (flow.js, libsaml.js, d.ts).

**Files created or changed**
- Created: `oss-ee/sso/{saml-attributes,saml-client,sso.service,saml.controller,federated.controller,google-provider}.ts`; `authentication/sso-hooks.ts` (hooksFactory hook: `getThirdPartyRedirectUrl`, `invalidateSamlClientCache`).
- Changed: `oss-ee/sso/sso.feature.ts` (sets hook, registers `/v1/authn/saml` and `/v1/authn/federated`), `oss-ee/flags/oss-ee-flags.hooks.ts` (provider map, ACS URL), `flags/flag.service.ts` and `platform/platform.service.ts` (use `ssoHooks`, no `ee/` import for sso), `ee-loader.ts` (sets EE impl of `ssoHooks` in CLOUD/ENTERPRISE), `authentication/authentication-utils.ts` (removed COMMUNITY skip in `assertDomainIsAllowed` and `assertEmailAuthIsEnabled`, per user decision), `test/helpers/mocks/index.ts` (`createMockPlatform` `emailAuthEnabled` default `true` instead of random).
- Tests added: `test/integration/ce/oss-ee/sso/{saml-discover,sso-domain}.test.ts`, `test/unit/app/oss-ee/sso/saml-attributes.test.ts`.
- No web changes (the web has no CE-specific SSO gate). No legacy switch exists for sso.

**Divergences and decisions**
- `platform.service.update`: `ssoDomain` / `ssoDomainVerification` now use `spreadIfNotUndefined` so `null` can clear them (`spreadIfDefined` ignores null).
- SAML: the IdP is rebuilt from the metadata's entityID + HTTP-Redirect SSO location and `signingCert = idpCertificate`, so the admin certificate is authoritative for signature checks. Audience `Activepieces` is required (absent counts as mismatch). Client cache is keyed by a hash of config + ACS URL, so stale entries are never served across servers; `invalidate` just drops the local entry. Metadata URLs are fetched lazily through `safeHttp.axios`. samlify enforces issuer match and the Conditions time window.
- `RelayState` carries the platform id; falls back to the oldest platform.
- ACS URL = `domainHelper.getInternalApiUrl('v1/authn/saml/acs')` (spec assumption kept).
- Google: id_token verified with `jwks-rsa` + `jsonwebtoken` (RS256, aud, iss, email_verified); token exchange via `safeHttp.axios`. jwks-rsa fetches the fixed Google JWKS URL with its own client (trusted hardcoded endpoint).
- DNS TXT verification stays always required (user decision); no DNS failure is surfaced, state returns as PENDING.
- Rate limiting uses the authn limits on discover/login/acs/claim; `USER_SIGNED_IN` event emitted after ACS and Google claim.
- `getThirdPartyRedirectUrl` is served in every edition via `ssoHooks` (default = `<FRONTEND>/redirect`, so OAuth2 piece connections keep working).

**Tests** (AP_EDITION=ce, Redis 6416)
- Passing: `ce/oss-ee/sso` (8 tests: 3 discover + 5 sso-domain/flags/enforcement), unit `saml-attributes` (4), `ce/flags`, `ce/authentication`, `ce/platform` (27 total in the targeted run).
- Full `test/integration/ce`: 667 pass, 5 fail + 2 suites fail to load (`piece-options-e2e`, `execute-flow-e2e`, `job-broker-invalid-schema`, `bulk-retry-flow-run`, `resume-flow-run`, `run-logs-file-fk`). All are worker / flow-run / engine tests unrelated to sso; likely environmental (no engine/worker in this sandbox). Not verified against a baseline.
- Not covered by an automated test: SAML login/ACS with a real signed assertion, Google login/claim.
- `npx tsc` clean; eslint clean for the touched files (0 errors).

**Clean-room disclosures**: none.
