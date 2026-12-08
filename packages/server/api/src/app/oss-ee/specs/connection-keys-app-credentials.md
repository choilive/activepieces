# Spec: connection-keys-app-credentials

## 1. Feature
- Feature: connection keys and app credentials (legacy "product embed" v1: per-project app credentials for a piece, plus per-project RSA connection keys that let an end user create/read/delete a connection with a signed token)
- Author: spec agent: connection-keys-app-credentials
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`)

## 2. Sources consulted
All read at the base commit unless a commit is named.

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| tmp/spec-agent-common.md | n/a (working tree) | Spec-author rules and output format |
| packages/server/api/src/app/oss-ee/SPEC_TEMPLATE.md, README.md, oss-ee-feature.ts, oss-ee-legacy.ts | working tree | Spec layout, feature registration shape, legacy switches |
| packages/server/api/src/app/oss-ee/specs/foundation.md | working tree | Community plan (all flags on), authorization helpers, entity registration by schema name |
| packages/server/api/src/app/oss-ee/connection-keys/connection-keys.entities.ts, connection-keys.feature.ts | working tree | Existing empty stubs this feature fills |
| packages/server/api/src/app/oss-ee/oss-ee-entities.ts, oss-ee.module.ts (grep lines only) | working tree | Stub is already wired into the registries |
| packages/server/api/src/app/ee-loader.ts (import lines + entity list + `registerEdition`) | working tree | `appCredentialModule` / `connectionKeyModule` are registered for CLOUD only; never for ENTERPRISE or COMMUNITY |
| `git show main:packages/server/api/src/app/app.ts` (grep lines) | d8eb1d31ad | Confirms CLOUD-only registration on main |
| packages/core/shared/src/lib/ee/product-embed/app-credentials/app-credentials.ts | d8eb1d31ad | `AppCredential`, `AppOAuth2Settings`, `AppApiKeySettings`, `AppCredentialType` |
| packages/core/shared/src/lib/ee/product-embed/app-credentials/app-credentials-requests.ts | d8eb1d31ad | `ListAppCredentialsRequest`, `UpsertAppCredentialRequest` (+ OAuth2 / API-key variants) |
| packages/core/shared/src/lib/ee/product-embed/connection-keys/connection-key.ts | d8eb1d31ad | `ConnectionKey`, `SigningKeyConnection`, `ConnectionKeyType` |
| packages/core/shared/src/lib/ee/product-embed/connection-keys/connection-requests.ts | d8eb1d31ad | `ListConnectionKeysRequest`, `UpsertSigningKeyConnection`, `GetOrDeleteConnectionFromTokenRequest`, `UpsertConnectionFromToken` (+ API-key / OAuth2 variants) |
| packages/core/shared/src/index.ts (grep) | d8eb1d31ad | Both modules are exported from `@activepieces/shared` |
| packages/core/shared/src/lib/automation/app-connection/dto/upsert-app-connection-request.ts (grep) | d8eb1d31ad | `OAuth2GrantType` values |
| packages/core/shared/src/lib/ee/signing-key/*.ts | d8eb1d31ad | Analogy for "private key returned once" pattern (`AddSigningKeyResponse`) |
| packages/core/shared/src/lib/ee/audit-events/index.ts (grep) | d8eb1d31ad | No audit event exists for app credentials / connection keys |
| packages/server/api/test/integration/cloud/app-credentials/app-credentials.test.ts | d8eb1d31ad | Binding spec for the app-credentials HTTP contract |
| packages/server/api/test/helpers/test-context.ts, helpers/mocks/index.ts (grep `embeddingEnabled`) | d8eb1d31ad | `ctx.post` = USER platform owner; default mock plan has `embeddingEnabled: false` (so no plan gating) |
| packages/server/api/.env.tests, package.json (grep), vitest.config.ts | d8eb1d31ad | Test editions/DB (PGLITE); cloud tests run with `AP_EDITION=cloud` |
| packages/server/api/src/app/database/migration/postgres/1677894800372-product-embed.ts | d8eb1d31ad | Creates both tables, PKs, indexes, FKs |
| packages/server/api/src/app/database/migration/postgres/1705586178452-RemoveUniqueonAppNameAppCredentials.ts | d8eb1d31ad | CLOUD drops the unique (appName, projectId) index |
| packages/server/api/src/app/database/migration/postgres/1710720610669-cascade-project-delete-app-credentials-and-connection-key.ts | d8eb1d31ad | CLOUD: FKs become ON DELETE CASCADE |
| packages/server/api/src/app/database/migration/postgres/1714249840058-UnifyEnterpriseWithCloud.ts (relevant lines) | d8eb1d31ad | ENTERPRISE: same unique-index drop + CASCADE |
| packages/server/api/src/app/database/migration/postgres/1764867709704-UnifyCommunityWithEnterprise.ts (relevant lines) | d8eb1d31ad | COMMUNITY: same unique-index drop + CASCADE |
| packages/server/api/src/app/database/postgres-connection.ts (grep), pglite-connection.ts (lines 60-80) | d8eb1d31ad | All the above migrations run in one list for every edition; PGlite TESTING uses `synchronize` (entity schema must carry indexes/FKs) |
| packages/server/api/src/app/core/security/authorization/common.ts, fastify-security.ts | d8eb1d31ad | `securityAccess.*` options, project resource extraction types |
| packages/server/api/src/app/core/security/v2/authz/projectIdExtractor.ts, authorize.ts, v2/authn/authentication-middleware.ts, authenticate.ts | d8eb1d31ad | Public routes skip authn; TABLE resource lookup throws ENTITY_NOT_FOUND |
| packages/server/api/src/app/helper/error-handler.ts (status map) | d8eb1d31ad | ErrorCode to HTTP status |
| packages/core/utils/src/lib/permission.ts, activepieces-error.ts (grep) | d8eb1d31ad | Permission and ErrorCode names |
| packages/server/api/src/app/app-connection/app-connection-service/app-connection-service.ts (grep: `upsert`, `getOne`, `delete`, `UpsertParams`) | d8eb1d31ad | CE service the token endpoints would call |
| packages/web/** (grep for `app-credentials`, `connection-keys`, `AppCredential`, `ConnectionKey`, request schema names) | d8eb1d31ad | No web usage at all; only stale ru/ar translation strings |
| packages/web/public/locales/ru/translation.json, ar/translation.json (grep lines) | d8eb1d31ad | Orphan strings "I would like to use my own/predefined App Credentials" (no `en` key, no code use) |
| .agents/features/ee-overview.md (lines 40-80), app-connections.md, oauth-apps.md, platform.md (grep lines) | d8eb1d31ad | Module one-liners; no plan flag listed |
| docs/admin-guide/guides/project-replace-cli.mdx, .agents/designs/project-replace-cli.md (grep lines) | d8eb1d31ad | App credentials are out of scope for project replace |
| `git log -S connection-keys` / `-S app-credentials` over non-licensed paths; `git show 79da47082f:packages/backend/src/app/authentication/authorization-middleware.ts` (lines 85-167); `git show d6c57a1769 / 6fd16d0065 / 09209a593d / cda22fe356 / a907375ead` restricted to non-licensed paths (grep) | historical | Historical public-route list: `/v1/connection-keys/app-connections` (all methods) and `GET /v1/app-credentials` were unauthenticated; product-embed originally added both entities as project relations |
| packages/server/api/src/app/workers/job-queue/job-assignment-tracker.ts (grep hit) | d8eb1d31ad | False positive (local variable `connectionKeys`), unrelated |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, read, or `git show`n.

**Disclosure of searches that touched forbidden paths.** Several searches did not exclude the forbidden paths in the
command itself; they scanned them and then removed matching lines from the output with a trailing `grep -v`. In every
case the filter ran before the output reached me, so no line, file name or content from a forbidden path was seen, and
nothing found was used. Listed exactly:
1. `grep -rliE 'connection[-_ ]?key|app[-_ ]?credential' --include=... packages docs .agents | grep -vE '^packages/server/api/src/app/ee/|^packages/ee/|node_modules|/dist/|^packages/pieces/'`
   (file names only, `-l`; scanned both forbidden trees).
2. `grep -rnE 'app-credentials|connection-keys|appCredential|connectionKey|predefined App|SIGNING_KEY|from-token|<shared request schema names>' packages/web/src packages/react-ui packages/ee | grep -v '^packages/ee/'`
   (content search with `-n` that **explicitly targeted `packages/ee`**; all `packages/ee` lines were filtered out).
3. `grep -rlE '<shared request/type names>' packages docs --include=... | grep -vE '^packages/server/api/src/app/ee/|^packages/ee/|node_modules|/dist/'`
   (file names only; scanned both forbidden trees).
4. `grep -rnliE 'app.credential|connection.key|from-token|appCredentialId' docs .agents packages/server/worker packages/server/utils packages/server/api/src packages/core | grep -vE '^packages/server/api/src/app/ee/|...'`
   (file names only; scanned `packages/server/api/src/app/ee`).
5. `grep -rnE 'ConnectionKey|AppCredential|connection_key|app_credential' packages/server/api/src --include='*.ts' | grep -vE 'src/app/ee/|migration/'`
   (content search; scanned `packages/server/api/src/app/ee`, matches filtered out).
6. `git log --all --oneline -S 'connection-keys' -- . ':!packages/server/api/src/app/ee' ':!packages/ee'`: the
   pickaxe search also scanned the diffs of the historical licensed location `packages/backend/src/app/ee/**`, which was
   not excluded. Output was commit hashes and subjects only. The follow-up `git show` calls on those commits excluded
   `packages/backend/src/app/ee`, `packages/ee*` and `**/ee/**`, and printed only diffs of MIT files.

Searches limited to MIT paths (`packages/core/shared/src/lib/ee/**` is MIT shared code), and `git log`/`git show` calls
with full exclusions, are not listed. Facts in this spec come only from the sources in section 2.

EE symbols seen only in import lines of MIT files: `AppCredentialEntity` (`./ee/app-credentials/app-credentials.entity`),
`appCredentialModule` (`./ee/app-credentials/app-credentials.module`), `ConnectionKeyEntity`
(`./ee/connection-keys/connection-key.entity`), `connectionKeyModule` (`./ee/connection-keys/connection-key.module`);
historically `@ee/product-embed/backend/...` and `@ee/product-embed/shared/...` paths of the same names.

## 4. Behavioural spec

### 4.0 Liveness finding (read first)
- **Dead in Community and in the web app.** Upstream registers both modules only in the CLOUD edition (not ENTERPRISE,
  not COMMUNITY). `packages/web` has no API client, hook, page or type import for either feature. Nothing in CE server,
  worker or engine calls them. The only consumers are the cloud integration test and, possibly, an external embed SDK
  that lives in a licensed path (not checked).
- Community today therefore has **no** app-credentials or connection-keys routes; only the two DB tables exist
  (created by CE migrations for every edition).
- Recommendation: implement (a) the two entity schemas (required), (b) the app-credentials endpoints (cheap, and they
  have a binding integration test), and (c) the connection-keys contract below only as a minimal implementation. If the
  implementer drops (c), record it in section 7; nothing in the repo would break.

### 4.1 Plan-flag gating
None. The cloud test runs with the default mock plan (`embeddingEnabled: false`) and expects 200, so no
`platformMustHaveFeatureEnabled` guard. In Community the plan has every flag on anyway.

### 4.2 App credentials endpoints (prefix `/v1/app-credentials`; tests call `/api/v1/...`)

| Method | Path | Security | Request | Response |
| --- | --- | --- | --- | --- |
| POST | `/v1/app-credentials` | project-scoped, principals USER, SERVICE; projectId from body (`projectId`); permission: assumption `WRITE_APP_CONNECTION` | body `UpsertAppCredentialRequest` | 200, `AppCredential` |
| GET | `/v1/app-credentials` | **public** (`securityAccess.public()`); any or no bearer token accepted (test sends an UNKNOWN-principal token) | query `ListAppCredentialsRequest` (`projectId` required, `appName?`, `limit?`, `cursor?`) | 200, `SeekPage<AppCredential>` with `clientSecret` removed |
| DELETE | `/v1/app-credentials/:id` | project-scoped, principals USER, SERVICE; projectId resolved from the `app_credential` row (TABLE resource, param `id`); permission: assumption `WRITE_APP_CONNECTION` | path `id` | 200, empty body |

Rules:
- POST is an upsert. Without `id`: insert a new row with a fresh `apId()`. With `id`: update that row's `appName` and
  `settings` if it exists in the same `projectId`; if it does not exist, ENTITY_NOT_FOUND (404) (assumption). Several
  rows with the same `(projectId, appName)` are allowed (the unique index was dropped in all editions).
- Stored `settings` for OAUTH2: `{ type, authUrl, tokenUrl, clientId, clientSecret, scope, grantType }`. The request has
  no `grantType`; store `OAuth2GrantType.AUTHORIZATION_CODE` (assumption; the type requires the field). API_KEY:
  `{ type: 'API_KEY' }`.
- Response of POST: the saved `AppCredential` (`id`, `created`, `updated`, `appName`, `projectId`, `settings`). The test
  checks `id`, `appName`, `projectId`, `settings.type`. Assumption: censor `clientSecret` here too (never echo secrets).
- GET list: filter by `projectId` and, if given, exact `appName`. Order by `created` DESC, seek pagination with the
  standard CE paginator (`SeekPage { data, next, previous }`), default `limit` 10 (assumption, CE convention). Every
  returned OAUTH2 credential must have no `clientSecret` key (test: `toBeUndefined()`).
- DELETE: delete the row scoped by `id` and `projectId`. Unknown `id` gives ENTITY_NOT_FOUND (404) from the TABLE
  resource lookup before the handler runs.
- Security note: the list route is public by design (historical code exempted `GET /v1/app-credentials` from auth so the
  embedded connect dialog could read the project's app config). Anyone knowing a projectId can read appName, authUrl,
  tokenUrl, clientId and scope. Keep `clientSecret` out.
- Secret storage: MIT sources do not say whether `clientSecret` is encrypted at rest. Assumption: store it encrypted with
  the CE `encryptUtils` used for app-connection values, decrypt only internally (token exchange in 4.3).

### 4.3 Connection keys endpoints (prefix `/v1/connection-keys`)
Only the shared request types and one historical public-route entry exist. Paths other than
`/v1/connection-keys/app-connections` are assumptions.

| Method | Path | Security | Request | Response |
| --- | --- | --- | --- | --- |
| GET | `/v1/connection-keys` | project-scoped, USER/SERVICE, projectId from query | query `ListConnectionKeysRequest` | 200, `SeekPage<ConnectionKey>` without `settings.privateKey` |
| POST | `/v1/connection-keys` | project-scoped, USER/SERVICE, projectId from body | body `UpsertSigningKeyConnection` | 200, `ConnectionKey` **with** `settings.privateKey` (only time it is returned) |
| DELETE | `/v1/connection-keys/:id` | project-scoped, USER/SERVICE, TABLE resource on `connection_key` | path `id` | 200 |
| GET | `/v1/connection-keys/app-connections` | public (historically unauthenticated) | query `GetOrDeleteConnectionFromTokenRequest` (`projectId`, `token`, `appName`) | 200, `AppConnectionWithoutSensitiveData`; 404 if none |
| DELETE | `/v1/connection-keys/app-connections` | public | query `GetOrDeleteConnectionFromTokenRequest` | 200 |
| POST | `/v1/connection-keys/app-connections` | public | body `UpsertConnectionFromToken` (API-key variant `{appCredentialId, apiKey, token}` or OAuth2 variant `{appCredentialId, props, token, code, redirectUrl}`) | 200, `AppConnectionWithoutSensitiveData` |

Rules (all assumptions except where noted):
- Create key: generate an RSA key pair (PEM; 4096-bit like platform signing keys, `.agents/features/ee-overview.md`).
  Store `settings = { type: 'SIGNING_KEY', publicKey }` only; return `privateKey` once in the POST response
  (`privateKey?` is optional in the shared type, mirroring `AddSigningKeyResponse`). POST always creates a new key
  (the request has no `id`).
- Token: a JWT signed RS256 with a connection key's private key. Verify against each `connection_key.publicKey` of the
  target project; if none verifies, INVALID_BEARER_TOKEN (401). Required claim: `sub` = end-user identifier
  (assumption; not in MIT sources).
- Connection identity: one connection per (project, appName, `sub`); `externalId` = `` `${appName}_${sub}` `` (assumption).
- Project for POST: the `projectId` of the `app_credential` row `appCredentialId`; ENTITY_NOT_FOUND if missing.
  Piece name = `app_credential.appName`. Token must verify against that project's keys.
- API-key POST: upsert a `SECRET_TEXT` connection with value `apiKey` via CE `appConnectionService.upsert`
  (scope PROJECT, `projectIds: [projectId]`, `ownerId: null`, platformId of the project).
- OAuth2 POST: upsert an `OAUTH2` connection using the app credential's `clientId`, decrypted `clientSecret`,
  `tokenUrl`, `scope`, `grantType`, plus request `code`, `redirectUrl`, `props`; the CE app-connection service performs
  the code exchange (outbound HTTP must go through CE's existing safe-HTTP path).
- GET/DELETE from token: verify token against `projectId`'s keys, then get/delete the connection with the derived
  `externalId`.

### 4.4 DB tables
Final schema after CE migrations, identical in every edition (sources: 1677894800372-product-embed.ts, then
1705586178452 (CLOUD), 1714249840058 (ENTERPRISE), 1764867709704 (COMMUNITY), 1710720610669 (CLOUD)).

`app_credential`
| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | varchar(21) | NOT NULL | PK `PK_62eb102bb75a05d2951796a3b46` |
| created | timestamptz | NOT NULL | now() |
| updated | timestamptz | NOT NULL | now() |
| appName | varchar | NOT NULL | |
| projectId | varchar(21) | NOT NULL | |
| settings | jsonb | NOT NULL | |
- No secondary index (unique `idx_app_credentials_projectId_appName` dropped in all editions; do not declare it).
- FK `FK_d82bfb4c7432a69dc2419083a0e`: projectId -> project.id ON DELETE CASCADE.

`connection_key`
| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | varchar(21) | NOT NULL | PK `PK_4dcf1d9ae4ba5eb261a6c775ad2` |
| created | timestamptz | NOT NULL | now() |
| updated | timestamptz | NOT NULL | now() |
| projectId | varchar(21) | NOT NULL | |
| settings | jsonb | NOT NULL | |
- Index `idx_connection_key_project_id` on (projectId), non-unique.
- FK `FK_03177dc6779e6e147866d43c050`: projectId -> project.id ON DELETE CASCADE.

Entity schema names must be `app_credential` and `connection_key` (same as table names) so they replace the licensed
schemas by name. Declare the index and the CASCADE relation in the schema, because PGlite TESTING builds tables by
`synchronize`. No new migrations.

### 4.5 Side effects, jobs, hooks, caching, external services
- No audit events (no matching `ApplicationEventName`), no emails, websockets, system jobs, or caching.
- Project deletion: rows go via FK CASCADE; no explicit cleanup needed.
- External: OAuth2 token endpoint of the app credential (4.3 only), through CE app-connection code.

### 4.6 CE call sites importing the EE implementation
- `packages/server/api/src/app/ee-loader.ts`: `AppCredentialEntity`, `ConnectionKeyEntity` (entity list) and
  `appCredentialModule`, `connectionKeyModule` (CLOUD registration only). Community expects nothing from them beyond the
  entity schemas. No other CE file imports them. No hook contract.
- Wiring for the implementer: fill `oss-ee/connection-keys/connection-keys.entities.ts` with both schemas and register
  the routes in `connection-keys.feature.ts`.

### 4.7 Web UI gating
None. The web never calls these endpoints and has no edition/flag check for them. Orphan ru/ar translation strings
only.

## 5. Tests used as spec
- Integration (binding): `packages/server/api/test/integration/cloud/app-credentials/app-credentials.test.ts`
  - POST creates OAUTH2 credential: 200, echoes `appName`, `projectId`, `settings.type`, has `id`.
  - POST creates API_KEY credential: 200.
  - GET with UNKNOWN-principal bearer and `projectId` query: 200, `data.length >= 1`.
  - GET with `appName` filter: every item has that `appName`.
  - GET censors `settings.clientSecret` (undefined).
  - DELETE `/v1/app-credentials/:id` as project owner: 200.
  It must pass under CE once copied/moved to `test/integration/ce/` (it imports only `@activepieces/shared`,
  `@activepieces/core-utils` and test helpers, no licensed paths).
- No tests exist for connection keys. No unit tests.

## 6. Open questions and assumptions
1. Should connection keys be implemented at all? Not reachable from any MIT client; upstream registers them on CLOUD
   only. Recommended: implement minimally per 4.3, or skip and record it (assumption).
2. JWT claims and connection `externalId` derivation for token endpoints: unknown. Chose `sub` + `${appName}_${sub}`.
3. Exact paths for connection-key CRUD: unknown; chose `/v1/connection-keys` and `/:id`. Only
   `/v1/connection-keys/app-connections` is attested (historical public-route list).
4. Permissions on project-scoped routes: unknown; chose `WRITE_APP_CONNECTION` for writes, `READ_APP_CONNECTION` for
   connection-key list.
5. POST upsert with unknown `id`: chose 404 rather than insert.
6. `grantType` default for OAUTH2 app credentials: chose `authorization_code`.
7. Whether `clientSecret` is censored in POST response and encrypted at rest: chose censored and encrypted.
8. Public GET on app credentials leaks non-secret OAuth config for any projectId: kept for parity, flagged.
9. Default page size: chose 10.

## 7. Implementation notes
### Implementer sources
- Oss-ee: README.md, FEATURES.md, specs/_orchestrator-decisions.md, specs/connection-keys-app-credentials.md, oss-ee-feature.ts, oss-ee-legacy.ts, oss-ee-entities.ts, connection-keys/*.ts stubs
- Shared: packages/core/shared/src/lib/ee/product-embed/** (app-credentials, connection-keys)
- Server (non-ee): database/database-common.ts, event-destinations/event-destinations.entity.ts, tables/table/table.service.ts, tables/field/field.controller.ts, core/security/authorization/{common,fastify-security}.ts, core/security/v2/authz/projectIdExtractor.ts, helper/encryption.ts, helper/pagination/*, ee-loader.ts (grep lines only)
- Tests: test/integration/cloud/app-credentials/app-credentials.test.ts

### Files created or changed
- oss-ee/connection-keys/connection-keys.entities.ts (`app_credential`, `connection_key` schemas, index and CASCADE FKs per 4.4)
- oss-ee/connection-keys/app-credentials.service.ts, app-credentials.controller.ts, connection-keys.feature.ts
- test/integration/ce/oss-ee/connection-keys/app-credentials.test.ts (copy; only the helper import depth changed)

### Divergences and decisions
- Connection-key token flow (`/v1/connection-keys*`, 4.3) intentionally NOT implemented, per task instruction (YAGNI): nothing in the repo reaches it. The `connection_key` entity exists only so the table keeps its schema.
- No `oss-ee-legacy` switch applies (the legacy `entities` switch is shared); no CE importer exists, so nothing was replaced.
- Routes registered via `app.register(controller, { prefix })` inside the feature slot (no separate module file) to stay inside the slot.
- `clientSecret` stored as `JSON.stringify(encryptString(secret))` (spec assumption: encrypted at rest); it has no reader since the token exchange is not implemented. Responses always censor it, POST included.
- Defaults per spec: grantType `authorization_code`, page size 10, unknown `id` on upsert gives 404, permission `WRITE_APP_CONNECTION`.

### Tests
- test/integration/ce/oss-ee/connection-keys: 6/6 pass under AP_EDITION=ce. Typecheck clean. Needed a manual sqlite3 native build because install used `--ignore-scripts`.

### Clean-room disclosures
none

## Status note (0.94 upgrade)

Upstream removed the connection-key and app-credential types from `@activepieces/shared` by 0.94. The clean-room implementation of this feature was deleted during the upstream merge. This spec is kept as part of the clean-room record.
