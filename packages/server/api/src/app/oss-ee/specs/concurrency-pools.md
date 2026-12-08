# Spec: concurrency-pools

## 1. Feature
- Feature: concurrency pools (the `concurrency_pool` entity, assigning projects to a pool, the per-pool limit on concurrent
  flow runs, and the service the job-queue rate limiter interceptor reads). Also covers the Community contract of the
  licensed `workerGroupService` that the same worker/job-queue files import (section 4.8).
- Author: spec agent: concurrency-pools
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`)

## 2. Sources consulted

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| tmp/spec-agent-common.md | working tree | Spec-author rules and output format |
| packages/server/api/src/app/oss-ee/README.md, SPEC_TEMPLATE.md, specs/foundation.md, oss-ee-feature.ts, oss-ee-legacy.ts | working tree | oss-ee layout, `OssEeFeature` shape, legacy switches, Community plan decisions (`workerGroupsEnabled` stays off) |
| packages/server/api/src/app/oss-ee/concurrency-pools/concurrency-pools.entities.ts, concurrency-pools.feature.ts | working tree | Empty stubs this feature fills |
| packages/server/api/src/app/oss-ee/oss-ee-entities.ts, oss-ee.module.ts (grep lines only) | working tree | Stubs are already registered |
| packages/server/api/src/app/ee-loader.ts (grep lines only) | working tree | Licensed `ConcurrencyPoolEntity` is registered through the loader |
| packages/core/shared/src/lib/management/platform/concurrency-pool.ts, index.ts | d8eb1d31ad | `ConcurrencyPool` zod schema (fields, `maxConcurrentJobs` positive int) |
| packages/core/shared/src/lib/management/project/project.ts | d8eb1d31ad | `Project.poolId` (nullable ApId), `Project.maxConcurrentJobs` (nullable number), `workerGroupId` |
| packages/core/shared/src/lib/management/project/project-requests.ts | d8eb1d31ad | `UpdateProjectPlatformRequest.maxConcurrentJobs` (optional, nullable, positive int), `CreatePlatformProjectRequest.maxConcurrentJobs` |
| packages/core/shared/src/lib/management/platform/platform.model.ts | d8eb1d31ad | `PlatformPlan.workerGroupsEnabled`, `workerGroupId`, deprecated `canary` / `dedicatedWorkers` |
| packages/core/shared/src/lib/ee/billing/index.ts | d8eb1d31ad | No pool-specific plan flag; `OPEN_SOURCE_PLAN.workerGroupsEnabled = false`, `canary = false` |
| packages/core/shared/src/lib/core/health/index.ts | d8eb1d31ad | `DeploymentConfig.projectRateLimiterEnabled`, `defaultConcurrentJobsLimit` |
| packages/core/shared/src/lib/core/flag/flag.ts (grep lines) | d8eb1d31ad | `ApFlagId.PROJECT_RATE_LIMITER_ENABLED`, `DEFAULT_CONCURRENT_JOBS_LIMIT` |
| packages/server/api/src/app/database/migration/postgres/1775800000000-AddConcurrencyPoolTable.ts | d8eb1d31ad | Table, columns, unique index, `project.poolId` FK + index |
| packages/server/api/src/app/database/migration/postgres/1761245180906-AddMaximumConcurrentJobsPerProject.ts (grep lines) | d8eb1d31ad | `project.maxConcurrentJobs` integer nullable column |
| packages/server/api/src/app/database/migration/postgres/1775656136000-MergeCanaryAndDedicatedWorkersIntoWorkerGroupId.ts, 1798000000000-AddWorkerGroupIdToProject.ts (grep lines) | d8eb1d31ad | `platform_plan.workerGroupId`, `project.workerGroupId` (worker-group context) |
| packages/server/api/src/app/database/postgres-connection.ts (grep lines) | d8eb1d31ad | Migration is already registered in CE |
| packages/server/api/src/app/database/redis/keys.ts | d8eb1d31ad | Redis key builders for project→pool, pool limit, pool active set, plan name |
| packages/server/api/src/app/database/redis-connections.ts, database/redis/distributed-store-factory.ts (signatures) | d8eb1d31ad | `distributedStore.put/get/delete`, JSON-serialised values, optional TTL |
| packages/server/api/src/app/project/project-entity.ts | d8eb1d31ad | `poolId` column, `pool` many-to-one relation to schema name `concurrency_pool`, `idx_project_pool_id` |
| packages/server/api/src/app/project/project-service.ts | d8eb1d31ad | `update()` accepts `poolId` / `maxConcurrentJobs` / `workerGroupId`; no pool cache invalidation in CE |
| packages/server/api/src/app/project/project-worker-group.service.ts | d8eb1d31ad | Reference caching pattern (sentinel + TTL + invalidate) for a per-project Redis lookup |
| packages/server/api/src/app/workers/job-queue/interceptors/rate-limiter-interceptor.ts | d8eb1d31ad | Primary call site of `concurrencyPoolService`; limit resolution order; slot acquisition/release |
| packages/server/api/src/app/workers/job-queue/job-queue.ts (lines 180-240) | d8eb1d31ad | `workerGroupService.isWorkerGroupsEnabled` / `getWorkerGroupId` call sites (queue routing) |
| packages/server/api/src/app/workers/machine/machine-service.ts (lines 85-125) | d8eb1d31ad | `workerGroupService.getWorkerGroupId` call site (worker listing) |
| packages/server/api/src/app/workers/machine/worker-capacity.ts (lines 1-60) | d8eb1d31ad | Live slot capacity per project group / shared pool, consumed by the rate limiter |
| packages/server/api/src/app/workers/rpc/worker-rpc-service.ts (grep lines) | d8eb1d31ad | Only licensed import is `chatRpcHandlers` (chat feature, not this one) |
| packages/server/api/src/app/flows/pre-warm-workers.ts (lines 80-110) | d8eb1d31ad | `workerGroupService.getWorkerGroupPlatformId` call site (Cloud only) |
| packages/server/api/src/app/core/canary/canary-routing.middleware.ts | d8eb1d31ad | `workerGroupService.isCanaryPlatform` call site |
| packages/server/api/src/app/flags/flag.service.ts, health/health.service.ts, helper/system/system.ts, system-props.ts, system-validator.ts (grep lines) | d8eb1d31ad | `AP_PROJECT_RATE_LIMITER_ENABLED` default `false`, `AP_DEFAULT_CONCURRENT_JOBS_LIMIT` default `5`, exposed as flags |
| packages/server/api/test/integration/ee/platform-plan/concurrency-pool.service.test.ts | d8eb1d31ad | Binding spec for `upsertPool`, `getProjectPoolId`, `getPoolLimit` |
| packages/server/api/test/integration/cloud/managed-authn/external-token.test.ts (setup + "Concurrency pool" block) | d8eb1d31ad | Binding spec for pool creation/assignment through JWT claims, incl. Redis cache write |
| packages/server/api/test/helpers/auth.ts (lines 80-110), test/helpers/mocks/index.ts (grep line) | d8eb1d31ad | JWT claims `concurrencyPoolKey` / `concurrencyPoolLimit`; mock project `poolId` default null |
| packages/server/api/test/unit/app/workers/job-queue/interceptors/rate-limiter-interceptor.test.ts | d8eb1d31ad | Hint: pool id and pool limit are read from Redis first; pool-shared slot accounting |
| packages/server/api/test/integration/ee/piece-sets/piece-sets.test.ts (grep lines) | d8eb1d31ad | `POST /v1/projects` with `maxConcurrentJobs: null` is accepted |
| packages/web/src/app/components/project-settings/general/index.tsx, project-settings/index.tsx | d8eb1d31ad | "Max Concurrent Jobs" field, visibility and disabled rules |
| packages/web/src/features/projects/stores/project-collection.ts | d8eb1d31ad | `POST /v1/projects/:id` with `UpdateProjectPlatformRequest.maxConcurrentJobs` |
| packages/web/src/app/routes/platform/infra/workers/by-project-view.tsx, index.tsx, worker-assignments-tab.tsx (grep lines) | d8eb1d31ad | Per-project concurrency table, only shown when `workerGroupsEnabled` |
| packages/web/src/features/platform-admin/api/workers-api.ts (grep lines) | d8eb1d31ad | `/v1/worker-machines`, `/v1/projects/worker-groups` (worker-group context) |
| docs/admin-guide/guides/manage-concurrency.mdx | d8eb1d31ad | Product behaviour: per-project limit, empty = default, queued not dropped, backoff, shared pools via JWT |
| docs/embedding/provision-users.mdx (concurrency rows) | d8eb1d31ad | JWT claims, "must be used together" |
| docs/about/changelog.mdx (April 2026 entry) | d8eb1d31ad | Feature summary: per-project limit, shared pools, embedding |
| .agents/features/projects.md, managed-auth.md, workers.md, ee-platform.md (grep lines + managed-auth lines 20-80) | d8eb1d31ad | `poolId` semantics, token-exchange step "upsert pool and assign", worker-group gating |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, content-searched or viewed through
git history. All repo-wide greps piped out paths under `src/app/ee/` before printing, so no licensed content was shown.

EE symbols / modules seen only in import lines of MIT files:
- `concurrencyPoolService` from `ee/platform/concurrency-pool/concurrency-pool.service` (rate-limiter-interceptor.ts, concurrency-pool.service.test.ts)
- `ConcurrencyPoolEntity` from `ee/platform/concurrency-pool/concurrency-pool.entity` (ee-loader.ts)
- `workerGroupService` from `ee/platform/platform-plan/worker-group.service` (rate-limiter-interceptor.ts, job-queue.ts, machine-service.ts, pre-warm-workers.ts, canary-routing.middleware.ts)
- `chatRpcHandlers` from `ee/chat/chat-rpc-handlers` (worker-rpc-service.ts; belongs to the chat feature)

## 4. Behavioural spec

### 4.1 Concepts
- A **concurrency pool** is a platform-scoped, named cap on how many production flow runs may execute at the same time.
  It is identified by `(platformId, key)`; `key` is a free string chosen by the caller (embedding JWT claim, or derived
  per project, see 4.6).
- A project has at most one pool (`project.poolId`). Several projects may share one pool; their runs count against one
  shared limit. A project without a pool is limited on its own (the "effective pool" is the project id itself, see 4.5).
- There is no user-facing CRUD API for pools. Pools are created/updated by server-side callers only (managed-authn
  token exchange and the platform project create/update endpoints).

### 4.2 HTTP endpoints
None owned by this feature. MIT sources show no `/v1/concurrency-pools`-style route; the web never calls one.
Related endpoints owned by other features, which must call into this feature (see 4.6):
- `POST /v1/projects` (body `CreatePlatformProjectRequest`, has `maxConcurrentJobs: number | null`) and
  `POST /v1/projects/:id` (body `UpdateProjectPlatformRequest`, `maxConcurrentJobs?: positive int | null`).
  Owner: platform-projects-users. Used by Project Settings > General and by the workers "By project" table.
- `POST /v1/managed-authn/external-token` (public). Owner: embedding/managed-authn. JWT claims
  `concurrencyPoolKey?: string`, `concurrencyPoolLimit?: number`.

### 4.3 Plan-flag gating
- No `platform.plan.*` flag gates pools; no 402 path exists for this feature.
- Runtime enforcement is gated by the env var `AP_PROJECT_RATE_LIMITER_ENABLED` (system prop
  `PROJECT_RATE_LIMITER_ENABLED`, default `'false'`). When off, the interceptor never consults pools (CE code).
- The default per-project limit is `AP_DEFAULT_CONCURRENT_JOBS_LIMIT` (default `'5'`). Both are served to the web as
  flags `PROJECT_RATE_LIMITER_ENABLED` and `DEFAULT_CONCURRENT_JOBS_LIMIT` (CE flag.service.ts, unchanged).
- Zero-setup: with defaults, the feature is inert and the UI says so (field disabled with an explanatory message).

### 4.4 Database
Schema facts come from CE migration `1775800000000-AddConcurrencyPoolTable.ts` (already in `getMigrations()`); no new
migration is needed.

Table `concurrency_pool`:
| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | character varying(21) | NOT NULL | PK, constraint `pk_concurrency_pool`; an `apId()` |
| created | timestamp with time zone | NOT NULL | default `now()` |
| updated | timestamp with time zone | NOT NULL | default `now()` |
| platformId | character varying(21) | NOT NULL | no FK declared in the migration |
| key | character varying | NOT NULL | |
| maxConcurrentJobs | integer | NOT NULL | shared schema: positive int |

Indexes: `idx_concurrency_pool_platform_key` UNIQUE on (`platformId`, `key`).

Table `project` (existing, columns relevant here):
- `poolId` character varying(21) NULL, FK `fk_project_pool_id` → `concurrency_pool(id)` ON DELETE SET NULL, index
  `idx_project_pool_id` (migration + CE `project-entity.ts`).
- `maxConcurrentJobs` integer NULL (migration 1761245180906 + `project-entity.ts`). Not read by the rate limiter.

Entity registration: the clean-room entity schema MUST be named `concurrency_pool` (CE `ProjectEntity.relations.pool`
targets that schema name, and `repoFactory` / test helpers resolve repositories by it: tests call
`databaseConnection().getRepository('concurrency_pool')`). Column set must equal the table above, using the CE
`BaseColumnSchemaPart` / `ApIdSchema` helpers. Unique index name as above. Export it from
`concurrency-pools.entities.ts` (already registered in `oss-ee-entities.ts`). With `ossEeLegacy.entities = true` the
clean-room schema wins by name over the licensed `ConcurrencyPoolEntity`.

Data isolation: pools are platform-scoped. Every lookup by key MUST filter by `platformId`. Lookups by pool id or by
project id are allowed (globally unique ids), but any assignment MUST check that the pool's `platformId` equals the
project's `platformId`.

### 4.5 How the rate limiter uses pools (CE behaviour that must keep working)
From CE `rate-limiter-interceptor.ts` (unchanged by this feature):
1. Only `WorkerJobType.EXECUTE_FLOW` jobs with `environment !== TESTING`, and only when
   `PROJECT_RATE_LIMITER_ENABLED` is true.
2. `poolId = concurrencyPoolService(log).getProjectPoolId(projectId)` (errors swallowed → treated as `null`).
   Effective pool id = `poolId ?? projectId`.
3. Limit resolution:
   a. if `poolId` non-null: `getPoolLimit(poolId)`; if it resolves to a non-null number, use it (overrides all else;
      errors swallowed);
   b. else plan limit: non-Cloud → `AP_DEFAULT_CONCURRENT_JOBS_LIMIT`; Cloud → by plan name from Redis
      `platform_plan:plan:<platformId>` (STANDARD 5, APPSUMO tiers 5/5/10/15/20/25, ENTERPRISE 30) else default;
   c. if `workerGroupService.isWorkerGroupsEnabled({ platformId })` is true, cap (b) by the live slots of the queue the
      project routes to (project group if it has online workers, else shared).
4. Slot accounting: Redis sorted set `active_jobs_set:pool:<effectivePoolId>`, member `<projectId>:<jobId>`, score =
   dispatch time; entries older than flow timeout + 1 minute are evicted; same member is idempotent; reject when the
   set size ≥ limit with delay `min(600000, 20000 * 2^attemptsMade)` ms and `JOB_PRIORITY[RATE_LIMIT_PRIORITY]`.
   `onJobFinished` removes the member from the set of the (re-resolved) effective pool.

Consequence the implementer must respect: `getProjectPoolId` is called twice per run (acquire and release) on the job
dispatch hot path, so it must be cache-first and cheap, and it must return the same answer at release as at acquire
in steady state (otherwise the slot leaks until the timeout eviction).

### 4.6 Service contract (the interface CE and other features call)
Export `concurrencyPoolService(log: FastifyBaseLogger)` returning an object with at least the following. Names and
signatures marked **binding** are fixed by tests (integration tests will be repointed to the clean-room path).

**`upsertPool({ platformId, key, maxConcurrentJobs? }): Promise<{ poolId: string }>`** (binding)
- Finds the pool by (`platformId`, `key`). If absent, creates it with a new `apId()` and the given
  `maxConcurrentJobs`. If present, keeps its `id`; when `maxConcurrentJobs` is provided, updates it (and `updated`);
  when omitted, leaves the stored limit unchanged.
- Must be race-safe under concurrent calls with the same (`platformId`, `key`): rely on the unique index (insert with
  conflict handling on (`platformId`, `key`)) so exactly one row exists and all callers get the same id.
- After success, writes Redis `concurrency-pool:limit:<poolId>` (`getConcurrencyPoolLimitKey`) = the pool's current
  `maxConcurrentJobs` as a JSON number via `distributedStore.put`, no TTL.
- Validation: when provided, `maxConcurrentJobs` must be a positive integer (shared `ConcurrencyPool` schema).
- Tests: create writes row + Redis limit (10); same key returns same id and updates DB + Redis to 20; omitted limit
  keeps 15; different keys give different ids.

**`getProjectPoolId(projectId): Promise<string | null>`** (binding)
- Reads Redis `project:concurrency-pool:<projectId>` (`getProjectConcurrencyPoolKey`) first; a hit returns that pool
  id without touching the DB (the unit test seeds only Redis and expects it to be honoured).
- On a miss, reads `project.poolId` from the DB and returns it (`null` when the project has none or does not exist).
  Repopulate the cache on a DB hit with a non-null value.
- Must never return a cache sentinel string to the caller.

**`getPoolLimit(poolId): Promise<number | null>`** (binding)
- Reads Redis `concurrency-pool:limit:<poolId>` first; on a miss, reads `concurrency_pool.maxConcurrentJobs` by id and
  repopulates the cache. Returns `null` (does not throw) when no pool row exists.

**Assigning a project to a pool** (required by external-token test; exact method name not fixed by tests)
- Sets `project.poolId = poolId` in the DB and writes Redis `project:concurrency-pool:<projectId>` = `poolId`
  (the external-token test asserts the cached value equals the pool id right after the token exchange).
- Must verify the pool and project belong to the same platform.
- Unassigning (`poolId = null`) clears the DB column and the Redis key (or overwrites any sentinel), so the rate
  limiter falls back to the per-project default on the next dispatch.

**Per-project limit (`maxConcurrentJobs` on project create/update)** — needed so the Project Settings field and the
"By project" table actually limit runs (the interceptor reads only pools; its comment says the explicit per-project
limit "set via the By-project table / concurrency pool overrides everything"). Behaviour required of the caller
(platform-projects-users) using this service:
- `maxConcurrentJobs = N` (positive int): persist `project.maxConcurrentJobs = N`, upsert a pool dedicated to that
  project with limit N, and assign the project to it. See assumption A3 for the key.
- `maxConcurrentJobs = null`: persist `project.maxConcurrentJobs = null` and unassign the project's pool.
- `maxConcurrentJobs` absent (undefined): no change.
This feature should expose one operation that does all three steps so the project endpoints only make one call.

**Managed-authn token exchange** (caller: embedding feature; behaviour fixed by external-token.test.ts)
- Only when both `concurrencyPoolKey` and `concurrencyPoolLimit` claims are present:
  `upsertPool({ platformId, key: concurrencyPoolKey, maxConcurrentJobs: concurrencyPoolLimit })`, then assign the
  token's project to the returned pool (DB + Redis).
- Key without limit: no pool row is created and `project.poolId` stays `null`.
- No key: nothing happens; `project.poolId` stays `null`.
- Two tokens with the same key on the same platform (different external projects) → one pool row, both projects
  share its id.
- Happens on every token exchange, so a changed limit claim updates the pool limit at the next sign-in.

### 4.7 Side effects, jobs, caching, external services
- No emails, audit events, websockets, background jobs or external services.
- Redis keys (all via `distributedStore`, JSON values, no TTL unless noted):
  - `project:concurrency-pool:<projectId>` → pool id (string).
  - `concurrency-pool:limit:<poolId>` → limit (number).
  - `active_jobs_set:pool:<poolId or projectId>` → owned by the CE interceptor; this feature never writes it.
- Every DB write that changes a pool limit or a project's pool must update the matching Redis key in the same call;
  there is no other invalidation path. CE `projectService.update({ poolId })` does NOT touch Redis, so callers must go
  through this feature's assign operation rather than writing `poolId` directly.
- Deleting a project: FK sets nothing on the pool; the project's Redis key may be deleted (optional, harmless if left).
- Pools are never deleted by any MIT-visible flow.

### 4.8 CE call sites that import licensed code (interface to provide)
| CE file | Licensed symbol | Behaviour CE expects |
| --- | --- | --- |
| workers/job-queue/interceptors/rate-limiter-interceptor.ts | `concurrencyPoolService(log).getProjectPoolId(projectId)` | 4.6; `string \| null`; may throw (wrapped in `tryCatch`) |
| same | `concurrencyPoolService(log).getPoolLimit(poolId)` | 4.6; `number \| null`; may throw (wrapped) |
| same | `workerGroupService(log).isWorkerGroupsEnabled({ platformId })` | `Promise<boolean>`; wrapped in `tryCatch`, only `true` enables capping |
| workers/job-queue/job-queue.ts | `workerGroupService(log).isWorkerGroupsEnabled({ platformId })` | `Promise<boolean>`; NOT wrapped, must not throw for a valid platform |
| workers/job-queue/job-queue.ts | `workerGroupService(log).getWorkerGroupId({ platformId })` | `Promise<string \| null>`; non-null routes all jobs of the platform to `platform-<id>-jobs` |
| workers/machine/machine-service.ts | `workerGroupService(log).getWorkerGroupId({ platformId })` | same; controls which online workers are listed for the platform |
| flows/pre-warm-workers.ts | `workerGroupService(log).getWorkerGroupPlatformId({ workerGroupId })` | `Promise<string \| null>`; only called on Cloud |
| core/canary/canary-routing.middleware.ts | `workerGroupService(log).isCanaryPlatform({ platformId })` | `Promise<boolean>`; only called when `AP_CANARY_APP_URL` is set; errors swallowed |
| workers/rpc/worker-rpc-service.ts | `chatRpcHandlers` | Out of scope (chat feature) |

`workerGroupService` Community contract (minimal, consistent with the foundation spec where Community
`workerGroupsEnabled` is false):
- `isWorkerGroupsEnabled({ platformId })` → the platform's `plan.workerGroupsEnabled` (false in Community).
- `getWorkerGroupId({ platformId })` → the platform plan's `workerGroupId` (null in Community, so all jobs use the
  shared `WORKER_JOBS` queue and machine listing shows shared workers).
- `getWorkerGroupPlatformId({ workerGroupId })` → id of the platform whose plan has that `workerGroupId`, else null.
- `isCanaryPlatform({ platformId })` → `getWorkerGroupId(...) === 'canary'` (CE migration 1775656136000 maps the old
  `canary = true` to `workerGroupId = 'canary'`); false in Community.
- These are on the job-dispatch hot path: read the plan through the platform service (Community plan is static, no DB
  hit), do not add per-call DB queries.
If another feature spec (platform) already owns `workerGroupService`, that spec wins; this section only records what
the worker call sites need.

### 4.9 Web UI gating
- Project Settings > General "Max Concurrent Jobs": shown only when `!platform.plan.workerGroupsEnabled` and the user
  is platform `ADMIN`; the tab itself needs a TEAM project or (`embeddingEnabled` and platform admin). Input is
  disabled when flag `PROJECT_RATE_LIMITER_ENABLED` is false (help text tells the admin to set the env var).
  Placeholder shows `DEFAULT_CONCURRENT_JOBS_LIMIT`. Empty → sends `maxConcurrentJobs: null`. Values `< 1` are not
  allowed (`min=1`). Saves via `POST /v1/projects/:id` and re-reads `project.maxConcurrentJobs`.
- Platform > Infra > Workers "By project" table: only when `platform.plan.workerGroupsEnabled`; edits
  `maxConcurrentJobs` per project with the same endpoint; client caps the value at the routed pool's live slots.
- No UI lists, creates or deletes pools; `poolId` is never displayed.
- In Community (plan `workerGroupsEnabled = false`), the Project Settings field is the only UI path.

## 5. Tests used as spec
Integration (must pass under CE once import paths are repointed from the licensed path to the clean-room service):
- `packages/server/api/test/integration/ee/platform-plan/concurrency-pool.service.test.ts`
  - upsertPool: creates row + Redis limit; same (platform, key) returns same id and updates limit in DB and Redis;
    omitted limit keeps the stored one; different keys → different ids.
  - getProjectPoolId: returns the DB `project.poolId` (Redis cleared before each test); returns null when none.
  - getPoolLimit: returns the stored limit; returns null for an unknown id.
- `packages/server/api/test/integration/cloud/managed-authn/external-token.test.ts`, block "Concurrency pool"
  (Cloud edition, owned by the embedding feature but depends on this one): key+limit creates pool, assigns project,
  caches project→pool in Redis; key without limit creates nothing; same key reused across tokens; no key leaves
  `poolId` null.

Unit (behaviour hints only):
- `packages/server/api/test/unit/app/workers/job-queue/interceptors/rate-limiter-interceptor.test.ts` runs the real
  service with only Redis seeded. Hints: Redis hits for project→pool and pool→limit must short-circuit the DB; a pool
  shared by two projects counts both projects' jobs in one set keyed by pool id; a project with no pool uses its own
  set; releasing frees capacity for other projects in the pool; DB failures in these lookups must surface as thrown
  errors or `null`, which the interceptor then treats as "no pool".

## 6. Open questions and assumptions
- A1 (assumption) Caching of "no pool": MIT sources don't say whether a null result is cached. Recommended: cache a
  sentinel (like `project-worker-group.service.ts`, e.g. `'__none__'`) with a short TTL (5 minutes), translate it to
  `null` on read, and have assign/unassign always overwrite the key. This keeps the dispatch path at zero DB queries.
  Cached pool ids and limits have no TTL (tests seed without one) and are refreshed by every write.
- A2 (assumption) `upsertPool` without `maxConcurrentJobs` when no pool exists: cannot insert (column NOT NULL).
  Recommended: throw `ActivepiecesError` `VALIDATION` and create nothing. Callers (managed-authn) skip the call
  entirely when the limit claim is missing, which is what the external-token test checks.
- A3 (assumption) Key for the per-project pool created from `maxConcurrentJobs`: not visible in MIT sources.
  Recommended: `project:<projectId>`, a namespace JWT keys are unlikely to use. If the project is currently in a shared
  (JWT) pool, setting `maxConcurrentJobs` moves it to its own per-project pool; setting null unassigns it from
  whatever pool it is in. The next token exchange with pool claims re-assigns it to the shared pool.
- A4 (assumption) Backfill: no CE migration copies existing `project.maxConcurrentJobs` values into pools. Recommended:
  none; values take effect the next time they are saved. Flag it in the PR if a backfill is wanted.
- A5 (assumption) Validation of `concurrencyPoolLimit` claim values ≤ 0 or non-integer: unspecified. Recommended:
  ignore the pool claims (no pool assignment) and log a warning rather than failing sign-in.
- A6 (open) Whether `project.maxConcurrentJobs` should reflect a JWT pool's limit: unspecified. Recommended: no; the
  JWT path only writes `poolId`, so the UI shows "Default" for JWT-pooled projects.
- A7 (open) Ownership of `workerGroupService`: the scope given to this spec includes its worker call sites, but the
  foundation spec treats worker groups as out of scope. Section 4.8 gives the minimal Community contract; the
  coordinator should confirm whether a separate spec covers it.
- A8 (assumption) Pool deletion: no MIT flow deletes pools; per-project pools left behind after unassignment are kept.

## 7. Implementation notes
- **Implementer sources:** oss-ee/README.md, FEATURES.md, specs/concurrency-pools.md, specs/_orchestrator-decisions.md; oss-ee stubs and `oss-ee/platform/platform-plan.entity.ts`; `database/database-common`, `database/redis/keys.ts`, `database/redis-connections`, `core/db/repo-factory.ts`, `helper/hooks-factory.ts`, `project/project-repo.ts`, `project/project-service.ts`, `project/project-hooks.ts`, `project/project-worker-group.service.ts`; `workers/job-queue/job-queue.ts`, `workers/job-queue/interceptors/rate-limiter-interceptor.ts`, `workers/machine/machine-service.ts`, `flows/pre-warm-workers.ts`, `core/canary/canary-routing.middleware.ts`; `ee-loader.ts` (import lines and registration blocks only); shared `concurrency-pool.ts`; migration 1775800000000; tests `test/integration/ee/platform-plan/concurrency-pool.service.test.ts`, unit tests for canary, machine and rate limiter.
- **Files created or changed:** created `oss-ee/concurrency-pools/concurrency-pools.service.ts`, `worker-group.service.ts`, `workers/worker-group-hooks.ts`, `test/integration/ce/oss-ee/concurrency-pools/concurrency-pool.service.test.ts`. Changed `concurrency-pools.entities.ts` (entity `concurrency_pool`), rate-limiter-interceptor, job-queue, machine-service, pre-warm-workers, canary-routing middleware (now use the new hook / oss-ee service), `ee-loader.ts` (sets `workerGroupHooks` to the licensed service for CLOUD and ENTERPRISE), three unit tests that mocked the licensed worker-group module (now mock `workers/worker-group-hooks`).
- **Divergences and decisions:** (1) `workerGroupService` is a `hooksFactory` hook whose default is the disabled Community stub (`ossEeWorkerGroupService`), so no feature.ts registration is needed; EE/Cloud set the licensed one in ee-loader. (2) The rate limiter imports the oss-ee `concurrencyPoolService` directly for all editions (equivalent behaviour, same table). (3) Exported `upsertPool`, `getProjectPoolId`, `getPoolLimit`, `assignProject({ projectId, poolId })`, and `setProjectLimit({ projectId, platformId, maxConcurrentJobs })` (one call for the per-project limit, key `project:<id>`, per A3). (4) A1 followed: "no pool" cached as `__none__` for 5 minutes. (5) A2 followed: creating a pool without a limit throws VALIDATION. (6) No legacy switch exists for this feature, so `oss-ee-legacy.ts` is unchanged. (7) Managed-authn pool wiring and project create/update wiring belong to embedding and platform-projects-users (they must call `upsertPool`/`assignProject`/`setProjectLimit`). The Cloud external-token "Concurrency pool" tests were not copied (embedding owns them).
- **Tests:** CE integration `concurrency-pool.service.test.ts` 8/8 pass; unit rate-limiter-interceptor 24/24, canary 14/14, machine-list-filter 7/7, queue tests pass. Known failures not caused by this change: `machine-service.test.ts` (2, `system.getNumber is not a function` via pubsub, unrelated to the worker-group import) and `worker-group.service.test.ts` (tests the licensed module, not touched). Typecheck clean; lint 0 errors. sqlite3 native binding had to be built manually because of `--ignore-scripts`.
- **Clean-room disclosures:** none.
