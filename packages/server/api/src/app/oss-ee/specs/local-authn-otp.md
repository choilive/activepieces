# Spec: local-authn-otp

## 1. Feature
- Feature: local-authn-otp (one-time passwords, email verification, forgot/reset password, `/v1/authn/local/*` endpoints, and the CE authentication hooks they plug into)
- Author: spec agent: local-authn-otp
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`; working branch feat/oss-ee-clean-room)

## 2. Sources consulted
All read at the base commit unless marked "working tree" (untracked foundation files on the branch).

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| tmp/spec-agent-common.md | working tree | Spec author rules and output format |
| packages/server/api/src/app/oss-ee/README.md, SPEC_TEMPLATE.md, specs/foundation.md | working tree | Process, section layout, foundation services (email, flags, authorization) |
| packages/server/api/src/app/oss-ee/local-authn-otp/local-authn-otp.feature.ts, local-authn-otp.entities.ts | working tree | Existing empty stubs this feature fills |
| packages/server/api/src/app/oss-ee/oss-ee-legacy.ts, oss-ee.module.ts / oss-ee-entities.ts (grep only) | working tree | Legacy switches; stubs already wired into registries |
| packages/server/api/src/app/oss-ee/helper/email/email-service.ts | working tree | Foundation `ossEeEmailService.send({ platformId, to, template, variables })`, templates `verify-email` / `reset-password`, no-op without SMTP |
| packages/server/api/src/app/oss-ee/flags/oss-ee-flags.hooks.ts (grep) | working tree | Foundation already serves `EMAIL_AUTH_ENABLED` from `platform.emailAuthEnabled ?? true` |
| packages/server/api/src/app/ee-loader.ts (import lines + `registerEdition` body) | working tree | `otpModule` and `enterpriseLocalAuthnModule` are registered in CLOUD and ENTERPRISE; `OtpEntity` is a licensed entity |
| packages/core/shared/src/lib/ee/otp/otp-model.ts, otp-type.ts, otp-requests.ts, index.ts | d8eb1d31ad | `OtpModel`, `OtpState`, `OtpType`, `CreateOtpRequestBody` |
| packages/core/shared/src/lib/ee/authn/index.ts, enterprise-local-authn/requests.ts, enterprise-local-authn/index.ts | d8eb1d31ad | `VerifyEmailRequestBody`, `ResetPasswordRequestBody`, `SignUpAndAcceptRequestBody` |
| packages/core/shared/src/lib/ee/authn/access-control-list.ts | d8eb1d31ad | Out of scope (RBAC); listed because it lives in the hinted folder |
| packages/core/shared/src/lib/ee/audit-events/index.ts (USER_PASSWORD_RESET / USER_EMAIL_VERIFIED parts), mock-event-builder.ts (same cases) | d8eb1d31ad | Audit event names and `AuthenticationEvent` data shape `{ user?: UserMeta }` |
| packages/core/shared/src/lib/core/authentication/dto/sign-up-request.ts | d8eb1d31ad | `SignUpRequest` (base of `SignUpAndAcceptRequestBody`) |
| packages/core/shared/src/lib/core/authentication/user-identity.ts, core/user/user.ts (EmailType/PasswordType) | d8eb1d31ad | `UserIdentity` shape; `PasswordType` = 8..64 chars (not applied to reset) |
| packages/core/utils/src/lib/activepieces-error.ts (grep INVALID_OTP) | d8eb1d31ad | `ErrorCode.INVALID_OTP`, params `{}` |
| packages/server/api/src/app/helper/error-handler.ts (status map) | d8eb1d31ad | INVALID_OTP -> 410 GONE; EMAIL_IS_NOT_VERIFIED / EMAIL_AUTH_DISABLED -> 403 |
| .agents/features/ee-authentication.md | d8eb1d31ad | OTP flow (10-min expiry, 10-min resend prevention), verify/reset behaviour, audit log on both |
| .agents/features/authentication.md | d8eb1d31ad | CE sign-up side effects, edition matrix for OTP vs auto-verify |
| packages/server/api/src/app/authentication/authentication.service.ts | d8eb1d31ad | The only CE call site of the licensed `otpService` (`sendVerificationOrAutoVerify`) |
| packages/server/api/src/app/authentication/authentication-utils.ts | d8eb1d31ad | `assertEmailAuthIsEnabled` / `assertDomainIsAllowed` skip on COMMUNITY; unverified identities get EMAIL_IS_NOT_VERIFIED |
| packages/server/api/src/app/authentication/authentication.controller.ts, authentication.module.ts | d8eb1d31ad | Auth route conventions: `securityAccess.public()`, `API_RATE_LIMIT_AUTHN_*` rate limit, audit event emission via `applicationEvents` |
| packages/server/api/src/app/authentication/user-identity/user-identity-service.ts, user-identity-entity.ts | d8eb1d31ad | `getIdentityByEmail` (lower-case/trim), `verify` (throws AUTHORIZATION if already verified), `updatePassword` (bcrypt + rotates tokenVersion) |
| packages/server/api/src/app/platform/platform.utils.ts | d8eb1d31ad | `getPlatformIdForRequest`: non-Cloud anonymous requests resolve to the oldest platform |
| packages/server/api/src/app/helper/application-events.ts (signatures) | d8eb1d31ad | `sendUserEvent({ platformId, userId?, projectId?, ip? }, { action, data })` |
| packages/server/api/src/app/helper/domain-helper.ts | d8eb1d31ad | `getPublicUrl({ path })` built from `AP_FRONTEND_URL` |
| packages/server/api/src/app/core/security/authorization/fastify-security.ts (excerpt) | d8eb1d31ad | `securityAccess.public()` semantics |
| packages/server/api/src/app/flags/flag.service.ts (SMTP_CONFIGURED excerpt + import line) | d8eb1d31ad | `SMTP_CONFIGURED` flag exists in CE |
| packages/server/api/src/app/database/database-common.ts, pglite-connection.ts (excerpt) | d8eb1d31ad | Base column helpers; tests use `synchronize` from entities, so the entity defines the test schema |
| packages/server/api/src/app/database/migration/postgres/1700396157624-add-otp-entity.ts | d8eb1d31ad | Original `otp` table (CLOUD/EE) |
| packages/server/api/src/app/database/migration/postgres/1701084418793-add-state-to-otp.ts | d8eb1d31ad | `state` column |
| packages/server/api/src/app/database/migration/postgres/1735590074879-AddUserIdentity.ts (otp parts) | d8eb1d31ad | `userId` -> `identityId`, index `idx_otp_identity_id_type`, FK `fk_otp_identity_id` to `user_identity` ON DELETE CASCADE |
| packages/server/api/src/app/database/migration/postgres/1764867709704-UnifyCommunityWithEnterprise.ts (header + otp parts) | d8eb1d31ad | COMMUNITY already gets the final `otp` table, index and FK |
| packages/server/api/src/app/database/postgres-connection.ts (grep) | d8eb1d31ad | OTP migrations are registered |
| packages/server/api/src/assets/emails/verify-email.html, reset-password.html | d8eb1d31ad | Template variables (`setupLink`, branding), subjects, "This link expires in 10 minutes." |
| packages/server/api/package.json (test scripts), vitest.config.ts, vitest.setup.ts | d8eb1d31ad | Which test folders run under which `AP_EDITION`; `check-migrations` drift check runs with AP_EDITION=ce |
| packages/server/api/test/integration/cloud/otp/otp.test.ts | d8eb1d31ad | Binding spec for `POST /v1/otp` |
| packages/server/api/test/integration/cloud/authn/enterprise-local-authn.test.ts | d8eb1d31ad | Binding spec for `/v1/authn/local/verify-email` and `/reset-password` |
| packages/server/api/test/integration/cloud/authn/cloud-authn.test.ts (setup + sign-up/sign-in OTP cases) | d8eb1d31ad | `sendOtp` call shape from sign-up (`platformId: null`), EMAIL_IS_NOT_VERIFIED behaviour |
| packages/server/api/test/integration/ee/authn/ee-authn.test.ts | d8eb1d31ad | EE sign-up returns `verified: true` (auto-verify) |
| packages/server/api/test/integration/ce/authentication/authentication.test.ts (grep) | d8eb1d31ad | CE sign-up returns `verified: true` |
| packages/server/api/test/helpers/mocks/index.ts (`createMockOtp`, `mockBasicUser`, `mockAndSaveBasicSetup` excerpts), helpers/mocks/authn.ts | d8eb1d31ad | Mock OTP shape (6-digit value, `updated` within last 5 min, random state); mock identities default `verified: true` |
| packages/web/src/api/authentication-api.ts | d8eb1d31ad | HTTP contract: `POST /v1/otp`, `POST /v1/authn/local/reset-password`, `POST /v1/authn/local/verify-email` |
| packages/web/src/features/authentication/hooks/auth-hooks.ts | d8eb1d31ad | Mutations and expected response types |
| packages/web/src/features/authentication/components/verify-email.tsx | d8eb1d31ad | Query params `otpcode` + `identityId`; 410 => "expired" UI |
| packages/web/src/features/authentication/components/change-password.tsx | d8eb1d31ad | `/reset-password?otpcode=&identityId=`; any error => "request has expired" |
| packages/web/src/features/authentication/components/reset-password-form.tsx | d8eb1d31ad | Forgot-password form posts `{ email, type: PASSWORD_RESET }`; "If the user exists we'll send you an email" |
| packages/web/src/features/authentication/components/check-email-note.tsx | d8eb1d31ad | Resend button; "resent, if previous one expired" |
| packages/web/src/features/authentication/components/sign-in-form.tsx, sign-up-form.tsx (excerpts) | d8eb1d31ad | "Forgot your password?" hidden on COMMUNITY; EMAIL_IS_NOT_VERIFIED / `verified: false` show CheckEmailNote |
| packages/web/src/features/authentication/components/auth-form-template.tsx (excerpt) | d8eb1d31ad | Email form gated by `EMAIL_AUTH_ENABLED` flag |
| packages/web/src/app/routes/auth-routes.tsx | d8eb1d31ad | Routes `/forget-password`, `/reset-password`, `/verify-email` exist in all editions |
| packages/web/src/lib/api.ts (excerpt) | d8eb1d31ad | These endpoints are called without an auth header (`disallowedRoutes`) |
| packages/web/src/app/routes/platform/security/sso/index.tsx (grep), features/members/components/invite-user/invite-user-dialog.tsx (grep) | d8eb1d31ad | emailAuthEnabled toggle lives in SSO settings; SMTP_CONFIGURED flag usage pattern |
| docs/install/reference/environment-variables.mdx (SMTP section), docs/install/troubleshooting/reset-password.mdx, docs/install/reference/breaking-changes.mdx (grep) | d8eb1d31ad | SMTP env vars; current self-host password reset is manual SQL |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, content-grepped, listed, or viewed through git history. Repo-wide greps were piped through `grep -v "/src/app/ee/"` so no licensed content was printed.

EE symbols seen only in import lines of MIT files:
- `otpService` from `ee/authentication/otp/otp-service` (authentication.service.ts)
- `otpModule` from `ee/authentication/otp/otp-module`, `OtpEntity` from `ee/authentication/otp/otp-entity`, `enterpriseLocalAuthnModule` from `ee/authentication/enterprise-local-authn/enterprise-local-authn-module` (ee-loader.ts)
- `emailService` from `ee/helper/email/email-service` (integration tests, spied on with methods `sendOtp`, `sendInvitation`, `sendIssueCreatedNotification`, `sendQuotaAlert`, `sendTrialReminder`, `sendReminderJobHandler`, `sendExceedFailureThresholdAlert`, `sendProjectMemberAdded`)
- `smtpEmailSender` from `ee/helper/email/email-sender/smtp-email-sender` (flag.service.ts)
- File paths named in `.agents/features/ee-authentication.md` (`ee/authentication/otp/`, `ee/authentication/enterprise-local-authn/`) were seen as prose only.

## 4. Behavioural spec

### 4.1 Edition / registration
- Licensed CLOUD and ENTERPRISE register the OTP module and the enterprise-local-authn module (ee-loader.ts). Community currently registers neither, so in COMMUNITY today `POST /v1/otp` and `/v1/authn/local/*` return 404.
- This feature must register both route groups in COMMUNITY through `localAuthnOtpFeature.register({ app })`, and register the `otp` entity schema via `localAuthnOtpEntities`.
- Plan-flag gating: none. No `platform.plan.*` flag gates OTP, verify-email or reset-password (ee-authentication.md: "OTP flows ... are available in CE"). No 402 path.

### 4.2 Endpoints
All three are public (anonymous) and must use `securityAccess.public()`; the web sends them without a bearer token (`packages/web/src/lib/api.ts` `disallowedRoutes`). Assumption: apply the same rate limit as `/v1/authentication/*` (`API_RATE_LIMIT_AUTHN_MAX` / `API_RATE_LIMIT_AUTHN_WINDOW`). No pagination.

#### POST /api/v1/otp  (create and send an OTP)
- Body: `CreateOtpRequestBody` = `{ email: string, type: OtpType }`.
- Response: **204 No Content**, empty body, in every non-validation case (unknown email, SMTP not configured, resend suppressed). Source: otp.test.ts; reset-password-form.tsx copy "If the user exists we'll send you an email".
- Invalid body (missing email, bad enum) -> standard Zod validation 400.
- Behaviour (`createAndSend({ platformId, email, type })`):
  1. Look up the identity with `userIdentityService.getIdentityByEmail(email)` (lower-cased, trimmed). If none, return silently (no error, no enumeration).
  2. Exactly one OTP row exists per `(identityId, type)` (unique index; otp.test.ts "OTP is unique per user per OTP type": two calls -> row count 1).
  3. Resend prevention: if an existing row for `(identityId, type)` is `PENDING` and its `updated` is less than 10 minutes old, do nothing (no new value, no email). Sources: ee-authentication.md ("10-minute resend prevention"), check-email-note.tsx toast "resent, if previous one expired".
  4. Otherwise upsert the row: new `id` only on first insert, `value` = a new random UUID (36 chars, matches `/^([0-9A-F]|-){36}$/i`, asserted in otp.test.ts and cloud-authn.test.ts), `state` = `PENDING`, `updated` = now.
  5. Send the email (see 4.5) with `{ platformId, userIdentity, otp: value, type }`.
  - The OTP is created whether or not the identity is already verified (otp.test.ts creates for a `verified: true` identity and expects count 1).
  - `platformId` for this endpoint: `platformUtils.getPlatformIdForRequest(request)` (in non-Cloud anonymous requests this is the oldest platform, else null). Used only for branding. Assumption.

#### POST /api/v1/authn/local/verify-email
- Body: `VerifyEmailRequestBody` = `{ identityId: ApId, otp: string }`.
- Success: **200 with an empty body** (enterprise-local-authn.test.ts asserts `response.body === ''`). Side effects: OTP row `state` -> `CONFIRMED`; `user_identity.verified` -> `true`.
- Failure: **410 GONE** `{ code: 'INVALID_OTP', params: {} }` when any of: no OTP row for `(identityId, EMAIL_VERIFICATION)`, `state !== PENDING`, `updated` older than 10 minutes, or `value !== otp`. Identity stays unverified (tests assert `verified === false`).
- If the identity is already verified, CE `userIdentityService.verify` throws `AUTHORIZATION` ("User is already verified", 403). Acceptable; see open questions.
- Side effect: audit event `ApplicationEventName.USER_EMAIL_VERIFIED` (`user.email.verified`), data `{}` (see 4.6).

#### POST /api/v1/authn/local/reset-password
- Body: `ResetPasswordRequestBody` = `{ identityId: ApId, otp: string, newPassword: string }`. No server-side strength rule beyond the schema (test uses `'newPassword'`; web enforces its own `passwordValidation`).
- Success: **200 with an empty body** (test). Side effects: OTP row -> `CONFIRMED`; password replaced via `userIdentityService.updatePassword({ id, newPassword })`, which bcrypt-hashes and rotates `tokenVersion` (invalidates existing sessions).
- Failure: **410 GONE** `INVALID_OTP`, same rules as verify-email but for type `PASSWORD_RESET`; password unchanged (test asserts).
- Side effect: audit event `ApplicationEventName.USER_PASSWORD_RESET` (`user.password.reset`), data `{}`.

#### OTP confirm rule (shared by both)
`confirm({ identityId, type, value })`: valid iff a row exists for `(identityId, type)`, `state === PENDING`, `now - updated < 10 minutes`, and `value` matches. On success set `state = CONFIRMED` (the value is single-use; a second use returns INVALID_OTP, test "Fails if OTP was confirmed before"). Expiry source: ee-authentication.md ("10-minute expiry") and reset-password.html ("This link expires in 10 minutes"); test uses 31 minutes for "expired" and fresh mocks are at most 5 minutes old. Recommended: make the confirm atomic (conditional update on `state = PENDING`) and compare in constant time.

#### Not in scope
`SignUpAndAcceptRequestBody` (shared) has no caller in web, tests or CE server code; do not add an endpoint for it.

### 4.3 DB table `otp`
Already created for COMMUNITY by `1764867709704-UnifyCommunityWithEnterprise.ts`; CLOUD/EE reach the same shape via `1700396157624-add-otp-entity.ts` + `1701084418793-add-state-to-otp.ts` + `1735590074879-AddUserIdentity.ts`. **No new migration.**

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | varchar(21) | NOT NULL | PK (`PK_32556d9d7b22031d7d0e1fd6723`, TypeORM default name) |
| created | timestamptz | NOT NULL | default now() |
| updated | timestamptz | NOT NULL | default now(); drives expiry and resend prevention |
| type | varchar | NOT NULL | `OtpType` |
| identityId | varchar(21) | NOT NULL | FK `fk_otp_identity_id` -> `user_identity(id)` ON DELETE CASCADE, ON UPDATE NO ACTION |
| value | varchar | NOT NULL | the OTP (UUID) |
| state | varchar | NOT NULL | `OtpState` |

- Unique index `idx_otp_identity_id_type` on `("identityId", "type")`.
- Entity schema name must be `otp` (tests use `getRepository('otp')`, `db.save('otp', ...)`); shape = shared `OtpModel`. Use `BaseColumnSchemaPart` for id/created/updated.
- The entity must reproduce the index and FK names exactly: `check-migrations` runs `migration:generate --check` with AP_EDITION=ce and fails on drift, and integration tests build the schema from entities (`synchronize` in TESTING).
- Multi-tenancy: the table is identity-scoped (like `user_identity`), with no platform/project column. Every query filters by `identityId` (+ `type`).

### 4.4 CE call sites (interface to provide)
| CE file | Symbol | Expected behaviour |
| --- | --- | --- |
| packages/server/api/src/app/authentication/authentication.service.ts (`sendVerificationOrAutoVerify`) | `otpService(log).createAndSend({ platformId: null, email, type: OtpType.EMAIL_VERIFICATION })` | Same as 4.2 `createAndSend`. Only called when edition is CLOUD, environment is not development, and the identity is unverified. COMMUNITY and ENTERPRISE auto-verify via `userIdentityService.verify` and never call it. The import must be repointed away from `ee/` for COMMUNITY builds without changing CLOUD behaviour (see open questions). |
| packages/server/api/src/app/authentication/authentication-utils.ts | `assertEmailAuthIsEnabled`, `assertDomainIsAllowed` | Already CE code; both return early on COMMUNITY. No change needed. |
| packages/server/api/src/app/flags/flag.service.ts | `EMAIL_AUTH_ENABLED` / `SMTP_CONFIGURED` flags | Foundation already serves EMAIL_AUTH_ENABLED (`platform.emailAuthEnabled ?? true`) in COMMUNITY. SMTP_CONFIGURED is foundation/email territory. No change in this feature. |

Sign-up verification in COMMUNITY stays as is: the first sign-up identity is auto-verified (ce authentication.test.ts expects `verified: true`), and invited sign-ups are created verified. So in COMMUNITY the verify-email endpoint is only reachable through a manually triggered `POST /v1/otp` of type EMAIL_VERIFICATION (e.g. the CheckEmailNote "Resend" button).

### 4.5 Email side effect
- An email sender with operation `sendOtp({ platformId: string | null, userIdentity: UserIdentity, otp: string, type: OtpType })` (exact argument object asserted in cloud-authn.test.ts: `{ otp, platformId: null, type, userIdentity }`).
- Template by type: `EMAIL_VERIFICATION` -> `verify-email`, `PASSWORD_RESET` -> `reset-password`, sent to `userIdentity.email`.
- Variable `setupLink` = frontend URL + path:
  - `/verify-email?otpcode=<otp>&identityId=<identityId>`
  - `/reset-password?otpcode=<otp>&identityId=<identityId>`
  The query-parameter names come from verify-email.tsx and change-password.tsx (`otpcode` all lower-case, `identityId`). Build the base with `domainHelper.getPublicUrl({ path })`. Branding variables come from the foundation email service.
- Subject = rendered `<title>`: "Verify your email address ✅" / "Reset your {{platformName}} password".
- No SMTP configured: no email, no error (foundation `ossEeEmailService.send` is a no-op). The endpoint still returns 204.
- Testability: integration tests replace the sender with `vi.spyOn(module, 'emailService').mockImplementation(() => ({ sendOtp: spy, ... }))`. The CE replacement must expose a module-level factory that tests can spy on in the same way, whose returned object has `sendOtp`, and the OTP code must call it through that export at call time (not a captured reference).

### 4.6 Audit events
Emit through CE `applicationEvents(log).sendUserEvent(meta, { action, data: {} })` after a successful verify or reset. `meta` needs a `platformId` and should carry `userId` and `ip` (`networkUtils.extractClientRealIp(request, system.get(AppSystemProp.CLIENT_REAL_IP_HEADER))`). The request is anonymous, so resolve the platform with `platformUtils.getPlatformIdForRequest(request)` and the user with `userService.getOneByIdentityAndPlatform({ identityId, platformId })`. If either is missing, skip the event (assumption). Event failures must not fail the request.

### 4.7 Jobs, caching, external services
No background jobs or caching. External: SMTP only (via foundation). No websockets.

### 4.8 Error codes summary
| Case | ErrorCode | HTTP |
| --- | --- | --- |
| Wrong / expired / used / missing OTP | INVALID_OTP (params `{}`) | 410 |
| verify-email on already-verified identity | AUTHORIZATION (from CE `verify`) | 403 |
| Body validation | Zod validation | 400 |
| Unknown email on `/v1/otp` | none, 204 | 204 |
| Sign-in with unverified identity (CE, existing) | EMAIL_IS_NOT_VERIFIED | 403 |

### 4.9 Web UI gating
- Routes `/forget-password`, `/reset-password`, `/verify-email` are registered in all editions (auth-routes.tsx).
- The "Forgot your password?" link on sign-in is hidden when `edition === ApEdition.COMMUNITY` (sign-in-form.tsx). Server work in this feature does not expose it in COMMUNITY; showing it (e.g. only when `SMTP_CONFIGURED` is true) is a web change outside this spec (see open questions).
- The CheckEmailNote (resend verification) appears on EMAIL_IS_NOT_VERIFIED at sign-in, or on sign-up when `verified === false`, in every edition.
- verify-email.tsx treats 410 as "expired" and anything else as a generic error, then redirects to `/sign-in` after 5 s. change-password.tsx shows "request has expired" on any error.
- The email/password form is hidden when the `EMAIL_AUTH_ENABLED` flag is false (auth-form-template.tsx).

## 5. Tests used as spec
Integration tests (binding):
- `packages/server/api/test/integration/cloud/otp/otp.test.ts`: `POST /v1/otp` returns 204; sends exactly one `sendOtp` with a UUID `otp`, `type`, and `userIdentity.email`; one row per `(identityId, type)` after two calls.
- `packages/server/api/test/integration/cloud/authn/enterprise-local-authn.test.ts`: verify-email success (200, empty body, identity verified, OTP CONFIRMED); wrong, expired (31 min) and already-confirmed OTP -> 410 INVALID_OTP and identity unchanged. reset-password success (200, empty body, password hash changed); wrong OTP -> 410 INVALID_OTP and password unchanged.
- `packages/server/api/test/integration/cloud/authn/cloud-authn.test.ts` (sign-up cases): CLOUD-only verification email shape `{ otp, platformId: null, type: EMAIL_VERIFICATION, userIdentity }`. This depends on CLOUD edition branching in CE `authentication.service.ts`. It is relevant only if the clean-room `otpService` also backs CLOUD.
- `packages/server/api/test/integration/ee/authn/ee-authn.test.ts` and `test/integration/ce/authentication/authentication.test.ts`: sign-up returns `verified: true` (auto-verify). Must keep passing.

These files live under `test/integration/cloud`, which runs with AP_EDITION=cloud on the licensed code. To bind the clean-room implementation, run copies (or the same files) with AP_EDITION=ce and the `emailService` spy import repointed to the CE email module. The otp and enterprise-local-authn tests contain no edition branching and must pass unchanged under CE. The `ApEdition.CLOUD` branches of cloud-authn.test.ts do not apply to CE.

Unit tests: none found for OTP or local authn.

## 6. Open questions and assumptions
1. **Response body of verify-email.** The web types it as `UserIdentity` and reads `email` / `firstName` on success (verify-email.tsx, used for PartnerStack and telemetry). The binding test requires an empty body. Assumption: follow the test and return an empty 200. The web's partner/telemetry call then gets `undefined`, which only matters on Cloud.
2. **Resend prevention window.** The window is 10 minutes, and a still-valid PENDING OTP is not re-sent. A user who lost the email therefore waits up to 10 minutes. This matches the UI copy. Assumption.
3. **Expiry boundary.** Expired iff `now - updated >= 10 min`. Assumption on inclusivity.
4. **Rate limiting.** Use the authn rate limit on all three routes. Assumption; this is not asserted anywhere.
5. **Audit event platform resolution** for anonymous requests (4.6) is an assumption. The MIT sources only say "audit log".
6. **CE import of `otpService` in authentication.service.ts.** CE must stop importing `ee/` (edition-safety rule). Options: (a) point the import at the clean-room service for all editions (the shared table and contract make this behaviour-compatible, but CLOUD then runs clean-room code); (b) a `hooksFactory` hook with the clean-room default, overridden by the licensed service in ee-loader for CLOUD/EE. Recommendation: (b) keeps CLOUD on licensed code, consistent with the foundation's split. Implementer's call; record it in section 7.
7. **Where `sendOtp` lives.** The foundation email service only has generic `send`. Assumption: this feature adds the OTP email (template choice and `setupLink`) inside its own folder, and exposes it as a spy-able `emailService`-style factory with `sendOtp` (4.5). Coordinate with the foundation owner if a shared `emailService` module is preferred.
8. **Already-verified identity on verify-email.** CE `verify` throws AUTHORIZATION after the OTP is already marked CONFIRMED. Alternative: treat it as success. Assumption: keep CE behaviour (no test covers it).
9. **Zero-setup self-hosting.** Without SMTP, forgot-password silently sends nothing. The web currently hides the link in COMMUNITY, so nothing looks enabled but broken. If the link is ever shown in COMMUNITY, gate it on `SMTP_CONFIGURED` (web change, out of scope).
10. **Reset for non-EMAIL providers** (GOOGLE/SAML/JWT identities) is allowed. Assumption; sources are silent. Reset does not change `verified`. Assumption.

## 7. Implementation notes

**Implementer sources:**
- Spec/decisions: `oss-ee/specs/local-authn-otp.md`, `specs/_orchestrator-decisions.md`, `oss-ee/README.md`, `FEATURES.md`, `tmp/impl-agent-common.md`.
- Foundation: `oss-ee/oss-ee-legacy.ts`, `oss-ee.module.ts`, `oss-ee-entities.ts`, `oss-ee-core.ts`, `oss-ee-feature.ts`, `oss-ee/helper/email/email-service.ts`, `oss-ee/platform/platform-plan.entity.ts`.
- CE server: `authentication/authentication.service.ts`, `authentication.controller.ts`, `authentication.module.ts`, `user-identity/user-identity-service.ts`, `user/user-entity.ts`, `user/user-service.ts` (grep), `helper/hooks-factory.ts`, `helper/domain-helper.ts`, `helper/application-events.ts` (grep), `platform/platform.utils.ts`, `database/database-common.ts`, migration `1764867709704-UnifyCommunityWithEnterprise.ts` (otp parts), `flows/flow-run/waitpoint/resume-page-hooks.ts`, `ee-loader.ts` (import lines and `registerEdition`, which is loader code, not licensed logic).
- Shared: `packages/core/shared` otp-model, otp-requests, enterprise-local-authn/requests, audit-events (grep).
- Tests: `test/integration/cloud/otp/otp.test.ts`, `cloud/authn/enterprise-local-authn.test.ts`, `test/helpers/mocks/index.ts` (`createMockOtp`).
- Web: `features/authentication/components/sign-in-form.tsx`, `verify-email.tsx`, `hooks/auth-hooks.ts`, `hooks/use-partner-stack.ts`.

**Files created or changed:**
- Created: `oss-ee/local-authn-otp/local-authn-otp.{service,email,controller}.ts`, `authentication/otp-hooks.ts`, `test/integration/ce/oss-ee/local-authn-otp/{otp,enterprise-local-authn}.test.ts`.
- Changed: `oss-ee/local-authn-otp/local-authn-otp.{entities,feature}.ts`, `authentication/authentication.service.ts` (uses `otpHooks`), `ee-loader.ts` (CLOUD sets `otpHooks` to the licensed service), web `sign-in-form.tsx`.
- No `oss-ee-legacy.ts` switch: CLOUD/ENTERPRISE register the licensed otp modules in `ee-loader`, and the COMMUNITY case never did, so there was nothing to flip.

**Decisions and divergences:**
- Hook pattern (spec open question 6, option b): `otpHooks` default is a no-op, Community feature sets the clean-room service, ee-loader sets the licensed one for CLOUD.
- `sendOtp` lives in `local-authn-otp.email.ts` as `localAuthnOtpEmailService(log).sendOtp`, built on `ossEeEmailService.send`. Tests spy on this export.
- verify-email and reset-password return an empty 200 (binding test). Web `verify-email.tsx` destructures `{ email, firstName }` from the response; with an empty body axios yields `''`, so the destructure is safe and `reportSignup` only acts on CLOUD. No web change needed.
- Confirm checks `updated` in JS (`< 10 min`, exclusive) and does an atomic `UPDATE ... WHERE state = PENDING RETURNING id` (PGlite does not report `affected` for `repo.update`, hence the query builder). Values are compared with `timingSafeEqual`.
- Rate limit: the authn limit on all three routes. Audit events: skipped when the platform or user cannot be resolved.
- Web: "Forgot your password?" now shows when edition is not COMMUNITY or the `SMTP_CONFIGURED` flag is true.
- Test copies: only imports and the spied export changed (`localAuthnOtpEmailService`, mock returns `{ sendOtp }`).

**Tests:** `test/integration/ce/oss-ee/local-authn-otp` (otp + enterprise-local-authn): 9/9 pass under AP_EDITION=ce. `test/integration/ce/authentication`: 14/14 pass (run before the final confirm refactor). `tsc` clean; lint has no errors in my files. The sqlite3 native binding had to be built manually (`prebuild-install`) because install ran with `--ignore-scripts`.

**Clean-room disclosures:** none. No file under `ee/` or `packages/ee/` was opened.
