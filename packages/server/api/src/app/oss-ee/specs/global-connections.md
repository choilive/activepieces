# Spec: global-connections

## 1. Feature
- Feature: global-connections. Platform-wide (global, `scope = PLATFORM`) app connections shared across projects, the
  platform OAuth2 service plugged into `setPlatformOAuthService(...)`, and the licensed symbols that Community
  app-connection code imports.
- Author: spec agent: global-connections
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`)

## 2. Sources consulted
All read at base commit d8eb1d31ad (plus the uncommitted oss-ee scaffolding on the working branch, which is clean-room code).

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| tmp/spec-agent-common.md | n/a (scratch) | Spec-author rules and output format |
| packages/server/api/src/app/oss-ee/README.md, SPEC_TEMPLATE.md, specs/foundation.md | working tree | Process, template, foundation helpers (`ossEeAuthorization`, fixed Community plan) |
| packages/server/api/src/app/oss-ee/global-connections/*.ts, oss-ee-feature.ts, oss-ee.module.ts, oss-ee-legacy.ts, authorization/oss-ee-authorization.ts (export block only) | working tree | Stub to fill, feature registration order (global-connections before oauth-apps), available auth helpers |
| packages/server/api/src/app/ee-loader.ts (import lines + `registerEdition`) | working tree | Where licensed `globalConnectionModule` and `setPlatformOAuthService(platformOAuth2Service(app.log))` are registered for EE/CLOUD |
| .agents/features/global-connections.md | d8eb1d31ad | Endpoint table, auth, service delegation, audit events, plan flag |
| .agents/features/app-connections.md | d8eb1d31ad | Scope model, refresh/locking, PLATFORM_OAUTH2 type, delete guard, UI description |
| packages/server/api/src/app/app-connection/app-connection-service/app-connection-service.ts | d8eb1d31ad | Service API the feature delegates to (upsert/update/list/delete/getOneOrThrowWithoutValue/removeSensitiveData); EE imports and how they are used |
| packages/server/api/src/app/app-connection/app-connection-service/app-connection.handler.ts | d8eb1d31ad | PLATFORM_OAUTH2 refresh dispatch, needRefresh, lock key, error-to-ERROR status, revalidate skips PLATFORM_OAUTH2 refresh |
| packages/server/api/src/app/app-connection/app-connection-service/oauth2/index.ts, oauth2-service.ts | d8eb1d31ad | `OAuth2Service<PlatformOAuth2ConnectionValue>` contract, `setPlatformOAuthService`, default "Unimplemented platform oauth" |
| packages/server/api/src/app/app-connection/app-connection-service/oauth2/oauth2-util.ts | d8eb1d31ad | `formatOAuth2Response`, `isExpired`, `isUserError`, token URL resolution, authorization URL; `secretManagersService.resolveString` usage |
| packages/server/api/src/app/app-connection/app-connection-service/oauth2/services/credentials-oauth2-service.ts, cloud-oauth2-service.ts | d8eb1d31ad | Reference shape of claim/refresh token exchanges; `secretManagersService.resolveString` usage |
| packages/server/api/src/app/app-connection/app-connection.controller.ts, app-connection.module.ts, app-connection-worker-controller.ts, platform-app-connection.controller.ts, platform-app-connection.module.ts, app-connection.entity.ts | d8eb1d31ad | Controller conventions (status codes, events, audit, page size), worker secret resolution, entity columns/indexes |
| packages/server/api/src/app/helper/application-events.ts, helper/audit-events.ts, helper/security-helper.ts, helper/encryption.ts (exports), helper/error-handler.ts (status map) | d8eb1d31ad | Event emission contract, `globalConnectionListed` audit action, owner resolution for SERVICE principals, encrypt/decrypt API, ErrorCode to HTTP mapping |
| packages/server/api/src/app/core/security/authorization/fastify-security.ts (platformAdminOnly, publicPlatform) | d8eb1d31ad | Security config shapes |
| packages/server/api/src/app/database/migration/postgres/1699221414907-AddOAuth2AppEntiity.ts, 1764867709704-UnifyCommunityWithEnterprise.ts (oauth_app parts + edition gate), 1772027509095-AddPreSelectForNewProjectsToAppConnection.ts, 1787200000000-AddProjectIdsGinIndexToAppConnection.ts, 1731532843905-AddGlobalConnectionsAndRbacForPlatform.ts (grep lines) | d8eb1d31ad | `oauth_app` and `app_connection` schema facts; oauth_app exists in Community via the unify migration |
| packages/server/engine/src/lib/helper/piece-helper.ts (lines ~225-240) | d8eb1d31ad | Engine accepts PLATFORM_OAUTH2 values for OAuth2 pieces |
| packages/core/shared/src/lib/automation/app-connection/app-connection.ts, dto/upsert-app-connection-request.ts, dto/read-app-connection-request.ts | d8eb1d31ad | All request/response schemas, value types |
| packages/core/shared/src/lib/ee/oauth-apps/oauth-app.ts | d8eb1d31ad | `OAuthApp` shape |
| packages/core/shared/src/lib/ee/audit-events/index.ts (Connection events, summary text) | d8eb1d31ad | CONNECTION_UPSERTED / CONNECTION_DELETED payload schema |
| packages/core/shared/src/lib/ee/secret-managers/index.ts (export list), ee/project-members/project-member.ts (export list) | d8eb1d31ad | Types behind the secret-manager and project-member contracts |
| packages/core/shared/src/lib/management/project/project-requests.ts | d8eb1d31ad | `globalConnectionExternalIds` on project create/update |
| packages/core/utils/src/lib/object-utils.ts (`spreadIfDefined`), activepieces-error.ts (ErrorCode, InvalidClaimParams) | d8eb1d31ad | Null-handling of update fields, error params |
| packages/web/src/features/connections/api/global-connections.ts, hooks/global-connections-hooks.ts, hooks/app-connections-hooks.ts (upsert mutation) | d8eb1d31ad | HTTP contract used by the UI; `enabled: platform.plan.globalConnectionsEnabled` |
| packages/web/src/features/connections/api/oauth-apps.ts, hooks/oauth-apps-hooks.ts, utils/oauth2-utils.ts, utils/utils.ts | d8eb1d31ad | How the UI builds PLATFORM_OAUTH2 requests; COMMUNITY skips platform OAuth apps; name-uniqueness check lists global connections with limit 10000 |
| packages/web/src/app/routes/platform/setup/connections/index.tsx, features/connections/components/edit-global-connection-dialog.tsx, app/connections/create-edit-connection-dialog.tsx, app/connections/reconnect-button-dialog.tsx (grep), app/connections/oauth2-connection-settings.tsx (grep), features/pieces/utils/form-utils.tsx (global schemas) | d8eb1d31ad | Admin page, list query params, edit/reconnect flows, redirect URL |
| packages/web/src/app/builder/step-settings/piece-settings/connection-select.tsx, app/routes/connections/index.tsx, app/components/sidebar/platform/index.tsx, app/routes/platform/projects/index.tsx + columns.tsx, features/projects/components/new-project-dialog.tsx + edit-project-dialog.tsx, features/billing/components/features-status.tsx (grep lines) | d8eb1d31ad | UI gating and the `preSelectForNewProjects` / `globalConnectionExternalIds` usage |
| packages/server/api/test/integration/cloud/global-connection/global-connection.test.ts | d8eb1d31ad | Binding spec for the four endpoints |
| packages/server/api/test/integration/cloud/project/platform-project-global-connections.test.ts | d8eb1d31ad | Binding spec for project create/update `globalConnectionExternalIds` and list output |
| packages/server/api/test/integration/ee/secret-managers/secret-managers.test.ts (lines 300-460) | d8eb1d31ad | Global upsert must persist the unresolved secret reference |
| packages/server/api/test/integration/ce/app-connection/app-connection.test.ts (delete section), app-connection-replace.test.ts (platform-source cases) | d8eb1d31ad | Existing CE guards around PLATFORM-scope connections |
| packages/server/api/test/integration/cloud/oauth-app/oauth-app.test.ts (header + test names), test/helpers/mocks/index.ts (`createMockOAuthApp`, plan mock) | d8eb1d31ad | oauth_app `clientSecret` stored via `encryptUtils.encryptString` |
| packages/server/api/package.json (test scripts) | d8eb1d31ad | Test edition per folder |
| docs/endpoints/global-connections/*.mdx, docs/openapi.json (global-connections paths), docs/embedding/predefined-connection.mdx | d8eb1d31ad | Public API docs: tag, status codes, client usage with explicit externalId |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened or viewed through git history.

Two content searches touched licensed paths and must be disclosed:
- A repo-wide `grep -rn` over `packages/server` for `preSelectForNewProjects|global-connections|globalConnection|AppConnectionScope.PLATFORM|PLATFORM_OAUTH2` had its `src/app/ee/` matches filtered out with `grep -v` before printing. No licensed line was displayed.
- `grep -rln globalConnectionListed ee/` (run from `src/app`) printed one file path, `ee/global-connections/global-connection-module.ts`. No content was displayed. The only thing learned is that the licensed module uses the MIT `auditEvents.globalConnectionListed` action, which this spec already derives from `helper/audit-events.ts`.

EE symbols seen only in import lines of MIT files:
- `globalConnectionModule` (`./ee/global-connections/global-connection-module`)
- `platformOAuth2Service` (`./ee/app-connections/platform-oauth2-service`)
- `secretManagersService`, `containsSecretManagerReference` (`ee/secret-managers/secret-managers.service`)
- `projectMemberService` (`ee/projects/project-members/project-member.service`)
- `OAuthAppWithEncryptedSecret` (`src/app/ee/oauth-apps/oauth-app.entity`, from test mocks)
- `oauthAppModule`, `OAuthAppEntity`, `secretManagersModule`, `SecretManagerEntity`, `projectMemberModule`, `ProjectMemberEntity`, `platformProjectModule` (ee-loader.ts)

## 4. Behavioural spec

### 4.1 Registration and gating
- Register the feature from `globalConnectionsFeature.register({ app })`. It mounts one module with the prefix `/v1/global-connections`. Under `/api` that is `/api/v1/global-connections`.
- Plan flag: every route in the module requires `platform.plan.globalConnectionsEnabled`. Use the foundation's `ossEeAuthorization.platformMustHaveFeatureEnabled((p) => p.plan.globalConnectionsEnabled)` as a module-level hook. When the flag is off, the route throws `FEATURE_DISABLED`, which returns HTTP 402. In Community the plan is fixed and the flag is always `true` (oss-ee/platform/platform-plan.service.ts).
- Also call `setPlatformOAuthService(<clean-room platform OAuth2 service>)` during register (see 4.4). Until then, Community keeps the default, which throws `Error('Unimplemented platform oauth')` for any PLATFORM_OAUTH2 claim or refresh.
- OpenAPI: use tag `global-connections` and `security: [SERVICE_KEY_SECURITY_OPENAPI]` on every route (docs/openapi.json).

### 4.2 Endpoints
Every route uses `securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE])`. A platform MEMBER user gets 403 (tests). Platform scoping always comes from `request.principal.platform.id`. No route accepts a project id from the caller for scoping.

**POST `/v1/global-connections`**: upsert a global connection.
- Body: `UpsertGlobalConnectionRequestBody` (shared). This is a union of every auth type except PLACEHOLDER, without `projectId`, plus:
  - `scope: 'PLATFORM'`
  - `projectIds: string[]`
  - optional `externalId`, `metadata`, `preSelectForNewProjects`
  - `pieceVersion` is optional.
- Behaviour: call the CE `appConnectionService(log).upsert` with:
  - `platformId` = principal platform
  - `projectIds` = `body.projectIds`
  - `externalId` = `body.externalId`, or a freshly generated `apId()` when absent (assumption A1)
  - `displayName`, `pieceName`, `pieceVersion`, `type`, `value`, `metadata` and `preSelectForNewProjects` from the body
  - `scope = AppConnectionScope.PLATFORM`
  - `ownerId = securityHelper.getUserIdFromRequest(request)`. That is the user id for USER principals and the platform `ownerId` for SERVICE principals.
- What the CE service already does on upsert:
  - Validates the piece version (semver), otherwise `VALIDATION`.
  - Asserts every project id exists on the platform, otherwise `ENTITY_NOT_FOUND`, which returns 404. The test "Fails if project ids are invalid" checks this.
  - Resolves secret-manager references only for validation.
  - Claims the OAuth2 code for OAuth2 types, which reaches the platform OAuth2 service for PLATFORM_OAUTH2.
  - Validates credentials through the engine (skipped when `AP_ENVIRONMENT=TESTING`).
  - Encrypts `{...validated, ...value}`, so the raw secret-manager reference wins and is what gets persisted. The secret-managers test checks this.
  - Finds an existing row by (`externalId`, `scope`, `platformId`, `projectIds` contains body.projectIds) and reuses its id.
- Side effect: `applicationEvents(log).sendUserEvent(request, { action: ApplicationEventName.CONNECTION_UPSERTED, data: { connection } })`, where `connection` is the sanitised result.
- Response: 201 with `AppConnectionWithoutSensitiveData`. The response includes `pieceVersion`, which the test checks equals the request value, and `usingSecretManager`.
- Errors:
  - 403 (`AUTHORIZATION` / `PERMISSION_DENIED`) for non-admins
  - 404 (`ENTITY_NOT_FOUND`) for unknown project ids or an unknown piece
  - 409 (`VALIDATION`) for a bad piece version
  - `INVALID_APP_CONNECTION` (400) for failed validation
  - `INVALID_CLAIM` / `INVALID_CLOUD_CLAIM` (400) for OAuth claim failures
  - 402 when the feature is disabled
  - Zod 400 for a malformed body

**POST `/v1/global-connections/:id`**: update metadata and assignment.
- Params: `{ id: ApId }`.
- Body: `UpdateGlobalConnectionValueRequestBody`: `displayName` (min 1), optional `projectIds: string[]`, optional `metadata`, optional `preSelectForNewProjects: boolean`.
- Behaviour: call `appConnectionService.update` with:
  - `id`
  - `platformId`
  - `scope = PLATFORM`
  - `projectIds: null` (no project filter)
  - `request = { displayName, projectIds: body.projectIds ?? null, metadata, preSelectForNewProjects }`
- What the CE service does on update:
  - If `projectIds` is given, every id must belong to the platform, otherwise `ENTITY_NOT_FOUND` (404, checked by a test).
  - A missing or null `projectIds`, `metadata` or `preSelectForNewProjects` leaves that column unchanged (`spreadIfDefined` drops nil).
  - `displayName` is always written.
  - `projectIds` **replaces** the whole array. It does not merge.
- Response: 200 with `AppConnectionWithoutSensitiveData`. The `displayName` is updated (test).
- Not found: the CE service's final `findOneByOrFail` throws a TypeORM error when no PLATFORM-scope row matches. Check existence first with `getOneOrThrowWithoutValue({ id, platformId, projectId: null })` plus a scope check, and return 404 `ENTITY_NOT_FOUND` (assumption A3).
- No application event is required (assumption A4).

**GET `/v1/global-connections`**: list.
- Query: `ListGlobalConnectionsRequestQuery`. That is `ListAppConnectionsRequestQuery` without `projectId`: `cursor?`, `scope?`, `pieceName?`, `displayName?`, `status?` (repeatable array of `AppConnectionStatus`), `limit?` (coerced number).
- Behaviour: call `appConnectionService.list` with:
  - `platformId`
  - `projectId: null`
  - `scope: AppConnectionScope.PLATFORM`, forced even if the query sends `scope` (assumption A5)
  - `pieceName`, `displayName` (ILIKE `%x%`), `status` (IN)
  - `cursorRequest: cursor ?? null`
  - `limit: limit ?? 10` (assumption A6: same default as every CE connection controller)
  - `externalIds: undefined`
- Map every row through `removeSensitiveData`, which strips `value` and adds `usingSecretManager`. `owner` and `flowIds` stay on each row.
- Audit: `wideEvent.audit(auditEvents.globalConnectionListed({ actor: auditEvents.actorFromPrincipal(request.principal), target: { type: 'platform', id: platformId, connectionCount: data.length } }))`. This mirrors the CE `connectionListed` call (assumption A7 on the target fields).
- Response: 200 with `SeekPage<AppConnectionWithoutSensitiveData>` (`data`, `next`, `previous`). Ordering is ascending by `created` (CE paginator).
- The web UI calls this with `limit` 9999 or 10000 to count per-project assignments and to check name uniqueness, so large limits must work.

**DELETE `/v1/global-connections/:id`**
- Params: `{ id: ApId }`.
- Behaviour:
  1. Load the connection with `getOneOrThrowWithoutValue({ id, platformId, projectId: null })`. A missing row gives 404.
  2. If its scope is not PLATFORM, return 404 (assumption A8).
  3. Call `appConnectionService.delete({ id, platformId, scope: PLATFORM, projectId: null })`. This is a hard delete. Flows that reference it are not changed.
  4. Send `CONNECTION_DELETED` with `data: { connection }` through `applicationEvents.sendUserEvent`.
- Response: 204 with no body.

### 4.3 Project assignment (`globalConnectionExternalIds`)
- Shared `CreatePlatformProjectRequest` and `UpdateProjectPlatformRequest` carry an optional `globalConnectionExternalIds: string[]`.
- Ownership: the project routes (`POST /v1/projects`, `POST /v1/projects/:id`) are owned by the platform-projects-users feature, and today run on the licensed `platformProjectModule` in Community.
- This feature should expose an assignment operation that the project routes can call. The binding test is `platform-project-global-connections.test.ts`. The operation must:
  - Only touch `app_connection` rows with `scope = PLATFORM` and `platformId` = the project's platform. Connections on other platforms are never modified.
  - On create, add the new project id to `projectIds` of every PLATFORM connection whose `externalId` is in the list. Unlisted connections are untouched. When the list is omitted, assign nothing. There is no server-side auto-assign from `preSelectForNewProjects`; see A9.
  - On update with the field present, make membership match the list. Add the project id to the listed connections and remove it from every other PLATFORM connection on the platform that currently contains it. An empty list removes all.
  - On update with the field absent, change nothing.
  - Never duplicate a project id inside `projectIds`.
  - Silently ignore unknown externalIds.
  - Do nothing (and not fail) when `platform.plan.globalConnectionsEnabled` is false.
  - Not alter other project fields. The project update still returns the updated project.

### 4.4 Platform OAuth2 service (`setPlatformOAuthService`)
Implements `OAuth2Service<PlatformOAuth2ConnectionValue>` from `app-connection-service/oauth2/oauth2-service.ts`. CE calls `claim` from `validateConnectionValue` (on upsert of type PLATFORM_OAUTH2) and calls `refresh` from `appConnectionHandler.refresh`. The refresh runs under the distributed lock keyed `${platformId}_${externalId}`, only when `needRefresh` is true (`oauth2Util.isExpired`). It is never called during revalidate, because the handler skips refresh for PLATFORM_OAUTH2.

Data source: the platform's configured OAuth app comes from table `oauth_app`, owned by the oauth-apps feature. Look it up by (`platformId`, `pieceName`); a unique index exists. The columns are `clientId` (plain) and `clientSecret`, an `EncryptedObject` produced by `encryptUtils.encryptString`. Decrypt it with `encryptUtils.decryptString`.

**claim**
- Input: `ClaimOAuth2Request { projectId, platformId, pieceName, request: { grantType: AUTHORIZATION_CODE, code, tokenUrl, clientId, props, authorizationMethod, codeVerifier, redirectUrl } }`.
- `tokenUrl` is already resolved from piece metadata, with props substituted.
- `clientId` is the value the UI took from the oauth app list (`value.client_id`).
- `codeVerifier` is `value.code_challenge`.
- `redirectUrl` is `value.redirect_url`. That is the `THIRD_PARTY_AUTH_PROVIDER_REDIRECT_URL` flag value in the UI.

Steps:
1. Load the oauth app for (platformId, pieceName). If none exists, throw `INVALID_CLAIM` with params `{ clientId, tokenUrl, redirectUrl, message }` (assumption A10).
2. POST to `tokenUrl` with `content-type: application/x-www-form-urlencoded` and `accept: application/json`. Use `safeHttp` from `@activepieces/server-utils` (SSRF rule; CE credentials service uses `safeHttp.retryingAxios`).
   - Form fields: `grant_type=authorization_code`, `code`, `redirect_uri`, and `code_verifier` when present.
   - Client authentication follows `authorizationMethod` (default BODY):
     - BODY: send `client_id` and `client_secret` as form fields.
     - HEADER: send `Authorization: Basic base64(clientId:clientSecret)`.
   - The client id is the oauth app's `clientId`, and the secret is the decrypted `clientSecret` (assumption A11 on which client id wins).
3. Return the value:
   ```
   type: PLATFORM_OAUTH2
   ...oauth2Util.formatOAuth2Response(response)
   token_url, client_id, redirect_url, props, authorization_method
   grant_type: AUTHORIZATION_CODE
   ```
   `formatOAuth2Response` sets `claimed_at` and puts the non-token fields into `data`. Never store the client secret in the connection value; `PlatformOAuth2ConnectionValue` has no `client_secret` field.
4. Any failure throws `ActivepiecesError(INVALID_CLAIM, { clientId, tokenUrl, redirectUrl, message: <error_description or 'unknown error'> })`. Log the provider error body and never the secret.

**refresh**
- Input: `RefreshOAuth2Request<PlatformOAuth2ConnectionValue> { pieceName, projectId, platformId, connectionValue }`.

Steps:
1. If `!oauth2Util.isExpired(connectionValue)`, return the value unchanged.
2. Load the oauth app for (platformId, pieceName) and decrypt its secret. If no app exists, throw an error that `oauth2Util.isUserError` does not classify (assumption A12). The handler then logs it and leaves the status unchanged.
3. POST to `connectionValue.token_url` with:
   - `grant_type=refresh_token` and `refresh_token`
   - client auth per `connectionValue.authorization_method` (default BODY)
   - a 20s timeout
4. Merge only the non-null fields of `formatOAuth2Response(response)` over the old value, so a missing `refresh_token` in the response keeps the old one. Keep `props`, `type`, `client_id`, `redirect_url` and `token_url`.
5. Let axios errors propagate. The handler marks the connection `ERROR` when the provider returns `invalid_grant` (`oauth2Util.isUserError`), and otherwise keeps the status.

Outside this service, CE already strips `refresh_token` to `(REDACTED)` for PLATFORM_OAUTH2 values on read (`oauth2Util.removeRefreshTokenAndClientSecret`). The authorization URL is built by the CE `POST /v1/app-connections/oauth2/authorization-url` from the clientId the UI sends, so no new endpoint is needed.

### 4.5 Licensed symbols imported by CE app-connection code (interface to provide)
These belong to the secret-managers and project-members features. They are listed here because CE app-connection code needs them. Global-connections must not re-implement them; it depends on whatever those features export. Until they are replaced, the imports stay on the licensed module.

| CE file | Symbol | Expected behaviour |
| --- | --- | --- |
| app-connection-service.ts (upsert) | `secretManagersService(log).resolveObject({ value, platformId, projectIds })` | Returns a deep copy of `value` with every string secret-manager reference resolved to its secret. The reference format is `{{<secretManagerConnectionId><SecretManagerFieldsSeparator><path>}}`, with the separator `'\|ap_sep_v1\|'` from shared. A value with no references is returned unchanged. Throws `SECRET_MANAGER_GET_SECRET_FAILED` or `SECRET_MANAGER_CONNECTION_FAILED` on failure. The result is used only for validation and claiming, never persisted. |
| app-connection-service.ts (removeSensitiveData) | `containsSecretManagerReference(value: EncryptedObject \| AppConnectionValue): boolean` | Synchronous. Returns true when the (unencrypted) value contains a reference string. Note that CE passes the raw `value` column, which is an encrypted object on DB rows. Returning `false` for anything that is not a plain value object is acceptable. Feeds `usingSecretManager` in every response. |
| app-connection-worker-controller.ts | `secretManagersService(log).resolveObject({ value, projectIds: [projectId], platformId, throwOnFailure: false })` | Same as above. With `throwOnFailure: false`, an unresolvable reference is left as-is instead of throwing. Applied to the value returned to the engine. |
| oauth2-util.ts (`buildAuthorizationUrl`) | `secretManagersService(log).resolveString({ key: clientId, platformId, throwOnFailure: true, projectIds? })` | Returns the resolved string when `key` is a reference, and `key` itself otherwise. |
| credentials-oauth2-service.ts (refresh) | `secretManagersService(log).resolveString({ key, platformId, projectIds?, throwOnFailure: true })` | Same as above, for `client_id` and `client_secret`. |
| app-connection-service.ts (`getOwners`, non-Community editions only) | `projectMemberService(log).list({ platformId, projectId, cursorRequest: null, limit: 1000, projectRoleId: undefined })` | Returns `SeekPage<ProjectMemberWithUser>`. CE reads `data[].user.firstName`, `.lastName` and `.email`. It is not reached when `AP_EDITION=ce`, because the edition check returns early. |

### 4.6 DB tables and columns
No new tables or migrations. Register no entities. `globalConnectionsEntities` stays `[]`.

`app_connection` (CE entity `app-connection.entity.ts`) has these columns: `id`, `created`, `updated`, `displayName`, `externalId`, `type`, `status` (default ACTIVE), `platformId` (not null), `pieceName`, `ownerId` (nullable, FK `fk_app_connection_owner_id` to `user`, ON DELETE SET NULL), `projectIds` (varchar[] not null), `scope` (`PROJECT` / `PLATFORM`), `value` (jsonb `EncryptedObject`), `metadata` (jsonb, nullable), `pieceVersion`, and `preSelectForNewProjects`. The last column is a boolean, not null, default false; source: migration 1772027509095.

Indexes:
- `idx_app_connection_platform_id_and_external_id` on (`platformId`, `externalId`), not unique
- `idx_app_connection_owner_id`
- GIN `idx_app_connection_project_ids_gin` on `projectIds` (migration 1787200000000)

Global connections are the rows with `scope = 'PLATFORM'`. Several PLATFORM rows can share an `externalId` when their `projectIds` sets are disjoint, because uniqueness is not enforced.

`oauth_app` (read only), per migrations 1699221414907 and 1764867709704:
- Columns: `id` varchar(21) PK, `created`, `updated`, `pieceName` varchar not null, `platformId` varchar(21) not null, `clientId` varchar not null, `clientSecret` jsonb not null.
- Unique index `idx_oauth_app_platformId_pieceName`.
- FK `fk_oauth_app_platform_id` to `platform` ON DELETE CASCADE.
- The table exists in Community through the 1764867709704 unify migration.

### 4.7 Side effects, jobs, caching, external services
- Application events: `CONNECTION_UPSERTED` on upsert and `CONNECTION_DELETED` on delete. Payload shape: shared `ConnectionEvent`, `data.connection` with `displayName`, `externalId`, `pieceName`, `status`, `type`, `id`, `created` and `updated`.
- Audit wide event `global-connection.listed` on list.
- External HTTP: the OAuth provider token endpoints, only through `safeHttp`.
- No emails, websockets, background jobs or caches.

### 4.8 Web UI gating (informational, no web changes in scope)
- Sidebar entry "Global Connections" goes to `/platform/setup/connections`. It is locked when `!platform.plan.globalConnectionsEnabled`. The page is wrapped in `LockedFeatureGuard` with the same flag.
- `globalConnectionsQueries.useGlobalConnections` has `enabled: platform.plan.globalConnectionsEnabled`.
- The platform projects table shows a `globalConnectionsCount` column, and the new/edit project dialogs show a `globalConnectionExternalIds` picker, only when the flag is on.
  - The new-project dialog pre-ticks connections whose `preSelectForNewProjects` is true.
  - The admin page shows a "Default" tag for them.
- The create dialog in global mode requires at least one project client-side, posts `scope: PLATFORM` and includes a generated `externalId`. Reconnecting a PLATFORM connection from the project page or the builder also posts to `/v1/global-connections`. The edit dialog posts `{ displayName, projectIds, preSelectForNewProjects }`.
- `oauthAppsQueries.usePiecesOAuth2AppsMap` skips `GET /v1/oauth-apps` when the edition flag is `COMMUNITY`. So the Community web UI never offers PLATFORM_OAUTH2 connections, even after the server supports them; it is reachable only through the API.

## 5. Tests used as spec
Integration tests must pass under CE once their imports are repointed to MIT or clean-room code. They currently live in `cloud/` and `ee/`, so they must be copied or moved into `test/integration/ce/`, or run with `AP_EDITION=ce`.
- `test/integration/cloud/global-connection/global-connection.test.ts`:
  - Upsert as the platform owner returns 201 and echoes `pieceVersion`.
  - Upsert as a MEMBER returns 403.
  - Upsert with an unknown project id returns 404.
  - List as the owner returns 200; as a MEMBER, 403.
  - Delete as the owner returns 204; as a MEMBER, 403.
  - Update as the owner returns 200 with the new `displayName`; as a MEMBER, 403.
  - Update with an unknown project id returns 404.
- `test/integration/cloud/project/platform-project-global-connections.test.ts`: create and update of a project with `globalConnectionExternalIds`. It covers assign, none specified, add, remove-all, swap, no duplicates, cross-platform isolation, and keeping other fields. In Community the plan is fixed, so "ignores globalConnectionExternalIds when feature is disabled" cannot switch the flag off. It still passes because unknown externalIds are ignored. This test depends on the project routes owned by platform-projects-users.
- `test/integration/ee/secret-managers/secret-managers.test.ts` ("should not allow persisting resolved secrets in the database"): a global upsert with a secret reference persists the reference. It depends on the secret-managers feature (vault mocks).
- `test/integration/ce/app-connection/app-connection.test.ts` and `app-connection-replace.test.ts` (PLATFORM-scope cases): the project routes must keep refusing to delete PLATFORM connections. These are already CE and only regression guards.
- There is no integration test for PLATFORM_OAUTH2 claim or refresh. The `oauth-app.test.ts` cases are owned by oauth-apps; they only confirm how `clientSecret` is stored.
- Unit tests: none relevant. `test/unit/app/app-connection/custom-auth-staleness.test.ts` covers CE custom-auth refresh only.
- Test helper note: `test/helpers/mocks/index.ts` imports `OAuthAppWithEncryptedSecret` from the licensed path. Repoint it to a clean-room type with the same shape: `OAuthApp` plus `clientSecret: EncryptedObject`.

## 6. Open questions and assumptions
- **A1** Upsert without `externalId`: generate `apId()`. The schema makes it optional, the tests read `externalId` back and use it as a key, and the web and docs always send one.
- **A2** Upsert identity (reuse vs new row) is decided by the CE service's (`externalId`, `scope`, `platformId`, `projectIds` ⊇ request.projectIds) lookup. It is kept as-is. A re-upsert with a project set that is not a superset creates a second row with the same externalId. Flagged, not changed.
- **A3** Update or delete of an unknown id or a non-PLATFORM id returns 404 `ENTITY_NOT_FOUND`. The MIT sources are silent.
- **A4** Update sends no application event. The `.agents` doc lists events only for upsert and delete.
- **A5** List forces `scope = PLATFORM` and ignores a `scope` query value. The `.agents` doc says it lists with scope PLATFORM.
- **A6** Default list page size is 10.
- **A7** Audit target for `global-connection.listed` is `{ type: 'platform', id, connectionCount }`.
- **A8** DELETE of a PROJECT-scope id through this route returns 404 and deletes nothing.
- **A9** `preSelectForNewProjects` is stored and returned only; the server does not auto-assign. `.agents/features/*.md` says the connection is "auto-assigned to newly created projects". However:
  - The web pre-fills `globalConnectionExternalIds` client-side.
  - The test "creates project without assigning connections when none specified" only covers `preSelect=false`.

  If server-side auto-assign is wanted, it belongs in the project create path, where `globalConnectionExternalIds` is undefined. Recommendation: do not auto-assign.
- **A10** PLATFORM_OAUTH2 claim when no oauth app is configured for the piece: `INVALID_CLAIM`.
- **A11** For the token exchange, use the stored oauth app `clientId`, not the request's `client_id`. Store the oauth app's clientId in `client_id`. Alternative: reject when they differ. The MIT sources are silent.
- **A12** Refresh when the oauth app was deleted: throw a non-user error. The status is kept, and the connection keeps failing at run time until reconnected.
- **A13** Removing a project does not prune its id from PLATFORM connections. CE `deleteAllProjectConnections` deletes only PROJECT scope. The MIT sources are silent about cleanup; recommend no change.
- **Cross-feature dependencies:**
  - oauth-apps owns `oauth_app` and must expose a read of the decrypted secret, or allow a direct read by schema name `oauth_app`.
  - secret-managers and project-members own the symbols in 4.5.
  - platform-projects-users owns the project routes that call the 4.3 assignment operation.

## 7. Implementation notes
- **Implementer sources:** this spec; specs/_orchestrator-decisions.md; oss-ee/README.md, FEATURES.md; oss-ee/authorization/oss-ee-authorization.ts; oss-ee/oauth-apps/* (service, platform-oauth2.service); oss-ee/secret-managers/secret-managers.service.ts; oss-ee/project-members/project-members.module.ts (module style); app-connection/** (controller, service, oauth2); core/security/authorization/fastify-security.ts; ee-loader.ts (grep of registration lines only); test/integration/cloud/global-connection/global-connection.test.ts; test/integration/ce/oss-ee/secret-managers/secret-managers.test.ts.
- **Files created or changed:** oss-ee/global-connections/{global-connections.module,global-connections.service,global-connections.feature}.ts; oss-ee/oauth-apps/platform-oauth2.service.ts (resolves secret-manager references for client id/secret; TODO removed); test/integration/ce/oss-ee/global-connections/global-connection.test.ts; secret-managers.test.ts (removed marker).
- **Divergences/decisions:** `globalConnectionsService.assignToProject({ log, projectId, platformId, externalIds })` is exported for platform-projects-users; it syncs membership (add listed, remove unlisted) and no-ops when externalIds is undefined or the flag is off. Claim uses the oauth app's clientId (A11). No CE importer of the licensed global-connections module existed (ee-loader registers it only for EE/CLOUD), so no legacy switch to flip. No web changes.
- **Tests:** ce/oss-ee/global-connections (10), secret-managers (22 incl. persisting-resolved-secrets), oauth-apps (6): 38/38 pass. platform-project-global-connections.test.ts not copied: needs project routes owned by platform-projects-users.
- **Clean-room disclosures:** none.
