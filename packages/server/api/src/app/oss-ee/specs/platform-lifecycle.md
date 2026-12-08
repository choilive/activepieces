# Spec: platform-lifecycle

## 1. Feature
- Feature: platform-lifecycle. Closes four `TODO(spec)` gaps in MIT code: (1) platform teardown (`DELETE /v1/platforms/:id`, `HARD_DELETE_PLATFORM`, "platform deleted" email), (2) seat and limit enforcement (`userHooks.assertUsersWithinLimit`, plan limit columns), (3) SSO audit events and sign-up attribution telemetry, (4) managed AI provider key lifecycle (`aiCreditsHooks`).
- Author (agent / feature name): spec agent: platform-lifecycle
- Date: 2026-12-08
- Base commit SHA: 06ff83384b5c494a719a3de84ef97527282a1c26 (HEAD of branch `merge/upstream-main`, worktree `packages/server/api/tmp/mergewt`)

## 2. Sources consulted
All read at the base commit above (working tree of the worktree, which is clean).

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| packages/server/api/src/app/oss-ee/SPEC_TEMPLATE.md | 06ff83384b | Spec layout |
| packages/server/api/src/app/oss-ee/specs/sso.md (head), api-keys.md (head), _orchestrator-decisions.md, _route-coverage.md, platform-projects-users.md (grep) | 06ff83384b | Spec style; decisions (hard-delete project job owned by platform-projects-users; DELETE platform route is Cloud-only; hooks never set by oss-ee) |
| packages/server/api/src/app/platform/platform.controller.ts | 06ff83384b | DELETE route body, current sequence, `TODO(spec)` site, edition gate (`edition === ApEdition.CLOUD`) |
| packages/server/api/src/app/platform/platform.service.ts (lines 100-300) | 06ff83384b | Platform update transaction, `followLiveSaml` call site, audit event emission after commit |
| packages/server/api/src/app/platform/platform-side-effects.ts, authentication-audit-events.ts, platform-plan-hooks.ts, platform.entity.ts | 06ff83384b | `onAuthenticationSettingsChanged`, event param type, `deleteStripeCustomer` hook (no-op in CE), `fk_platform_user` RESTRICT |
| packages/server/api/src/app/app.ts (lines 200-270) | 06ff83384b | `TODO(spec)` sites; where job handlers are registered (`DELETE_FLOW` neighbour) |
| packages/server/api/src/app/helper/system-jobs/common.ts | 06ff83384b | `SystemJobName.HARD_DELETE_PLATFORM = 'hard-delete-platform'`, `HardDeletePlatformSystemJobData = { platformId }`, `TRIAL_SEAT_GRACE_SWEEP` |
| packages/server/api/src/app/project/platform-project-hooks.ts, oss-ee/platform-projects-users/{platform-projects-users.service.ts, platform-projects-users.jobs.ts, platform-projects-users.feature.ts} | 06ff83384b | `markForDeletion`, `scheduleHardDelete`, `hardDeleteProjectHandler` (what a project purge removes) |
| packages/server/api/src/app/user/user-hooks.ts, user-service.ts, user-entity.ts | 06ff83384b | `assertUsersWithinLimit` signature and default, reactivation call site, `countActiveByPlatformId`, `lockActiveByPlatformId`, `delete`, `removeFromPlatform`; user has no FK to platform |
| packages/server/api/src/app/user-invitations/user-invitation.module.ts, user-invitation.service.ts | 06ff83384b | Invite call site, `wouldAddNewUser`, `countAdditionalSeatsNeeded`, `countReservedSeats`, `lockPendingInvites`, seat-holding statuses |
| packages/server/api/src/app/oss-ee/platform/platform-plan.service.ts, platform-plan.entity.ts (grep) | 06ff83384b | Community default plan (all limits `null`), `billedTeamProjectsLimit` column |
| packages/server/api/src/app/oss-ee/platform-projects-users/platform-projects-users.service.ts (lines 145-330) | 06ff83384b | `assertCanCreateTeamProject` (`projectsLimit` only) |
| packages/core/shared/src/lib/management/platform/platform.model.ts, packages/core/shared/src/lib/ee/billing/index.ts | 06ff83384b | `PlatformPlan` fields, `UnconsumableFeatureId`, `PLATFORM_PURGE_DELAY_DAYS = 7`, `hasActiveSubscription`, free/open-source plan constants |
| packages/server/api/src/app/database/migration/postgres/1818000000000-AddAutumnBillingColumnsToPlatformPlan.ts and the file listing of the `*Plan*`/`*Limit*` migrations | 06ff83384b | Column types: `usersLimit`, `scheduledUsersLimit`, `billedTeamProjectsLimit` integer nullable; `includedCredits` |
| packages/core/shared/src/lib/ee/audit-events/index.ts (lines 51-80, 489-610, 905-935) | 06ff83384b | `ApplicationEventName` SAML/SSO names, `AuthenticationSettingEvent` (`data: {}`), `AuthenticationDomainEvent`, `SignUpEvent`, summaries |
| packages/core/shared/src/lib/core/common/attribution.ts, core/federated-authn/index.ts | 06ff83384b | `AttributionParams`, `attributionUtils.signUpMethodFromProvider`, `SignUpMethod`, `ClaimTokenRequest.attribution` |
| packages/server/api/src/app/helper/telemetry.utils.ts (lines 1-80, 300-330) | 06ff83384b | `telemetry(log).identifySignUp` contract; skipped when product telemetry is off |
| packages/server/api/src/app/authentication/{authentication-side-effects.ts, authentication.controller.ts, sso-provider-hooks.ts} | 06ff83384b | `onSignIn`, existing email sign-up telemetry pattern, `followLiveSaml` hook default |
| packages/server/api/src/app/oss-ee/sso/{sso-provider.service.ts, federated.controller.ts, saml.controller.ts} | 06ff83384b | `followLiveSaml` implementation and `TODO(spec)`, Google claim handler, ACS handler |
| packages/server/api/src/app/ai/{ai-provider-service.ts (lines 140-165, 315-345, 375-425, 430-560, 695-830), ai-credits-hooks.ts, ai-provider-health.ts, ai-provider-entity.ts (grep)} | 06ff83384b | Provisioning and revoke call sites, lock, compare-and-set store, status handling |
| packages/core/utils/src/lib/ai-provider-health.ts, ai-provider-credentials.ts, permission.ts (grep), activepieces-error.ts (grep) | 06ff83384b | `AiProviderKeyStatus`, `classifyProviderOutcome`, `ActivePiecesProviderAuthConfig`, `QUOTA_EXCEEDED` params, `PlatformUsageMetric` |
| packages/server/api/src/app/flags/flag.service.ts (grep), helper/error-handler.ts (grep) | 06ff83384b | `aiCreditsEnabled()` = `OPENROUTER_PROVISION_KEY` set; `FEATURE_DISABLED` and `QUOTA_EXCEEDED` map to HTTP 402 |
| packages/server/api/src/assets/emails/platform-deleted.html, oss-ee/helper/email/email-service.ts, oss-ee/helper/appearance/appearance-helper.ts | 06ff83384b | Existing template and its variables; `send()` is a no-op without SMTP; `EmailTemplate` union lacks `'platform-deleted'` |
| packages/server/api/src/app/file/file.entity.ts (grep) | 06ff83384b | `file.platformId` nullable with no FK to platform |
| packages/web/src/hooks/platform-hooks.ts, packages/web/src/app/routes/platform/setup/general/delete-platform-dialog.tsx | 06ff83384b | UI promises: access ends immediately, purge date = now + `PLATFORM_PURGE_DELAY_DAYS` formatted `MMMM D, YYYY` |
| docs/admin-guide/guides/permissions.mdx, billing.mdx (grep) | 06ff83384b | Deactivated users cannot sign in and open sessions stop working; reactivation needs a free seat |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, grepped for content, or viewed through git history, and no git log/show/diff was run. In this worktree neither directory exists (`ls` returned "No such file or directory"), so the recursive greps over `src` (for `TODO(spec)`, `HARD_DELETE_PLATFORM`, `assertUsersWithinLimit`, etc.) could not touch them.

Accidental exposure: none. Two shell commands failed on an unquoted `--include=*.ts` glob in zsh (no output, nothing read). EE symbol names seen only in MIT files: none beyond hook names (`aiCreditsHooks`, `userHooks`, `ssoProviderHooks`, `platformPlanHooks`, `platformProjectHooks`), which are MIT files.

The `platform-deleted.html` template and the "upstream" wording in `TODO(spec)` comments are the only hints of upstream behaviour; the template text is MIT-licensed (an asset in the MIT tree) and is used as the contract for the email.

## 4. Behavioural spec

### 4.1 Platform teardown

Scope note: `DELETE /v1/platforms/:id` is registered only when `edition === ApEdition.CLOUD` (platform.controller.ts). The oss-ee fork runs every edition as Community, so the route is not mounted. `_route-coverage.md` records this as intentionally absent. The code below must still exist and be correct so the route and the job are safe if the route is mounted again, and so that a scheduled `hard-delete-platform` job always has a handler.

**Endpoint (existing, MIT; do not change the order of these steps)**
- `DELETE /v1/platforms/:id`, `securityAccess.platformAdminOnly([PrincipalType.USER])`, `mcp: { deny: true }`, params `{ id: ApId }`, response 204 with empty body.
1. `platformToEditMustBeOwnedByCurrentUser` (only the platform owner).
2. `hasActiveSubscription(plan.plan)` true: `DOES_NOT_MEET_BUSINESS_REQUIREMENTS` "Cancel your subscription before deleting this platform". In Community `plan.plan` is `null`, so never blocks.
3. `platformPlanHooks.deleteStripeCustomer(id)` (no-op in Community).
4. Set the calling owner's user row `status = INACTIVE`.
5. For every project of the platform, `platformProjectHooks.markForDeletion({ id, platformId })` (soft-delete + `HARD_DELETE_PROJECT` job per project).
6. `purgeDate = now + PLATFORM_PURGE_DELAY_DAYS days`. `PLATFORM_PURGE_DELAY_DAYS = 7` (in `@activepieces/shared`, `ee/billing`).
7. Upsert system job `hard-delete-platform` with `data: { platformId }`, `jobId: hard-delete-platform-<platformId>`, one-time at `purgeDate`, `attempts: 25`, `backoff: { type: 'fixed', delay: 60000 }`.
8. NEW: `platformTeardown.begin({ platformId, ownerUserId, purgeDate })` then the email (4.1.2). Both after step 7 and before returning 204. Failure of the email must not fail the request (log a warning, continue). Failure of the teardown "begin" steps must fail the request with the underlying error (job already scheduled, so a retry of DELETE is safe: every step is idempotent).

**4.1.1 `beginPlatformTeardown` (new, in `oss-ee/platform/platform-teardown.service.ts`, exported as `platformTeardown = { begin, hardDelete }`)**

Visible contract from MIT callers: it is called once, after the job is scheduled, receives the platform id, and by the time it resolves the platform must be unusable to everyone while data still exists for 7 days (the web dialog promises: everyone signed out, every flow stops, all API keys stop). It does not delete project data. All steps idempotent.
1. Set `status = INACTIVE` on every `user` row with `platformId = <id>` (not only the owner). Inactive users cannot sign in and open sessions stop (docs `permissions.mdx`). No token-version rotation (identities can belong to other platforms; rotating would sign people out of them).
2. Disable every enabled flow of every project of the platform (including soft-deleted projects, `withDeleted: true`) through the normal flow disable path so trigger sources are removed (`triggerSourceService.disable`, as in `flow-service-side-effects.ts`). Do this per flow, continue on per-flow error and rethrow an aggregate error after trying all.
3. Delete all `api_key` rows with `platformId = <id>`.
4. Do NOT touch the platform row, plan row, projects or other data. There is no restore path in the product ("This cannot be undone").

**4.1.2 "Platform deleted" email**
- Recipient: the owner, `userIdentity.email` of the owner user (the controller already loads `user = userService.getOneOrFail({ id: principal.id })`, whose identity is `user.email` in the TODO).
- Template: `src/assets/emails/platform-deleted.html` (already exists). Add `'platform-deleted'` to the `EmailTemplate` union in `oss-ee/helper/email/email-service.ts`. Call `ossEeEmailService(log).send({ platformId, to: <owner email>, template: 'platform-deleted', variables: { purgeDate } })`.
- `purgeDate` variable: `purgeDate.format('MMMM D, YYYY')` (the same format as the web dialog). Branding variables (`platformName`, `fullLogoUrl`, `primaryColorLight`) come from `ossEeAppearanceHelper.getBranding` inside `send`, so the platform row must still exist when it is sent (it does until the purge).
- Subject comes from the template `<title>`: "<platformName> has been deleted". `send` is already a no-op when SMTP is not configured.
- Sent exactly once per DELETE request. No email on purge.

**4.1.3 `HARD_DELETE_PLATFORM` job handler (new)**
- Registered in `app.ts` next to `DELETE_FLOW`: `systemJobHandlers.registerJobHandler(SystemJobName.HARD_DELETE_PLATFORM, (data) => platformTeardown.hardDelete({ log: app.log, platformId: data.platformId }))`. Remove the `TODO(spec)` comment there. Registered for every edition (route-coverage decision).
- Job data: `{ platformId }`. Retried up to 25 times, 60 s apart; the handler must be idempotent and may throw to request a retry.
- Steps, in this order (the order is forced by FKs: `project.platformId -> platform` is `RESTRICT`, `project.ownerId -> user` is `RESTRICT`, `platform.ownerId -> user` is `RESTRICT`, `user.platformId` has no FK, most other platform-scoped tables are `ON DELETE CASCADE`):
  1. Load the platform; if it does not exist, log info and return (already purged).
  2. Safety check: the owner user must be `INACTIVE` (teardown began); otherwise log an error and return without deleting (a stray job must never purge a live platform). Do not throw (no retry).
  3. Managed AI key: `aiProviderService(log).deleteManagedProvider({ platformId })` so the upstream key is revoked through `aiCreditsHooks.revokeActivepiecesKey` before the row cascades away (no-op in Community).
  4. Projects: for every project with `platformId` (`withDeleted: true`), run the same purge as `platformProjectsUsersJobs(log).hardDeleteProjectHandler({ projectId, platformId, preDeletedFlowIds: [] })` inline, sequentially. This removes flows, runs, connections, alerts and cascaded dependants. A project already purged by its own job is skipped by that handler.
  5. Files with `platformId = <id>` and `projectId IS NULL` (platform assets and profile pictures; `file.platformId` has no FK): delete them.
  6. Delete the `platform` row (cascades `platform_plan`, `platform_configuration`, `sso_provider`, `api_key`, `ai_provider`, `platform_model_tier`, `ai_tool_config`, `ai_usage`, `audit_log`, `chat`, `embed_subdomain`, `oauth_app`, `secret_manager`, `template`, `mcp`, `event_destinations`, analytics reports, etc.). `embedding` rows use `RESTRICT`: delete them before this step if present (assumption A5).
  7. Delete every `user` row with `platformId = <id>` and, for each, its `user_identity` if no other user references it (same orphan rule as `userService.delete`, without the owner check, since the platform is gone). Also null `user_identity.lastLoggedInPlatformId` where it equals the platform id.
  8. Log info `platform deleted` with the platform id. Do not email.
- Errors: any step failure rethrows so BullMQ retries; steps 3-7 are safe to repeat.

**Tests to add** (integration, `test/integration/ce/oss-ee/platform-lifecycle/`): calling `platformTeardown.begin` makes users INACTIVE, deletes API keys, disables flows; calling `hardDelete` removes platform, projects, users; the safety check skips an ACTIVE owner; second `hardDelete` is a no-op. Email: with a stubbed SMTP sender, DELETE sends one message to the owner whose HTML contains the formatted purge date.

### 4.2 Seat and limit enforcement

**Where limits live**
`PlatformPlan` (`packages/core/shared/.../platform.model.ts`), table `platform_plan` (migration `1818000000000-AddAutumnBillingColumnsToPlatformPlan` for `usersLimit`, `scheduledUsersLimit`, `billedTeamProjectsLimit`; `1747921788059-AddLimitsOnPlatformPlan` and `1814000000000-AddActiveFlowsLimitToProjectPlan` for the older ones). All are nullable integers; `null` means unlimited.

| Field | Meaning | Community behaviour |
| --- | --- | --- |
| `usersLimit` | Maximum seats (active users plus seat-holding invitations) | Enforced when non-null (4.2.1). Default row has `null`, so unlimited by default. |
| `scheduledUsersLimit` | Seat count that takes effect at the next billing renewal | Ignored. Never read or enforced. Stored only. |
| `billedTeamProjectsLimit` | Number of team projects paid for through billing | Ignored. Never read or enforced. |
| `projectsLimit` | Max projects on the platform | Enforced (existing `assertCanCreateTeamProject`: counts all projects of the platform including personal, `FEATURE_DISABLED` "The platform reached its projects limit" when `count >= limit`). Remove the `TODO(spec)` comment and replace with a one-line note that `billedTeamProjectsLimit` is billing-only and not enforced. |
| `activeFlowsLimit` | Max enabled flows per project | Existing behaviour unchanged (not part of this spec). |
| `includedCredits`, `licenseKey`, `licenseExpiresAt` | Billing | Ignored. |

The Community default plan row (`OSS_EE_DEFAULT_PLAN`) already sets all of these to `null`/`0`; no change. Admin-set non-null values in the DB are respected.

**4.2.1 `userHooks.assertUsersWithinLimit` in Community**
- Replace the no-op default in `user/user-hooks.ts` with the Community implementation (keep the hook shape `{ platformId, entityManager, additionalSeatsNeeded? }`; do not edit the type). Place the logic in `oss-ee/platform/platform-seats.ts` and set it from the platform-lifecycle feature (`userHooks.set(...)`), keeping the CE default file as the no-op so a plain CE build without oss-ee still works. Remove the `TODO(spec)` comment in `user-hooks.ts`.
- Algorithm, inside the caller's transaction (`entityManager`):
  1. Read the plan through `ossEePlanService.getOrCreateForPlatform({ platformId })`. If `usersLimit` is `null`, return.
  2. `userService.lockActiveByPlatformId({ platformId, entityManager })` and `userInvitationsService.lockPendingInvites({ platformId, entityManager })` (serialises concurrent invites and reactivations; both helpers exist).
  3. `active = userService.countActiveByPlatformId({ platformId, entityManager })`; `reserved = userInvitationsService.countReservedSeats({ platformId, entityManager })`.
  4. `needed = additionalSeatsNeeded ?? 1`. If `needed <= 0`, return. If `active + reserved + needed > usersLimit`, throw `ActivepiecesError({ code: ErrorCode.QUOTA_EXCEEDED, params: { metric: PlatformUsageMetric.USERS, usage: active + reserved, limit: usersLimit, message: 'The platform reached its users limit' } })` (HTTP 402).
- Callers (existing, unchanged): invite (`user-invitation.module.ts`, only when `wouldAddNewUser`, with `additionalSeatsNeeded = countAdditionalSeatsNeeded(...)` which is 0 or 1) and reactivation (`user-service.ts` `update`, INACTIVE to ACTIVE, `additionalSeatsNeeded` omitted so 1).
- Out of scope in Community: `TRIAL_SEAT_GRACE_SWEEP` (no handler, trial/billing), revoking invitations when a limit shrinks (`revokeNewestInvitedBetween` stays unused), scheduled seat changes.

**Tests**: with `usersLimit = 2` and one active owner plus one active user, inviting a third new email returns 402 `QUOTA_EXCEEDED`; inviting an existing platform member is allowed; reactivating an INACTIVE user returns 402 when the platform is full; `usersLimit = null` allows all; `scheduledUsersLimit` and `billedTeamProjectsLimit` set to 0 change nothing.

### 4.3 SSO audit events and sign-up attribution

**4.3.1 SAML audit events from `followLiveSaml`**
- Hook: `ssoProviderHooks.followLiveSaml({ entityManager, platformId, previous, saml }): Promise<AuthenticationAuditEventParams[]>` (`authentication/sso-provider-hooks.ts`). It does NOT emit; it returns the events. `platformService.update` emits them after the transaction commits through `platformSideEffects.onAuthenticationSettingsChanged({ platformId, userId, ip, events })` together with the toggle and allowed-domain events (platform.service.ts, already wired). Remove the `TODO(spec)` in `sso-provider.service.ts` by returning events.
- `AuthenticationAuditEventParams` for these: `{ action, data: {} }` with `action` from `AuthenticationSettingEvent`: `SAML_CONNECTED` (`sso.saml.connected`), `SAML_CONNECTION_REPLACED` (`sso.saml.replaced`), `SAML_ENABLED` (`sso.saml.enabled`), `SSO_DISABLED` (`sso.saml.disabled`), `SAML_SETUP_REMOVED` (`sso.saml.removed`). All five already exist in `ApplicationEventName`, the Zod union and the summary text. No shared change, no version bump.
- Decision table (compare configs ignoring `spEntityId`, which is server-managed; use structural deep equality of the `SAMLAuthnProviderConfig` fields):
  | `existing` row (non-draft) | `saml` arg | Row effect (existing) | Events |
  | --- | --- | --- | --- |
  | none | non-null | insert ENABLED | `[SAML_CONNECTED]` |
  | ENABLED | non-null, config differs from stored | update config | `[SAML_CONNECTION_REPLACED]` |
  | ENABLED | non-null, config equal | no-op update | `[]` |
  | DISABLED | non-null | set ENABLED, store config | `[SAML_ENABLED]`, plus `SAML_CONNECTION_REPLACED` first when the config differs from the stored one |
  | ENABLED | null | set DISABLED | `[SSO_DISABLED]` |
  | DISABLED or none | null | none | `[]` |
- `SAML_SETUP_REMOVED`: emitted when `ssoProviderService.remove` deletes a provider row (after the delete). `remove` calls `platformService.update({ saml: null })` first which yields `SSO_DISABLED` through the same path when it was enabled; then emit `SAML_SETUP_REMOVED` via `platformSideEffects.onAuthenticationSettingsChanged({ platformId, userId, ip, events: [{ action: SAML_SETUP_REMOVED, data: {} }] })`. Add optional `userId` and `ip` to `remove` and pass them from `sso-provider.controller.ts` (principal id and `networkUtils.clientIp`). Same optional `userId`/`ip` on `create`/`update` calls to `platformService.update`, so the actor is recorded (assumption A7).
- Events are not emitted for DRAFT providers.
- Audit log persistence (including that SSO events are visible in the audit-log page) is owned by the `audit-logs` feature; this spec only returns the events.

**4.3.2 Sign-up attribution telemetry on Google claim**
- In `oss-ee/sso/federated.controller.ts` `POST /v1/authn/federated/claim` (body `ClaimTokenRequest`, includes optional `attribution: AttributionParams`), after `authenticationSideEffects.onSignIn(...)`, replace the `TODO(spec)`:
  - If `signedUp && !isNil(response.platformId)`: `rejectedPromiseHandler(telemetry(request.log).identifySignUp({ userId: response.id, platformId: response.platformId, method: attributionUtils.signUpMethodFromProvider({ provider: UserIdentityProvider.GOOGLE }), attribution: request.body.attribution }), request.log)` (resolves to `SignUpMethod.GOOGLE`). This mirrors `authentication.controller.ts` sign-up.
  - Not on sign-in of an existing user. Never fail or delay the response on telemetry errors.
- `identifySignUp` already returns early unless `platformConfigurationService.isProductTelemetryEnabled({ platformId })` and PostHog is configured, and omits attribution keys when `attributionUtils.isEmptyAttribution` is true. It sets `$set_once: { signup_method, ...attribution }` on distinct id `userId`.
- SAML ACS (`/v1/authn/saml/acs`) gets no attribution (IdP-initiated form POST; no body field) and no sign-up telemetry call in this spec (assumption A8). The `USER_SIGNED_UP` audit event is already emitted by `onSignIn` for both.
- Tests: unit test with a stubbed `telemetry` asserting `identifySignUp` is called once with `method: 'google'` and the attribution on first sign-up, and not on a second sign-in.

### 4.4 Managed AI provider key lifecycle

**Current MIT behaviour (keep)**
- The `ai_provider` row with `provider = 'activepieces'` is the platform's managed provider (one per platform, partial unique index `idx_ai_provider_platform_id_managed`). It is created lazily by `ensureManagedProviderRow` only when `flagService.aiCreditsEnabled()` (`OPENROUTER_PROVISION_KEY` set) or when `getOrCreateActivePiecesProviderAuthConfig` is called. `auth` is encrypted `{}` until a key exists, then `{ apiKey, apiKeyHash }` (`ActivePiecesProviderAuthConfig`).
- Provisioning is lazy: the first time credentials are needed (`decryptRowAuth` finds no key), `enrichWithKeysIfNeeded` takes the distributed lock `ai_provider_managed_key_<platformId>` (timeout 60 s), re-reads the row, returns the stored key if one appeared meanwhile, otherwise calls `aiCreditsHooks.provisionActivepiecesKey({ platformId })`, then stores the result with a compare-and-set on the observed encrypted `auth` (`storeKeyIfAuthUnchanged`). If the stored key hash differs from the minted one (lost a race) or storing threw, the minted key is revoked with `revokeActivepiecesKey({ hash })`, then the error (if any) is rethrown.
- Revocation: `delete` and `deleteManagedProvider` delete the row in a transaction, then call `revokeKeyIfManaged` (only for `provider = 'activepieces'`, hash read from decrypted `auth`). `revokeManagedKey` swallows and logs errors: a failed revoke never fails the caller.

**Hook contract (`ai/ai-credits-hooks.ts`)**
- `provisionActivepiecesKey({ platformId }): Promise<ActivePiecesProviderAuthConfig>`: must return only a key that is already live, meaning the upstream provider will accept it on the next request. A provisioning implementation must therefore wait until live (poll the provider with a cheap authenticated call, 1 s interval, at most 30 s overall inside the 60 s lock) before resolving, and throw if it never becomes live. The service stores the result as is and does not itself wait (this is the "wait until live" semantic referred to by the `TODO(spec)` in `enrichWithKeysIfNeeded`; the comment there is replaced by "the hook resolves only once the key is live"). A returned `apiKeyHash` must be the value later passed to `revokeActivepiecesKey`.
- `revokeActivepiecesKey({ hash }): Promise<void>`: best-effort, idempotent; revoking an unknown or already revoked hash resolves. May throw; the service logs and continues.

**Community stance (no managed credits)**
- `provisionActivepiecesKey`: always throws `ActivepiecesError({ code: ErrorCode.FEATURE_DISABLED, params: { message: 'Managed AI credits are not available in this edition' } })` (HTTP 402) without any network call and without writing anything. Because it throws before the compare-and-set, no key is stored, no revoke is attempted, the lock is released, the `ai_provider` managed row keeps `auth = {}`. This is exactly the current default in `ai-credits-hooks.ts`; keep it.
- `revokeActivepiecesKey`: resolves `undefined` without a network call, never throws. Current default; keep.
- No oss-ee feature sets `aiCreditsHooks` (`_route-coverage.md` decision); the CE default is the Community implementation.
- Recommended small CE change (not required for the hooks): make `flagService.aiCreditsEnabled()` return `false` when no provisioning implementation is registered, so an operator who sets `OPENROUTER_PROVISION_KEY` in Community does not see an `activepieces` provider that cannot work (see A17 in `platform-projects-users.md`). If not done, the documented outcome is the 402 above on first use.
- Self-hosting rule: nothing here needs setup; the user's own provider keys (OpenAI, Anthropic, etc.) work with no managed-credit hook.

**Key status states (`AiProviderKeyStatus` in `@activepieces/core-utils`)**: `'active' | 'out_of_credits' | 'rejected' | 'unreachable'`, stored on `ai_provider.status` with `statusReason` (max 300 chars), `statusUpdated`, `statusVersion` (compare-and-set counter).
- Classification (`classifyProviderOutcome`): 2xx -> `active`; 401/403 -> `rejected`; 402 or credit-exhaustion text -> `out_of_credits`; 429 rate-limit text and other transient errors -> no change; other non-empty errors without status -> `unreachable`.
- `aiProviderHealth.record` writes the status only if it changed, or the last write is older than 15 minutes (throttle), and (when `expectVersion` is given) the version still matches; it bumps `statusVersion`.
- New keys start `active`. `recheck` of a managed (`activepieces`) row returns the stored status without probing (managed keys are never validated through `validateConnection`). In Community the managed row never holds a key, so its status stays at the column default and is never updated by observations.
- Hook-level rule for a future provisioning implementation: a freshly provisioned key is stored with `status 'active'`; the upstream 402 for exhausted credits is mapped by the normal observation path to `out_of_credits`; revoking never changes `status` (the row is deleted).

**Tests**: with `OPENROUTER_PROVISION_KEY` set in CE, asking for managed-provider credentials yields 402 `FEATURE_DISABLED` and leaves the row `auth` empty; deleting a managed provider row resolves without error (revoke no-op); a stubbed hook that returns a key stores it, and a stubbed hook whose stored hash loses the race triggers `revokeActivepiecesKey` with the minted hash.

### 4.5 Files to create or change (summary for the implementer)
- Create: `oss-ee/platform/platform-teardown.service.ts` (`platformTeardown = { begin, hardDelete }`), `oss-ee/platform/platform-seats.ts` (`assertUsersWithinLimit` implementation), a feature registration (`platform-lifecycle.feature.ts`, listed in the oss-ee feature list) that sets `userHooks`.
- Change: `platform/platform.controller.ts` (call `platformTeardown.begin` and send the email at the TODO), `app.ts` (register the handler, drop two TODOs that this spec covers: HARD_DELETE_PLATFORM; the hook-wiring TODO at line 225 stays, other hooks are covered by their own specs), `oss-ee/helper/email/email-service.ts` (template union), `oss-ee/sso/sso-provider.service.ts` and `sso-provider.controller.ts` (events, actor), `oss-ee/sso/federated.controller.ts` (telemetry), `oss-ee/platform-projects-users/platform-projects-users.service.ts` (comment only), `user/user-hooks.ts` (comment only), `ai/ai-provider-service.ts` (replace the TODO comment).
- No change to `packages/core/shared`; no `@activepieces/shared` version bump. No migrations (all columns exist). No new entities.

## 5. Tests used as spec
- Integration tests (must pass): the existing `test/integration/ce/**` suites unchanged (platform, authentication, flags, user invitations); the new tests listed per section.
- Unit tests used only as behaviour hints: none (no test under `test/` covers teardown, seat limits or the managed-key hooks; `test/unit/app/ee/authentication/saml-authn/saml-attributes.test.ts` is irrelevant here).

## 6. Open questions and assumptions
- A1: `DELETE /v1/platforms/:id` stays Cloud-only (not mounted in Community). Chosen: do not widen the route; implement the code paths anyway.
- A2: "Everyone is signed out" is implemented as `status = INACTIVE` for all platform users, relying on the documented behaviour that inactive users cannot use open sessions. Verify in an integration test; if an INACTIVE user's existing JWT still works, add a status check in authentication rather than rotating token versions.
- A3: API keys are deleted at teardown start rather than disabled, because the product text says they stop working and the action is documented as irreversible.
- A4: The handler purges projects inline instead of waiting for the per-project `HARD_DELETE_PROJECT` jobs (those may still be queued; the project handler tolerates a project that is already gone).
- A5: The `embedding` table uses `ON DELETE RESTRICT` against `platform`; the exact table name was not read, so the implementer must find the entity in `oss-ee/embedding/embedding.entities.ts` and delete its platform rows before step 6. Any other `RESTRICT` found by a failing integration test must be handled the same way.
- A6: Non-cascading platform data not found in MIT sources besides `file` (e.g. signing keys, object-store files outside the DB, Redis keys) is not purged. The implementer may add deletions for tables found with a `platformId` and no FK, but must list them in section 7.
- A7: SSO audit events triggered from the SSO provider controller carry the acting user and IP only if the controller passes them; today `platformService.update` is called without them from `ssoProviderService`. Passing them is added here; if this is judged too invasive, emit without actor.
- A8: Only Google claim records sign-up attribution; SAML ACS and the legacy passwordless flow are unchanged. No `ONBOARDING_COMPLETED` telemetry for Google (not requested).
- A9: Community `usersLimit` enforcement exists only to honour a non-null value in `platform_plan`; the default is unlimited, so default behaviour is unchanged. Chosen `QUOTA_EXCEEDED` (402, `PlatformUsageMetric.USERS`) because that error already exists for this purpose, rather than `FEATURE_DISABLED`.
- A10: "Upstream" behaviour for the email subject, timing and recipients was inferred only from the MIT template and web dialog text; details not in those sources (e.g. CC, reply-to) are not provided.
- A11: Wait-until-live timing (1 s interval, 30 s cap) is chosen to fit within the existing 60 s lock timeout; it has no Community effect because provisioning is disabled.

## 7. Implementation notes (added after implementation)
Files created, where the implementation diverged from the spec, and why. (Sections 4.1 to 4.3 implemented; 4.4 is not part of this change.)

- Created `oss-ee/platform/platform-teardown.service.ts` (`platformTeardown(log) = { begin, sendDeletedEmail, hardDelete }`, a log-taking factory like the neighbouring services, not the `{ log, ... }` object style), `platform-seats.ts`, and `platform-lifecycle.feature.ts` (sets `userHooks`, registered in `oss-ee.module.ts`).
- `begin({ platformId })` takes only the platform id: the owner is already deactivated by the controller and the purge date is only needed by the email, which the controller sends through `sendDeletedEmail` (failures are logged, not thrown).
- A5: the `RESTRICT` table is `signing_key` (`oss-ee/embedding/embedding.entities.ts`); it is deleted before the platform row. No other non-cascading tables were added (A6).
- `hardDelete` deletes the platform row, the users and orphaned identities in one transaction, so a failure leaves no half-purged platform.
- Flow disabling in `begin` calls `triggerSourceService.disable` and sets `status = DISABLED` directly rather than going through `flowService.updateStatus` (that path needs a published version and user context).
- `SAML_CONNECTION_REPLACED` is decided against the stored provider row. `ssoProviderService.update` no longer pre-writes the config for an ENABLED provider; `followLiveSaml` writes it, otherwise the stored config would already equal the new one.
- `userId`/`ip` are passed from `sso-provider.controller.ts` to `update` and `remove` only; `create` never calls `platformService.update`, so it has no actor to record. `SAML_SETUP_REMOVED` is skipped for DRAFT providers.
- `HARD_DELETE_PLATFORM` is registered in `app.ts`.
- Not verified: A2 (an INACTIVE user's existing JWT) has no test here; the DELETE route is Cloud-only and is not mounted in the test edition, so the email is tested through `sendDeletedEmail` with a stubbed SMTP sender.
