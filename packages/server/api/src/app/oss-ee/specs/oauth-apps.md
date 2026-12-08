# Spec: oauth-apps

## 1. Feature
- Feature: oauth-apps (platform-level custom OAuth2 app credentials per piece, plus the `PLATFORM_OAUTH2` connection claim/refresh service that consumes them)
- Author: spec agent: oauth-apps
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`)

## 2. Sources consulted

| Path | Contribution |
| --- | --- |
| tmp/spec-agent-common.md | Spec-author rules and required sections |
| packages/server/api/src/app/oss-ee/README.md, SPEC_TEMPLATE.md, specs/foundation.md | Clean-room process, feature stub layout, Community plan and authorization helpers provided by foundation |
| packages/server/api/src/app/oss-ee/oauth-apps/oauth-apps.feature.ts, oauth-apps.entities.ts | Existing empty stubs the implementer fills |
| packages/server/api/src/app/oss-ee/oss-ee-feature.ts, oss-ee-legacy.ts, oss-ee.module.ts / oss-ee-entities.ts (grep for oauth only) | `OssEeFeature.register({ app })` contract; no legacy switch exists for oauth-apps |
| packages/server/api/src/app/ee-loader.ts | Import lines name the licensed symbols; shows `oauthAppModule` and `setPlatformOAuthService(platformOAuth2Service(app.log))` are registered only for CLOUD and ENTERPRISE, never for COMMUNITY |
| packages/core/shared/src/lib/ee/oauth-apps/oauth-app.ts, index.ts; packages/core/shared/src/index.ts (grep) | `OAuthApp`, `UpsertOAuth2AppRequest`, `ListOAuth2AppRequest` schemas; exported from `@activepieces/shared` |
| .agents/features/oauth-apps.md | Endpoints, auth levels, entity, unique index, upsert/list/delete/getWithSecret behaviour, "no plan flag" |
| .agents/features/app-connections.md, .agents/features/ee-overview.md, .agents/contexts/pieces/CONTEXT.md (grep excerpts) | PLATFORM_OAUTH2 = platform-managed app credentials with auto-refresh; domain term |
| docs/admin-guide/guides/manage-oauth2.mdx, docs/_snippets/replace-oauth2-apps.mdx | User-facing flow: Platform Admin → Setup → Pieces → lock icon → Client ID / Secret |
| docs/install/reference/environment-variables.mdx (grep) | `AP_CLOUD_AUTH_ENABLED` controls the Activepieces-hosted (cloud) apps, unrelated to platform apps |
| packages/server/api/src/app/app-connection/app-connection-service/oauth2/index.ts | `oauth2Handler` map, `unimplementedService`, `setPlatformOAuthService` hook (the CE interface) |
| packages/server/api/src/app/app-connection/app-connection-service/oauth2/oauth2-service.ts | `OAuth2Service`, `ClaimOAuth2Request`, `RefreshOAuth2Request`, `OAuth2RequestBody` types |
| packages/server/api/src/app/app-connection/app-connection-service/oauth2/oauth2-util.ts | `formatOAuth2Response`, `isExpired`, `isUserError`, `getOAuth2TokenUrl`, `buildAuthorizationUrl`, redaction of PLATFORM_OAUTH2 refresh_token |
| packages/server/api/src/app/app-connection/app-connection-service/oauth2/services/credentials-oauth2-service.ts | Reference token-exchange/refresh semantics for OAUTH2 (body/header auth, PKCE verifier, `safeHttp.retryingAxios`, merge-non-null, error mapping to INVALID_CLAIM) |
| packages/server/api/src/app/app-connection/app-connection-service/oauth2/services/cloud-oauth2-service.ts | Sibling service shape; CLOUD_OAUTH2 behaviour for comparison |
| packages/server/api/src/app/app-connection/app-connection-service/app-connection-service.ts (lines ~560-680) | PLATFORM_OAUTH2 claim call site: inputs passed, no engine validation afterwards |
| packages/server/api/src/app/app-connection/app-connection-service/app-connection.handler.ts (lines ~40-110, ~200-300) | PLATFORM_OAUTH2 refresh call site, `needRefresh`, revalidate skip, error-to-status handling |
| packages/server/api/src/app/app-connection/app-connection.controller.ts (lines ~160-200, ~360-385) | `POST /v1/app-connections/oauth2/authorization-url` used by the web for PLATFORM_OAUTH2 |
| packages/core/shared/src/lib/automation/app-connection/app-connection.ts | `AppConnectionType.PLATFORM_OAUTH2`, `PlatformOAuth2ConnectionValue`, `BaseOAuth2ConnectionValue` |
| packages/core/shared/src/lib/automation/app-connection/dto/upsert-app-connection-request.ts | `UpsertPlatformOAuth2Request` (client_id, code, code_challenge, scope, authorization_method, props, redirect_url), `GetOAuth2AuthorizationUrlRequestBody` |
| packages/core/piece-types/src/lib/app-connection.ts (lines 50-90) | Same `PlatformOAuth2ConnectionValue` in the thin package (engine side) |
| packages/server/engine/src/lib/helper/piece-helper.ts (grep line) | Engine treats PLATFORM_OAUTH2 like the other OAuth2 types |
| packages/server/api/src/app/database/migration/postgres/1699221414907-AddOAuth2AppEntiity.ts | `oauth_app` DDL (CLOUD/ENTERPRISE) |
| packages/server/api/src/app/database/migration/postgres/1764867709704-UnifyCommunityWithEnterprise.ts (lines 1-30, 60-85, grep for oauth_app) | Same `oauth_app` DDL + unique index + FK created for COMMUNITY |
| packages/server/api/src/app/helper/encryption.ts (lines 1-60) | `EncryptedObject {iv,data}`, `encryptString` / `decryptString` |
| packages/server/api/src/app/core/security/authorization/fastify-security.ts (grep) | `securityAccess.publicPlatform` / `platformAdminOnly` semantics |
| packages/server/api/src/app/core/security/v2/authz/authorize.ts | Admin-only check: SERVICE passes, USER must have `PlatformRole.ADMIN`, else `ErrorCode.AUTHORIZATION` |
| packages/server/api/src/app/helper/error-handler.ts (grep) | AUTHORIZATION → 403, ENTITY_NOT_FOUND → 404 |
| packages/server/api/src/app/helper/pagination/build-paginator.ts, paginator.ts (grep) | Cursor paginator, default limit 100 |
| packages/server/api/src/app/flags/flag.service.ts (lines 1-30, 160-175) | `THIRD_PARTY_AUTH_PROVIDER_REDIRECT_URL` flag (redirect URL used by PLATFORM_OAUTH2) comes from a licensed import |
| packages/server/api/package.json (scripts) | Integration test editions; `check-migrations` schema-drift check runs with `AP_EDITION=ce` |
| packages/server/api/test/integration/cloud/oauth-app/oauth-app.test.ts | Binding spec for the three endpoints |
| packages/server/api/test/helpers/mocks/index.ts (import lines, `createMockOAuthApp`) | Stored secret format (`encryptUtils.encryptString`), `OAuthAppWithEncryptedSecret` type name |
| packages/server/api/test/helpers/db.ts, test/helpers/test-context.ts (lines 1-70), vitest.config.ts | `db.save('oauth_app', …)` resolves repo by schema name; `createTestContext` = USER platform ADMIN |
| packages/server/api/test/integration/cloud/app-credentials/app-credentials.test.ts (grep only) | Confirmed it is a different feature (`AppCredentialType`), not oauth-apps |
| packages/web/src/features/connections/api/oauth-apps.ts | HTTP client: paths, query/body, response types |
| packages/web/src/features/connections/hooks/oauth-apps-hooks.ts | List with `limit: 1000000`; COMMUNITY skip; merge of cloud + platform apps into `PiecesOAuth2AppsMap` |
| packages/web/src/features/connections/utils/oauth2-utils.ts | `getPredefinedOAuth2App` (platform app wins over cloud app) |
| packages/web/src/features/connections/utils/utils.ts (lines 150-210) | Default PLATFORM_OAUTH2 upsert body built from the platform app `clientId` |
| packages/web/src/features/connections/index.ts (grep) | Exports |
| packages/web/src/app/connections/oauth2-connection-settings.tsx (lines 40-130, 290-400) | PLATFORM_OAUTH2 redirect URL = `THIRD_PARTY_AUTH_PROVIDER_REDIRECT_URL` flag; authorization-url call |
| packages/web/src/app/connections/multi-auth-list.tsx (lines 100-170), create-edit-connection-dialog.tsx, embed/embedded-connection-dialog.tsx (grep) | "OAuth2 (Recommended)" option uses the predefined app for authorization-code grants |
| packages/web/src/app/routes/embed/embedded-mcp-authorize-dialog.tsx (grep) | Unrelated (MCP OAuth), excluded |
| packages/web/src/app/routes/platform/setup/pieces/update-oauth2-dialog.tsx | Admin UI: configure (upsert) / delete per piece |
| packages/web/src/app/routes/platform/setup/pieces/index.tsx (lines 40-70, 285-310, grep) | Lock button gated by `platform.plan.managePiecesEnabled`; shown only for OAUTH2 auth not CLIENT_CREDENTIALS |
| packages/web/src/app/components/sidebar/platform/index.tsx (lines 80-115), app/routes/platform-routes.tsx (lines 170-195) | Pieces page locked by `managePiecesEnabled`, not by edition |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, content-searched, or viewed through git history. Content greps over `packages/` excluded those paths.

EE symbols / modules seen only in import lines of MIT files:
- `src/app/ee-loader.ts`: `OAuthAppEntity` (`./ee/oauth-apps/oauth-app.entity`), `oauthAppModule` (`./ee/oauth-apps/oauth-app.module`), `platformOAuth2Service` (`./ee/app-connections/platform-oauth2-service`), plus the other licensed modules listed in specs/foundation.md.
- `test/helpers/mocks/index.ts`: `OAuthAppWithEncryptedSecret` (`src/app/ee/oauth-apps/oauth-app.entity`).
- `oauth2-util.ts`, `credentials-oauth2-service.ts`: `secretManagersService` (`ee/secret-managers/secret-managers.service`), owned by the secret-managers feature.
- `flags/flag.service.ts`: `federatedAuthnService` (`ee/authentication/federated-authn/federated-authn-service`), owned by sso.
- `.agents/features/oauth-apps.md` names files `oauth-app.module.ts`, `oauth-app.service.ts`, `oauth-app.entity.ts` (names only, not opened).

## 4. Behavioural spec

### 4.1 Current CE state (what changes)
- In COMMUNITY today neither the `/v1/oauth-apps` routes nor a PLATFORM_OAUTH2 service are registered (ee-loader registers them only for CLOUD and ENTERPRISE). `oauth2Handler[PLATFORM_OAUTH2]` is `unimplementedService`, which throws `Error('Unimplemented platform oauth')`.
- The `oauth_app` table already exists in COMMUNITY (created by `UnifyCommunityWithEnterprise1764867709704`). No migration is needed.
- The clean-room feature must, from `oauthAppsFeature.register({ app })` (COMMUNITY only): register the three routes below, and call `setPlatformOAuthService(<clean-room service>)` from `src/app/app-connection/app-connection-service/oauth2/index.ts`. ENTERPRISE/CLOUD keep the licensed registrations in ee-loader.
- There is no `ossEeLegacy` switch for this feature; nothing to flip.

### 4.2 HTTP endpoints
All under prefix `/v1/oauth-apps` (served at `/api/v1/oauth-apps`). All scoped to `request.principal.platform.id`; nothing is project-scoped. Sources: web client `oauth-apps.ts`, `.agents/features/oauth-apps.md`, integration test.

| Method | Path | Security | Request | Response |
| --- | --- | --- | --- | --- |
| GET | `/v1/oauth-apps` | `securityAccess.publicPlatform([USER, SERVICE])` (any member of the platform) | query `ListOAuth2AppRequest` (`limit?` coerced number, `cursor?` string) | 200 `SeekPage<OAuthApp>` |
| POST | `/v1/oauth-apps` | `securityAccess.platformAdminOnly([USER, SERVICE])` | body `UpsertOAuth2AppRequest` (`pieceName`, `clientId`, `clientSecret`, all strings) | 200 `OAuthApp` |
| DELETE | `/v1/oauth-apps/:id` | `securityAccess.platformAdminOnly([USER, SERVICE])` | param `id` (string) | 200, empty body |

Details:
- `OAuthApp` = `{ id, created, updated, pieceName, platformId, clientId }`. The response must never contain `clientSecret` (tests assert `clientSecret` is `undefined` on upsert and list). Declare the zod response schemas so serialization strips it, and do not select or return the secret anyway.
- List returns only rows where `platformId = principal.platform.id` (test: member of platform B sees only B's app). Cursor pagination with `SeekPage` (`data`, `next`, `previous`). The web calls it with `limit: 1000000` and expects all rows in one page, so a very large `limit` must work.
- Upsert: one row per `(platformId, pieceName)`. If a row exists for that pair, replace `clientId` and `clientSecret` (and bump `updated`); otherwise insert with a new 21-char `apId()` (test asserts `id` has length 21). `platformId` is always the principal's platform, never from the body. `pieceName` is not validated against installed pieces (the test uses a random word). Returns the stored record without the secret.
- Delete: delete the row matching `id` AND `platformId = principal.platform.id`. If none matches, throw `ErrorCode.ENTITY_NOT_FOUND` (404) (source: .agents doc). Success is 200 (the test asserts `StatusCodes.OK`, not 204).
- Non-admin USER (`PlatformRole.MEMBER`) on POST or DELETE → 403 (`ErrorCode.AUTHORIZATION` from the admin-only check). Tests cover both.
- Errors: 401 unauthenticated (framework), 403 non-admin on mutations, 404 delete not found, 400 schema validation.

### 4.3 Plan-flag gating
None on the server. `.agents/features/oauth-apps.md` says there is no plan flag; routes are not wrapped in `platformMustHaveFeatureEnabled`. (The web hides the admin button behind `platform.plan.managePiecesEnabled`, which is UI only.)

### 4.4 DB table `oauth_app`
Already created by CE migration `1764867709704-UnifyCommunityWithEnterprise.ts` (identical to `1699221414907-AddOAuth2AppEntiity.ts` for EE/Cloud). The entity schema must match it exactly, because `npm run check-migrations` (AP_EDITION=ce) fails on drift.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | varchar(21) | NOT NULL | PK (`PK_3256b97c0a3ee2d67240805dca4`) |
| created | timestamptz | NOT NULL | default now() |
| updated | timestamptz | NOT NULL | default now() |
| pieceName | varchar | NOT NULL | |
| platformId | varchar(21) | NOT NULL | FK `fk_oauth_app_platform_id` → `platform(id)` ON DELETE CASCADE, ON UPDATE NO ACTION |
| clientId | varchar | NOT NULL | plain text |
| clientSecret | jsonb | NOT NULL | `EncryptedObject` `{ iv, data }` |

Unique index `idx_oauth_app_platformId_pieceName` on `(platformId, pieceName)`.

- TypeORM schema name must be `oauth_app`: tests do `db.save('oauth_app', …)` and `repoFactory` resolves repositories by schema name. Register it through `oauthAppsEntities`.
- Secret storage format (binding, from `createMockOAuthApp`): `clientSecret = await encryptUtils.encryptString(rawSecret)`. Decrypt with `encryptUtils.decryptString`. Do not use `encryptObject` (it would JSON-quote the string).
- Platform deletion removes rows via the FK cascade. Nothing else is needed.

### 4.5 Platform OAuth2 connection service (PLATFORM_OAUTH2)
CE interface: `setPlatformOAuthService(service: OAuth2Service<PlatformOAuth2ConnectionValue>)` from `app-connection-service/oauth2/index.ts`. The service has `claim(ClaimOAuth2Request)` and `refresh(RefreshOAuth2Request<PlatformOAuth2ConnectionValue>)`. It is a singleton (the setter wraps it in `(_log) => service`), so pass it a logger when you construct it (e.g. `app.log`).

End-to-end flow (web + CE):
1. The web lists `/v1/oauth-apps`. For each `pieceName` with a platform app it offers "OAuth2 (Recommended)" with `{ oauth2Type: PLATFORM_OAUTH2, clientId }`. A platform app wins over a cloud app for the same piece (`getPredefinedOAuth2App`). This applies only to authorization-code grants.
2. The web calls `POST /v1/app-connections/oauth2/authorization-url` with `clientId` = the platform app's clientId and `redirectUrl` = the `THIRD_PARTY_AUTH_PROVIDER_REDIRECT_URL` flag value. CE `buildAuthorizationUrl` builds the URL. It never needs the secret, and it returns `codeVerifier` when the piece uses PKCE.
3. The web upserts the connection with `UpsertPlatformOAuth2Request.value = { type: PLATFORM_OAUTH2, client_id, code, code_challenge (= codeVerifier), scope, authorization_method, props, redirect_url }`.
4. CE `validateConnectionValue` resolves `tokenUrl` from piece metadata, then calls `claim({ projectId, platformId, pieceName, request: { grantType: AUTHORIZATION_CODE, code, tokenUrl, clientId: value.client_id, props, authorizationMethod, codeVerifier: value.code_challenge, redirectUrl: value.redirect_url } })`. `request.clientSecret` is NOT passed; the service must load it. No engine auth validation follows for PLATFORM_OAUTH2.

`claim` behaviour:
- Load the `oauth_app` row for `(platformId, pieceName)` and decrypt `clientSecret`. If no row exists, fail with `ErrorCode.INVALID_CLAIM` (see 6).
- Run a standard authorization-code token exchange, identical in wire format to the CE OAUTH2 credentials service:
  - POST `tokenUrl` with `application/x-www-form-urlencoded` and `accept: application/json`.
  - Body: `grant_type=authorization_code`, `code`, `redirect_uri=redirectUrl`, plus `code_verifier` when `codeVerifier` is non-empty.
  - Client auth by `authorizationMethod` (default `BODY`). `BODY` sends `client_id` + `client_secret` in the body. `HEADER` sends `Authorization: Basic base64(clientId:clientSecret)`.
  - Use `safeHttp.retryingAxios` (SSRF rule).
- Return a `PlatformOAuth2ConnectionValue`: `{ type: PLATFORM_OAUTH2, ...oauth2Util(log).formatOAuth2Response(responseData), token_url: tokenUrl, client_id: clientId, redirect_url: redirectUrl, props, authorization_method, grant_type: AUTHORIZATION_CODE }`. Never store `client_secret` in the connection value (the type has no such field; the secret stays only in `oauth_app`).
- On any failure, log it and throw `ActivepiecesError({ code: INVALID_CLAIM, params: { clientId, tokenUrl, redirectUrl, message: <error_description from the provider response, or 'unknown error'> } })`, mirroring the credentials service.

`refresh` behaviour:
- If `!oauth2Util(log).isExpired(connectionValue)`, return it unchanged.
- Otherwise load and decrypt the secret for `(platformId, pieceName)`. POST `connectionValue.token_url` with `grant_type=refresh_token` and `refresh_token`, using the same client auth (`authorization_method`, default BODY), `client_id = connectionValue.client_id`, and a 20 s timeout via `safeHttp.retryingAxios`.
- Merge the response like the credentials service: `{ ...connectionValue, ...nonNull(formatOAuth2Response(response)) }`, keeping the original `refresh_token` when the provider omits it, and keep `props` and `type: PLATFORM_OAUTH2`.
- Let provider HTTP errors propagate unwrapped. `app-connection.handler` relies on `oauth2Util.isUserError` (axios `invalid_grant`) to mark the connection `ERROR` instead of failing hard.

CE call sites that depend on this service (no changes needed to them):
- `app-connection-service.ts` `validateConnectionValue` → `oauth2Handler[PLATFORM_OAUTH2].claim`.
- `app-connection.handler.ts` `refresh` → `oauth2Handler[PLATFORM_OAUTH2].refresh`. `needRefresh` uses `isExpired` for PLATFORM_OAUTH2. Revalidate deliberately skips refresh for PLATFORM_OAUTH2.
- `oauth2Util.removeRefreshTokenAndClientSecret` redacts `refresh_token` for PLATFORM_OAUTH2 in API responses.
- The engine (`piece-helper.ts`) consumes PLATFORM_OAUTH2 values like the other OAuth2 types.

### 4.6 "Which pieces have platform OAuth apps"
The server exposes no piece-metadata field for this. The web builds `PiecesOAuth2AppsMap` itself from `GET /v1/oauth-apps` (plus the external `https://secrets.activepieces.com/apps` list for cloud apps when `platform.cloudAuthEnabled`). The list endpoint is the whole contract.

### 4.7 Side effects, jobs, caching, external services
- No emails, audit/application events, websockets, system jobs or caching found in MIT sources.
- External calls happen only in the PLATFORM_OAUTH2 service, to the piece's token URL (user/admin-sourced, so `safeHttp` is mandatory).

### 4.8 Web UI gating (informational; the server does not change it)
- `/platform/setup/pieces` and its lock button are gated by `platform.plan.managePiecesEnabled` (on in the Community plan per foundation). The button appears only for pieces whose auth includes OAUTH2 and whose grantType is not `client_credentials`. Clicking it with an app configured deletes the app immediately (no confirm).
- `oauthAppsQueries.useOAuthAppConfigured` (admin page) has no edition check, so in CE it calls `GET /v1/oauth-apps` (404 today).
- `oauthAppsQueries.usePiecesOAuth2AppsMap` (connection dialogs) **skips the platform list when `edition === ApEdition.COMMUNITY`**. So even with the server implemented, CE users will not get the PLATFORM_OAUTH2 option in the connection dialog until that web check is removed (see 6).

## 5. Tests used as spec
- Integration (binding): `packages/server/api/test/integration/cloud/oauth-app/oauth-app.test.ts`
  - Upsert as platform admin → 200, id length 21, platformId/pieceName/clientId echoed, no clientSecret.
  - Upsert as platform MEMBER → 403.
  - Delete as MEMBER → 403. Delete own app by id as admin → 200.
  - List as admin → own app only, no clientSecret.
  - List as MEMBER of another platform → only that platform's app (platform isolation), no clientSecret.
  - It must pass under CE once copied or repointed into a CE run (e.g. `test/integration/ce/oauth-app/`). The helper `test/helpers/mocks/index.ts` imports `OAuthAppWithEncryptedSecret` from the licensed entity. Repoint it to a clean-room export with the shape `OAuthApp & { clientSecret: EncryptedObject }` (`EncryptedObject` from `src/app/helper/encryption.ts`).
- Unit tests: none found for this feature.
- No existing test covers PLATFORM_OAUTH2 claim/refresh. The implementer should add a CE integration test using a mocked token endpoint if feasible.

## 6. Open questions and assumptions
1. **Allowed principals** are not visible in MIT sources. Assumption: `[USER, SERVICE]` for all three routes. SERVICE passes the admin check by design.
2. **Missing oauth_app on claim/refresh.** Assumption: claim throws `INVALID_CLAIM` (params as in 4.5, message `'no platform oauth app configured'`). Refresh throws `ENTITY_NOT_FOUND` (`entityType: 'OAuthApp'`), which is not a user error, so the refresh fails loudly. The alternative is to mark the connection ERROR.
3. **clientId mismatch** (admin rotated the app after a connection was created). `.agents` hints at `getWithSecret({ platformId, pieceName, clientId? })`. Assumption: look up by `(platformId, pieceName)` only and use the connection's stored `client_id` with the current secret.
4. **Secret-manager references.** CE resolves `clientId` through the secret-managers service in `buildAuthorizationUrl`, and the credentials service resolves `client_id`/`client_secret` the same way. Assumption: the PLATFORM_OAUTH2 service resolves the oauth_app `clientId` and decrypted `clientSecret` the same way (`resolveString({ key, platformId, projectIds, throwOnFailure: true })`), keeping the authorization URL and token exchange consistent. Plain values pass through unchanged.
5. **Upsert id on conflict.** Assumption: keep the existing row id, update only `clientId`, `clientSecret`, `updated`, then re-read and return the row.
6. **List ordering and default limit.** Unspecified. Assumption: order by `created` DESC; default limit = the paginator default (100) when `limit` is absent.
7. **Delete response body.** The test requires 200. Assumption: empty body (the web types it as `void`).
8. **pieceName validation.** None (the test uses arbitrary names). Assumption: no check against piece metadata.
9. **Web COMMUNITY gate** in `usePiecesOAuth2AppsMap` blocks the feature end-to-end in CE. Removing the `edition === ApEdition.COMMUNITY` branch is a web change outside this server spec. The orchestrator must decide whether the implementer makes it.
10. **Redirect URL dependency.** The PLATFORM_OAUTH2 popup uses the `THIRD_PARTY_AUTH_PROVIDER_REDIRECT_URL` flag, which currently comes from licensed `federatedAuthnService.getThirdPartyRedirectUrl()` (owned by sso). This feature assumes the flag keeps returning the platform's `<frontend>/redirect` URL.
11. **Engine/worker principal access.** Not needed. Workers read connections through the CE app-connection worker controller, which triggers refresh server-side.

## 7. Implementation notes
**Implementer sources:**
- Specs/foundation: `oss-ee/specs/oauth-apps.md`, `specs/_orchestrator-decisions.md`, `oss-ee/README.md`, `FEATURES.md`, `oss-ee-feature.ts`, `oss-ee-legacy.ts`, `oss-ee.module.ts`, `oss-ee-entities.ts`, `oss-ee-core.ts`, `authorization/oss-ee-authorization.ts`, `platform/platform-plan.entity.ts`, `oauth-apps/*` stubs.
- Server (non-ee): `app.ts` (grep), `ee-loader.ts` (grep of oauth lines and the edition switch only), `app-connection/app-connection-service/oauth2/{index,oauth2-service,oauth2-util}.ts`, `.../services/credentials-oauth2-service.ts`, `helper/encryption.ts`, `helper/pagination/*`, `core/db/repo-factory.ts`, `database/database-common.ts`, `core/security/authorization/fastify-security.ts`, `app-connection/platform-app-connection.controller.ts`, `user-invitations/user-invitation.{service,module}.ts`, `store-entry/*`, migration `1764867709704-UnifyCommunityWithEnterprise.ts` (oauth_app lines).
- Core: `packages/core/shared/src/lib/ee/oauth-apps/oauth-app.ts`.
- Tests: `test/integration/cloud/oauth-app/oauth-app.test.ts`, `test/helpers/mocks/index.ts`.
- Web: `packages/web/src/features/connections/hooks/oauth-apps-hooks.ts`.

**Files created or changed:** `oss-ee/oauth-apps/{oauth-apps.entities,oauth-apps.service,oauth-apps.controller,oauth-apps.module,oauth-apps.feature,platform-oauth2.service}.ts`; `test/helpers/mocks/index.ts` (import repointed to `OAuthAppWithEncryptedSecret` in oauth-apps.entities, same shape); `test/integration/ce/oss-ee/oauth-apps/oauth-app.test.ts` (copy, only relative imports changed); `packages/web/.../oauth-apps-hooks.ts` (removed the COMMUNITY skip of the platform list; `ApEdition` still used for the cloud list).

**Divergences / decisions:**
- Cross-feature export: `oauthAppsService.getWithSecret({ platformId, pieceName })` returns the app with the decrypted `clientSecret`, or null.
- No ossEeLegacy switch exists for this feature, nothing flipped. No CE importer of the licensed counterpart existed besides the test helper.
- Secret-manager reference resolution for clientId/secret (spec 6.4) is NOT done: TODO(secret-managers) in `platform-oauth2.service.ts`. Plain values work.
- Claim with no app: INVALID_CLAIM with message from the error; refresh with no app: ENTITY_NOT_FOUND (spec 6.2). Lookup by (platformId, pieceName) only (6.3).
- Upsert keeps existing id (6.5); list ordered by `created` DESC (6.6); delete does find-then-delete because `delete().affected` was not reliable under the test DB (pglite returned 404).
- Routes allow [USER, SERVICE] (6.1); no plan gating.

**Tests:** `test/integration/ce/oss-ee/oauth-apps` under AP_EDITION=ce: 6 passed, 0 failed. No claim/refresh test added (no mock token endpoint written). Typecheck clean. The sqlite3 native binding needed a manual `prebuild-install` in the worktree to run tests.

**Clean-room disclosures:** none.
