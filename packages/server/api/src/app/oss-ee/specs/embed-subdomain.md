# Spec: embed-subdomain

## 1. Header
- Feature: embed-subdomain (platform-claimed custom hostname for embedding, DNS verification lifecycle, external
  custom-hostname provider, CRUD endpoints, hostname to platform resolution, the allowed-embed-origins API endpoint)
- Author: spec agent: embed-subdomain
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`)

## 2. Sources consulted
All read in the working tree of branch `feat/oss-ee-clean-room` (MIT files listed here are unchanged from the base commit
unless noted).

| Path | Contribution |
| --- | --- |
| tmp/spec-agent-common.md | Clean-room rules and output format |
| packages/server/api/src/app/oss-ee/README.md, FEATURES.md, SPEC_TEMPLATE.md, oss-ee-feature.ts, specs/foundation.md (branch files) | Plug-in conventions: schema name must equal licensed name `embed_subdomain`, `platformMustHaveFeatureEnabled`, Community plan is fixed "all on", feature row for embed-subdomain |
| packages/server/api/src/app/oss-ee/embed-subdomain/embed-subdomain.feature.ts, embed-subdomain.entities.ts (branch stubs) | Empty placeholders the implementer fills |
| packages/core/shared/src/lib/ee/embed-subdomain/index.ts | `EmbedSubdomain`, `EmbedSubdomainStatus`, `EmbedVerificationRecord*`, `GenerateEmbedSubdomainRequest` (hostname validation) |
| packages/core/shared/src/index.ts (grep) | The embed-subdomain module is exported from `@activepieces/shared` |
| packages/core/shared/src/lib/management/platform/platform.request.ts | `allowedEmbedOriginSchema`, `AddAllowedEmbedOriginsRequestBody`, `AddAllowedEmbedOriginsResponse`, `UpdatePlatformRequestBody.allowedEmbedOrigins` |
| packages/core/shared/src/lib/management/platform/platform.model.ts (lines 150-210) | `Platform.allowedEmbedOrigins`, `PlatformWithoutSensitiveData.allowedEmbedOrigins` |
| packages/core/shared/src/lib/core/flag/flag.ts (grep) | `ApFlagId.ALLOWED_EMBED_ORIGINS` exists |
| packages/core/shared/src/lib/ee/billing/index.ts (grep) | `embeddingEnabled` plan flag (false in the shared default plans) |
| packages/core/shared/src/lib/ee/ (directory listing) | No embed-subdomain audit-event types exist |
| packages/core/utils/src/lib/activepieces-error.ts (grep + lines 285-300) | `ErrorCode.INVALID_CUSTOM_DOMAIN` with params `{ message }` |
| packages/server/api/test/integration/ee/embed-subdomain/embed-subdomain.test.ts | Binding spec (see section 5) |
| packages/server/api/test/helpers/test-context.ts, test/helpers/mocks/index.ts (grep) | How tests set `plan` and `allowedEmbedOrigins` |
| packages/server/api/src/app/database/migration/postgres/1787000000000-AddEmbedSubdomainTable.ts | Full table, index and FK definition (CE migration) |
| packages/server/api/src/app/database/postgres-connection.ts (grep) | Migration is registered in CE |
| packages/server/api/src/app/helper/embed-security.ts | CE call site: `embedSubdomainService(log).getByHostname({ hostname })`, frame-ancestors resolution, 3-minute LRU |
| packages/server/api/src/app/server.ts (lines 120-170) | `onSend` hook sets `Content-Security-Policy` from embed-security using `networkUtils.getRequestHost(request)` |
| packages/server/api/src/app/helper/network-utils.ts (lines 55-85) | Host resolution: first `x-forwarded-host` value, else `req.hostname`; comment explains Cloud custom hostnames |
| packages/server/api/src/app/helper/domain-helper.ts | Public URL is `AP_FRONTEND_URL`; no use of embed subdomains |
| packages/server/api/src/app/platform/platform.utils.ts | Unrelated legacy custom-domain lookup (`legacy_custom_domain`), confirms embed subdomain is a separate concept |
| packages/server/api/src/app/platform/platform.service.ts (lines 155-175), platform.controller.ts (grep) | `allowedEmbedOrigins` update is already CE |
| packages/server/api/src/app/helper/system/system-props.ts, system-validator.ts, system/system.ts (`getList`) | `CLOUDFLARE_API_BASE`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_SAAS_FALLBACK_ORIGIN`, `CLOUDFLARE_ZONE_ID`, `ALLOWED_EMBED_ORIGINS` props |
| packages/server/api/src/app/helper/error-handler.ts | Unmapped error codes become 400; `FEATURE_DISABLED` is 402 |
| packages/server/api/src/app/app.ts (lines 370-385) | `AddAllowedEmbedOriginsRequestBody` registered in the zod global registry with id `embedding` (OpenAPI) |
| packages/server/api/src/app/ee-loader.ts (import lines and lines 160-230) | `embedSubdomainModule` registered in CLOUD and ENTERPRISE; `EmbedSubdomainEntity` in the licensed entity list |
| packages/server/api/src/app/app-connection/platform-app-connection.controller.ts (grep) | `securityAccess.platformAdminOnly([...])` usage |
| packages/server/api/package.json (grep) | `cloudflare@5.2.0` dependency; test scripts run `test/integration/ee` with `AP_EDITION=ee` |
| packages/web/src/features/platform-admin/api/embed-subdomain-api.ts | HTTP contract: `GET /v1/embed-subdomain` returns `EmbedSubdomain \| null`; `POST /v1/embed-subdomain` returns `EmbedSubdomain` |
| packages/web/src/features/platform-admin/hooks/embed-subdomain-hooks.ts | Query enabled only for `embeddingEnabled && edition === CLOUD`; polls every 10 s while `PENDING_VERIFICATION` |
| packages/web/src/features/platform-admin/index.ts | Exports |
| packages/web/src/app/routes/platform/security/embed/index.tsx | Stepper: Cloud has hostname+DNS steps, other editions do not; step completion rules |
| packages/web/src/app/routes/platform/security/embed/steps/hostname-step.tsx | Create and change hostname via the same POST; error text from `params.message`; "allowed websites and signing keys will be kept" |
| packages/web/src/app/routes/platform/security/embed/steps/dns-step.tsx | Status rendering; records shown only while pending; FAILED is "contact support" |
| packages/web/src/app/routes/platform/security/embed/steps/allowed-domains-step.tsx | Allowed origins are saved through `POST /v1/platforms/:id`; env origins come from flag `ALLOWED_EMBED_ORIGINS` |
| packages/web/src/app/components/sidebar/platform/index.tsx, app/routes/platform-routes.tsx (grep) | Sidebar entry locked by `embeddingEnabled`; route `/platform/security/embed` |
| packages/web/src/lib/api.ts (`extractServerErrorMessage`) | Web shows `error.params.message` |
| packages/web/public/locales/en/translation.json (grep) | Existing i18n keys for the steps |
| .agents/features/embed.md | Cloud = 4 steps incl. "Cloudflare custom hostname (`embed_subdomain`)"; self-hosted uses `FRONTEND_URL` |
| docs/embedding/configure-embedding.mdx | Steps 1-2 are Cloud only; records cover hostname routing, ownership and SSL; possibly two `_acme-challenge` TXT records; verified records disappear |
| docs/endpoints/embedding/add-allowed-embed-origins.mdx, docs/openapi.json (embed paths + `embeddingInput` schema), docs/docs.json (grep) | `POST /v1/embed-subdomain/allowed-embed-origins`, API-key security, merge semantics |
| docs/install/reference/breaking-changes.mdx (grep) | `AP_ALLOWED_EMBED_ORIGINS` and the add-origins endpoint shipped together |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened (Read/cat/sed) or viewed through git
history (`git show`/`log -p`/`diff`), and no search targeted those paths.

**Disclosure: searches that traversed the forbidden paths.** Before the coordinator's reminder, these searches ran
recursively over trees that contain `packages/server/api/src/app/ee/**`. The excluded paths were removed afterwards by a
piped `grep -v` (patterns `^\./packages/server/api/src/app/ee/|^\./packages/ee/`, `src/app/ee/|packages/ee/`,
`^\./ee/` or `/ee/`), not inside the search command. The `grep -v` ran in the same pipeline, so no line from a
forbidden file was printed to or seen by the author. But the forbidden files were read by the search process.
1. `grep -rIl -i 'embed-?subdomain|embedSubdomain|EMBED_SUBDOMAIN|embed_subdomain' .` over the repo root (`-l`).
2. `grep -rIn -i 'cloudflare'` over `packages/server packages/core packages/web/src docs .agents` (content mode).
3. `grep -rIn -i 'allowedEmbedOrigins\|allowedEmbedDomains'` over `packages docs .agents` (content mode).
4. `grep -rn 'CLOUDFLARE_' packages ... -l` (`-l`).
5. `grep -rn "from 'cloudflare"` over `packages/server packages/web/src` (content mode).
6. `grep -rIn 'allowed-embed-origins' .` over the repo root (content mode).
7. From `packages/server/api/src/app`, content-mode `grep -rn --include='*.ts' .` for:
   `embedSubdomain|embed-subdomain|embed_subdomain|embedSecurity|ALLOWED_EMBED_ORIGINS`, `getRequestHost`,
   `domainHelper`, `platformAdminOnly([` and `INVALID_CUSTOM_DOMAIN`.
8. `grep -rln 'getRequestHost' ../../../` from `packages/server/api/src/app`, which covers `packages/server` including
   compiled `dist/src/app/ee/` (`-l`).
9. `grep -rn 'getRequestBaseUrl'` over `api/src worker/src`, and `grep -rn 'ALLOWED_EMBED_ORIGINS'` over
   `packages/server/api/src` (content mode).

Remediation: the searches the spec relies on (1, 2, 5, 7, 9 and the INVALID_CUSTOM_DOMAIN lookup) were re-run with
`rg ... -g '!packages/server/api/src/app/ee/**' -g '!packages/ee/**' -g '!**/dist/**'`. They gave the same MIT file sets
and lines that the spec cites. The only difference was this new spec file and a `.turbo` build log that is now excluded
and was never opened. No fact in this spec comes from a forbidden file.

EE symbols seen only in import lines of MIT files:
- `embedSubdomainService` from `../ee/embed-subdomain/embed-subdomain.service` (in `helper/embed-security.ts`).
- `EmbedSubdomainEntity` from `./ee/embed-subdomain/embed-subdomain.entity` and `embedSubdomainModule` from
  `./ee/embed-subdomain/embed-subdomain.module` (in `ee-loader.ts`).
- `PlatformPlanEntity` from `src/app/ee/platform/platform-plan/platform-plan.entity` (in `test/helpers/mocks/index.ts`).

Cloudflare behaviour below is described from Cloudflare's public "Cloudflare for SaaS / custom hostnames" API, not from
any Activepieces source; it is marked as an assumption wherever it matters.

## 4. Behavioural spec

### 4.1 What the feature is
A platform can claim one hostname it owns (for example `flows.acme.com`) under which the Activepieces app is served for
embedding. On Cloud, the hostname is registered with an external custom-hostname provider (Cloudflare for SaaS). The
provider returns DNS records the customer must add. The record moves `PENDING_VERIFICATION` to `ACTIVE` once the
provider sees the DNS and issues TLS, or to `FAILED`. Requests that arrive on that hostname are mapped back to the
platform, today only to pick the `Content-Security-Policy: frame-ancestors` origins.

Self-hosted instances (CE and EE) run on their own domain (`AP_FRONTEND_URL`). The web never shows the hostname or DNS
steps outside Cloud, and `embed-security.ts` only consults this feature when the edition is CLOUD.

### 4.2 Plan gating
All routes below are gated by `platform.plan.embeddingEnabled`. When false, respond 402 `FEATURE_DISABLED` (use
`ossEeAuthorization.platformMustHaveFeatureEnabled((p) => p.plan.embeddingEnabled)` at module level). Binding test:
`GET /v1/embed-subdomain` with `embeddingEnabled: false` returns 402.

### 4.3 HTTP endpoints
Module prefix: `/v1/embed-subdomain`. All platform-scoped through `principal.platform.id`. There is no path id, and a
platform never sees another platform's record.

| Method | Path | Principals | Request | Response |
| --- | --- | --- | --- | --- |
| GET | `/v1/embed-subdomain` | platform admin, `USER` (assumption: also allow `SERVICE`, harmless) | none | 200 `EmbedSubdomain` or JSON `null` |
| POST | `/v1/embed-subdomain` | platform admin, `USER` | body `GenerateEmbedSubdomainRequest` | 200 `EmbedSubdomain` |
| POST | `/v1/embed-subdomain/allowed-embed-origins` | platform admin, `USER` and `SERVICE` (API key; docs show `security: apiKey`) | body `AddAllowedEmbedOriginsRequestBody` | 200 `AddAllowedEmbedOriginsResponse` |

Use `securityAccess.platformAdminOnly([...])` for all three. No pagination (one record per platform). Mutations use
POST. There is no DELETE in any MIT source; do not add one.

**GET /v1/embed-subdomain**
- Returns the platform's row, or `null` when none exists. The test asserts `response.json()` is `null`, so the body must
  be the JSON literal `null` with status 200. Use a response schema of `Nullable(EmbedSubdomain)`.
- Response fields used by the web: `hostname`, `status`, `verificationRecords[] { type, name, value, purpose }`.
  The test also checks `platformId`.
- Refresh while pending (assumption, see 4.6): if the row is `PENDING_VERIFICATION` and a provider is configured,
  re-read the provider state, persist any change, and return the updated row. The web polls every 10 s only while
  pending, and the docs say records are "detected automatically" and verified records "disappear from the dashboard".

**POST /v1/embed-subdomain** (create or replace; the web calls it `upsert`)
1. Body validation happens via the route schema `GenerateEmbedSubdomainRequest`. Failures are 400 (Fastify validation).
   Rules from shared: valid hostname (`z.hostname`), length 4..253, contains a `.`, all lowercase. The message key is
   `invalidEmbedHostname`. Binding tests: `invalid` (no dot), `a.b` (< 4 chars) and `Invalid.Example.com` (uppercase)
   all give 400.
2. If no provider is configured (see 4.7), throw `INVALID_CUSTOM_DOMAIN` `{ message }` (400). Suggested message:
   "Custom embed domains are not available on this instance". No row is written.
3. If the platform already has a row with the same hostname, return it (refreshed as in GET). Do not create anything
   at the provider.
4. If another platform owns the hostname (unique index), throw `INVALID_CUSTOM_DOMAIN` with a message saying the domain
   is already in use (400). Check before calling the provider. Also treat a unique-violation on insert the same way.
5. Assumption: reject a hostname equal to the instance's own `AP_FRONTEND_URL` host, or a subdomain of it, with
   `INVALID_CUSTOM_DOMAIN`.
6. Register the hostname at the provider and build `verificationRecords` (4.6). Provider errors map to
   `INVALID_CUSTOM_DOMAIN` with the provider's human-readable message. The web shows `params.message` verbatim.
7. Persist with status `PENDING_VERIFICATION` (or whatever the provider already reports, mapped per 4.6), plus
   `cloudflareId` = the provider's custom-hostname id.
8. Changing hostname (row exists with a different hostname): register the new one first, then update the existing row
   in place (same `id`, new `hostname` / `cloudflareId` / `status` / `verificationRecords`). Then delete the old
   provider hostname best-effort (log on failure, do not fail the request). The web promises "Allowed websites and
   signing keys will be kept", so never touch `platform.allowedEmbedOrigins` or signing keys. The old hostname stops
   resolving to the platform at once (embed-security's own cache can keep it for up to 3 minutes, which is acceptable).
9. A `FAILED` row can be replaced by POSTing a different hostname. Re-POSTing the same hostname for a `FAILED` row is
   step 3 (returns it). Assumption: no retry API; the web text says "Contact support to retry."

**POST /v1/embed-subdomain/allowed-embed-origins**
- Body `AddAllowedEmbedOriginsRequestBody`: `allowedEmbedOrigins` is a non-empty array of `allowedEmbedOriginSchema`
  strings (http/https origin, max 300 chars, `scheme://*.domain` wildcard allowed). Message key `invalidEmbedOrigin`.
  Invalid input gives 400.
- Behaviour (docs): "Add origins to the list allowed to embed this platform in an iframe. Existing origins are
  preserved; duplicates are ignored." New list = existing `platform.allowedEmbedOrigins` followed by new, unseen values,
  in input order. Save through `platformService.update({ id, allowedEmbedOrigins })`.
- Response: `{ allowedEmbedOrigins: <full merged list> }`.
- Does not require an embed subdomain row (it is useful for self-hosted too).
- OpenAPI: route tag `embedding`. The body schema is the registry-registered `AddAllowedEmbedOriginsRequestBody` (id
  `embedding`, rendered as `embeddingInput`). Keep the docs description above. `docs/openapi.json` shows `maxItems: 50`
  and `format: uri`, but shared has no max. Shared is binding; do not add a max.
- Ownership note: this path lives under `/v1/embed-subdomain`, so this spec owns it. The `embedding` feature spec owns
  signing keys and managed authn. If both specs claim it, register it once.

### 4.4 Platform allowed origins (already CE, no work)
`POST /v1/platforms/:id` with `allowedEmbedOrigins` is handled by CE `platform.service.ts`. The binding test expects the
200 response body to echo `allowedEmbedOrigins` exactly as sent.

### 4.5 Database: table `embed_subdomain`
Source: CE migration `1787000000000-AddEmbedSubdomainTable.ts` (already registered; write no migration). The
EntitySchema `name` must be `embed_subdomain` (the test uses `getRepository('embed_subdomain')`, and FEATURES.md
requires the licensed schema name). Add it to `embed-subdomain.entities.ts`. Entity definitions should match the
migration exactly so `check-migrations` shows no drift.

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| id | varchar(21) | NOT NULL | | PK `pk_embed_subdomain` |
| created | timestamptz | NOT NULL | now() | |
| updated | timestamptz | NOT NULL | now() | |
| platformId | varchar(21) | NOT NULL | | FK `fk_embed_subdomain_platform_id` to `platform(id)` ON DELETE CASCADE; unique index `idx_embed_subdomain_platform_id` (one row per platform) |
| hostname | varchar | NOT NULL | | unique index `idx_embed_subdomain_hostname` (global) |
| status | varchar | NOT NULL | | `EmbedSubdomainStatus` value |
| cloudflareId | varchar | NOT NULL | | provider custom-hostname id |
| verificationRecords | jsonb | NOT NULL | `'[]'` | array of `EmbedVerificationRecord` |

The same migration also adds `platform.allowedEmbedOrigins varchar[] NOT NULL DEFAULT '{}'` and
`platform.googleAuthEnabled`. Both are CE platform columns, not owned here.

Data isolation: every read or write filters by `platformId`, except `getByHostname`, which resolves the tenant from the
hostname and is used before any platform is known.

### 4.6 External provider: Cloudflare for SaaS custom hostnames (external infra, Cloud only)
Configuration props (exist in `system-props.ts`, read as `AP_` env vars): `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`,
`CLOUDFLARE_SAAS_FALLBACK_ORIGIN`, and `CLOUDFLARE_API_BASE`. Assumption: default `https://api.cloudflare.com/client/v4`
when unset. The rest of this subsection is an assumption based on Cloudflare's public API:
- Create: `POST {base}/zones/{zoneId}/custom_hostnames` with `{ hostname, ssl: { method: 'txt', type: 'dv' } }` and a
  Bearer token. `result.id` becomes `cloudflareId`.
- Read: `GET {base}/zones/{zoneId}/custom_hostnames/{id}`. Delete: `DELETE` on the same path.
- `verificationRecords` built from the provider result:
  - `HOSTNAME`: `{ type: CNAME, name: <hostname>, value: <CLOUDFLARE_SAAS_FALLBACK_ORIGIN> }`. Always present while
    pending.
  - `OWNERSHIP`: `{ type: TXT, name: ownership_verification.name, value: ownership_verification.value }`. Only while
    the provider still returns it.
  - `SSL`: one `{ type: TXT, name: txt_name, value: txt_value }` per `ssl.validation_records[]` entry that has a TXT name
    (there can be two `_acme-challenge` records, per docs). Only while the provider still returns them.
- Status mapping: `ACTIVE` when hostname `status == 'active'` and `ssl.status == 'active'`. `FAILED` when hostname
  status is one of `blocked` / `moved` / `deleted`, or the ssl status is a terminal failure (`validation_timed_out`,
  `issuance_timed_out`, `deleted`). Otherwise `PENDING_VERIFICATION`.
- When it reaches `ACTIVE`, verification records may be cleared or left as is. The web only shows them while pending.
- Outbound HTTP must go through `safeHttp.axios` / `safeHttp.createAxios` from `@activepieces/server-utils`
  (`.claude/rules/safe-http.md`). The base URL is admin config. Do not use the raw `cloudflare` SDK or `fetch`.
- No background job is required: refresh is lazy on GET/POST while pending (KISS). A periodic sweep is optional and not
  specified by any MIT source.

### 4.7 Self-hosting / zero-setup behaviour (`.claude/rules/self-hosting.md`)
- "Provider configured" means `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID` and `CLOUDFLARE_SAAS_FALLBACK_ORIGIN` are all
  non-empty. Self-hosters never set them, so nothing is silently broken:
  - The web never calls these endpoints outside Cloud, so there is no UI that looks enabled.
  - `GET` works (normally `null`). `POST` fails fast with a clear `INVALID_CUSTOM_DOMAIN` message (4.3 step 2).
  - `allowed-embed-origins` and `getByHostname` work with no setup.
- Requests on the embed hostname also need external infra outside the app: DNS at the customer, Cloudflare SaaS zone,
  and a fallback origin forwarding `X-Forwarded-Host`. None of this is needed or available for self-hosters, whose embed
  origin is `AP_FRONTEND_URL`.
- Recommendation: register the module in COMMUNITY (so the API and integration tests behave the same), but leave all
  Cloudflare calls behind the "provider configured" check.

### 4.8 Hostname to platform routing (CE call site)
- `helper/embed-security.ts` imports `embedSubdomainService` from the licensed path. The implementer must provide
  `embedSubdomainService(log: FastifyBaseLogger).getByHostname({ hostname: string }): Promise<EmbedSubdomain | null>`
  and repoint the import (EE/Cloud must keep working, see FEATURES.md transition rules).
- Expected behaviour: look up by hostname, normalized to lowercase. Assumption: also strip a trailing `:port`, because
  the input is the raw first `x-forwarded-host` value or `req.hostname`. Return the row regardless of status, or `null`.
  The caller then loads the platform by `record.platformId` and merges its `allowedEmbedOrigins` with
  `AP_ALLOWED_EMBED_ORIGINS`.
- The caller is only invoked when `edition === CLOUD`, and it caches results per hostname for 3 minutes (LRU of 1000).
  The service needs no cache of its own. Errors are swallowed by the caller (falls back to env origins).

### 4.9 Side effects
- No emails, websockets, audit events (no shared event type exists), or system jobs.
- Platform deletion cascades the row through the FK. Cloud should also delete the provider hostname; that hook is out
  of scope for Community (see open questions).

### 4.10 Web UI gating (leave as is)
- Sidebar "Embedding" item and `/platform/security/embed`: `LockedFeatureGuard` and `locked: !platform.plan.embeddingEnabled`.
- `embedSubdomainQueries.useEmbedSubdomain`: `enabled: platform.plan.embeddingEnabled && edition === ApEdition.CLOUD`,
  with `refetchInterval` 10000 while `PENDING_VERIFICATION`.
- Embed page: Cloud shows steps hostname, DNS, allowed domains, signing keys. Other editions show only allowed domains
  and signing keys. Step done rules: hostname = row exists; DNS = `status === ACTIVE`.
- The allowed-domains step uses `POST /v1/platforms/:id` and flag `ApFlagId.ALLOWED_EMBED_ORIGINS` for the env list.
  That flag has no CE server provider (not part of this feature; see open questions).

## 5. Tests used as spec
Integration (binding): `packages/server/api/test/integration/ee/embed-subdomain/embed-subdomain.test.ts`. It imports
nothing from `ee/`, so no import repointing is needed. It must pass under CE (`AP_EDITION=ce`) as well as EE.
- GET returns 200 and `null` when no row exists.
- GET returns the row (`platformId`, `hostname`, `status`) after a direct insert into repository `embed_subdomain` with
  `verificationRecords: []`, `status: ACTIVE` and `cloudflareId: 'cf-…'`. GET of an ACTIVE row must not call the
  provider (none is configured in tests).
- GET returns 402 with `plan: { embeddingEnabled: false }`.
- `POST /v1/platforms/:id` with `allowedEmbedOrigins` echoes the list (CE platform code).
- POST `/v1/embed-subdomain` returns 400 for `invalid`, `a.b` and `Invalid.Example.com` (schema validation, before any
  provider check).

Unit tests: none exist for this feature.

## 6. Open questions and assumptions
1. **402 test under CE.** The foundation makes the Community plan fixed with everything on and never reads
   `platform_plan`. The test's `plan: { embeddingEnabled: false }` therefore cannot produce 402 under CE unless the
   Community plan honours a stored override. The test script only runs it with `AP_EDITION=ee`. Recommendation: accept
   that this case is EE-only, or have the foundation honour test overrides. Decide at the foundation level, not here.
2. Error code for "provider not configured", "hostname taken" and provider failures: chose `INVALID_CUSTOM_DOMAIN`
   (400, `{ message }`), because the web shows `params.message`. Alternative for "taken": `VALIDATION` (409).
3. Principals: GET/POST are USER platform admin (SERVICE allowed on GET is harmless). allowed-embed-origins is USER +
   SERVICE, because the public docs use API-key auth.
4. POST status code 200 (upsert), not 201.
5. Lazy refresh on GET while pending instead of a background job. Throttling is optional; the web polls every 10 s.
6. Cloudflare request and response shapes, the record mapping, the status mapping and the default `CLOUDFLARE_API_BASE`
   come from Cloudflare's public API, not from Activepieces sources.
7. Rejecting the instance's own `AP_FRONTEND_URL` host and its subdomains.
8. `getByHostname` strips the port and ignores status.
9. Provider cleanup on platform hard-delete is not specified. Recommend best-effort deletion in Cloud only; nothing in
   Community.
10. `ApFlagId.ALLOWED_EMBED_ORIGINS` is not served by CE flags. The web uses it to list env-seeded origins. That belongs
    to the flags or embedding owner (should return `system.getList(ALLOWED_EMBED_ORIGINS)` filtered to valid origins).
11. `docs/openapi.json` (`maxItems: 50`) and the shared schema (no max) disagree. The shared schema wins.

## 7. Implementation notes
**Implementer sources**
- Brief and docs: `tmp/impl-agent-common.md`; `oss-ee/README.md`, `FEATURES.md`, `specs/embed-subdomain.md`, `specs/_orchestrator-decisions.md`.
- Foundation: `oss-ee/oss-ee.module.ts`, `oss-ee-entities.ts`, `oss-ee-legacy.ts`, `oss-ee-feature.ts`, `oss-ee/authorization/oss-ee-authorization.ts`, `oss-ee/platform/platform-plan.entity.ts`, `oss-ee/embed-subdomain/*` stubs.
- Core: `packages/core/shared/src/lib/ee/embed-subdomain/index.ts`, `management/platform/platform.request.ts`, `packages/core/utils` (`base-model.ts`, `try-catch.ts`, error codes), `packages/server/utils/src/safe-http.ts`.
- Server (non-ee): `helper/embed-security.ts`, `helper/hooks-factory.ts`, `helper/system/system-props.ts`, `platform/platform.service.ts`, `database/database-common.ts`, `database/migration/postgres/1787000000000-AddEmbedSubdomainTable.ts`, `app.ts`, `app-connection/platform-app-connection.controller.ts` and `user-invitations/user-invitation.module.ts` (controller pattern only), and `ee-loader.ts` (only the import and registration lines, to place the hook wiring).
- Tests: `test/integration/ee/embed-subdomain/embed-subdomain.test.ts`, `test/helpers/test-setup.ts`.

**Files created or changed**
- Created in `oss-ee/embed-subdomain/`: `.entities.ts`, `.hooks.ts`, `.cloudflare.ts`, `.service.ts`, `.controller.ts` (also holds the module), `.feature.ts`.
- Changed: `helper/embed-security.ts` (uses `embedSubdomainHooks`), `ee-loader.ts` (sets the hook to the licensed service in CLOUD and ENTERPRISE).
- Test: `test/integration/ce/oss-ee/embed-subdomain/embed-subdomain.test.ts`.

**Divergences and decisions**
- No legacy switch exists for this feature, so none was flipped. Community now registers the oss-ee module; CLOUD/ENTERPRISE keep the licensed module.
- GET allows USER and SERVICE; POST `/` USER only; `allowed-embed-origins` USER and SERVICE.
- POST without the `AP_CLOUDFLARE_*` vars (token, zone, fallback origin) throws `INVALID_CUSTOM_DOMAIN` before any write.
- Cloudflare calls use `safeHttp.axios`; base URL defaults to `https://api.cloudflare.com/client/v4`. ACTIVE rows clear their verification records.
- A unique violation on insert maps to a "domain already in use" `INVALID_CUSTOM_DOMAIN`; the freshly created provider hostname is cleaned up in that case.
- The 402 test passes under CE because the foundation honours the stored plan row.
- No web changes.

**Tests**
- `AP_EDITION=ce vitest run test/integration/ce/oss-ee/embed-subdomain`: 7 passed, 0 failed. `tsc` clean. ESLint 0 errors (the copied test keeps its non-null-assertion warnings).
- sqlite3's native binding had to be built manually because install ran with `--ignore-scripts`.

**Clean-room disclosures**
- The worktree initially branched from `main`; it was fast-forwarded to `feat/oss-ee-clean-room` before any work. No forbidden path was read.
