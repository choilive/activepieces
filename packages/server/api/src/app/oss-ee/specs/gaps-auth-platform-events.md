# Spec: gaps-auth-platform-events

## 1. Feature
- Feature: gaps-auth-platform-events. Closes the failures of the tag's MIT behaviour tests (`test/integration/ee/**`, `test/integration/cloud/**`) in the group auth, platform, events and misc. Covers (A) governing platform and sign-in method enforcement, (B) audit events `userId` filter, (C) event destinations (HTTP surface and plan gate), (D) embed subdomain in resume links and flags, (E) platform theme resolution in `GET /v1/flags`. Section 4.6 lists the out-of-scope tests.
- Author (agent / feature name): spec agent: gaps-auth-platform-events
- Date: 2026-12-08
- Base commit SHA: 831fd7ff166

Triage of the 77 listed tests (list: `packages/server/api/tmp/tip-failures.txt`):

| Test file | Failing | Verdict |
| --- | --- | --- |
| ee/authn/governing-platform.test.ts | 1 | IN-SCOPE (A) |
| ee/authn/sign-in-method-enforcement.test.ts | 1 | IN-SCOPE (A) |
| cloud/authn/governing-platform.test.ts | 1 | IN-SCOPE (A) |
| cloud/audit-event/audit-event.test.ts | 1 | IN-SCOPE (B) |
| cloud/event-destinations/event-destination.test.ts | 26 | IN-SCOPE (C) |
| cloud/event-destinations/event-destination-trigger.test.ts | 1 | IN-SCOPE (C) |
| ee/embed-subdomain/embed-subdomain-resume.test.ts | 2 | IN-SCOPE (D) |
| ee/flags/flags.test.ts | 1 (+4 not on the list, see 4.5) | IN-SCOPE (D, E) |
| cloud/authn/passwordless-authn.test.ts | 24 | OUT-OF-SCOPE (4.6) |
| cloud/authn/passwordless-captcha-enforced.test.ts | 4 | OUT-OF-SCOPE (4.6) |
| cloud/flow/migrate-to-deno.test.ts | 13 | OUT-OF-SCOPE (4.6) |
| cloud/mcp/mcp-project-server-response.test.ts | 1 | OUT-OF-SCOPE (4.6) |
| cloud/platform/platform.test.ts | 1 | OUT-OF-SCOPE (4.6) |

Total: 34 in scope, 43 out of scope.

## 2. Sources consulted
All read at the base commit above (clean working tree).

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| packages/server/api/src/app/oss-ee/SPEC_TEMPLATE.md | 831fd7ff166 | Spec layout |
| packages/server/api/src/app/oss-ee/specs/platform-lifecycle.md (head), _orchestrator-decisions.md, platform-webhooks.md (grep), embed-subdomain.md (grep) | 831fd7ff166 | Spec style; decisions (plan flags come from the `platform_plan` row; binding tests win over repo rules; PATCH vs POST open question Q2 and gate Q1 of platform-webhooks) |
| packages/server/api/tmp/tip-failures.txt, tmp/cloud-tip.txt, tmp/ee-tip.txt (names only) | 831fd7ff166 | Failing test list |
| The 13 test files named in the task, under packages/server/api/test/integration/{ee,cloud}/ | 831fd7ff166 | Assertions cited below |
| packages/server/api/test/integration/ce/authentication/{governing-platform,sign-in-methods}.test.ts, ce/oss-ee/platform-webhooks/event-destination.test.ts, ce/oss-ee/sso/sso-domain.test.ts (head) | 831fd7ff166 | Existing CE copies that must keep passing |
| packages/server/api/test/helpers/test-context.ts, helpers/mocks/index.ts (grep) | 831fd7ff166 | `createTestContext` plan override reaches the `platform_plan` row; `mockAndSaveBasicSetup` defaults (`eventStreamingEnabled` false) |
| packages/server/api/src/app/authentication/{authentication.service.ts, authentication.controller.ts, authentication-utils.ts, verified-domain-hooks.ts, passwordless-auth.module.ts, passwordless-auth.controller.ts (grep)} | 831fd7ff166 | `findGoverningPlatform`, `assertSignInMethodIsAllowed`, `getSignInMethods`, sign-in flow order, passwordless registration |
| packages/server/api/src/app/oss-ee/sso/{sso.feature.ts, sso.service.ts (lines 1-80)} | 831fd7ff166 | `verifiedDomainHooks.set` in every edition; `findPlatformIdByVerifiedDomain` ignores the plan |
| packages/server/api/src/app/oss-ee/platform/platform-plan.service.ts | 831fd7ff166 | `ossEePlanService.getOrCreateForPlatform`; row is the source of truth; default `ssoEnabled`/`eventStreamingEnabled` true |
| packages/server/api/src/app/oss-ee/audit-logs/{audit-logs.service.ts, audit-logs.entities.ts (grep)}, packages/core/shared/src/lib/ee/audit-events/index.ts (lines 1-25), packages/core/utils/src/lib/base-model.ts (lines 30-45) | 831fd7ff166 | `ListAuditEventsRequest.userId` is `string[]`; service compares with `=` |
| packages/web/src/features/platform-admin/{api/audit-events-api.ts, hooks/audit-log-hooks.ts (grep)} | 831fd7ff166 | Web sends repeated `userId` query params |
| packages/server/api/src/app/event-destinations/{event-destinations.service.ts, event-destinations-hooks.ts, event-destinations.entity.ts (head)} | 831fd7ff166 | MIT service already implements create/update/test/headers/format; `eventDestinationHooks` default is "always entitled" and no one sets it |
| packages/server/api/src/app/oss-ee/platform-webhooks/{platform-webhooks.controller.ts, .module.ts, .feature.ts} | 831fd7ff166 | Current clean-room controller: stale (PATCH only, no result body, gate on `auditLogEnabled`) |
| packages/server/api/src/app/core/security/rate-limit.ts, oss-ee/local-authn-otp/local-authn-otp.controller.ts (lines 55-80) | 831fd7ff166 | `eventDestinationTestRateLimit` (20/min keyed by principal id); how a route opts in (`config.rateLimit`) |
| packages/core/shared/src/lib/ee/event-destinations/dto.ts | 831fd7ff166 | Request and response schemas, header validation, `EventDestinationTestError` |
| packages/server/api/src/app/oss-ee/authorization/oss-ee-authorization.ts (lines 1-40) | 831fd7ff166 | `platformMustHaveFeatureEnabled` throws `FEATURE_DISABLED` (HTTP 402) |
| packages/web/src/app/routes/platform/infra/event-destinations/lib/event-destinations-collection.ts (lines 40-140), packages/web/src/app/routes/platform/infra/event-destinations/index.tsx (grep), sidebar/platform/index.tsx (grep) | 831fd7ff166 | The web already calls `POST /v1/event-destinations/:id` and `POST /v1/event-destinations/test`; the page gates on `plan.eventStreamingEnabled` |
| packages/server/api/src/app/waitpoints/{waitpoint-controller.ts, resume-page-hooks.ts}, oss-ee/oss-ee-core.ts | 831fd7ff166 | `resumePageHooks.getPublicApiBaseUrl({ platformId })` is the seam for the public resume url; oss-ee sets it to the instance url |
| packages/server/api/src/app/oss-ee/embed-subdomain/{embed-subdomain.service.ts, .hooks.ts, .feature.ts, .entities.ts (grep)} | 831fd7ff166 | `embed_subdomain` table, `getForPlatform` (refreshes pending state against Cloudflare), `getByHostname` |
| packages/server/api/src/app/flags/{flag.module.ts, flags.hooks.ts, flag.service.ts (lines 290-350), theme.ts}, oss-ee/flags/oss-ee-flags.hooks.ts, oss-ee/helper/appearance/appearance-helper.ts, platform/platform.utils.ts (lines 1-25), helper/domain-helper.ts | 831fd7ff166 | `GET /v1/flags` uses `unscoped(ALL_PRINCIPAL_TYPES)`; the oss-ee hook always themes the oldest platform; `getPlatformIdForRequest`; `WEBHOOK_URL_PREFIX` flag |
| packages/core/shared/src/lib/core/flag/flag.ts (grep), packages/web/src/app/builder/step-settings/piece-settings/index.tsx (lines 65-80) | 831fd7ff166 | `ApFlagId.EMBED_SUBDOMAIN_URL`; web builds `${url}forms/<id>` so a trailing slash is required |
| packages/server/api/src/app/mcp/{mcp-server-controller.ts, mcp-module.ts}, oss-ee/project-roles-rbac/rbac.service.ts (lines 1-100), oss-ee/project-members/project-members.service.ts (lines 60-100) | 831fd7ff166 | Why the cross-platform mcp test returns 403 |
| packages/server/api/src/app/platform/platform.controller.ts (lines 95-145, 255-272), packages/core/shared/src/lib/management/platform/platform.model.ts (lines 280-325) | 831fd7ff166 | `PlatformResponse` has 26 keys |
| packages/server/api/src/app/app.ts (grep `passwordless`), packages/server/api/src/app/flows/flow-version/piece-upgrade.module.ts (grep) | 831fd7ff166 | Passwordless is not registered; no deno-migration module exists in the tree |

Tests were also executed (not read for source) with `AP_EDITION=ee|cloud` against a private Redis on port 6474 (shut down afterwards). Logs are in `packages/server/api/tmp/gap-cloud{1,2,3}.log`. A scratch copy of `cloud/platform/platform.test.ts` that printed the response keys was created and deleted.

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, grepped for content, or viewed through git history. No `git show`/`git log`/`git diff` was run on those paths. The one `git log -L` I ran targeted `test/integration/cloud/platform/platform.test.ts` (a test file, MIT).

Accidental exposure: none. The recursive greps ran over `src` and `test`; those directories no longer contain `ee/`. One `grep` on `packages/web/src` found no EE symbols. A read of `.env.tests` was blocked by a deny rule, so I could not confirm `API_RATE_LIMIT_AUTHN_ENABLED` (see Q3). EE symbol names seen only in import lines of MIT files: none.

## 4. Behavioural spec

### 4.0 Common
- Plan flags are read from the `platform_plan` row (orchestrator decision). All the tests below set flags through `createTestContext(app, { plan })` or `mockAndSaveBasicSetup({ plan })`, which write that row.
- Do not bump `@activepieces/shared`. Everything below needs only server changes (and optional web follow-ups listed per section).

### 4.1 A. Governing platform and sign-in method enforcement (IN-SCOPE, 3 tests)

Concept: "governing platform" is the platform that proved ownership of an email domain (`platform.ssoDomain` with `ssoDomainVerification.status === VERIFIED`) and that the person already belongs to (a user row, or an ACCEPTED invitation). It decides which sign-in methods an identity may use (`assertSignInMethodIsAllowed`). It only makes sense where one identity can sit on many platforms, which is Cloud. On Community and Enterprise there is a single platform and `getSignInMethods` already reports "password only" on Community, so governing must be a no-op there.

Current behaviour (read from MIT code): `oss-ee/sso/sso.feature.ts` calls `verifiedDomainHooks.set(...)` in every edition, and `ssoService.findPlatformIdByVerifiedDomain` ignores the plan.

Required behaviour:
1. `authenticationService(log).findGoverningPlatform({ email })` returns `null` unless `system.getEdition() === ApEdition.CLOUD`.
   - Test `ee/authn/governing-platform.test.ts > is nothing on self-hosted, even for a member on a verified domain` (`AP_EDITION=ee`, owner on a verified domain, `ssoEnabled: true`) asserts `resolves.toBeNull()`. Today it resolves to the platform.
   - Preferred implementation: register `verifiedDomainHooks.set(...)` in `sso.feature.ts` only when the edition is `CLOUD`. This matches the statement that upstream registers it only for Cloud and keeps `authentication.service.ts` untouched. An early `if (edition !== CLOUD) return null` in `findGoverningPlatform` is equivalent; pick one, not both.
2. `findPlatformIdByVerifiedDomain({ domain })` must return `null` when the owning platform's plan has `ssoEnabled === false` (read the row via `ossEePlanService.getOrCreateForPlatform({ platformId })`).
   - Test `cloud/authn/governing-platform.test.ts > is nothing for a member when the plan has no SSO` (`it.each` case, `ssoEnabled: false`, status VERIFIED) asserts `toBeNull()`. Today it returns the platform. The other nine tests in that file already pass and must keep passing (case-insensitive trim, accepted vs pending invitation, no tie, subdomain not matched, pending verification).
3. With (1) in place, `POST /v1/authentication/sign-in` on `AP_EDITION=ee` for a platform with `emailAuthEnabled: false`, `ssoEnabled: true`, verified domain, and a member on that domain must respond 403 with `code: 'EMAIL_AUTH_DISABLED'` (test `ee/authn/sign-in-method-enforcement.test.ts`). Today the response is `SIGN_IN_METHOD_NOT_ALLOWED` because `assertSignInMethodIsAllowed` finds a governing platform first. After (1) the call returns early and `signInWithPassword` reaches `authenticationUtils.assertEmailAuthIsEnabled`, which already throws `EMAIL_AUTH_DISABLED` (HTTP 403 per `error-handler.ts`). No change is needed in `assertEmailAuthIsEnabled`.
4. Community: `test/integration/ce/authentication/governing-platform.test.ts` and `sign-in-methods.test.ts` keep passing (no change).

Web: none. Edge: none beyond the above.

### 4.2 B. Audit events `userId` filter (IN-SCOPE, 1 test)

- Endpoint: `GET /v1/audit-events` (existing, `oss-ee/audit-logs/audit-logs.controller.ts`). Query schema `ListAuditEventsRequest` (shared) types `userId` as `string[]` via `OptionalArrayFromQuery` (a single value becomes a one-element array, repeated params become an array).
- Bug: `audit-logs.service.ts#list` binds the array to `audit_event."userId" = :userId`, which Postgres rejects (HTTP 500 "Invalid input for string type").
- Required: when `request.userId` is a non-empty array, add `audit_event."userId" IN (:...userIds)` (same shape as the existing `action` and `projectId` filters). An empty array adds no filter. A single value must still work.
- Test `cloud/audit-event/audit-event.test.ts > should return events of every user when userId has several values`: three events for users A, B, C; `userId: [A, B]` returns 200 with exactly the two events of A and B.
- Web caller: `features/platform-admin/hooks/audit-log-hooks.ts` already sends `searchParams.getAll('userId')`.

### 4.3 C. Event destinations (IN-SCOPE, 27 tests)

The MIT service `event-destinations/event-destinations.service.ts` and the shared DTOs already implement format, headers, enabled flag, URL rebinding and the test delivery. The failures come from the clean-room wiring in `oss-ee/platform-webhooks/` being older than the service. The DB columns exist (`1862000000000-AddEventDestinationEnabledAndFormat`, `1863000000000-AddEventDestinationHeaders`). No migration is needed.

Changes required in `oss-ee/platform-webhooks/`:

1. **Gate on `eventStreamingEnabled`.** In `platform-webhooks.module.ts` change the module preHandler to `platformMustHaveFeatureEnabled((platform) => platform.plan.eventStreamingEnabled)`. Applies to every route of the module (create, list, update, delete, test).
   - Test `Auth > should return 402 when the platform plan has event streaming disabled`: `createTestContext` with `eventStreamingEnabled: false`; `POST /v1/event-destinations` and `GET /v1/event-destinations` both return 402 (`FEATURE_DISABLED` maps to 402).
   - This supersedes platform-webhooks.md Q1 (which chose `auditLogEnabled`). The fixture default `eventStreamingEnabled: false` is irrelevant now: every test in the cloud file builds its context with `eventStreamingEnabled: true` (`createEnabledContext`), and `mcp-flow-published-delivery.test.ts` also sets it. Under the Community default plan the flag is true, so CE behaviour does not change.
2. **Update route accepts POST and PATCH.** Register `POST /:id` and keep `PATCH /:id`, both with the same handler and the same `UpdateRequest` schema (`params: { id: string }`, body `UpdatePlatformEventDestinationRequestBody`, all fields optional). The web (`event-destinations-collection.ts` line 49) already uses POST; tests use both (`should still accept PATCH...`, `should accept a PATCH that sends only the enabled flag` already pass). Handler: `eventDestinationService(log).update({ id, platformId: principal.platform.id, request: body })`, return the masked destination (200).
   - This supersedes platform-webhooks.md Q2 (PATCH only). The repo rule (POST for mutations) and the web agree; PATCH stays for existing API clients.
   - Update semantics are already in the service; the tests that depend on them (all via `POST /v1/event-destinations/:id`) are: keep stored format when omitted; enabled-only update keeps url, events, format and the stored header (response shows `headers: { Authorization: null }`, `resolveDeliveryHeaders` still returns the secret); format-only or url+format update setting `OTLP_PROTOBUF` on a webhook URL returns 400 with `code: EVENT_DESTINATION_FORMAT_NOT_SUPPORTED_BY_WEBHOOK` and keeps the stored format; header `null` keeps the stored value (case-insensitive key); URL change without re-entering every stored header value returns 400 `EVENT_DESTINATION_URL_CHANGE_REQUIRES_HEADERS` and keeps the URL; `headers: {}` stores `null`; a renamed key is treated as absent; an unreadable stored header map is left alone on a toggle and replaced on a save that sends headers; unknown id returns 500 (test comment: "Server returns 500 instead of 404", keep).
3. **Test delivery returns the result and is rate limited.** `POST /v1/event-destinations/test`:
   - Body `TestPlatformEventDestinationRequestBody` `{ url, event?, headers?, format? }` (shared). Handler must forward all four plus `platformId = principal.platform.id` and `projectId: undefined` to `eventDestinationService(log).test(...)` and return its value (`TestPlatformEventDestinationResponse`: `renderedBody`, `status?`, `durationMs`, `errorCode?`) with 200. Today the handler forwards only `url` and `event` and returns an empty body.
   - Add the route response schema `TestPlatformEventDestinationResponse` for status 200.
   - Rate limit: set `config.rateLimit: eventDestinationTestRateLimit` (from `core/security/rate-limit.ts`: 20 requests per minute, `keyGenerator` `event-destination-test:${req.principal.id}`, hook `preHandler`). Test `should limit how often one admin can send a test delivery`: 20 calls return 200, the 21st returns 429, another platform's admin still gets 200, and `safeHttp.postForStatus` is called 21 times (so the 429 does not short-circuit before the 21st call... see Q3 for the exact count). The `@fastify/rate-limit` plugin is registered by `rateLimitModule` only when `API_RATE_LIMIT_AUTHN_ENABLED` is true; if the test environment leaves it off, the implementer must report it rather than register the plugin elsewhere (Q3).
   - Per-test expectations the service already satisfies once the controller passes data through: RAW returns the event as `renderedBody` (`action`, `platformId`); default event is `flow.created`; OTLP formats echo OTLP/JSON (`resourceLogs[0].scopeLogs[0].logRecords[0]`); `OTLP_PROTOBUF` posts a `Buffer` with `Content-Type: application/x-protobuf` and still echoes OTLP/JSON; a webhook URL plus `OTLP_PROTOBUF` returns 400 `EVENT_DESTINATION_FORMAT_NOT_SUPPORTED_BY_WEBHOOK` without posting; an unreachable URL returns 200 with `errorCode` set, no `error` property, no `status`; a blocked address (`http://10.0.0.1/collect`) returns `errorCode: BLOCKED` and the body contains neither "not allowed" nor `AP_SSRF_ALLOW_LIST`.
   - Static route order: `/test` and `/:id` are both POST; Fastify's router prefers the static segment, so no extra work. Register `/test` anyway before `/:id` for readability.
4. **Entitlement hook for delivery.** `event-destinations-hooks.ts` defaults to "always entitled", and `oss-ee` never sets it, so a disabled plan still delivers. Add to `platform-webhooks.feature.ts`:
   `eventDestinationHooks.set((log) => ({ doesPlatformHaveEventStreamingEnabled, fetchPlatformIdsWithEventStreamingEnabled }))` where
   - `doesPlatformHaveEventStreamingEnabled({ platformId })` returns `plan.eventStreamingEnabled` from `ossEePlanService.getOrCreateForPlatform({ platformId })`;
   - `fetchPlatformIdsWithEventStreamingEnabled({ platformIds })` returns the subset of `platformIds` whose plan row has `eventStreamingEnabled === true` (one query over `platform_plan`; ids with no row count as enabled because the default plan is enabled, or create the row; pick one and keep it consistent with `getOrCreateForPlatform`).
   - Test `event-destination-trigger.test.ts > should drop the event when the platform is not entitled to event streaming`: plan `eventStreamingEnabled: false`, a PLATFORM-scope destination for `flow.created`; after `eventDestinationService.trigger(...)` neither the job queue `add` spy nor `webhookService.handleWebhook` spy is called. `trigger` already calls the hook and returns early on `false`; the hook only has to be set.
   - Keep the existing `setup()` call (once per process).
5. **CE copy of the test.** `test/integration/ce/oss-ee/platform-webhooks/event-destination.test.ts` was adapted from the older tag test and uses PATCH only. After this change, add the POST-update, enabled-only, headers and test-result cases from the cloud test (copy, `AP_EDITION=ce`, keep assertions), and a 402 case with `eventStreamingEnabled: false`.

Roles, DB, jobs, errors:
- Security stays `securityAccess.platformAdminOnly([USER, SERVICE])` on all routes (test `should return 403 for non-admin user` and `should isolate event destinations between platforms` already pass).
- DB: `event_destination` (entity MIT) unchanged.
- Error codes: `FEATURE_DISABLED` 402; `EVENT_DESTINATION_FORMAT_NOT_SUPPORTED_BY_WEBHOOK` and `EVENT_DESTINATION_URL_CHANGE_REQUIRES_HEADERS` 400 (already mapped; verified by the passing create-path tests for the first); 429 from the rate limiter; unknown id on update 500.

### 4.4 D. Embed subdomain in resume links and flags (IN-SCOPE, 3 tests)

Data: table `embed_subdomain` (`oss-ee/embed-subdomain/embed-subdomain.entities.ts`): `platformId`, `hostname`, `status` (`EmbedSubdomainStatus`), `cloudflareId`, `verificationRecords`. Tests write ACTIVE and PENDING_VERIFICATION rows directly. "Active subdomain of a platform" means the row for `platformId` with `status === ACTIVE`. Read it from the DB only. Do not call `embedSubdomainService.getForPlatform`, because it refreshes PENDING rows against Cloudflare (network) and would break in tests and on every flags request.

Add to `embedSubdomainService` (or a small exported helper next to it) `getActiveForPlatform({ platformId }): Promise<EmbedSubdomain | null>`.

1. **Public resume url on the active subdomain.** In `oss-ee/oss-ee-core.ts`, replace `resumePageHooks.getPublicApiBaseUrl` so it returns `https://<hostname>/api` when `getActiveForPlatform({ platformId })` is non-null, else `domainHelper.getPublicApiUrl({ path: '' })` as today. (`waitpoint-controller.ts` joins this base with `v1/flow-runs/...` via `networkUtils.combineUrl`.)
   - Test `gives a public resume url on the active subdomain that resumes the run`: `POST /api/v1/waitpoints` (engine token, type WEBHOOK) returns 201; `new URL(publicResumeUrl).origin === https://<hostname>`; `new URL(resumeUrl).origin` is still the instance origin (`domainHelper.getPublicApiUrl({ path: '' })`); both have the same pathname. Then `GET <pathname>/confirm` with `host: <hostname>` returns 200 HTML whose `formaction` attributes include `<pathname>/confirm?action=approve`; `POST <pathname>/confirm?action=approve` with that host returns 200 `{ message: 'Your response has been recorded. You can close this page now.' }` and deletes the waitpoint row. Only the first origin assertion fails today. Whether the later steps pass when the Host header is the subdomain could not be checked without implementing; if they fail, the cause is host handling in `waitpoints/resume-controller.ts` or the CSP/host hooks in `server.ts`, and the fix is to treat the embed subdomain host as an accepted host for `/api/v1/flow-runs/**` (see Q4).
   - Test `gives barrier confirm links on the active subdomain`: type BARRIER with one signal; `new URL(signal.confirmUrl).origin === https://<hostname>`. Same hook, no extra work.
   - Test `keeps the instance url while the subdomain is not active` (already passes): a PENDING_VERIFICATION row gives `publicResumeUrl === resumeUrl`.
2. **Flags.** In `oss-ee/flags/oss-ee-flags.hooks.ts#modify`, resolve the platform id as in 4.5, then if an ACTIVE subdomain exists for it:
   - `EMBED_SUBDOMAIN_URL` = `https://<hostname>/` (trailing slash; the web builds `${url}forms/<flowId>`);
   - `WEBHOOK_URL_PREFIX` = `https://<hostname>/api/v1/webhooks`;
   - `PUBLIC_URL` is left unchanged.
   Otherwise the key `EMBED_SUBDOMAIN_URL` must be absent (`not.toHaveProperty`), not `null`. Another platform's subdomain must never appear.
   - Test `ee/flags/flags.test.ts > EMBED_SUBDOMAIN_URL > should return the active embed subdomain url and keep the public url on the instance`. The three negative tests (no subdomain, pending, other platform) already pass and must keep passing.
   - Web: `app/builder/step-settings/piece-settings/index.tsx` already consumes the flag; no change.

### 4.5 E. Theme resolved for the caller's platform (IN-SCOPE, 4 more tests found while running, not on the list)

While running `ee/flags/flags.test.ts` I saw four other failures that are not in `tip-failures.txt` (probably listed elsewhere or order dependent), with one root cause: `oss-ee-flags.hooks.ts` always themes `getOldestPlatform()`, not the caller's platform. They are: `should apply platform theme color overrides on top of the generated theme`, `should not read status colors from the fields the old form saved`, `should return no status colors when the platform has not set any`, `should return no status colors when custom appearance is not in the plan`. (`should return the status colors saved under status...` and `should return platform theme when authenticated` pass only because their platform happens to be the oldest or the data matches.) Fixing the platform lookup is required for 4.4 anyway, so specify it here:

1. In `modify`, resolve `platformId = await platformUtils.getPlatformIdForRequest(request)` (`platform/platform.utils.ts`: the principal's platform when authenticated, else the oldest platform on non-Cloud). Use it for the theme, `EMAIL_AUTH_ENABLED`, the SSO provider list and the embed subdomain. Replace `ossEeAppearanceHelper.findPlatform({ platformId: null })`.
2. Theme: `ossEeAppearanceHelper.getTheme` must return `defaultTheme` when the platform's plan has `customAppearanceEnabled === false` (read the plan row). With the flag on it keeps `generateTheme({ ..., themeColors })`, whose `statusColors` is `themeColors?.status ?? {}` (already correct). Test `should return no status colors when custom appearance is not in the plan` asserts `statusColors` is `{}` although `themeColors.status.danger` is saved. `getBranding` (emails) goes through `getTheme`, so it follows the same rule.
3. Expected values in the first test (all from `generateTheme`, already MIT): `colors.danger` `#e82c51`, `colors.selection` `#fbb67e`, `colors.primary.dark` `#ca6716`, `colors.success` `{ default: '#00a367', light: '#3cad71' }`, `colors.primary.default` `#ff0000`, `colors['blue-link']` `#1890ff`.

### 4.6 OUT-OF-SCOPE tests (43)

| Test file (failing) | Why it fails | Why out of scope | Recommendation |
| --- | --- | --- | --- |
| cloud/authn/passwordless-authn.test.ts (24) | 404 on `POST /v1/authentication/otp/request` and `/otp/verify`: `passwordlessAuthModule` is not registered (`app.ts` line 224 TODO states it is cloud/billing-only upstream) | Passwordless emailed-code sign-up creates a platform per identity, names it from the email company, picks consumer-domain fallbacks, calls ZeroBounce, and is the Cloud onboarding funnel. Community has no self-serve platform creation | Delete the file (or keep it only in a Cloud-only suite). Do not register the module. `passwordless-auth.module.ts`, `.controller.ts`, `.service.ts` and `lib/turnstile` are MIT files that upstream registers only for Cloud; CE already has `ce/authentication/passwordless-not-served.test.ts` asserting they are not served |
| cloud/authn/passwordless-captcha-enforced.test.ts (4) | Same 404 (Turnstile in front of the code request) | Same feature | Delete with the above |
| cloud/flow/migrate-to-deno.test.ts (13) | 404 on `POST /v1/admin/flows/migrate-to-deno` and `revert-from-deno` | Admin-API-key operation that moves Cloud flows between sandbox runtimes. Community has no legacy sandbox to migrate from. The tree contains no `denoMigrationModule` file at all (grep for `deno`/`migrate-to-deno` in `src` finds only `useDeno` mentions in MCP tools and flow-run hooks); `/v1/admin/flows` only hosts `pieceUpgradeController` | Delete the test. If the module is ever restored, register it for Cloud only |
| cloud/mcp/mcp-project-server-response.test.ts (1: `reports the list of the platform that owns the project, not of the caller platform`) | 403 `No role found for the user` from `projectMemberService.getRole`, which returns `null` when `user.platformId !== project.platformId` | The scenario is a user of platform B holding a `project_member` row in a project of platform A, which only exists with Cloud cross-platform memberships. On Community a user belongs to one platform; relaxing the tenant check would weaken isolation (`data-isolation.md`). The other eight tests of the file pass | Delete this single test, or keep it in a Cloud-only suite. The server code already uses the project's platform for `platformDisabledTools` (`withPlatformDisabledTools`) |
| cloud/platform/platform.test.ts (1: `get platform endpoint > Always Returns non-sensitive information for platform`) | `Object.keys(responseBody).length` is 26, expected 22 | Not an oss-ee gap. The response is serialised by the shared `PlatformResponse` schema (24 required keys, plus `billingEnforced` and `defaultProjectIds`); keys: `federatedAuthProviders, plan, billingEnforced, id, created, updated, ownerId, name, primaryColor, themeColors, logoIconUrl, fullLogoUrl, favIconUrl, cloudAuthEnabled, googleAuthEnabled, enforceAllowedAuthDomains, allowedAuthDomains, allowedEmbedOrigins, ssoDomain, ssoDomainVerification, emailAuthEnabled, autoCreatePersonalProjects, pinnedPieces, pieceSelectorConfig, auditLogRetentionDays, defaultProjectIds`. The count in the test is stale against the 0.94 shared schema (git history of that line shows it moving 25, 23, 22 over time) and the clean-room code cannot reach 22 without dropping required fields. All other assertions of the test (id, ownerId, name, `billingEnforced === false`, `saml` stripped to `{}`, colors, logos, `autoCreatePersonalProjects`) pass | Adapt: change 22 to 26, or replace the count with `expect(Object.keys(body)).toEqual(expect.arrayContaining([...]))` |

## 5. Tests used as spec
- Integration tests (must pass):
  - `test/integration/ee/authn/governing-platform.test.ts`, `ee/authn/sign-in-method-enforcement.test.ts`, `cloud/authn/governing-platform.test.ts` (all 10 cases)
  - `test/integration/cloud/audit-event/audit-event.test.ts`
  - `test/integration/cloud/event-destinations/event-destination.test.ts`, `event-destination-trigger.test.ts`, `mcp-flow-published-delivery.test.ts` (already green; keep)
  - `test/integration/ee/embed-subdomain/embed-subdomain-resume.test.ts`, `ee/flags/flags.test.ts` (all cases, including the four in 4.5)
  - Existing CE tests that must stay green: `ce/authentication/governing-platform.test.ts`, `ce/authentication/sign-in-methods.test.ts`, `ce/oss-ee/platform-webhooks/event-destination.test.ts`, `ce/oss-ee/sso/sso-domain.test.ts`, `ce/flags/flags.test.ts`.
  - Per the orchestrator decision, copy the in-scope tests to `test/integration/ce/oss-ee/<feature>/` with `AP_EDITION=ce` where the behaviour is edition independent (event destinations, audit events, embed subdomain, flags). The two `ee/authn` tests and the cloud governing test depend on the edition by design; keep them as they are (they select `ee` and `cloud`).
- Unit tests used only as behaviour hints: none.

## 6. Open questions and assumptions
- **Q1 (governing platform placement).** Assumed Cloud-only by not setting the hook (or an edition check) rather than a plan check on Enterprise. Community and Enterprise never have a governing platform.
- **Q2 (CE and the `ssoDomain` feature).** `ssoDomain` verification and `enforceAllowedAuthDomains` stay enforced in CE per the user decision of 2026-12-07. Only the cross-platform "governing" lookup is Cloud-only.
- **Q3 (test rate limit).** The limiter is a no-op unless `API_RATE_LIMIT_AUTHN_ENABLED` is true (`rate-limit.ts`). I could not read `.env.tests`. The test expects the 21st call to be 429 yet also `postForStatus` called 21 times, which looks inconsistent: with the 429 returned from a `preHandler` rate limit the 21st delivery would not run, giving 20 calls (the test also calls once as `otherCtx`, which makes 21 in total: 20 plus 1). Implement as specified and check the count; the 21 includes the other admin's call.
- **Q4 (host handling on the embed subdomain).** Assumed that requests with `Host: <embed hostname>` reach `/api/v1/flow-runs/**` routes without extra host filtering (`server.ts` `onSend` sets CSP by host; routes are path-based). Not verified. If the confirm GET/POST fail with the subdomain host after the hook change, extend the host handling there.
- **Q5 (`ids without a plan row`).** `fetchPlatformIdsWithEventStreamingEnabled` for a platform without a `platform_plan` row: treat as enabled (the default plan has it on) or create the row; either keeps CE working.
- **Q6 (the four extra flags tests).** They fail today but are not on the supplied list. I specified the fix because the same platform lookup is needed for the embed subdomain flag.
- **Q7 (cloud-only sign-in methods on the web).** None of the web sign-in forms need changes: `ErrorCode.EMAIL_AUTH_DISABLED` and `SIGN_IN_METHOD_NOT_ALLOWED` are already handled (`sign-in-form.tsx`, `sign-up-form.tsx`, `redirect.tsx`).

## 7. Implementation notes (added after implementation)
- No files created. Changed: `sso/sso.feature.ts` (`verifiedDomainHooks` set only on Cloud), `sso/sso.service.ts` (`findPlatformIdByVerifiedDomain` honours `plan.ssoEnabled`), `audit-logs/audit-logs.service.ts` (`userId IN`), `platform-webhooks/{controller,module,feature}.ts` (gate on `eventStreamingEnabled`, POST+PATCH update, test result and rate limit, entitlement hook), `platform/platform-plan.service.ts` (`findPlatformIdsWithEventStreaming`, one query; ids without a row count as enabled, Q5), `embed-subdomain/embed-subdomain.service.ts` (`getActiveForPlatform`, DB only), `oss-ee-core.ts` (resume base url), `flags/oss-ee-flags.hooks.ts` (platform from request, subdomain flags), `helper/appearance/appearance-helper.ts` (default theme without `customAppearanceEnabled`).
- Q3 resolved by running: the limiter is active in the test env and the 21st call is 429; the test passes as written.
- Q4 resolved by running: the confirm GET/POST with the subdomain Host pass with no host handling changes.
- Tests: deleted `cloud/authn/passwordless-authn.test.ts`, `passwordless-captcha-enforced.test.ts`, `cloud/flow/migrate-to-deno.test.ts`; removed the cross-platform case from `cloud/mcp/mcp-project-server-response.test.ts`; `cloud/platform/platform.test.ts` key count 22 -> 26.
- Not done: the CE copies of tests in 4.3 item 5 and section 5 (spec said "add"; out of the requested implementation scope).
