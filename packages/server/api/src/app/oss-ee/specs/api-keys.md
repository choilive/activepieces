# Spec: api-keys

## 1. Feature
- Feature: api-keys (platform API keys + authentication of API-key / SERVICE principals)
- Author: spec agent: api-keys
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`)

## 2. Sources consulted
All read at the base commit (or the working tree of `feat/oss-ee-clean-room`, for the oss-ee scaffolding files).

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| tmp/spec-agent-common.md | n/a (scratch brief) | Spec-author rules and output format |
| packages/server/api/src/app/oss-ee/README.md, SPEC_TEMPLATE.md, specs/foundation.md | working tree | Process, layout, foundation helpers (feature gate, admin guard, Community plan) |
| packages/server/api/src/app/oss-ee/api-keys/api-keys.feature.ts, api-keys.entities.ts | working tree | Empty stubs the implementer fills in |
| packages/server/api/src/app/oss-ee/oss-ee.module.ts, oss-ee-entities.ts (grep only) | working tree | Stubs are already wired into the feature list and entity list |
| packages/server/api/src/app/oss-ee/oss-ee-legacy.ts | working tree | No legacy switch exists for api-keys |
| packages/server/api/src/app/oss-ee/authorization/oss-ee-authorization.ts | working tree | `platformMustHaveFeatureEnabled` (402) and platform-admin guard semantics, incl. SERVICE bypass |
| packages/server/api/src/app/oss-ee/platform/platform-plan.service.ts (grep) | working tree | Community plan has `apiKeysEnabled: true` |
| packages/core/shared/src/lib/ee/api-key/index.ts | d8eb1d31ad | `ApiKey`, `ApiKeyResponseWithValue`, `ApiKeyResponseWithoutValue`, `CreateApiKeyRequest` |
| packages/core/shared/src/index.ts (grep) | d8eb1d31ad | api-key schemas are exported from `@activepieces/shared` |
| packages/core/shared/src/lib/core/authentication/model/principal.ts | d8eb1d31ad | `ServicePrincipal` shape |
| packages/core/utils/src/lib/id-generator.ts | d8eb1d31ad | `apId`, `secureApId(length)`, alphabet `[0-9A-Za-z]` |
| packages/server/utils/src/crypto.ts | d8eb1d31ad | `cryptoUtils.hashSHA256` = hex SHA-256 |
| .agents/features/api-keys.md | d8eb1d31ad | Endpoints, key format, hashing, truncation, lastUsedAt, gating, delete-not-found behaviour |
| packages/server/api/src/app/core/security/v2/authn/authenticate.ts | d8eb1d31ad | CE call site of `apiKeyService.getByValue`; Bearer `sk-` routing; SERVICE principal shape; error |
| packages/server/api/src/app/core/security/v2/authn/authentication-middleware.ts | d8eb1d31ad | When authentication runs (non-public v2 routes) |
| packages/server/api/src/app/core/security/v2/authz/authorize.ts | d8eb1d31ad | SERVICE passes `adminOnly` and `nonEmbedUsersOnly`; project access is delegated to rbac |
| packages/server/api/src/app/core/security/authorization/fastify-security.ts, common.ts | d8eb1d31ad | `securityAccess.platformAdminOnly([...])` semantics |
| packages/server/api/src/app/helper/error-handler.ts (grep) | d8eb1d31ad | ErrorCode to HTTP status: AUTHENTICATION 401, AUTHORIZATION 403, ENTITY_NOT_FOUND 404, FEATURE_DISABLED 402 |
| packages/server/api/src/app/ee-loader.ts (import lines + `registerEdition` body) | working tree | `ApiKeyEntity`/`apiKeyModule` are registered for CLOUD and ENTERPRISE only, not COMMUNITY |
| packages/server/api/src/app/app.ts (swagger block) | d8eb1d31ad | OpenAPI security scheme `apiKey` (http bearer) |
| packages/server/api/src/app/database/migration/postgres/1701716639135-AddApiKeys.ts | d8eb1d31ad | `api_key` table DDL + FK (CLOUD/EE only) |
| packages/server/api/src/app/database/migration/postgres/1763378445660-AddLastUsedAtToApiKey.ts | d8eb1d31ad | `lastUsedAt` column (CLOUD/EE only) |
| packages/server/api/src/app/database/migration/postgres/1764867709704-UnifyCommunityWithEnterprise.ts (api_key parts) | d8eb1d31ad | Community gets the same `api_key` table incl. `lastUsedAt` and FK |
| packages/server/api/src/app/database/postgres-connection.ts, pglite-connection.ts (grep) | d8eb1d31ad | Migrations are registered; PGlite runs them outside tests and uses `synchronize` in tests |
| packages/server/api/src/app/database/migration/sqlite/* (grep) | d8eb1d31ad | Only `apiKeysEnabled` plan column; no sqlite `api_key` table |
| packages/web/src/features/platform-admin/api/api-key-api.ts | d8eb1d31ad | HTTP contract: paths, bodies, response types |
| packages/web/src/features/platform-admin/hooks/api-key-hooks.ts, features/platform-admin/index.ts | d8eb1d31ad | Query keys, no pagination params |
| packages/web/src/app/routes/platform/security/api-keys/index.tsx | d8eb1d31ad | List UI fields (`displayName`, `truncatedValue`, `created`, `lastUsedAt`), revoke, `LockedFeatureGuard` on `apiKeysEnabled` |
| packages/web/src/app/routes/platform/security/api-keys/new-api-key-dialog.tsx | d8eb1d31ad | Create flow; secret shown once; client-side name required |
| packages/web/src/app/routes/platform-routes.tsx, app/components/sidebar/platform/index.tsx, app/components/global-search/static-pages.ts, features/billing/components/features-status.tsx | d8eb1d31ad | Route `/platform/security/api-keys`, sidebar lock, admin-only search entry, plan label |
| packages/server/api/test/integration/cloud/api-key/api-key.test.ts | d8eb1d31ad | Binding spec for create/list/delete |
| packages/server/api/test/integration/cloud/core/authentication-v2.test.ts | d8eb1d31ad | Binding spec for API-key authentication |
| packages/server/api/test/integration/cloud/core/authorization-v2-basic.test.ts, authorization-v2-project.test.ts (grep + excerpts) | d8eb1d31ad | SERVICE principal authorization expectations |
| packages/server/api/test/helpers/mocks/index.ts (api-key parts, platform plan mock, basic setup) | d8eb1d31ad | `createMockApiKey`, `mockAndSaveBasicSetupWithApiKey`, `generateApiKey` contract |
| packages/server/api/test/helpers/test-context.ts, describe-with-auth.ts, auth.ts (head), README.md (grep) | d8eb1d31ad | `createServiceContext` sends `Bearer <sk-value>`; CE tests run every case as USER and SERVICE |
| packages/server/api/test/integration/cloud/workers/queue-metrics.test.ts, integration/ee/users/user-profile.test.ts (excerpts) | d8eb1d31ad | Examples of SERVICE callers on other features (consumers only) |
| packages/server/api/test (grep -l for api key helpers) | d8eb1d31ad | List of consumer test files (section 5) |
| docs/endpoints/overview.mdx | d8eb1d31ad | Public API auth: `Authorization: Bearer {API_KEY}` |
| docs/admin-guide/guides/project-replace-cli.mdx, docs/embedding/predefined-connection.mdx, docs/admin-guide/guides/scim/providers/okta.mdx (grep) | d8eb1d31ad | API key = platform-scoped SERVICE principal; UI location |
| docs/openapi.json (parsed) | d8eb1d31ad | No `/v1/api-keys` path in public OpenAPI; `apiKey` bearer scheme |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, content-searched, or viewed through
git history. Content greps over `packages/server/api/src` excluded `/src/app/ee/` explicitly.

EE symbols seen only in import lines of MIT files:
- `apiKeyService` from `src/app/ee/api-keys/api-key-service` (imported by `core/security/v2/authn/authenticate.ts`)
- `generateApiKey` from `src/app/ee/api-keys/api-key-service` (imported by `test/helpers/mocks/index.ts`)
- `ApiKeyEntity` from `src/app/ee/api-keys/api-key-entity`, `apiKeyModule` from `src/app/ee/api-keys/api-key-module` (imported by `ee-loader.ts`)
- `rbacService` (`ee/authentication/project-role/rbac-service`), `projectMemberService` (imported by `authorize.ts`; owned by other features)
- `PlatformPlanEntity` (`ee/platform/platform-plan/platform-plan.entity`), `ExternalPrincipal`/`ExternalTokenPayload` (`ee/managed-authn/...`) in test helpers (owned by other features)

`.agents/features/api-keys.md` names the EE files `api-key-module.ts`, `api-key-entity.ts`, `api-key-service.ts`; they were not opened.

## 4. Behavioural spec

### 4.1 Key format
- Raw value: `"sk-"` + 61 random characters from `[0-9A-Za-z]` (i.e. `secureApId(61)`), total length 64. Source: `.agents/features/api-keys.md`; test asserts `value.length === 64` and contains `sk-`.
- `hashedValue`: hex SHA-256 of the full raw value including the `sk-` prefix (`cryptoUtils.hashSHA256`). Source: `.agents`.
- `truncatedValue`: last 4 characters of the raw value. Test asserts length 4. The web renders it as `sk-...{truncatedValue}`.
- The raw value is never stored and is returned only once, in the create response.

### 4.2 HTTP endpoints
Prefix `/v1/api-keys` (served under `/api` in tests, i.e. `/api/v1/api-keys`).
All three routes: `securityAccess.platformAdminOnly([PrincipalType.USER])` (see assumption A1), scoped to `request.principal.platform.id`,
plus the plan gate in 4.3. Not shown in public Swagger (see A5).

| Method | Path | Request | Success | Errors |
| --- | --- | --- | --- | --- |
| POST | `/v1/api-keys` | body `CreateApiKeyRequest` `{ displayName: string }` | 201, `ApiKeyResponseWithValue` | 400 validation (missing/non-string `displayName`), 402, 403 |
| GET | `/v1/api-keys` | none (no `limit`/`cursor` used by web) | 200, `SeekPage<ApiKeyResponseWithoutValue>` with `next: null`, `previous: null` | 402, 403 |
| DELETE | `/v1/api-keys/:id` | param `id` (ApId) | 200, empty body | 404 `ENTITY_NOT_FOUND` if no key with that id on the caller's platform; 402; 403 |

Response field rules:
- Create response: `id` (21-char ApId), `created`, `updated`, `platformId` = caller's platform, `displayName` as sent, `truncatedValue`, `lastUsedAt: null`, `value` (raw key). `hashedValue` must be absent.
- List: every key of the caller's platform only, `hashedValue` absent from each item. No paging: all rows in `data`.
- Delete: hard delete. A key on another platform must be treated as not found (never deleted).
- Note the web client POSTs to `/v1/api-keys/` (trailing slash); the route must accept it (Fastify default `ignoreTrailingSlash` behaviour of the app; verify).

### 4.3 Plan-flag gating
- `platform.plan.apiKeysEnabled` via `ossEeAuthorization.platformMustHaveFeatureEnabled((p) => p.plan.apiKeysEnabled)` on all three routes; false gives `FEATURE_DISABLED` = HTTP 402. Source: `.agents`.
- In Community the derived plan has `apiKeysEnabled: true` (oss-ee `platform-plan.service.ts`), so the feature is always on.
- Authentication with an existing key does NOT check the plan flag (authenticate.ts has no plan check). Keep it that way.

### 4.4 Permissions
- USER principal must be `PlatformRole.ADMIN` of the principal's platform; a `MEMBER` gets 403 (test "Fail if non owner").
- Order: authorization (403) is enforced before the key lookup, so a member deleting an existing key gets 403, not 404.

### 4.5 Authentication of API-key principals (CE `core/security/v2/authn/authenticate.ts`)
Existing CE behaviour that must remain:
- Header `Authorization: Bearer sk-...` → strip `Bearer ` → look up the key by value.
- Any other `Bearer <token>` → JWT access-token path (not this feature).
- Missing or empty header → `{ id: nanoid(), type: UNKNOWN }`.
- Lookup miss → throw `ActivepiecesError({ code: ErrorCode.AUTHENTICATION, params: { message: 'invalid api key' } })` (HTTP 401). Test checks exact equality of the error.
- Lookup hit → principal exactly `{ id: apiKey.id, type: PrincipalType.SERVICE, platform: { id: apiKey.platformId } }` (`ServicePrincipal`; no extra fields, test uses `toEqual`).

Lookup contract the implementer must provide (replaces `apiKeyService.getByValue` from ee):
- Input: raw key string. Compute SHA-256 hex, find the row where `hashedValue` equals it. No platform filter is possible here (the key is what identifies the platform); this is the one deliberate cross-tenant lookup.
- On hit, set `lastUsedAt` to the current time as an ISO-8601 string and return the key (at least `id`, `platformId`). On miss return null/undefined.
- Must work in Community (where `api_key` exists after `UnifyCommunityWithEnterprise`) and must not import from `src/app/ee/`.

SERVICE principal behaviour elsewhere (CE `authorize.ts`, not owned by this feature, for context): SERVICE passes `adminOnly` and `nonEmbedUsersOnly` platform checks; for PROJECT routes access is delegated to rbac, which must reject projects on another platform with `AUTHORIZATION` and message `'Service is not allowed to access this project'` (owned by project-roles-rbac).

### 4.6 Database: table `api_key`
Source: CE migrations `1701716639135-AddApiKeys.ts`, `1763378445660-AddLastUsedAtToApiKey.ts` (CLOUD/EE) and
`1764867709704-UnifyCommunityWithEnterprise.ts` (COMMUNITY). No new migration is needed.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | varchar(21) | NOT NULL | PK, constraint `PK_b1bd840641b8acbaad89c3d8d11` |
| created | timestamptz | NOT NULL | default now() |
| updated | timestamptz | NOT NULL | default now() |
| displayName | varchar | NOT NULL | |
| platformId | varchar(21) | NOT NULL | FK `fk_api_key_platform_id` → `platform(id)` ON DELETE CASCADE, ON UPDATE NO ACTION |
| hashedValue | varchar | NOT NULL | no index, no unique constraint in migrations |
| truncatedValue | varchar | NOT NULL | |
| lastUsedAt | varchar | NULL | ISO string, stored as text, not timestamp |

- Entity schema name must be `api_key`: tests call `db.save('api_key', ...)` and `getRepository('api_key')`, and the foundation matches clean-room schemas to licensed ones by name.
- Tests on PGlite use `synchronize` from entity metadata, not migrations, so the entity must declare the FK relation to `platform` with CASCADE and name `fk_api_key_platform_id`, so the synced schema matches the migrations and production keeps a zero-diff schema.
- Register the schema in `api-keys.entities.ts` (already in `ossEeEntities`).
- No sqlite table exists; no sqlite support required.

### 4.7 Side effects, jobs, caching, external services
- None known: no emails, audit events, websockets, jobs or external calls in MIT sources. Platform deletion removes keys via the FK cascade.
- No caching of key lookups is described; a DB lookup per request is the baseline.

### 4.8 CE call sites to repoint (interface the implementer provides)
| CE file | Current EE symbol | Expected behaviour |
| --- | --- | --- |
| `src/app/core/security/v2/authn/authenticate.ts` | `apiKeyService.getByValue(value)` | Lookup by hashed value + update `lastUsedAt` (4.5). Must work in all editions; the file must stop importing `src/app/ee/` (EE/Cloud may keep using their own via a hook, or the clean-room lookup can be shared, since the table is identical in every edition). |
| `test/helpers/mocks/index.ts` | `generateApiKey()` | Pure function returning `{ secret, secretHashed, secretTruncated }` per 4.1. Used by `createMockApiKey`. |
| `src/app/oss-ee/api-keys/api-keys.feature.ts` | (none; registers routes) | Register the three routes for COMMUNITY. `ee-loader.ts` keeps registering `apiKeyModule` for CLOUD/ENTERPRISE. |

### 4.9 Web UI gating
- Route `/platform/security/api-keys` (platform admin layout). Page wrapped in `LockedFeatureGuard` with `locked={!platform.plan.apiKeysEnabled}`.
- Sidebar Security group item "API Keys" `locked: !platform.plan.apiKeysEnabled`; no edition check. Global search entry `requiresPlatformAdmin: true`.
- Billing feature list labels `apiKeysEnabled` as "API Keys".
- With the Community plan the page is unlocked, so the endpoints must exist in Community.
- UI behaviour relied on: list refetch after create/delete; shows "Never used" when `lastUsedAt` is null; create dialog shows `value` once with copy-to-clipboard; delete is labelled "Revoke".

## 5. Tests used as spec
Integration (must pass under CE once import paths are repointed away from `src/app/ee/`):
- `test/integration/cloud/api-key/api-key.test.ts`: create (201, id length 21, platformId, no hashedValue, displayName, truncatedValue length 4, value length 64 containing `sk-`); delete by a platform MEMBER → 403; list returns only the caller platform's keys without hashedValue.
- `test/integration/cloud/core/authentication-v2.test.ts` (API Key + Anonymous parts): valid key → exact SERVICE principal; `sk-invalid-api-key` → `AUTHENTICATION` 'invalid api key'; null/empty → UNKNOWN.
- `test/integration/cloud/core/authorization-v2-basic.test.ts`, `authorization-v2-project.test.ts`: use `mockAndSaveBasicSetupWithApiKey` to build SERVICE principals; depend on `api_key` table + `generateApiKey`. The project-scoped SERVICE checks belong to project-roles-rbac.
- Consumers that authenticate as SERVICE via `createServiceContext`/`describeWithAuth`/`createMockApiKey` (they need 4.5 to work in CE): `integration/ce/tables/{record,table,field}.test.ts`, `integration/ce/app-connection/app-connection.test.ts`, `integration/ce/flows/flow-run/list-flow-runs.test.ts`, `integration/ce/flows/flow/flow-operations.test.ts`, and cloud/ee tests `git-repos`, `project-members`, `project-release`, `project-replace`, `project`, `user-invitations`, `user/platform-user`, `workers/queue-metrics`, `ee/scim/scim`, `ee/users/user-profile`.

Unit tests: none specific to api keys.

## 6. Open questions and assumptions
- A1 (assumption): management routes allow USER only. `.agents` lists "USER (platform admin)"; whether a SERVICE key may create/delete keys is not stated. Recommend USER only, so a leaked key cannot mint new keys.
- A2 (assumption): DELETE returns 200 with an empty body. `.agents` says 200; the web expects `void`.
- A3 (assumption): list order is not specified. Recommend `created` DESC.
- A4 (assumption): `displayName` has no server-side min length (shared schema has none; web enforces non-empty client-side). Accept as-is. Optionally reject empty with 400; not required by tests.
- A5 (assumption): routes are hidden from public Swagger (`docs/openapi.json` has no `/v1/api-keys` path).
- A6 (assumption): `lastUsedAt` is updated on every successful authentication (per `.agents`). Throttling or a fire-and-forget write is acceptable if it does not change the response; the value is an ISO string.
- A7 (open): lookup by `hashedValue` is unindexed in the migrations. Adding an index would need a migration and is out of scope; keep schema identical.
- A8 (open): `updated` is not specified to change when `lastUsedAt` changes. Recommend a targeted update of `lastUsedAt` only.
- A9 (open): no expiry, rotation, scopes, or per-project keys appear in any MIT source; none are in scope.

## 7. Implementation notes
- **Implementer sources:**
  - oss-ee: README.md, FEATURES.md, specs/api-keys.md, specs/_orchestrator-decisions.md, oss-ee-feature.ts, oss-ee.module.ts, oss-ee-entities.ts, oss-ee-legacy.ts, authorization/oss-ee-authorization.ts, platform/platform-plan.entity.ts, api-keys/* stubs
  - server (non-ee): core/security/v2/authn/authenticate.ts, core/security/authorization/fastify-security.ts, core/db/repo-factory.ts, database/database-common.ts, database/database-connection.ts (excerpt), helper/hooks-factory.ts, app-connection/platform-app-connection.controller.ts, user-invitations/user-invitation.module.ts (import lines), flows/folder/folder.service.ts (error shape), mcp/oauth/token/mcp-oauth-token.service.ts (cryptoUtils use), ee-loader.ts (api-key lines only), server.ts (grep)
  - core/shared: lib/ee/api-key/index.ts; core/utils id-generator (grep)
  - tests: test/integration/cloud/api-key/api-key.test.ts, cloud/core/authentication-v2.test.ts, test/helpers/mocks/index.ts
- **Files created or changed:** oss-ee/api-keys/{api-keys.entities,api-keys.service,api-keys.controller,api-keys.feature}.ts; core/security/v2/authn/authenticate.ts (now uses apiKeysService.getByValue); test/helpers/mocks/index.ts (generateApiKey -> apiKeysService.generateApiKey); test/integration/ce/oss-ee/api-keys/{api-key,authentication-v2}.test.ts (import paths only).
- **Divergences / decisions:**
  - No hook: authenticate.ts calls the clean-room service in every edition (table identical; repo resolved by schema name, so ENTERPRISE/CLOUD keep working with the licensed entity). ee-loader keeps registering the licensed module for CLOUD/ENTERPRISE; no legacy switch exists for api-keys.
  - Routes USER-only (A1), list ordered created DESC (A3), hidden from Swagger (A5), no displayName min length (A4). lastUsedAt updated synchronously via targeted update (TypeORM also bumps `updated`).
  - Controller prefix is registered in the feature file (no separate module wrapper).
  - Trailing-slash POST works: server.ts sets ignoreTrailingSlash.
- **Tests:** AP_EDITION=ce vitest on test/integration/ce/oss-ee/api-keys: 2 files, 10 passed, 0 failed. tsc clean, eslint on the folder clean (api lint 0 errors).
- **Clean-room disclosures:** none. (Local setup note: sqlite3 native binding had to be fetched with prebuild-install since install used --ignore-scripts.)
