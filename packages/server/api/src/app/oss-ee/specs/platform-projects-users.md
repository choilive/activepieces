# Spec: platform-projects-users

## 1. Feature
- Feature: platform-projects-users. Covers platform project management (list/create/update/delete projects, the identity-wide
  platform switcher, project limits, the project plan row, the hard-delete job, the project post-create hook) and the user
  routes the licensed `userModule` serves (get a user by id, profile picture). It also defines the Community behaviour expected
  from the remaining CE → licensed imports that no other feature owns: `platformPlanService` (flow controller, AI provider
  service, AI usage tracker), `projectLimitsService`, `platformProjectService`, and the analytics feature gate.
- Author: spec agent: platform-projects-users
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`)

## 2. Sources consulted
Read at the base commit, or in the working tree of `feat/oss-ee-clean-room` for the oss-ee scaffolding files and files that branch modified.

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| tmp/spec-agent-common.md | n/a (scratch brief) | Spec-author rules and output format |
| packages/server/api/src/app/oss-ee/README.md, FEATURES.md, SPEC_TEMPLATE.md, specs/foundation.md, specs/api-keys.md (head) | working tree | Process, layout, ownership map, foundation helpers, spec style |
| packages/server/api/src/app/oss-ee/oss-ee-legacy.ts | working tree | Switches owned here: `userModule`, `platformProjectModule`, `platformProjectBackgroundJobs` |
| packages/server/api/src/app/oss-ee/oss-ee-feature.ts, platform-projects-users/*.ts | working tree | Empty feature and entity stubs |
| packages/server/api/src/app/oss-ee/platform/platform-plan.service.ts | working tree | Fixed Community plan: `teamProjectsLimit: UNLIMITED`, `projectsLimit: null`, `activeFlowsLimit: null`, `analyticsEnabled: true`, `managePiecesEnabled: true`, `workerGroupsEnabled: false`, `licenseKey: null`, `includedAiCredits: 0` |
| packages/server/api/src/app/oss-ee/authorization/oss-ee-authorization.ts | working tree | `ossEeAuthorization.platformMustHaveFeatureEnabled` and the platform-admin guards (SERVICE bypass) |
| packages/server/api/src/app/oss-ee/specs/global-connections.md (4.3), alerts.md (4.5, sec. 6), pieces.md (4.6, sec. 6 item 12), concurrency-pools.md (4.2, 4.6), scim.md (grep) | working tree | Contracts other features expect from this feature (project create/update, post-create hook, mark-for-deletion) |
| packages/server/api/src/app/ee-loader.ts | working tree | Where `userModule`, `platformProjectModule`, `HARD_DELETE_PROJECT`, `projectHooks.set(projectEnterpriseHooks)` are registered; Community registers `platformProjectModule` but never sets `projectHooks` |
| packages/server/api/src/app/app.ts (`git diff main`) | d8eb1d31ad + working tree | On main: `userModule` registered in every edition, `platformProjectModule` registered in all three editions, `HARD_DELETE_PROJECT` handler always registered, `projectHooks.set` only in CLOUD/EE |
| packages/server/api/src/app/project/project-service.ts, project-hooks.ts, project-entity.ts (grep), project-worker-group.service.ts | d8eb1d31ad | `create/update/getAllForUser/userHasProjects/countByPlatformIdAndType/applyProjectsAccessFilters`; update rules (TEAM-only displayName/icon, externalId uniqueness, retention bounds); hook contract; soft delete via `deleted` deleteDate; FKs |
| packages/server/api/src/app/user/user-service.ts, user/platform/platform-user-controller.ts, platform-user-module.ts | d8eb1d31ad | CE platform-user routes (`GET/POST/DELETE /v1/users`); CE call sites of `platformProjectService.deletePersonalProjectForUser` |
| packages/server/api/src/app/authentication/user-identity/user-identity-service.ts (grep + excerpt) | d8eb1d31ad | `getBasicInformation`, `update({ imageUrl })` |
| packages/server/api/src/app/file/file.service.ts (`uploadPublicAsset`, excerpt) | d8eb1d31ad | Public asset upload: mime/size checks (VALIDATION), returned URL `${FRONTEND_URL}/api/v1/platforms/assets/<fileId>` |
| packages/server/api/src/app/platform/platform.controller.ts, platform.service.ts (+ `git diff main`), platform.module.ts, platform-jobs.ts | d8eb1d31ad + working tree | `markForDeletion` call site (Cloud DELETE platform); `listPlatformsForIdentityWithAtleastProject`; hard-delete-platform waits until no project rows remain; Community `getPlan` now `ossEePlanService.getPlan()` |
| packages/server/api/src/app/flows/flow/flow.controller.ts (lines 1-110, 170-180), flows/flow/flow.jobs.ts, flows/flow/flow-service-side-effects.ts (`preDelete`) | d8eb1d31ad | Active-flow quota call sites; `batchDeleteByFlowId`; flow pre-delete side effects |
| packages/server/api/src/app/flows/flow-run/ai-usage-tracker.ts | d8eb1d31ad | Uses `platformPlanService.getOrCreateForPlatform(...).licenseKey`; returns early when no license key |
| packages/server/api/src/app/ai/ai-provider-service.ts (lines 20-60, 95-125, 150-165, 205-220, 290-345) | d8eb1d31ad | `enrichWithKeysIfNeeded` (plan `includedAiCredits`, `openRouterApi.createKey`, `platformPlanService.update`); ACTIVEPIECES provider only available when `flagService.aiCreditsEnabled()` |
| packages/server/api/src/app/flags/flag.service.ts (grep) | d8eb1d31ad | `aiCreditsEnabled()` = `OPENROUTER_PROVISION_KEY` set; other licensed imports belong to sso / foundation |
| packages/server/api/src/app/core/canary/canary-routing.middleware.ts, core/websockets.service.ts (grep excerpts) | d8eb1d31ad | Imports owned by concurrency-pools (`workerGroupService`) and project-members (`projectMemberService`) |
| packages/server/api/src/app/analytics/platform-analytics.module.ts | d8eb1d31ad | Only licensed import is the `platformMustHaveFeatureEnabled` guard |
| packages/server/api/src/app/tables/table/table.controller.ts, table.service.ts (import lines only, via the CE import grep) | d8eb1d31ad | Imports owned by project-releases |
| packages/server/api/src/app/app-connection/app-connection-service/app-connection-service.ts (method list, `deleteAllProjectConnections`) | d8eb1d31ad | CE helper with no CE caller, used by project hard delete |
| packages/server/api/src/app/core/security/authorization/fastify-security.ts, common.ts, v2/authz/authorize.ts | d8eb1d31ad | `securityAccess.*` semantics, `nonEmbedUsersOnly`, SERVICE bypass of `adminOnly`, project resource types |
| packages/server/api/src/app/helper/error-handler.ts (status map) | d8eb1d31ad | VALIDATION 409, AUTHORIZATION 403, ENTITY_NOT_FOUND 404, FEATURE_DISABLED 402, QUOTA_EXCEEDED 402, PROJECT_EXTERNAL_ID_ALREADY_EXISTS 409 |
| packages/server/api/src/app/helper/system-jobs/common.ts (grep) | d8eb1d31ad | `HARD_DELETE_PROJECT = 'hard-delete-project'`, job data `{ projectId, platformId, preDeletedFlowIds: FlowId[] }` |
| packages/server/api/src/app/flows/flow/flow.entity.ts, flow-run-entity.ts, waitpoint-entity.ts, folder.entity.ts, event-destinations.entity.ts, knowledge-base-file.entity.ts (grep `target: 'project'`) | d8eb1d31ad | FKs to `project` are `ON DELETE CASCADE` |
| packages/server/api/src/app/database/migration/postgres/1677286751592-billing.ts, 1700132368636-*, 1712279318440-PiecesProjectLimits.ts, 1726446092010-*, 1736607721367-*, 1747921788059-* (grep), 1751878623268-AddLockedColumnToProjectPlan.ts, 1761570485475-*, 1764867709704-UnifyCommunityWithEnterprise.ts (project_plan/project parts), 1765109187883-*, 1807000000000-CreatePieceSetTable.ts (grep), 1814000000000-AddActiveFlowsLimitToProjectPlan.ts | d8eb1d31ad | `project_plan` DDL history and FK; Community gets the same `project_plan` shape |
| packages/core/shared/src/lib/management/project/project.ts, project-requests.ts, project-member.ts | d8eb1d31ad | `Project`, `ProjectPlan`, `ProjectWithLimits`, `ProjectWithLimitsWithPlatform`, `CreatePlatformProjectRequest`, `UpdateProjectPlatformRequest`, `ListProjectRequestForPlatformQueryParams` |
| packages/core/shared/src/lib/core/user/index.ts, user.ts | d8eb1d31ad | `UserWithMetaInformation`, `UpdateMeResponse`, `AP_MAXIMUM_PROFILE_PICTURE_SIZE`, `PROFILE_PICTURE_ALLOWED_TYPES`, request bodies |
| packages/core/shared/src/lib/management/platform/platform.model.ts (grep), ee/billing/index.ts (grep) | d8eb1d31ad | `TeamProjectsLimit`, `projectsLimit`, `ProjectPlanLimits` |
| packages/core/shared/src/lib/core/file/index.ts (grep), ee/audit-events/index.ts (grep) | d8eb1d31ad | `FileType.USER_PROFILE_PICTURE`; no project/user audit events exist |
| packages/core/utils/src/lib/activepieces-error.ts (grep), permission.ts (grep) | d8eb1d31ad | `QuotaExceededParams { metric }`, `PlatformUsageMetric.ACTIVE_FLOWS = 'active-flows'` |
| .agents/features/ee-platform.md, ee-projects.md, projects.md, users.md, analytics.md, platform.md, alerts.md (grep), piece-sets.md (excerpt), global-connections.md (grep) | d8eb1d31ad | Behaviour of `platformProjectService`, project plan, per-project active-flow cap, deletion flow, user module |
| packages/web/src/features/projects/stores/project-collection.ts, components/create-project-button.tsx, new-project-dialog.tsx, edit-project-dialog.tsx (grep) | d8eb1d31ad | HTTP contract for project list/create/update/delete and the platform switcher; create gating on `teamProjectsLimit` |
| packages/web/src/app/routes/platform/projects/index.tsx, columns.tsx (grep) | d8eb1d31ad | Fields used (`plan.locked`, `analytics.*`, `externalId`), `LockedFeatureGuard` on `teamProjectsLimit`, delete error messages `PROJECT_HAS_ENABLED_FLOWS` / `ACTIVE_PROJECT` |
| packages/web/src/app/components/sidebar/dashboard/index.tsx (excerpts), sidebar/platform/index.tsx (grep) | d8eb1d31ad | New-project button only for platform ADMIN and `teamProjectsLimit != NONE`; Projects nav locked when NONE |
| packages/web/src/app/components/project-settings/general/index.tsx (grep) | d8eb1d31ad | Admin-only fields (`externalId` with embedding, `maxConcurrentJobs`) |
| packages/web/src/app/routes/mcp-authorize/index.tsx, platform/infra/workers/by-project-view.tsx (excerpts) | d8eb1d31ad | List query params actually used: `limit`, `cursor`, `displayName`, `types` |
| packages/web/src/api/user-api.ts, api/platform-user-api.ts, hooks/user-hooks.ts, features/platform-admin/hooks/platform-user-hooks.ts, app/routes/platform/users/index.tsx + actions/update-user-dialog.tsx (grep), lib/api.ts (grep) | d8eb1d31ad | `GET /v1/users/:id` drives `useCurrentUser`; `POST /v1/users/me` (multipart), `DELETE /v1/users/me/profile-picture` |
| packages/cli/src/lib/commands/benchmark.ts (lines 440-480) | d8eb1d31ad | API-key callers use `POST /v1/projects`, `DELETE /v1/projects/:id`, `GET /v1/projects/:id` |
| docs/openapi.json (parsed paths `/v1/projects*`, `/v1/users*`, schema `project`), docs/endpoints/projects/*.mdx, docs/endpoints/users/*.mdx, docs/admin-guide/guides/structure-projects.mdx (head), docs/install/reference/breaking-changes.mdx (grep) | d8eb1d31ad | Public API surface, response schema = `ProjectWithLimits`, operator note, alert-receiver note |
| packages/server/api/test/integration/cloud/project/project.test.ts | d8eb1d31ad | Binding spec for the project routes and `GET /v1/platforms` |
| packages/server/api/test/integration/cloud/project/platform-project-global-connections.test.ts | d8eb1d31ad | Binding spec for `globalConnectionExternalIds` on project create/update |
| packages/server/api/test/integration/ce/project/project.test.ts (main and working tree) | d8eb1d31ad + working tree | Community create; working tree expects no team-project limit in Community |
| packages/server/api/test/integration/ce/user/platform-user-community.test.ts, cloud/user/platform-user.test.ts (grep) | d8eb1d31ad | Platform user routes incl. deleting a user who owns a personal project |
| packages/server/api/test/integration/ee/users/user-profile.test.ts | d8eb1d31ad | Binding spec for `GET /v1/users/:id` and `DELETE /v1/users/me/profile-picture` |
| packages/server/api/test/integration/ee/piece-sets/piece-sets.test.ts (lines 415-480) | d8eb1d31ad | Post-create hook assigns Default piece set when `managePiecesEnabled` |
| packages/server/api/test/integration/cloud/authn/cloud-authn.test.ts (lines 640-710), ce/flags/flags.test.ts, ee/flags/flags.test.ts (grep), ce/system-jobs/system-jobs.test.ts (grep) | d8eb1d31ad | `POST /v1/platforms` is CE (not ours); flags owned by foundation; no hard-delete test exists |
| packages/server/api/test/helpers/mocks/index.ts (grep), package.json (test scripts) | d8eb1d31ad | `createMockProject` defaults to TEAM; `createMockPlan`; test editions via `AP_EDITION` |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, catted, or viewed through git history,
and no directory listing of those paths was made.

Disclosure, per the coordinator's reminder. Some early searches recursed into `src/app/ee/`, with the `ee/` lines filtered
out of the output afterwards. No `ee/` content was displayed or used. The searches were:
1. `grep -rn "from '.*ee/" --include='*.ts' .` in `packages/server/api/src`, piped through `grep -v "^./app/ee/"` (to list CE importers).
2. `grep -rn "v1/users" packages/server/api/src --include='*.ts' | grep -v "/ee/"`.
3. In `packages/server/api/src/app`: `grep -rn "PROFILE_PICTURE\|profilePicture\|imageUrl" --include='*.ts' . | grep -v "/ee/"`,
   `grep -rn "uploadPublicAsset\|USER_PROFILE_PICTURE\|PLATFORM_ASSET" --include='*.ts' . | grep -v "/ee/"`, and
   `grep -rn "listPlatformsForIdentityWithAtleastProject\|ProjectWithLimitsWithPlatform" --include='*.ts' . | grep -v "/ee/"`.
4. `rg -n "deleteAllProjectConnections" -g '!app/ee/**' .` run from `src/app`. The glob did not match relative paths, so `ee/`
   was searched; only two non-`ee/` lines were printed.
5. Two `rg` searches whose exclusion globs were written relative to the repo root (`-g '!packages/server/api/src/app/ee/**'`,
   `-g '!server/api/src/app/ee/**'`). They printed no `ee/` paths.
After the reminder, every search excluded those paths in the search command itself.

EE symbols seen only in import lines of MIT files:
- `platformProjectService` (`ee/projects/platform-project-service`): imported by `user/user-service.ts`, `platform/platform.controller.ts`.
- `projectLimitsService` (`ee/projects/project-plan/project-plan.service`): imported by `flows/flow/flow.controller.ts`.
- `platformPlanService` (`ee/platform/platform-plan/platform-plan.service`): imported by `flow.controller.ts`, `ai/ai-provider-service.ts`, `flows/flow-run/ai-usage-tracker.ts`, `platform/platform.service.ts`, `platform/platform.controller.ts`.
- `openRouterApi` (`ee/platform/platform-plan/openrouter/openrouter-api`): imported by `ai-provider-service.ts`. `stripeHelper` (`ee/platform/platform-plan/stripe-helper`): imported by `platform.controller.ts`.
- `projectMemberRepo` (`ee/projects/project-role/project-role.service`): imported by `user-service.ts` (owned by project-members).
- `platformMustHaveFeatureEnabled`, `platformToEditMustBeOwnedByCurrentUser` (`ee/authentication/ee-authorization`) (foundation).
- `ee-loader.ts`: `userModule` (`ee/users/user.module`), `platformProjectModule` (`ee/projects/platform-project-module`),
  `platformProjectBackgroundJobs` (`ee/projects/platform-project-jobs`), `projectEnterpriseHooks` (`ee/projects/ee-project-hooks`),
  `ProjectPlanEntity` (`ee/projects/project-plan/project-plan.entity`), `PlatformPlanEntity`, `platformAiCreditsService`, `platformPlanModule`.
- Others listed for their owners: `workerGroupService` (concurrency-pools), `projectMemberService`, `rbacService` (project-members / rbac),
  `gitRepoService`, `projectStateService` (project-releases), `chatVisibilityHelper` (chat), `federatedAuthnService`, `invalidateSamlClientCache` (sso), `smtpEmailSender` (foundation).
- `.agents/features/*.md` also name these EE files (not opened): `platform-project-controller.ts`, `platform-project-service.ts`, `ee-project-hooks.ts`.

## 4. Behavioural spec

### 4.0 What Community gets, and the switches
The licensed code serves these today in Community. Replace them, then flip the switches in `oss-ee-legacy.ts`:
- `platformProjectModule` → routes in 4.1 (projects) and 4.2 (`GET /v1/platforms`). The worker-groups route is in 4.1.6.
- `userModule` → routes in 4.3.
- `platformProjectBackgroundJobs` → handler for system job `HARD_DELETE_PROJECT` (4.6).
- `projectHooks.set(...)` (not set in Community today) → 4.5.
- CE importers to repoint at the clean-room implementation are listed in 4.8.
Route prefixes come from the module wrappers (CLAUDE.md rule): `/v1/projects`, `/v1/platforms`, and `/v1/users`. `/v1/platforms` and
`/v1/users` are already used by CE modules (`platformModule`: `POST /`, `POST /:id`, `GET /:id`, `GET /assets/:id`, Cloud `DELETE /:id`;
`platformUserModule`: `GET /`, `POST /:id`, `DELETE /:id`). The new routes must not collide with those.

### 4.1 Project routes (`/v1/projects`)
Every response that returns a project uses shared `ProjectWithLimits`: `Project` without `deleted`, plus `plan: ProjectPlan` and
`analytics: { totalUsers, activeUsers, totalFlows, activeFlows }` (docs/openapi.json schema `project`, tests read `.plan.activeFlowsLimit`).
Soft-deleted projects (`deleted IS NOT NULL`) are invisible everywhere (TypeORM deleteDate; test "Fails if project is deleted" → 404).

**Enrichment (`plan`, `analytics`)**
- `plan`: the project's `project_plan` row (4.4). Get-or-create it on read, because Community projects created before this feature have no row.
- `analytics` (A3):
  - `totalFlows`: count of the project's flows.
  - `activeFlows`: count of flows with `status = ENABLED`.
  - `totalUsers`: users with access to the project (platform ADMINs plus project members, as CE `userService.listProjectUsers`).
  - `activeUsers`: those users whose `status = ACTIVE`.
- Batch the list endpoint (no per-row N+1, per packages/server CLAUDE.md).

#### 4.1.1 `GET /v1/projects`: list
- Security: `publicPlatform([USER, SERVICE])`. Scoped to `principal.platform.id`. Unauthenticated → 401/403.
- Query: `ListProjectRequestForPlatformQueryParams` with `externalId?`, `externalUserId?`, `limit?` (coerced), `cursor?`, `displayName?` (case-insensitive
  substring, as CE `ILIKE %x%`), and `types?` (array of `ProjectType`, repeated query param).
- Response 200: `SeekPage<ProjectWithLimits>` (`{ data, next, previous }`). Cursor pagination is required: the workers "by project" view pages
  with `cursor` and `limit`, while the web project store and mcp-authorize send `limit: 30000` / `1000`. Default limit is A4. Order: `type ASC, displayName ASC, id ASC` (CE `getAllForUser` order).
- Visibility:
  - SERVICE (API key): every non-deleted project on the platform.
  - USER ADMIN: every non-deleted project on the platform (test "list owned projects in platform": admin of platform 2 sees exactly its 1 project).
  - USER OPERATOR: all TEAM projects plus their own PERSONAL project, but not other users' PERSONAL projects (A5).
  - USER MEMBER: their own PERSONAL project plus TEAM projects where they have a `project_member` row (same as CE `applyProjectsAccessFilters` non-privileged branch). With neither, the list is empty (test).
- `externalUserId`:
  - Allowed only for SERVICE principals. Any USER (ADMIN, OPERATOR, MEMBER, even for their own id) → 403 `AUTHORIZATION`. Reject before any lookup.
  - SERVICE: resolve the user by `(platformId = principal platform, externalId)`. If none, return 200 with an empty page.
  - Otherwise return that user's PERSONAL project(s) plus TEAM projects they are a member of. Other filters (`displayName`, `types`) still apply.
- `externalId`: exact match on `project.externalId` within the platform.
- Filters combine with AND.

#### 4.1.2 `POST /v1/projects`: create team project
- Security: `platformAdminOnly([USER, SERVICE])` (A6; the web only shows the button to ADMIN; the CLI says "API key must be a platform admin key").
- Body: `CreatePlatformProjectRequest` with `displayName` (SAFE_STRING_PATTERN), `externalId: string|null`, `metadata: object|null`, `maxConcurrentJobs: number|null`,
  `globalConnectionExternalIds?: string[]`, and `alertReceiverEmail?: email|null`. The web sends only `displayName`, `metadata`, `globalConnectionExternalIds` and `alertReceiverEmail`.
  Tests send `{ displayName }` alone, so treat absent nullable fields as null.
- Rules, in order:
  1. Limit check against `platform.plan`. If `teamProjectsLimit = NONE`, fail with 402 `FEATURE_DISABLED`. If `teamProjectsLimit = ONE` and the platform already has at least one non-deleted TEAM project
     (`projectService.countByPlatformIdAndType`), fail with 402 `FEATURE_DISABLED` (main-branch ce/project test). If `projectsLimit` is non-null and the non-deleted project count is at or above it,
     fail with 402 `QUOTA_EXCEEDED` (A7). In Community the plan is `UNLIMITED` / `null`, so nothing is blocked (working-tree ce/project test expects 201 for a second team project).
  2. If `externalId` is non-empty and another non-deleted project on the platform has it, fail with 409 `PROJECT_EXTERNAL_ID_ALREADY_EXISTS` (the DB has a unique index `(platformId, externalId) WHERE deleted IS NULL`).
  3. Owner: a USER principal is the owner. For a SERVICE principal, the owner is the platform owner (`platform.ownerId`) (test "create project by api key": `ownerId === platform owner`).
  4. Create through CE `projectService.create({ displayName, ownerId, platformId, type: TEAM, externalId, metadata, postCreateContext: { alertReceiverEmail } })` so post-create hooks run (4.5).
  5. If `maxConcurrentJobs` is non-null, call the concurrency-pools "set per-project limit" operation (concurrency-pools.md 4.6). Otherwise leave it null.
  6. If `globalConnectionExternalIds` is present, call the global-connections assignment operation in create mode (global-connections.md 4.3; no-op when that flag is off; unknown or foreign ids are ignored).
- Response: 201 `ProjectWithLimits`. `metadata` is echoed back (test).

#### 4.1.3 `GET /v1/projects/:id`: get one (A8)
- Not in docs/openapi.json, but `packages/cli` benchmark calls it with an API key and reads `maxConcurrentJobs`. `.agents/features/projects.md` lists it as project-scoped.
- Security: `project([USER, SERVICE], Permission.READ_PROJECT, { type: PARAM, paramKey: 'id' })`. Response 200 `ProjectWithLimits`. Missing, deleted or other-platform project → 404 `ENTITY_NOT_FOUND` (`entityType: 'project'`).

#### 4.1.4 `POST /v1/projects/:id`: update
- Security: `project([USER, SERVICE], Permission.WRITE_PROJECT, { type: PARAM, paramKey: 'id' })`. Evidence:
  - A MEMBER with a membership role holding `WRITE_PROJECT` → 200.
  - A MEMBER with no membership → 403.
  - ADMIN or API key → 200.
  The project must be on the principal's platform. Missing or deleted → 404 `ENTITY_NOT_FOUND` with `params.entityId = id` and `params.entityType = 'project'` (test).
- Body: `UpdateProjectPlatformRequest` (all optional). Zod rejects invalid values with 400 (e.g. `executionDataRetentionDays: 0`).
- "Privileged caller" here means a SERVICE principal, or a USER whose `platformRole = ADMIN` on this platform.
- Field rules:

  | Field | Who may set it | Behaviour |
  | --- | --- | --- |
  | `displayName`, `icon` | anyone with access | Applied to TEAM projects only; silently ignored for PERSONAL (CE `projectService.update`). |
  | `releasesEnabled`, `notifyFlowOwnerOnFailure`, `metadata` | anyone with access | Stored as-is. |
  | `externalId` | privileged only | Stripped for others. Empty string or whitespace is treated as absent. Must be unique, else 409 `PROJECT_EXTERNAL_ID_ALREADY_EXISTS` (CE). |
  | `executionDataRetentionDays` | privileged only | Stripped for others (test: a member sending 7 gets 200 and the value stays `null`). Must lie in `[AP_PAUSED_FLOW_TIMEOUT_DAYS, AP_EXECUTION_DATA_RETENTION_DAYS]`, else 409 `VALIDATION` (CE; tests: 7 and 90 → 409). `null` clears the override (test). |
  | `maxConcurrentJobs` | privileged only (A9) | `N` → concurrency-pools "set per-project limit". `null` → clear. Absent → no change. |
  | `workerGroupId` | privileged only | Must match `^[a-z0-9_-]+$` (or be `null`), else 409 `VALIDATION`. Applied only when `platform.plan.workerGroupsEnabled`; otherwise ignored. Community has it off. CE `projectService.update` invalidates the worker-group cache. |
  | `plan.activeFlowsLimit` | privileged only (A10) | Positive int or `null` (clears). Write it to `project_plan.activeFlowsLimit`. If the new cap is below the project's current count of ENABLED flows, fail with 409 `VALIDATION` and a message stating the current active-flow count (ee-projects.md). Existing flows are never disabled. Tests: set 5 → `plan.activeFlowsLimit === 5`; set `null` → `null`. |
  | `plan.pieces`, `plan.piecesFilterType` | privileged only (A10) | Stored on `project_plan` only. They are not enforced anywhere (superseded by piece sets; pieces.md sec. 6 item 12). |
  | `globalConnectionExternalIds` | privileged only (A9) | Global-connections assignment in update mode: membership matches the list exactly, `[]` removes all, absent changes nothing (global-connections.md 4.3). |

  - An empty `plan: {}` is accepted and changes nothing (tests).
  - Per ee-projects.md, the `plan` changes "ride the `teamProjectsLimit` gate": ignore `plan.*` when `teamProjectsLimit = NONE` (A10).
- Response: 200 `ProjectWithLimits` (re-read after update).

#### 4.1.5 `DELETE /v1/projects/:id`: mark for deletion
- Security: `platformAdminOnly([USER, SERVICE])`. A MEMBER gets 403 `AUTHORIZATION` (test).
- The project must exist, be non-deleted, and belong to `principal.platform.id`. Otherwise 404 `ENTITY_NOT_FOUND` with no side effects.
  This also applies to SERVICE principals, which bypass the admin check (tests: a cross-platform admin and a cross-platform API key both get 404, and the victim project and flow stay intact).
- Do not block on enabled flows. The test "Succeeds if project has enabled flows" expects 204, although the web still maps a VALIDATION message `PROJECT_HAS_ENABLED_FLOWS`.
- PERSONAL projects: reject with 409 `VALIDATION` (A11).
- Behaviour: `platformProjectService.markForDeletion({ id, platformId })` (4.7). Response 204, empty body.

#### 4.1.6 `GET /v1/projects/worker-groups` (ee-projects.md)
- Security: `platformAdminOnly([USER])`, plus a plan gate on `workerGroupsEnabled` (402 `FEATURE_DISABLED` when off).
- Response: shared `WorkerPoolCapacity` (`{ groups: [{ label, slots }], sharedSlots }`) from CE `machineService.listProjectWorkerGroups()`.
- Community's plan has `workerGroupsEnabled: false`, so it always returns 402 there. Register the route before `/:id`.

### 4.2 `GET /v1/platforms`: identity-wide platform switcher
- Security: USER only. An API key gets 401/403 (test). Unscoped by platform: it spans every platform of the caller's identity.
- Response: 200 `ProjectWithLimitsWithPlatform[]` (`[{ platformName, projects: ProjectWithLimits[] }]`).
  - Build one entry per platform from CE `platformService.listPlatformsForIdentityWithAtleastProject({ identityId })` (active users only, at least one accessible project).
  - Each entry's `projects` are the projects the identity's user on that platform can see, using the 4.1.1 USER visibility rules.
  - Test: an identity that is ADMIN on two platforms sees its personal project on both.
- `GET /v1/projects/platforms` must not exist (404, test). Must not collide with CE `GET /v1/platforms/:id`.

### 4.3 User routes served by the licensed `userModule` (prefix `/v1/users`)
CE `platformUserModule` already serves `GET /v1/users`, `POST /v1/users/:id` and `DELETE /v1/users/:id`. Those stay CE and are not re-implemented here.
This feature adds:
- `GET /v1/users/:id`: get a user.
  - Security: `publicPlatform([USER, SERVICE])`. Params `id: ApId`.
  - Response 200 `UserWithMetaInformation` (CE `userService.getOneByIdAndPlatformIdOrThrow({ id, platformId: principal.platform.id })`).
  - Unknown id, or a user on another platform → 404 (tests, for USER and SERVICE alike).
  - The web's `useCurrentUser` depends on this route in every edition, so Community breaks without it.
  - OpenAPI: tag `users`, description "Get a user by id", `SERVICE_KEY_SECURITY_OPENAPI` (docs/openapi.json lists it).
- `POST /v1/users/me`: update own profile.
  - Security: `publicPlatform([USER])`. Multipart body `UpdateMeRequestBody { profilePicture?: file }` (use CE `attachMultipartFieldsToBody`, as in platform.controller).
  - With a file: `fileService.uploadPublicAsset({ file, type: FileType.USER_PROFILE_PICTURE, platformId, allowedMimeTypes: PROFILE_PICTURE_ALLOWED_TYPES, maxFileSizeInBytes: AP_MAXIMUM_PROFILE_PICTURE_SIZE })`.
    A bad type or size gives 409 `VALIDATION` (CE behaviour). Store the returned URL in the caller's `user_identity.imageUrl`.
  - Without a file: no change.
  - Response 200 `UpdateMeResponse { email, firstName, lastName, trackEvents, newsLetter, imageUrl }` (CE `userIdentityService.getBasicInformation`).
- `DELETE /v1/users/me/profile-picture`
  - Security: `publicPlatform([USER])`. Sets the caller's identity `imageUrl = null`.
  - Response 200 `{ success: true }` (test), even when no picture was set. Whether to delete the old file is open (A12).
- Route order: `/me` routes must not be captured by `/:id`. `ApId` validation rejects `me` anyway.

### 4.4 `project_plan` table (entity schema name `project_plan`, licensed list in FEATURES.md)
Shared type `ProjectPlan`. Columns, derived from the CE postgres migrations in sec. 2:

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | varchar(21) | no | PK |
| created, updated | timestamptz | no | default now() |
| projectId | varchar(21) | no | unique (`REL_4f52e89612966d95843e4158bb` and `idx_plan_project_id`). FK `fk_project_plan_project_id` → `project.id` ON DELETE CASCADE (1677286751592-billing) |
| name | varchar | no | 1712279318440 rename |
| pieces | varchar[] | no | 1712279318440, Unify (Community) |
| piecesFilterType | varchar | no | `PiecesFilterType` NONE/ALLOWED |
| locked | boolean | no | default false (1751878623268) |
| activeFlowsLimit | integer | yes | 1814000000000 |

The table exists in Community (UnifyCommunityWithEnterprise alters it there). Verify the shape by introspection (README) before
writing the entity; the history includes renames and drops (`aiTokens` → `aiCredits` → dropped). No migrations are added.
Default row (A13): `{ name: 'default', pieces: [], piecesFilterType: NONE, locked: false, activeFlowsLimit: null }`.

### 4.5 Project post-create hook (`projectHooks.set(...)` in Community)
- CE contract: `ProjectHooks.postCreate(project: Project, context?: { alertReceiverEmail?: string | null })`. It is called by
  `projectService.create` for every project created with hooks on: sign-up personal projects (`userService.getOrCreateWithProject`),
  platform creation, the create route above, SCIM, and managed authn.
- Behaviour, in order:
  1. Get-or-create the project's `project_plan` row (4.4).
  2. If `platform.plan.managePiecesEnabled`, assign the platform's Default piece set via the pieces feature's operation (pieces.md 4.6). Test (ee/piece-sets): `project.pieceSetId === default.id`. With the flag off, `pieceSetId` stays null.
  3. Alerts (alerts.md 4.5):
     - PERSONAL project (or null type): subscribe the owner's identity email. Skip when the identity has no email.
     - TEAM project with `context.alertReceiverEmail`: subscribe it, stored lowercased. Swallow `EXISTING_ALERT_CHANNEL`.
     - TEAM project without it: subscribe nobody (tests; breaking-changes note).
- Errors from steps 1-3 propagate, except the swallowed duplicate in step 3.
- Community today sets no hook. Setting it adds a `project_plan` row, a piece-set assignment and an owner alert to each new
  personal project. This is intended parity with EE.

### 4.6 System job `HARD_DELETE_PROJECT` (`'hard-delete-project'`)
- Register `systemJobHandlers.registerJobHandler(SystemJobName.HARD_DELETE_PROJECT, handler)` in Community.
- Job data (CE `common.ts`): `{ projectId, platformId, preDeletedFlowIds: FlowId[] }`.
- Handler (A14 for exact steps; it must be idempotent because jobs retry):
  1. If no project row exists, including soft-deleted rows (`withDeleted`), log and return.
  2. For each flow of the project not yet in `preDeletedFlowIds`, run CE `flowSideEffects(log).preDelete({ flowToDelete })` to disable
     triggers and webhooks and remove sample data. Persist progress into `preDeletedFlowIds` via `job.updateData`, as CE `deleteFlowHandler`
     does with `preDeleteDone`, so retries skip finished flows.
  3. For each flow, call CE `batchDeleteByFlowId(flowId)` (batched deletes of waitpoints, runs and versions), then delete the flow and
     invalidate `flowExecutionCache`.
  4. Delete PROJECT-scope connections (CE `appConnectionService.deleteAllProjectConnections(projectId)`) and `alert` rows by `projectId` (alerts.md sec. 6; no FK).
     Do not prune the id from PLATFORM connections' `projectIds` (global-connections.md A13).
  5. Hard-delete the `project` row with `withDeleted`. Remaining dependants cascade through `ON DELETE CASCADE` FKs (flow, flow_run, waitpoint,
     folder, event_destination, knowledge_base_file, project_member, project_plan, …).
- Throw on failure so the job retries. CE `hardDeletePlatformHandler` retries until no project rows remain for the platform.

### 4.7 `platformProjectService`: behaviour CE expects (interface the implementer must provide)
- `markForDeletion({ id, platformId })`
  - Callers: Cloud `DELETE /v1/platforms/:id` and SCIM.
  - Soft-delete the project (`deleted = now`), then schedule a one-time system job: `name: HARD_DELETE_PROJECT`, `jobId: hard-delete-project-<projectId>`,
    data `{ projectId, platformId, preDeletedFlowIds: [] }`, `schedule: { type: 'one-time', date: now }`, retries as A15.
  - The project must belong to `platformId`, else `ENTITY_NOT_FOUND`.
- `deletePersonalProjectForUser({ userId, platformId })`
  - Callers: CE `userService.delete` and `removeFromPlatform`.
  - Find the user's non-deleted PERSONAL project on that platform; if none, no-op.
  - In one transaction: set its `ownerId` to the platform owner (`platform.ownerId`) and soft-delete it. Then schedule the hard-delete job as above.
  - Reason: `fk_project_owner_id` is RESTRICT, so the user row could not otherwise be deleted.
  - Test "Removes a user who owns a personal project on the first attempt" → 204.
- Read helpers needed by 4.1/4.2 (list for user or service, enrich with plan and analytics). These are internal; this spec does not prescribe a shape.

### 4.8 CE call sites importing licensed symbols (owned here) and their Community behaviour
| CE file | Symbol | Community behaviour expected |
| --- | --- | --- |
| `user/user-service.ts` | `platformProjectService.deletePersonalProjectForUser` | 4.7 |
| `platform/platform.controller.ts` | `platformProjectService.markForDeletion` | 4.7. Only on the Cloud-only DELETE route, so it is never reached in Community. |
| `platform/platform.controller.ts` | `platformPlanService.isCloudNonEnterprisePlan`, `getOrCreateForPlatform`, `stripeHelper.deleteCustomer` | Cloud-only route, billing, out of scope. Keep the licensed import for CLOUD. Nothing to implement for Community. |
| `flows/flow/flow.controller.ts` | `platformPlanService.checkActiveFlowsExceededLimit(platformId, ACTIVE_FLOWS)` | Only on a real enable/publish transition (already guarded in CE). If `platform.plan.activeFlowsLimit` is non-null and the platform's ENABLED flow count is at or above it, fail with 402 `QUOTA_EXCEEDED { metric: 'active-flows' }`. Community's plan is `null`, so it is a no-op. |
| `flows/flow/flow.controller.ts` | `projectLimitsService.checkActiveFlowsExceededLimit({ projectId })` | If `project_plan.activeFlowsLimit` is non-null and the project's ENABLED flow count is at or above it, fail with 402 `QUOTA_EXCEEDED { metric: 'active-flows' }`. A16: enforce in Community too. |
| `flows/flow-run/ai-usage-tracker.ts` | `platformPlanService.getOrCreateForPlatform(platformId).licenseKey` | Community: the plan has `licenseKey: null`, so tracking returns early. Resolve the plan via CE `platformService` / `ossEePlanService`; no `platform_plan` row is read. |
| `ai/ai-provider-service.ts` | `platformPlanService.getOrCreateForPlatform`, `.update({ lastFreeAiCreditsRenewalDate })`, `openRouterApi.createKey` | Managed AI credits (ACTIVEPIECES provider) are billing, out of scope. Reachable only when `OPENROUTER_PROVISION_KEY` is set. In Community, throw 402 `FEATURE_DISABLED` from the key-provisioning path (A17). Plan reads use the fixed plan; `update` is a no-op. |
| `analytics/platform-analytics.module.ts` | `platformMustHaveFeatureEnabled` | Repoint to `ossEeAuthorization.platformMustHaveFeatureEnabled((p) => p.plan.analyticsEnabled)`. It is on in Community. The analytics module is otherwise CE. |

Owned elsewhere (reference only):
- `core/websockets.service.ts` (`projectMemberService.getRole`) → project-members.
- `core/canary/canary-routing.middleware.ts` (`workerGroupService.isCanaryPlatform`) → concurrency-pools.
- `flags/flag.service.ts` (`federatedAuthnService` → sso; `smtpEmailSender` → foundation).
- `tables/table/table.controller.ts`, `table.service.ts` and `flow.controller.ts` (`gitRepoService`, `projectStateService`) → project-releases.
- `flow.controller.ts` (`assertUserHasPermissionToFlow`) → project-roles-rbac.
- `platform.controller.ts` (`chatVisibilityHelper` → chat; `platformToEditMustBeOwnedByCurrentUser` → foundation).
- `platform.service.ts` (`platformPlanService.getUsage`, non-Community only; `invalidateSamlClientCache` → sso).
- `user/user-service.ts` (`projectMemberRepo`) → project-members.

### 4.9 Plan-flag gating summary
- `teamProjectsLimit` / `projectsLimit`: create (4.1.2) and the `plan.*` update gate (4.1.4).
- `workerGroupsEnabled`: `workerGroupId` and the worker-groups route.
- `managePiecesEnabled`: hook step 2. `analyticsEnabled`: analytics module. `globalConnectionsEnabled`: delegated to global-connections.
- Community's plan is fixed, with all of these on or unlimited except `workerGroupsEnabled`. 402 paths exist but are not reachable in Community.

### 4.10 Side effects, caching, external services
- No emails and no audit events. Shared `ApplicationEventName` has no project or user create/delete events.
- No websockets.
- Jobs: 4.6. Cache: the project worker-group cache is invalidated by CE `projectService.update`.
- No external services. Billing, Stripe and OpenRouter are out of scope.

### 4.11 Web UI gating (no web change required)
- The Projects nav (`sidebar/platform/index.tsx`) and `/platform/projects` (`LockedFeatureGuard`) are locked when `teamProjectsLimit === NONE`.
- The new-project button shows only for `platformRole === ADMIN` and `teamProjectsLimit !== NONE`. It is disabled when the limit is `ONE` and a TEAM project already exists.
- The Users page is never locked. Listing users needs `WRITE_INVITATION` on some project (CE `nonEmbedUsersOnly`).
- Projects table columns: External ID shows only with `embeddingEnabled`; Global Connections only with `globalConnectionsEnabled`. Personal and current projects cannot be selected for delete.
- Community's fixed plan unlocks all of the above.

## 5. Tests used as spec
Integration tests are binding. They must pass under CE (`AP_EDITION=ce`) once import paths are repointed; tests under `cloud/` and `ee/`
also define behaviour the Community implementation must match, where the Community plan allows it.
- `test/integration/cloud/project/project.test.ts`: covers 4.1 and 4.2.
  - Create by user/API key (owner, metadata) and the `alertReceiverEmail` cases (these need the alerts routes).
  - List by API key/admin/operator/member.
  - The `externalUserId` matrix (SERVICE only, empty page for unknown ids, platform isolation, `displayName` combined, USER → 403).
  - Update: plan ignored/accepted, `activeFlowsLimit` set/clear, retention set/clear/400/409, non-admin retention stripped, member 403, deleted 404 with params, metadata.
  - Delete: 204 soft delete, 204 with enabled flows, member 403, cross-platform admin/API key 404 with data intact.
  - Operator cannot update the platform (CE).
  - `GET /v1/platforms` grouping, API key rejected, old URL 404.
- `test/integration/cloud/project/platform-project-global-connections.test.ts`: project create/update with `globalConnectionExternalIds` (with global-connections).
  In Community, "ignores … when feature is disabled" passes only because unknown ids are ignored.
- `test/integration/ce/project/project.test.ts`: Community create. The working-tree version expects 201 for a second team project, because Community has no limit.
- `test/integration/ce/user/platform-user-community.test.ts`, `cloud/user/platform-user.test.ts`: the CE user routes. "Removes a user who owns a personal project on the first attempt" depends on 4.7 `deletePersonalProjectForUser`.
- `test/integration/ee/users/user-profile.test.ts`: `GET /v1/users/:id` (200, 404 unknown, 404 other platform, SERVICE 200/404) and `DELETE /v1/users/me/profile-picture` → `{ success: true }`.
- `test/integration/ee/piece-sets/piece-sets.test.ts` ("Project Post-Create Hook"): hook step 2 (with pieces).
- No test covers the hard-delete handler, `POST /v1/users/me`, `GET /v1/projects/:id` or worker-groups. Unit tests: none relevant (the `test/unit/app/ee/projects/project-release/**` tests belong to project-releases).

## 6. Open questions and assumptions
- **A1 Licensed `userModule` scope:** MIT sources show only `GET /v1/users/:id`, `POST /v1/users/me` and `DELETE /v1/users/me/profile-picture`. Assumption: that is the whole module.
- **A2 `platformProjectModule` scope:** Assumption: it serves only `/v1/projects` (list, create, get, update, delete, worker-groups) and `GET /v1/platforms`.
  `/v1/projects/:projectId/replace` belongs to project-replace (project-releases).
- **A3 `analytics` semantics:** Not defined in MIT sources. Assumption: `totalUsers` = platform admins + project members (CE `listProjectUsers`); `activeUsers` = those with `status = ACTIVE`;
  `totalFlows` = all flows; `activeFlows` = ENABLED flows. An alternative for `activeUsers` is a recent `lastActiveDate`; unverified.
- **A4 Default list `limit`:** unspecified. Assumption: 10, like CE `GET /v1/users`. No maximum, because the web sends 30000.
- **A5 OPERATOR visibility:** ee-projects.md and the shared `PlatformRole` comment say "all except others' personal". CE `applyProjectsAccessFilters` treats OPERATOR as privileged (sees all) for sign-in and the switcher.
  Assumption: the list route excludes other users' PERSONAL projects for OPERATOR. The switcher (4.2) uses the same rule.
- **A6 Who may create projects:** Assumption: platform ADMIN or SERVICE only (`platformAdminOnly`). A MEMBER or OPERATOR gets 403.
- **A7 `projectsLimit`:** Assumption: count all non-deleted projects (PERSONAL included) and fail with `QUOTA_EXCEEDED`. The error code is unverified; `FEATURE_DISABLED` is the alternative.
- **A8 `GET /v1/projects/:id`:** Included because the CLI calls it. Permission `READ_PROJECT` is an assumption.
- **A9 Admin-only update fields:** `maxConcurrentJobs` and `globalConnectionExternalIds` are treated as privileged-only, following the web, which shows them only to ADMIN. Not test-verified.
- **A10 `plan.*` on update:** Applied only for privileged callers and when `teamProjectsLimit !== NONE`, otherwise silently ignored. The test title "ignore plan as project owner" is ambiguous.
- **A11 Deleting a PERSONAL project via the route:** The web forbids it, the server behaviour is unknown. Assumption: 409 `VALIDATION`. The web's `ACTIVE_PROJECT` message is not reproduced; the client already blocks deleting the current project.
- **A12 Profile picture delete:** Null `imageUrl` only; keep the file row. No evidence either way.
- **A13 Default `project_plan.name`:** unknown. Assumption: `'default'`. The web never shows it.
- **A14 Hard-delete ordering:** Derived from CE helpers that have no other caller (`batchDeleteByFlowId`, `deleteAllProjectConnections`) and from the `preDeletedFlowIds` field. Exact licensed ordering unknown.
- **A15 Job retry config:** Not visible for projects. Assumption: reuse the hard-delete-platform config (`attempts: 25`, `backoff: fixed 60000ms`). The jobId format `hard-delete-project-<projectId>` follows the platform and flow job naming.
- **A16 Per-project active-flow cap in Community:** ee-projects.md says the licensed check returns immediately in CE. The clean-room update route accepts and stores the cap, so the self-hosting rule (nothing that looks enabled but is silently broken) favours enforcing it.
  Recommendation: enforce it in Community. The alternative is to ignore it and reject `plan.activeFlowsLimit` writes in Community.
- **A17 Managed AI credits in Community:** out of scope. If an operator sets `OPENROUTER_PROVISION_KEY` in Community, the ACTIVEPIECES provider is listed but key provisioning returns 402. A cleaner alternative is for Community `aiCreditsEnabled()` to return false, which is a CE `flag.service.ts` change; coordinate with foundation.
- **Ownership coordination:** This feature owns `projectHooks.set` and the `project_plan` entity. Pieces, alerts, global-connections and concurrency-pools must each expose one callable operation (named in 4.1 and 4.5).
  If an operation is not ready, call the licensed behaviour through the legacy path, or skip that step behind a TODO noted in section 7.

## 7. Implementation notes

**Implementer sources:** this spec; specs/_orchestrator-decisions.md; oss-ee/README.md, FEATURES.md, oss-ee-legacy.ts, oss-ee.module.ts, oss-ee-entities.ts; oss-ee/platform/platform-plan.service.ts, oss-ee/authorization, oss-ee/helper/email, oss-ee/alerts, oss-ee/pieces/piece-set.service.ts, oss-ee/concurrency-pools/concurrency-pools.service.ts, oss-ee/global-connections/global-connections.service.ts, oss-ee/project-members (patterns); src/app/ee-loader.ts (import lines and registrations, not under ee/); CE code: project/*, user/*, platform/*, flows/flow/*, ai/ai-provider-service.ts, flows/flow-run/ai-usage-tracker.ts, analytics, user-invitations, helper/pagination, helper/hooks-factory, core/security/authorization, file.service, user-identity-service, machine-service, system-jobs, database-common; packages/core/shared types; test files under test/integration/{ce,cloud,ee} and test/helpers; packages/server/engine engine-constants.ts (the `/v1/worker/project` call). No file under ee/ was opened.

**Files created or changed:** oss-ee/platform-projects-users/* (entities, project-plan.service, service, limits, jobs, module, feature); new CE hook files project/platform-project-hooks.ts, platform/platform-plan-hooks.ts, flows/flow/active-flows-limit-hooks.ts, ai/ai-credits-hooks.ts; repointed user-service, platform.service/controller, flow.controller, ai-usage-tracker, ai-provider-service, flag.service, analytics module, user-invitation.service; ee-loader.ts (registerLicensedHooks for CLOUD/ENTERPRISE); oss-ee-legacy.ts (userModule, platformProjectModule, platformProjectBackgroundJobs now false for Community); tests under test/integration/ce/oss-ee/platform-projects-users/ and fixes in ce/oss-ee/project-members/{project,user-invitations}.test.ts.

**Decisions / divergences:**
- The licensed module also served `GET /v1/worker/project` (engine principal, returns the Project; used by the engine). Not in the spec (A2 wrong); implemented.
- `GET /v1/projects/:id` param is a plain string so `/v1/projects/platforms` yields 404 (binding test), not 400.
- `projectsLimit` exceeded returns 402 FEATURE_DISABLED (QUOTA_EXCEEDED metric type only allows ai-credits/active-flows).
- Hooks pattern: CE hook with no-op default; Community impl set in the feature, licensed impl set in ee-loader. `platformPlanHooks` covers plan get/update/usage and the Cloud-only delete-platform billing steps.
- Invitation emails: templates `invitation-email` (projectName = project or platform name, setupLink) and `project-member-added` (projectName, role, loginLink = /sign-in).
- Managed AI credits: `aiCreditsHooks.provisionActivepiecesKey` throws 402 FEATURE_DISABLED in Community.
- ai-usage-tracker reads the licenseKey from `platformService.getOneWithPlanOrThrow` (works in every edition).
- Hard delete removes alert rows; audit events (nullable projectId, no FK) are kept on purpose.
- Active-flow limits enforced in Community from the platform plan row and project_plan (A16).
- Introspection of project_plan could not run (native sqlite binding missing in the worktree); entity built from the spec table.

**Tests:** test/integration/ce (all) under AP_EDITION=ce: 1056 passed; failures not related to this feature: job-broker-invalid-schema (1), piece-options-e2e and execute-flow-e2e suites (need engine build), flow-run resume/bulk-retry timeouts under full-suite load (pass alone). Feature suites (project-members/project.test.ts 42, platform-projects-users 3 files, pieces, project-members, user): 154 passed. Includes `subscribes alertReceiverEmail` (un-skipped), piece-set default assignment, global-connections assignment, user-profile, new hard-delete handler test.

**Clean-room disclosures:** none.
