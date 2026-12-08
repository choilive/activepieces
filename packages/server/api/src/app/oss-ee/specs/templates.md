# Spec: templates

## 1. Feature
- Feature: templates (platform-specific CUSTOM templates, plan flag `manageTemplatesEnabled`)
- Author: spec agent: templates
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`)

Scope: the parts of `/v1/templates` that CE currently delegates to licensed code (CUSTOM template create/update and the
platform-owner guard), plus the CE behaviour around them that the implementation must fit into. The Cloud-only admin
templates module (`adminPlatformTemplatesCloudModule`) is out of scope.

## 2. Sources consulted
All read at the base commit, or the working tree of `feat/oss-ee-clean-room` for oss-ee scaffolding.

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| tmp/spec-agent-common.md | n/a (scratch brief) | Spec-author rules and output format |
| packages/server/api/src/app/oss-ee/README.md, SPEC_TEMPLATE.md, FEATURES.md, specs/foundation.md, specs/api-keys.md | working tree | Process, layout, foundation helpers, templates row in the feature map, format reference |
| packages/server/api/src/app/oss-ee/templates/templates.feature.ts, templates.entities.ts | working tree | Empty stubs (feature register + empty entity list) |
| packages/server/api/src/app/oss-ee/oss-ee-legacy.ts | working tree | No legacy switch exists for templates |
| packages/server/api/src/app/oss-ee/oss-ee.module.ts, oss-ee-entities.ts (grep) | working tree | Stubs already wired in |
| packages/server/api/src/app/oss-ee/authorization/oss-ee-authorization.ts | working tree | `ossEeAuthorization.platformMustBeOwnedByCurrentUser` semantics (SERVICE passes, USER must be platform ADMIN) |
| packages/server/api/src/app/oss-ee/platform/platform-plan.service.ts (excerpt) | working tree | Community plan has `manageTemplatesEnabled: true` |
| packages/server/api/src/app/ee-loader.ts, app.ts (grep for template) | working tree | `templateModule` registered in every edition from app.ts; only `adminPlatformTemplatesCloudModule` is licensed (Cloud) |
| .agents/features/templates.md | d8eb1d31ad | Overview, types, endpoints, edition availability, business notes |
| packages/server/api/src/app/template/template.controller.ts | d8eb1d31ad | All routes, security config, CUSTOM/OFFICIAL/SHARED branching, list merge, IDOR check, CE call site of `platformMustBeOwnedByCurrentUser` |
| packages/server/api/src/app/template/template.service.ts | d8eb1d31ad | CRUD, list filtering, CE call sites of `platformTemplateService().create/update` and argument shapes |
| packages/server/api/src/app/template/template.entity.ts | d8eb1d31ad | Entity schema `template`, indexes, FK |
| packages/server/api/src/app/template/template-validator.ts | d8eb1d31ad | Flow validation, sanitisation, piece extraction |
| packages/server/api/src/app/template/community-templates.service.ts | d8eb1d31ad | Official templates proxied from `https://cloud.activepieces.com/api/v1/templates` in non-cloud editions |
| packages/server/api/src/app/template/template.module.ts | d8eb1d31ad | Prefixes `/v1/templates`, `/v1/templates-telemetry` |
| packages/server/api/src/app/core/security/authorization/fastify-security.ts (excerpt) | d8eb1d31ad | `publicPlatform`, `public`, `unscoped` semantics |
| packages/server/api/src/app/helper/error-handler.ts (grep) | d8eb1d31ad | ErrorCode to HTTP: AUTHORIZATION 403, ENTITY_NOT_FOUND 404, FEATURE_DISABLED 402, VALIDATION 409 |
| packages/server/api/src/app/platform/platform.service.ts (grep) | working tree | `getOneWithPlanOrThrow` used by list to read the plan |
| packages/server/api/src/app/flows/flow/flow.service.ts, tables/table/table.service.ts (grep) | d8eb1d31ad | Flow/table export builds `TemplateType.SHARED` templates (CE, not this feature) |
| packages/server/api/src/app/flows/flow/flow-service-side-effects.ts, flow.controller.ts (grep) | d8eb1d31ad | `templateId` on flows (CE, unaffected) |
| packages/server/api/src/app/database/postgres-connection.ts (grep of template migration names) | d8eb1d31ad | Template migrations are in the common migration list |
| packages/server/api/src/app/database/migration/postgres/1764777773932-CreateTemplateTable.ts | d8eb1d31ad | `template` table DDL, indexes, FK |
| .../1765894492098-AddTemplateStatus.ts | d8eb1d31ad | `status` NOT NULL |
| .../1768306510367-AddTablesIntoTemplateEntity.ts | d8eb1d31ad | `tables` jsonb, `flows` nullable |
| .../1768738475196-RemoveUsageCountFromTemplates.ts | d8eb1d31ad | `usageCount` dropped |
| .../1774100000000-AddMissingCascadeDeleteIndices.ts (grep) | d8eb1d31ad | `idx_template_platform_id` |
| .../1767624311536-MigrateOldTemplateCategoriesToDynamicOne.ts | d8eb1d31ad | Categories are free-form display strings |
| .../1764867709704-UnifyCommunityWithEnterprise.ts (grep) | d8eb1d31ad | Only legacy `flow_template` and plan column; no `template` change |
| .../1768829135202-AddTemplateIdToFlowEntity.ts | d8eb1d31ad | `flow.templateId` (unrelated to this feature) |
| packages/core/shared/src/lib/management/template/template.ts, template.requests.ts, template-telemetry.ts, index.ts | d8eb1d31ad | `Template`, `TemplateType`, `TemplateStatus`, `TemplateTag`, `FlowVersionTemplate`, `TableTemplate`, request schemas |
| packages/core/shared/src/lib/management/platform/platform.model.ts, ee/billing/index.ts, core/license-keys/index.ts (grep) | d8eb1d31ad | `manageTemplatesEnabled` plan flag; false in `OPEN_SOURCE_PLAN` and other shared defaults |
| packages/web/src/features/templates/api/templates-api.ts | d8eb1d31ad | HTTP contract used by the web |
| packages/web/src/features/templates/hooks/templates-hook.ts | d8eb1d31ad | Query params used, categories read as `Flag.value` |
| packages/web/src/app/routes/platform/setup/templates/index.tsx, create-template-dialog.tsx, update-template-dialog.tsx | d8eb1d31ad | Admin page: list CUSTOM, create/update bodies, bulk delete, `LockedFeatureGuard` |
| packages/web/src/app/routes/templates/index.tsx, templates/id/index.tsx (grep), guards/template-details-wrapper.tsx (grep) | d8eb1d31ad | Gallery shows CUSTOM instead of OFFICIAL when the flag is on |
| packages/web/src/features/templates/components/templates-browse-dialog.tsx (excerpt), automations/components/automations-empty-state.tsx (grep) | d8eb1d31ad | Same OFFICIAL/CUSTOM switch on the flag |
| packages/web/src/features/flows/components/share-template-dialog.tsx, features/flows/hooks/flow-hooks.tsx (excerpts) | d8eb1d31ad | Sharing posts the exported template (type SHARED) |
| packages/web/src/app/routes/platform/infra/event-destinations/lib/handler-flow-builder.ts, components/event-destination-dialog.tsx (excerpts) | d8eb1d31ad | Client-side in-memory CUSTOM template, never POSTed |
| packages/web/src/app/components/sidebar/platform/index.tsx, app/routes/platform-routes.tsx, features/billing/components/features-status.tsx (grep) | d8eb1d31ad | Sidebar lock, route `/platform/setup/templates`, plan label |
| packages/server/api/test/integration/cloud/flow-templates/flow-templates.test.ts | d8eb1d31ad | Binding spec |
| packages/server/api/test/helpers/mocks/index.ts (createMockTemplate, plan mock defaults) | d8eb1d31ad | Mock template shape; default `manageTemplatesEnabled: false` in plan mocks |
| packages/server/api/test/helpers/test-context.ts (grep) | d8eb1d31ad | `createTestContext(app, { plan })` |
| packages/server/api/package.json (scripts) | d8eb1d31ad | Test folders run with `AP_EDITION` ce/ee/cloud |
| packages/server/api/test (grep -l template) | d8eb1d31ad | Only the one integration file above concerns templates |
| docs/endpoints/templates/*.mdx, docs/openapi.json (parsed) | d8eb1d31ad | Public API: list/get/create/delete documented |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, read, or viewed through git history,
and no search targeted those paths.

Disclosure: two recursive greps traversed `packages/server/api/src/app/ee/**` and had matching lines from it filtered out
of the output by a piped `grep -v` afterwards, instead of excluding the path in the search command itself. Nothing
under the licensed paths was displayed. The two commands, exactly:
1. From `packages/server/api/src/app`: `grep -rn "TemplateType\." . | grep -v "^\./ee/" | grep -v "^\./template/" | head`
   (shown output: only CE migrations, `tables/table/table.service.ts`, `flows/flow/flow.service.ts`).
2. `grep -n "platformTemplate\|ee/template" -r packages/server/api/src packages/server/api/test | grep -v "src/app/ee/"`
   (shown output: only `template/template.service.ts` import/call lines and oss-ee scaffolding).
No search touched `packages/ee/**`. Nothing from either command contributed facts beyond the MIT files listed in section 2.

EE symbols seen only in import lines of MIT files:
- `platformTemplateService` from `src/app/ee/template/platform-template.service` (imported by `template/template.service.ts`). `.agents/features/templates.md` names this file; it was not opened.
- `platformMustBeOwnedByCurrentUser` from `src/app/ee/authentication/ee-authorization` (imported by `template/template.controller.ts`).
- `adminPlatformTemplatesCloudModule` from `src/app/ee/platform/admin/templates/admin-platform-templates-cloud.module` (imported by `ee-loader.ts`; out of scope).

## 4. Behavioural spec

### 4.1 What is licensed vs CE today
The whole `/v1/templates` controller, service, entity, validator and the official-template proxy are CE and already
registered in every edition. Only two things come from licensed code:
1. `platformTemplateService().create(...)` and `.update(...)`: persistence of CUSTOM templates.
2. `platformMustBeOwnedByCurrentUser`: the guard for CUSTOM create/update/delete. The foundation already provides an
   equivalent as `ossEeAuthorization.platformMustBeOwnedByCurrentUser` (same call shape).

No new routes, entities, migrations, jobs, or hooks are needed. `templates.entities.ts` stays empty: `TemplateEntity`
(schema name `template`) is CE and stays in the core entity list.

### 4.2 HTTP endpoints (CE controller, prefix `/v1/templates`; documented here because the implementation must fit them)
Responses use shared `Template`; list uses `SeekPage<Template>` with `next: null`, `previous: null` and no paging.

| Method | Path | Security | Behaviour |
| --- | --- | --- | --- |
| GET | `/categories` | `public()` | Cloud: the `TEMPLATES_CATEGORIES` flag object. Other editions: proxied from Cloud. Web reads `result.value` (a `Flag`), not a bare array. |
| GET | `/:id` | `public()` | Local DB row by id (any type, any platform; no platform check). If missing and edition != CLOUD, proxy from Cloud, else 404 `ENTITY_NOT_FOUND`. |
| GET | `/` | `unscoped(ALL_PRINCIPAL_TYPES)`, query `ListTemplatesRequestQuery` | `data = official ++ custom`. Official: skipped if `type` is set and not OFFICIAL; Cloud reads DB (`platformId IS NULL`, type OFFICIAL), other editions proxy Cloud with `type=OFFICIAL`. Custom: skipped if `type` is set and not CUSTOM, or principal is UNKNOWN/WORKER/ONBOARDING, or `platform.plan.manageTemplatesEnabled` is false (empty, no error); else DB rows with `type = CUSTOM AND platformId = principal.platform.id`. |
| POST | `/` | `publicPlatform([USER, SERVICE])`, body `CreateTemplateRequestBody` | preValidation migrates `body.flows ?? []` (so `flows` is always an array afterwards). `type` CUSTOM: guard 4.4, `platformId = principal.platform.id`, then 4.3 create. SHARED: no guard, `platformId` undefined (CE path). OFFICIAL: `VALIDATION` (409) "Official templates are not supported to being created". Success 201 with the saved `Template`. |
| POST | `/:id` | `publicPlatform([USER, SERVICE])`, body `UpdateTemplateRequestBody` | Same preValidation. Load template or 404. OFFICIAL/SHARED: `AUTHORIZATION` 403 "Cannot update official or shared templates". CUSTOM: guard 4.4, then `template.platformId !== principal.platform.id` → 403 "Template does not belong to your platform", then 4.3 update. Success 200 with the updated `Template`. |
| DELETE | `/:id` | `publicPlatform([USER, SERVICE])` | Load or 404. OFFICIAL/SHARED → 403. CUSTOM: guard 4.4, platform match (403), hard delete. Success 204, empty body. |

Order for update/delete of a CUSTOM template: 404 lookup, then owner guard (403), then platform match (403).
Anonymous callers get 403 from `publicPlatform` before the handler runs (test "not authenticated").

### 4.3 CUSTOM template persistence (the interface to implement; replaces `platformTemplateService`)

**create.** CE `templateService.create` first runs `templateValidator.validateAndPrepare({ flows, platformId, log })`,
which rejects missing/empty `flows` with `VALIDATION` "Flows are required", validates each flow as an IMPORT_FLOW
operation, sanitises flows with `sanitizeObjectForPostgresql`, and returns `{ flows, pieces }` (unique piece names
used by the flows). Then for CUSTOM it calls
`create({ platformId, name, summary, description, pieces, tags, blogUrl, metadata, author, categories, flows })`
with `tags` defaulted to `[]` and `flows`/`pieces` already prepared. Expected behaviour:
- Insert one `template` row: new `apId()` id, `type = CUSTOM`, `status = PUBLISHED`, `platformId` as given (never null
  for CUSTOM; the controller always sets it), the given fields, `blogUrl`/`metadata` null when undefined, `tables` null.
- Return the saved row as `Template` (incl. `created`/`updated`). Test asserts `metadata` round-trips (`{ foo: 'bar' }`).

**update.** CE `templateService.update({ id, params })` loads the template (404 if missing), validates `params.flows`
only if non-empty (with `platformId: undefined`), and for CUSTOM calls `update({ id, params })` with the RAW request
params (the prepared flows/pieces are not passed). Expected behaviour:
- Partial update of the row identified by `id`: each of `name`, `summary`, `description`, `tags`, `blogUrl`, `metadata`,
  `categories`, `status` is written only when present in `params` (`undefined` = unchanged).
- `flows`: because of preValidation, an omitted `flows` arrives as `[]`. Treat an empty array as "unchanged". When
  non-empty, store the validated + sanitised flows and recompute `pieces` from them (same as create). See A3.
- `type` and `platformId` never change.
- `status` may be set to `ARCHIVED`; archived templates disappear from list (list filters `status = PUBLISHED`) but are
  still returned by `GET /:id`.
- Return the updated row (test asserts `name` is the new value).

The implementer may change the CE call so that update receives the prepared flows/pieces, as long as the HTTP behaviour
above holds. `template.service.ts` must stop importing `src/app/ee/` (see 4.7).

### 4.4 Owner guard
`platformMustBeOwnedByCurrentUser` for CUSTOM create/update/delete: SERVICE principals pass; USER principals must have
`platformRole = ADMIN` on the principal's platform; otherwise `AUTHORIZATION` (403). Use
`ossEeAuthorization.platformMustBeOwnedByCurrentUser` from the foundation; it matches what the tests require
(platform MEMBER → 403, owner → success).

### 4.5 Plan-flag gating
- `platform.plan.manageTemplatesEnabled`. In Community the fixed plan sets it to `true`; shared `OPEN_SOURCE_PLAN` and the
  test plan mock default it to `false`.
- The list endpoint already skips CUSTOM templates silently when the flag is false (CE code, keep).
- Whether create/update/delete of CUSTOM templates return 402 when the flag is false is not stated in any MIT source
  (see A1). Recommendation: gate CUSTOM create and update with `FEATURE_DISABLED` (402) after the owner guard; do not
  gate delete.

### 4.6 Database: table `template` (CE, no change)
Sources: CE migrations listed in section 2 and `template.entity.ts`. No new migration.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | varchar(21) | NOT NULL | PK `PK_fbae2ac36bd9b5e1e793b957b7f` |
| created, updated | timestamptz | NOT NULL | default now() |
| platformId | varchar | NULL | FK `fk_template_platform_id` → `platform(id)` ON DELETE CASCADE; index `idx_template_platform_id`. Null for OFFICIAL (and SHARED created without platform). |
| type | varchar | NOT NULL | `TemplateType` |
| name, summary, description, author | varchar | NOT NULL | |
| flows | jsonb | NULL | `FlowVersionTemplate[]` |
| tables | jsonb | NULL | `TableTemplate[]` |
| tags | jsonb | NOT NULL | `TemplateTag[]` |
| blogUrl | varchar | NULL | |
| metadata | jsonb | NULL | |
| categories | varchar[] | NOT NULL | index `idx_template_categories`; free-form display names |
| pieces | varchar[] | NOT NULL | index `idx_template_pieces` |
| status | varchar | NOT NULL | `TemplateStatus` |

Platform deletion removes its CUSTOM templates through the FK cascade.

### 4.7 CE call sites to repoint (interface the implementer provides)
| CE file | Current licensed symbol | Expected behaviour |
| --- | --- | --- |
| `template/template.service.ts` | `platformTemplateService().create(...)`, `.update({ id, params })` | 4.3. Must work in every edition: the `template` table and routes are identical in CE/EE/Cloud. Either serve all editions with the clean-room code or use a `hooksFactory` default with the licensed one set in `ee-loader.ts`. |
| `template/template.controller.ts` | `platformMustBeOwnedByCurrentUser` | 4.4. Repoint to `ossEeAuthorization.platformMustBeOwnedByCurrentUser` (same `fn.call(app, request, reply)` shape works, or call it directly). |
| `oss-ee/templates/templates.feature.ts` | none | Nothing to register (routes are CE). Leave `register` a no-op, or remove the TODO. |

### 4.8 Side effects, jobs, caching, external services
- No emails, websockets, audit events, or jobs in MIT sources for CUSTOM templates.
- Official templates and categories in non-cloud editions come from `https://cloud.activepieces.com/api/v1/templates`
  (CE `communityTemplates`, unchanged). Template telemetry (`/v1/templates-telemetry`) is CE and unchanged.
- No caching server-side. The web caches lists for 5 minutes and invalidates on mutations.

### 4.9 Web UI gating
- `/platform/setup/templates` (platform admin): `LockedFeatureGuard` with `locked={!platform.plan.manageTemplatesEnabled}`;
  sidebar Setup item "Templates" locked on the same flag; no edition check. Billing label "Manage Templates".
- Admin page calls `GET /v1/templates?type=CUSTOM`, `POST /v1/templates` (type CUSTOM, one flow, `metadata: null`,
  `author` = current user's name, `tags`/`categories` default `[]`), `POST /v1/templates/:id` (name, summary,
  description, tags, blogUrl, metadata, categories, and `flows` only when a new flow file was chosen), and bulk delete
  via parallel `DELETE /v1/templates/:id`. Server error `message` is shown on the form.
- Gallery (`/templates`), browse dialog and automations empty state: when `manageTemplatesEnabled` is true they list
  `type=CUSTOM` only; otherwise `type=OFFICIAL`. With the Community plan (flag on), Community users therefore see their
  platform's custom templates in the gallery instead of the official ones.
- `/templates/:id` uses the public `GET /v1/templates/:id`; SHARED templates render outside the project layout.

## 5. Tests used as spec
Integration: `packages/server/api/test/integration/cloud/flow-templates/flow-templates.test.ts`. It must pass under CE
once `template.service.ts`/`template.controller.ts` no longer import licensed code:
- List `type=CUSTOM` as a platform user with the flag on → 200, exactly the one CUSTOM template of that platform.
- List `type=OFFICIAL` anonymously → 200 (under CE this calls the Cloud proxy, i.e. needs network; see A6).
- Create CUSTOM as platform admin (flag on) → 201, `metadata` round-trips.
- Delete CUSTOM as platform MEMBER → 403; as owner → 204; unauthenticated → 403; OFFICIAL as admin → 403; other
  platform's CUSTOM (IDOR) → 403.
- Update OFFICIAL as admin → 403; other platform's CUSTOM → 403; own CUSTOM with body `{ name }` only → 200 and new
  name (exercises "omitted flows arrive as `[]`, keep existing flows").

Unit tests: none for templates (`test/unit/app/flows/migrations/expression-rewriter.test.ts` only mentions templates
in passing).

## 6. Open questions and assumptions
- A1 (assumption): plan gating on CUSTOM create/update/delete is unspecified. Tests always enable the flag before
  mutating (create test sets it explicitly), which hints at a gate. Recommend 402 on create and update when the flag is
  false, after the 403 owner check; no gate on delete so admins can clean up after a downgrade. No test depends on it.
- A2 (assumption): update is partial; fields absent from `params` are left unchanged. Note the CE OFFICIAL/SHARED
  update path resets `tags` to `[]` when omitted (`spreadIfDefined('tags', newTags)`); do not copy that for CUSTOM.
- A3 (assumption): on update, empty `flows` means unchanged; non-empty `flows` replace the stored flows and `pieces`
  is recomputed. Validate with the template's own `platformId` (CE currently passes `undefined` on update), so
  platform-private pieces resolve as on create.
- A4 (assumption): `tables` is left null on CUSTOM create; no MIT source creates CUSTOM templates with tables.
- A5 (open): list order is unspecified (CE uses `getMany()` with no ORDER BY). Keep as-is; recommend not adding order
  inside this feature.
- A6 (open): under CE the anonymous OFFICIAL list test reaches `cloud.activepieces.com`. If CI has no network the proxy
  `fetch` throws. Not this feature's code, but flag it when running the cloud test under CE.
- A7 (open, CE observation): `communityTemplates` uses raw `fetch` to a hardcoded trusted Activepieces URL; the repo
  rule says such calls should use `apAxios`. Out of scope here.
- A8 (open, CE observation): `GET /v1/templates/:id` is public and returns CUSTOM templates of any platform by id.
  Existing CE behaviour, unchanged by this feature.
- A9 (open): `VALIDATION` maps to HTTP 409, not 400, in the error handler; "Flows are required" on create therefore
  returns 409. Keep.

## 7. Implementation notes
**Implementer sources:**
- oss-ee: README.md, FEATURES.md, specs/templates.md, specs/_orchestrator-decisions.md, templates/*.ts, oss-ee-legacy.ts, authorization/oss-ee-authorization.ts
- CE server: template/template.service.ts, template.controller.ts, template.entity.ts
- tests: test/integration/cloud/flow-templates/flow-templates.test.ts

**Files created or changed.**
- oss-ee/templates/templates.service.ts (new: `platformTemplateService` create/update)
- template/template.service.ts, template/template.controller.ts (no longer import `ee/`)
- test/integration/ce/oss-ee/templates/flow-templates.test.ts (copy, only helper import paths changed)

**Decisions / divergences.**
- Clean-room service serves all editions (no hooksFactory), since the table and routes are identical everywhere. No legacy switch exists for templates, so none flipped.
- CE update now passes prepared flows/pieces; empty/omitted flows mean unchanged (A3). Validation still uses `platformId: undefined` on update (CE behaviour kept).
- A1: added 402 (`manageTemplatesEnabled`) on CUSTOM create and update, after the owner guard; delete ungated.
- Create throws VALIDATION if platformId is missing for CUSTOM (type narrowing).
- `templates.entities.ts` / `templates.feature.ts` left as no-op stubs. No web changes.

**Tests.** flow-templates.test.ts under AP_EDITION=ce: 11/11 pass (the anonymous OFFICIAL list needs network). tsc clean; lint 0 errors. sqlite3 native binding had to be fetched with prebuild-install since install used --ignore-scripts.

**Clean-room disclosures.** none
