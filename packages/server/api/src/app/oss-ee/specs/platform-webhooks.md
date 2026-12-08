# Spec: platform-webhooks

## 1. Header
- Feature: platform-webhooks (Event Streaming / event destinations: platform webhooks that receive `ApplicationEvent`s)
- Author: spec agent: platform-webhooks
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`)

## 2. Sources consulted
All files are MIT and were read in the working tree of branch `feat/oss-ee-clean-room`, which sits on the base commit. None of these files are changed on the branch unless noted.

| Path | Contribution |
| --- | --- |
| tmp/spec-agent-common.md | Spec-author rules and output format |
| packages/server/api/src/app/oss-ee/specs/foundation.md | Community plan (all non-billing flags on), authorization helpers, how features plug in |
| packages/server/api/src/app/oss-ee/platform-webhooks/platform-webhooks.feature.ts, platform-webhooks.entities.ts | Empty feature slot the implementer fills (untracked, branch scaffolding) |
| packages/server/api/src/app/oss-ee/oss-ee-feature.ts, oss-ee.module.ts, oss-ee-legacy.ts, oss-ee-entities.ts | `OssEeFeature.register({ app })` contract; no legacy switch exists for this feature |
| packages/server/api/src/app/oss-ee/authorization/oss-ee-authorization.ts (first 40 lines) | Clean-room `platformMustHaveFeatureEnabled` (throws `FEATURE_DISABLED`, HTTP 402) |
| packages/server/api/src/app/ee-loader.ts (import lines and the CLOUD/ENTERPRISE registration block) | `platformWebhooksModule` is registered for CLOUD and ENTERPRISE only, never for COMMUNITY |
| packages/server/api/src/app/app.ts (diff against main, and `git show main:` grep) | Edition switch; where the module was registered before the loader split |
| packages/core/shared/src/lib/ee/event-destinations/dto.ts, index.ts | `EventDestination`, `EventDestinationScope`, request body schemas |
| packages/core/shared/src/lib/ee/audit-events/index.ts (enum and base props) | `ApplicationEventName` (28 values), event envelope fields |
| packages/core/shared/src/lib/ee/audit-events/mock-event-builder.ts (signature and envelope) | `buildMockEvent({ event, platformId, projectId? })` used by the test endpoint |
| packages/core/shared/src/lib/ee/billing/index.ts, management/platform/platform.model.ts (grep) | `eventStreamingEnabled` and `auditLogEnabled` plan flags |
| packages/core/shared/src/index.ts (grep) | Barrel exports `lib/ee/event-destinations` |
| packages/core/execution/src/lib/workers/job-data.ts, workers/index.ts (grep) | `EventDestinationJobData` schema, `EVENT_DESTINATION_TIMEOUT_SECONDS` worker setting |
| packages/server/api/src/app/event-destinations/event-destinations.entity.ts | CE (MIT) TypeORM entity `event_destination` |
| packages/server/api/src/app/event-destinations/event-destinations.service.ts | CE (MIT) service: create/update/delete/list/trigger/test/setup, delivery logic, cycle guard |
| packages/server/api/src/app/database/migration/postgres/1769084311004-AddEventStreaming.ts | Table DDL, indexes, FKs, `platform_plan.eventStreamingEnabled` |
| packages/server/api/src/app/database/database-connection.ts | `EventDestinationEntity` already in the base (CE) entity list |
| packages/server/api/src/app/database/postgres-connection.ts (grep) | The migration is a CE migration already registered |
| packages/server/api/src/app/helper/application-events.ts | Event bus: `registerListeners`, `sendUserEvent`, `sendWorkerEvent`, envelope enrichment |
| packages/server/api/src/app/helper/audit-events.ts | Unrelated evlog audit helper (ruled out) |
| packages/server/api/src/app/workers/job-queue/job-queue.ts (ONE_TIME branch and queue defaults) | Job options for `EVENT_DESTINATION` jobs (`removeOnFail: true`) |
| packages/server/api/src/app/workers/machine/machine-service.ts, helper/system/system-props.ts, system.ts, helper/system-validator.ts (grep) | `EVENT_DESTINATION_TIMEOUT_SECONDS` prop, default `10` |
| packages/server/worker/src/lib/execute/jobs/event-destination.ts, job-registry.ts | Worker delivery: `safeHttp` POST, timeout, logging, no retries |
| packages/server/api/src/app/core/security/authorization/fastify-security.ts (first 80 lines) | `securityAccess.platformAdminOnly([...])` |
| packages/server/api/src/app/analytics/platform-analytics.module.ts (first 30 lines) | Pattern for a module-level `platformMustHaveFeatureEnabled` preHandler hook |
| packages/server/api/src/app/authentication/authentication.controller.ts (lines 20-70), flows/flow/flow.controller.ts (lines 100-130) | CE emitters of user events |
| grep of `sendUserEvent`/`sendWorkerEvent` across packages/server/api/src (excluding src/app/ee) | Full list of CE emitters |
| packages/server/api/test/integration/cloud/event-destinations/event-destination.test.ts | Binding HTTP contract |
| packages/server/api/test/integration/cloud/event-destinations/event-destination-trigger.test.ts | Binding delivery/trigger contract, including the "listeners are set up" regression test |
| packages/server/api/test/helpers/mocks/index.ts (createMockEventDestination, createMockPlatformPlan, mockAndSaveBasicSetup), test-context.ts | Test fixtures; plan flags used by the tests |
| packages/server/api/package.json (scripts), vitest.config.ts | How CE/EE/cloud integration suites are run (`AP_EDITION` per folder) |
| packages/server/worker/test/lib/worker.test.ts (grep) | Only sets `EVENT_DESTINATION_TIMEOUT_SECONDS`; no behaviour |
| packages/web/src/app/routes/platform/infra/event-destinations/index.tsx | Page gating (`eventStreamingEnabled`), list consumption |
| packages/web/src/app/routes/platform/infra/event-destinations/lib/event-destinations-collection.ts | HTTP client: exact paths, methods (update is PATCH), bodies |
| packages/web/src/app/routes/platform/infra/event-destinations/components/event-destination-dialog.tsx | Form validation, test-webhook call, handler-flow URL `${WEBHOOK_URL_PREFIX}/${flowId}` |
| packages/web/src/app/routes/platform/infra/event-destinations/components/event-destination-actions.tsx | Edit/delete actions |
| packages/web/src/app/routes/platform/infra/event-destinations/lib/parse-flow-id-from-url.ts | How the UI recognises internal handler-flow URLs |
| packages/web/src/app/components/sidebar/platform/index.tsx, routes/platform-routes.tsx, components/request-trial.tsx, components/global-search/static-pages.ts (grep) | Sidebar lock, route, trial key, admin-only search entry |
| .agents/features/event-destinations.md | Endpoints, gating, delivery description |
| .agents/features/webhooks.md (first 80 lines) | Webhook route suffix semantics (`/sync`, `/draft`, `/test`) |
| .agents/features/audit-logs.md (grep) | Audit logs register their own, separate listeners |
| docs/admin-guide/guides/event-streaming.mdx | User-facing behaviour, payload shape, requirements |
| docs/install/architecture/network-security.mdx, docs/install/reference/breaking-changes.mdx (grep) | SSRF filtering of event-destination webhooks, `AP_SSRF_ALLOW_LIST` |
| docs/openapi.json (event-destinations paths) | Only `GET /v1/event-destinations` is in the public OpenAPI (cursor, limit query) |
| `git log --name-status` on packages/server/api/src/app/event-destinations (MIT path) | History only; no controller ever lived in CE |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, content-searched or viewed through git history. All greps were run with `src/app/ee/` filtered out of the output.

EE symbols seen only in import lines of MIT files:
- `platformWebhooksModule` from `./ee/platform-webhooks/platform-webhooks.module` (in `ee-loader.ts` and `main:app.ts`).
- `auditEventModule` from `./ee/audit-logs/audit-event-module` (registered next to it; belongs to the audit-logs feature).
- `platformMustHaveFeatureEnabled` from `../ee/authentication/ee-authorization` (in `platform-analytics.module.ts`; the clean-room equivalent is in `oss-ee/authorization/oss-ee-authorization.ts`).

## 4. Behavioural spec

### 4.1 What already exists in CE (do not re-implement)
Most of this feature is already MIT code. The only licensed part is the HTTP module (`platformWebhooksModule`), which also wires the event listeners at startup. These already exist in CE:
- Entity `EventDestinationEntity` (`event_destination`), already in the base entity list in `database-connection.ts`. `platformWebhooksEntities` must stay empty.
- Migration `AddEventStreaming1769084311004`, already registered.
- `eventDestinationService(log)` in `src/app/event-destinations/event-destinations.service.ts`, with `setup()`, `create(request, platformId)`, `update({ id, platformId, request })`, `delete({ id, platformId })`, `list({ platformId, cursorRequest, limit })`, `trigger({ projectId?, event })` and `test({ platformId, projectId?, url, event? })`.
- Worker job handler for `WorkerJobType.EVENT_DESTINATION`.
- The web page and client.

The clean-room module must expose these over HTTP and call `setup()` once at boot. Section 4.6 describes the service behaviour so the implementer can check the wiring against the tests.

### 4.2 Registration (CE call site)
- In ENTERPRISE/CLOUD, `ee-loader.ts` registers `platformWebhooksModule` with `app.register(...)`. COMMUNITY registers nothing today, so the `/v1/event-destinations` routes return 404 and no listeners are attached.
- The clean-room `platformWebhooksFeature.register({ app })` must:
  1. call `eventDestinationService(app.log).setup()` exactly once per process. Each call pushes another listener pair onto the in-memory bus, so calling it twice delivers every event twice.
  2. register the controller with prefix `/v1/event-destinations`.
- There is no `ossEeLegacy` switch for this feature, and none is needed.
- `setup()` must run during app boot, before the app is ready. The integration test "regression: ensure that we have setup the event streaming listeners" calls `applicationEvents.sendWorkerEvent` and `sendUserEvent` right after `setupTestEnvironment()` and expects two queued jobs.

### 4.3 Plan-flag gating
- Apply a module-level preHandler, `platformMustHaveFeatureEnabled(...)` from `oss-ee/authorization/oss-ee-authorization.ts`, to all routes. When the flag is off it throws `ErrorCode.FEATURE_DISABLED`, which maps to HTTP 402.
- Which flag:
  - `.agents/features/event-destinations.md` says the backend gate is `platform.plan.auditLogEnabled` ("event streaming shares the audit log gating").
  - The test fixture `mockAndSaveBasicSetup` sets `auditLogEnabled: true` and leaves `eventStreamingEnabled` at `false`, yet the cloud tests expect 200. That agrees with `auditLogEnabled`.
  - The web UI gates on `eventStreamingEnabled`.
  - Under the Community plan both flags are on, so the choice has no effect in CE. **Recommendation: gate on `auditLogEnabled`** to match the tests and the feature doc. See open question Q1.
- The event listeners (`trigger`) do not check any plan flag (MIT service behaviour).

### 4.4 HTTP endpoints
Base prefix: `/v1/event-destinations`, served under `/api` when called externally as in the tests (`/api/v1/event-destinations`).
- Security on every route: `securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE])`.
  - A USER that is a platform `MEMBER` gets **403** (test "should return 403 for non-admin user").
  - SERVICE (API key) is allowed. This is an assumption based on the convention for platform-admin routes; no test covers it (Q3).
- Platform scope is always `request.principal.platform.id`. No route takes a platformId from the client.

| # | Method & path | Request | Response | Notes |
|---|---|---|---|---|
| 1 | `POST /v1/event-destinations` | body `CreatePlatformEventDestinationRequestBody` `{ events: ApplicationEventName[], url: string (URL) }` | **200**, `EventDestination` (PLATFORM scope: `id, created, updated, platformId, events, url, scope: 'PLATFORM'`) | Calls `eventDestinationService.create(body, platformId)`. Always creates PLATFORM scope. Must return 200, not 201 (test). |
| 2 | `GET /v1/event-destinations` | querystring `ListPlatformEventDestinationsRequestBody` `{ cursor?: string, limit?: number (coerced) }` | **200**, `SeekPage<EventDestination>` `{ data, next, previous }` | Calls `list({ platformId, cursorRequest: cursor ?? null, limit: limit ?? <default> })`. Only that platform's rows (isolation test). This is the only route in the public `docs/openapi.json`, with tag `event-destinations` and description "List event destinations". |
| 3 | `PATCH /v1/event-destinations/:id` | params `{ id: string }`; body `UpdatePlatformEventDestinationRequestBody` (same shape as create) | **200**, updated `EventDestination` | Calls `update({ id, platformId, request: body })`. The web client and the test both use **PATCH** (Q2). A non-existent id (or another platform's id) currently returns **500**, because `findOneByOrFail` throws, and the test asserts 500 (Q4). |
| 4 | `DELETE /v1/event-destinations/:id` | params `{ id: string }` | **200**, empty body | Calls `delete({ id, platformId })`. Idempotent: an unknown id still returns 200 (test). Rows of other platforms are not touched, because the delete filters by platformId. |
| 5 | `POST /v1/event-destinations/test` | body `TestPlatformEventDestinationRequestBody` `{ url: string (URL), event?: ApplicationEventName }` | **200**, empty body | Calls `test({ platformId, projectId: undefined, url, event })`. `event` defaults to `flow.created`. See 4.6 for dispatch. Register it as a static route so it does not clash with `/:id`. `POST /test` and `PATCH/DELETE /:id` already differ in method. |

- Validation errors (bad URL, unknown event name) are rejected by the zod type provider with the standard 400 `VALIDATION` response.
- There is no "get one" endpoint. The web client does not use one.
- The schemas use `z.nativeEnum`, which is deprecated. They live in shared and must be used as-is. Do not change shared for this feature.

### 4.5 DB table `event_destination`
Source: CE migration `1769084311004-AddEventStreaming.ts` and CE entity `event-destinations.entity.ts`. It already exists, so this feature adds **no new migrations**.

| Column | Type | Null | Notes |
|---|---|---|---|
| id | varchar(21) | NOT NULL | PK `PK_e0fe710f7b5b768b59270f7ac05` |
| created | timestamptz | NOT NULL | default now() |
| updated | timestamptz | NOT NULL | default now() |
| platformId | varchar(21) | NOT NULL | FK `fk_event_destination_platform_id` → platform.id ON DELETE CASCADE |
| projectId | varchar(21) | NULL | FK `fk_event_destination_project_id` → project.id ON DELETE CASCADE; null for PLATFORM scope |
| scope | varchar | NOT NULL | `PLATFORM` or `PROJECT` (`EventDestinationScope`) |
| events | varchar[] | NOT NULL | `ApplicationEventName` values |
| url | varchar | NOT NULL | |

Indexes:
- `idx_event_destination_platform_scope` on (platformId) WHERE scope = 'PLATFORM'
- `idx_event_destination_project_scope` on (projectId) WHERE scope = 'PROJECT'

The same migration adds `platform_plan.eventStreamingEnabled boolean NOT NULL`. That column is not used by CE, because the Community plan is derived.

### 4.6 Delivery behaviour
This is already implemented by the MIT service and worker. It is stated here because the module must not change it, and the trigger tests check it.

**Listeners.** `setup()` registers a `userEvent` listener and a `workerEvent` listener on `applicationEvents`. Both call `trigger({ projectId, event })`:
- for user events, `projectId` is `event.projectId`;
- for worker events, `projectId` is the emitting project.

**Matching.**
- PLATFORM-scope rows of `event.platformId` whose `events` contains `event.action`.
- Additionally, PROJECT-scope rows with the same platformId and projectId, but only when `projectId` is set and the action is `flow.run.finished`.
- No API creates PROJECT rows. They exist only via DB or seed (Q5).

**Enrichment.** For flow-run events (`flow.run.started`, `flow.run.finished`, `flow.run.resumed` and `flow.run.retried`), the service:
- sets `data.flowRun.flowDisplayName` from the flow version;
- adds `data.project.displayName`.

**Internal vs external destinations.**
- A destination is *internal* when its URL origin equals the origin of `domainHelper.getPublicApiUrl({ path: 'v1/webhooks' })` and its path starts with `<prefix path>/`. The flow id is the first path segment after the prefix.
- Internal destinations are dispatched in-process through `webhookService.handleWebhook`, with no outbound HTTP:
  - `async: true` and `failParentOnFailure: false`.
  - Route suffix `''` or `/sync`: `LOCKED_FALL_BACK_TO_LATEST`, `execute: true`, and `saveSampleData` only when the flow's trigger source exists in simulate mode.
  - Route suffix `/draft*`: `LATEST`, `saveSampleData: true`, `execute: true`.
  - Route suffix `/test`: `LATEST`, `saveSampleData: true`, `execute: false`.
- The synthesized payload is `EventPayload` `{ method: 'POST', headers: { 'content-type': 'application/json' }, body: event, queryParams: <destination URL query params> }`.
- Errors, and responses with status ≥400, are logged and not thrown.
- `.agents/features/event-destinations.md` says `/draft` and `/test` are not rewritten. That is stale: the code and the trigger tests dispatch them internally.

**Cycle guard.** Only for flow-run events: if any internal destination targets the event's `flowRun.flowId`, all internal destinations are dropped for that event. External destinations still fire.

**External destinations.**
- Each one is queued as a BullMQ `JobType.ONE_TIME` job with data `EventDestinationJobData` `{ schemaVersion: LATEST_JOB_DATA_SCHEMA_VERSION, platformId, projectId?, webhookId: destination.id, webhookUrl, payload: event, jobType: EVENT_DESTINATION }`.
- Job options: `removeOnFail: true`.
- The worker POSTs `payload` as JSON (`Content-Type: application/json`) via `safeHttp.axios`, which applies the SSRF filter (private, loopback, link-local and metadata IPs are blocked unless listed in `AP_SSRF_ALLOW_LIST`).
- Timeout: `EVENT_DESTINATION_TIMEOUT_SECONDS`, default 10.
- Transport errors and HTTP ≥400 responses are logged at error level.
- The job always completes with `OK`, so there are **no retries** in practice.
- There is **no payload signing** and no custom auth header.

**Payload.**
- The full `ApplicationEvent`: `id, created, updated, action, platformId, projectId?, projectDisplayName?, userId?, userEmail?, ip?, data`.
- For user events, `data` also carries `project` and `user` objects (added by `applicationEvents` enrichment).

**Test endpoint.** Builds `buildMockEvent({ event ?? 'flow.created', platformId, projectId })` and dispatches it the same way:
- an internal URL is dispatched in-process;
- otherwise a ONE_TIME job is queued with a fresh `apId()` as `webhookId`.

It returns as soon as dispatch or queueing is done, without waiting for delivery. That is why the test endpoint returns 200 for `https://example.com/webhook`.

### 4.7 Events emitted by CE
Emitted today in CE (outside `src/app/ee`):
- `flow.created`, `flow.updated`, `flow.deleted`, plus lifecycle `flow.published`, `flow.activated` and `flow.deactivated` via `pickLifecycleActions`, from `flows/flow/flow.controller.ts`
- `flow.run.started`, `flow.run.finished`, `flow.run.resumed` and `flow.run.retried` (worker events, from `flows/flow-run/flow-run-side-effects.ts`)
- `folder.created`, `folder.updated` and `folder.deleted`
- `connection.upserted` and `connection.deleted`
- `variable.upserted`, `variable.deleted` and `variable.value.revealed`
- `user.signed.up` and `user.signed.in` (from `authentication.controller.ts`)

Not emitted by CE: `user.password.reset`, `user.email.verified`, `signing.key.created`, `project.role.*`, `project.release.created` and `project.replaced`. These come from other licensed modules, which their own clean-room features are responsible for. This feature does not need to emit anything. Destinations can still subscribe to those names.

### 4.8 Side effects and external services
- No emails, no websockets and no audit-log rows are written by this feature.
- No system jobs are added.
- The only external call is the worker's outbound POST (SSRF-filtered).
- No new env vars. `EVENT_DESTINATION_TIMEOUT_SECONDS` already exists with default 10, so the feature needs no setup for self-hosters.

### 4.9 Web UI gating
- Route `/platform/infrastructure/event-destinations`, under the sidebar group "Observability", label "Event Streaming". The sidebar entry is `locked: !platform.plan.eventStreamingEnabled`.
- The page wraps itself in `LockedFeatureGuard featureKey="EVENT_DESTINATIONS" locked={!platform.plan.eventStreamingEnabled}` and does not run the list query unless the flag is on.
- The global search entry is `requiresPlatformAdmin: true`.
- There is no `ApEdition.COMMUNITY` check. With the Community plan's `eventStreamingEnabled: true` (foundation), the page is unlocked in CE.
- The client uses `GET` (list), `POST` (create), `PATCH /:id` (update), `DELETE /:id` and `POST /test`. Response fields it reads: `id`, `url` and `events`.
- The "Generate handler flow" button sets the URL to `${WEBHOOK_URL_PREFIX flag}/${flowId}`. That URL must be classified as internal by the service, and it is, as long as the prefix flag matches `domainHelper.getPublicApiUrl({ path: 'v1/webhooks' })`.

## 5. Tests used as spec
Both integration suites are binding. They live in `test/integration/cloud/event-destinations/`, and they must also pass under CE (`AP_EDITION=ce`, e.g. copied or moved to `test/integration/ce/event-destinations/`). Their imports already point at MIT paths (`src/app/event-destinations/...`, `src/app/helper/...`, `src/app/webhooks/...`, `src/app/workers/...`), so no repointing is needed.

**`event-destination.test.ts`**
- create returns 200 with url, events, platformId and id
- list returns ≥1 item
- list for a new platform returns an empty `data` array
- PATCH update returns 200 with the new url and events
- PATCH on an unknown id returns 500
- DELETE returns 200
- DELETE on an unknown id returns 200
- `POST /test` with an event returns 200; without an event it also returns 200
- a platform MEMBER gets 403 on create
- list is isolated across platforms

**`event-destination-trigger.test.ts`**
- PLATFORM-scope matching, non-matching action, cross-platform isolation, multiple matching destinations, multi-event arrays
- recursion and cycle guards (self-targeting, A↔B with and without external destinations)
- PROJECT scope: `flow.run.finished` only, projectId must match
- the full event is shipped as the payload
- **listener setup regression**: requires `setup()` at boot
- internal same-origin dispatch: `/sync`, `/draft` and `/test` semantics, query-param forwarding, different-origin and outside-prefix URLs go outbound, an internal rejection is logged and not thrown
- `test()` dispatches internally for an internal URL and queues for an external one

Under CE, only the listener regression test depends on this feature. Every other test calls the MIT service directly.

Unit tests: none found for this feature.

## 6. Open questions and assumptions
- **Q1 (gating flag).** Backend gate: `auditLogEnabled` (feature doc and test fixture) versus `eventStreamingEnabled` (UI and DB column). *Assumption:* gate on `auditLogEnabled`. It makes no difference under the Community plan.
- **Q2 (PATCH vs POST for update).**
  - The repo rule says "POST for updates, never PATCH", and `.agents/features/event-destinations.md` lists `POST /v1/event-destinations/:id`.
  - The web client and the binding test both use `PATCH`.
  - *Assumption:* register `PATCH /:id` (binding). Optionally also register `POST /:id` with the same handler to match the doc. Recommendation: PATCH only, unless the orchestrator wants the doc's POST as well.
- **Q3 (principals).** *Assumption:* USER and SERVICE (API key) platform admins. ENGINE is not allowed.
- **Q4 (500 on unknown id in update).** The test pins 500 and labels it a server bug. *Assumption:* keep the 500, since the test is binding. A 404 (`ENTITY_NOT_FOUND`) would be correct but would break the test.
- **Q5 (PROJECT scope).** There is no API or UI to create PROJECT-scope destinations, though the service supports delivering to them. *Assumption:* none is added (YAGNI).
- **Q6 (HTTPS).** The docs say "webhook URLs must use HTTPS", but no MIT schema or UI enforces it, and internal handler-flow URLs on self-hosted instances are often `http://`. *Assumption:* do not enforce HTTPS.
- **Q7 (list default limit).** Unspecified. *Assumption:* default 10, matching the common `SeekPage` convention. The web client sends no limit and reads only the first page, so a larger default (e.g. 100) may be friendlier. Recommendation: 100. Flag this to the orchestrator.
- **Q8 (test endpoint projectId).** Unspecified. *Assumption:* pass `undefined`. The mock event then has no `projectId`.
- **Q9 (signing, retries).** Nothing in the MIT sources signs payloads or retries failed deliveries. *Assumption:* none is added, to preserve the current behaviour.

## 7. Implementation notes
- **Implementer sources:** `/Users/mikechoi/Projects/activepieces/tmp/impl-agent-common.md`; `oss-ee/README.md`, `FEATURES.md`, `specs/platform-webhooks.md`, `specs/_orchestrator-decisions.md`; `oss-ee/oss-ee.module.ts`, `oss-ee-feature.ts`, `oss-ee-legacy.ts`, `authorization/oss-ee-authorization.ts`, the platform-webhooks stubs; `packages/core/shared/src/lib/ee/event-destinations/dto.ts`; `src/app/event-destinations/event-destinations.service.ts`; `src/app/ee-loader.ts` (grep of registration lines only); `src/app/app.ts` (grep); `src/app/analytics/platform-analytics.module.ts`; `src/app/core/security/authorization/fastify-security.ts` (grep); `test/integration/cloud/event-destinations/*.test.ts`.
- **Files created or changed:** `oss-ee/platform-webhooks/platform-webhooks.{controller,module,feature}.ts`; `test/integration/ce/oss-ee/platform-webhooks/{event-destination,event-destination-trigger}.test.ts` (copies; only relative import depth changed).
- **Divergences and decisions:** PATCH used for update (binding test and web client win over the repo POST rule; no POST alias). Gate is `plan.auditLogEnabled` (Q1). Principals USER and SERVICE (Q3). List default limit 100 (Q7). Unknown-id update still returns 500 (Q4). No `ossEeLegacy` switch exists for this feature and none was flipped. `setup()` is called once in `register`, which only runs in COMMUNITY; ENTERPRISE/CLOUD still get it from the licensed module. No CE importers to replace. No web changes.
- **Tests:** `test/integration/ce/oss-ee/platform-webhooks` under `AP_EDITION=ce`: 2 files, 36 tests passed, 0 failed. `tsc -p tsconfig.app.json --noEmit` clean. The sqlite3 native binding had to be built by hand because install ran with `--ignore-scripts`.
- **Clean-room disclosures:** none.
