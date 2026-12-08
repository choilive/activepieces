# Spec: audit-logs

## 1. Header
- Feature: audit-logs (persisting application events to `audit_event`, and the platform-admin list endpoint)
- Author: spec agent: audit-logs
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`)

## 2. Sources consulted
All MIT. Read on branch `feat/oss-ee-clean-room` (working tree equals main for every file below, except the untracked oss-ee and ee-loader files noted).

| Path | Contribution |
| --- | --- |
| `tmp/spec-agent-common.md` | Process rules and output format |
| `packages/server/api/src/app/oss-ee/specs/foundation.md` | Plan service, authorization helpers, entity override by schema name, legacy switches |
| `packages/server/api/src/app/oss-ee/audit-logs/audit-logs.entities.ts`, `audit-logs.feature.ts` | Empty slots the implementer fills |
| `packages/server/api/src/app/oss-ee/oss-ee.module.ts`, `oss-ee-feature.ts`, `oss-ee-legacy.ts`, `oss-ee-entities.ts` | How features register in Community; no legacy switch exists for audit logs |
| `packages/server/api/src/app/oss-ee/platform/platform-plan.service.ts`, `platform-plan.entity.ts` (grep lines only) | Community plan has `auditLogEnabled: true` |
| `packages/server/api/src/app/oss-ee/README.md` (headings only) | Layout conventions |
| `packages/server/api/src/app/ee-loader.ts` (import lines, entity list, `registerEdition` body) | EE/Cloud register `auditEventModule`; licensed `AuditEventEntity` is in the licensed entity list |
| `git show main:packages/server/api/src/app/app.ts` (grep only) | On main, `auditEventModule` was registered only for CLOUD and ENTERPRISE, never COMMUNITY |
| `.agents/features/audit-logs.md` | Feature summary: table, indexes, endpoint, listener model, query params |
| `packages/core/shared/src/lib/ee/audit-events/index.ts` | `ListAuditEventsRequest`, `ApplicationEventName`, every event schema and data payload, `ApplicationEvent` union, `summarizeApplicationEvent` |
| `packages/core/shared/src/lib/ee/audit-events/mock-event-builder.ts` (head) | `buildMockEvent` envelope (used by event destinations, not this feature) |
| `packages/core/utils/src/lib/base-model.ts` | `OptionalArrayFromQuery` semantics (scalar or repeated query param becomes array) |
| `packages/core/utils/src/lib/seek-page.ts` | `SeekPage` shape `{ data, next, previous }` |
| `packages/server/api/src/app/helper/application-events.ts` | The event bus: `registerListeners`, `sendUserEvent` enrichment, `sendWorkerEvent` envelope |
| `packages/server/api/src/app/helper/audit-events.ts`, `packages/server/utils/src/wide-event.ts`, `evlog-setup.ts` (grep) | Separate evlog "audit" log stream; not this feature |
| `packages/server/api/src/app/variable/variable.controller.ts` | VARIABLE_UPSERTED / VARIABLE_VALUE_REVEALED / VARIABLE_DELETED emit sites and payloads |
| `packages/server/api/src/app/app-connection/app-connection.controller.ts` | CONNECTION_UPSERTED / CONNECTION_DELETED emit sites |
| `packages/server/api/src/app/flows/folder/folder.module.ts` | FOLDER_* emit sites |
| `packages/server/api/src/app/flows/flow/flow.controller.ts` | FLOW_CREATED / FLOW_UPDATED / FLOW_PUBLISHED / FLOW_ACTIVATED / FLOW_DEACTIVATED / FLOW_DELETED emit sites and lifecycle rules |
| `packages/server/api/src/app/authentication/authentication.controller.ts` | USER_SIGNED_UP / USER_SIGNED_IN emit sites (meta form, not request form) |
| `packages/server/api/src/app/flows/flow-run/flow-run-side-effects.ts`, `flow-run-service.ts`, `flow-runs-queue.ts`, `waitpoint/resume-service.ts` (call lines) | FLOW_RUN_* worker events and when they fire |
| `packages/server/api/src/app/event-destinations/event-destinations.service.ts` | The other bus listener (event streaming); shows listener registration pattern |
| `packages/server/api/src/app/authentication/authentication-utils.ts` (`extractUserIdFromRequest`) | userId attribution for SERVICE/ENGINE principals |
| `packages/server/api/src/app/helper/network-utils.ts` (`extractClientRealIp`) | ip attribution |
| `packages/server/api/src/app/helper/pagination/paginator.ts`, `build-paginator.ts`, `pagination-utils.ts` | Default pagination key `created`, order DESC, default limit 100 |
| `packages/server/api/src/app/core/security/authorization/fastify-security.ts` | `securityAccess.platformAdminOnly` semantics |
| `packages/server/api/src/app/helper/error-handler.ts` (grep) | FEATURE_DISABLED -> 402, AUTHORIZATION / PERMISSION_DENIED -> 403 |
| `packages/server/api/src/app/helper/system-jobs/common.ts` | No audit retention system job exists |
| `packages/server/api/src/app/database/database-common.ts` | `BaseColumnSchemaPart` column definitions |
| `packages/server/api/src/app/database/migration/postgres/1707614902283-AddAuditEvents.ts` | Original table, FK, `platform.auditLogEnabled` |
| `.../1709669091258-move-generated-by-from-signing-key-to-audit-event-postgres.ts` | Legacy rows with action `CREATED_SIGNING_KEY` and old data shape may exist (EE/Cloud only) |
| `.../1723489038729-MigrateAuditEventSchema.ts` | `userEmail`, `userId` made nullable |
| `.../1731711188507-AddAuditLogIndicies.ts` | Current three indexes |
| `.../1764867709704-UnifyCommunityWithEnterprise.ts` (audit parts) | Community creates `audit_event` with final schema, indexes and FK |
| `.../1730123432651-AddConnectionOwner.ts` (audit part) | Reads `data->'connection'->>'id'` of `connection.upserted` rows; confirms data shape |
| `packages/server/api/src/app/database/postgres-connection.ts` (grep) | Audit migrations are registered |
| `packages/web/src/features/platform-admin/api/audit-events-api.ts` | HTTP contract: `GET /v1/audit-events`, `SeekPage<ApplicationEvent>` |
| `packages/web/src/features/platform-admin/hooks/audit-log-hooks.ts` | Query params sent, `enabled: platform.plan.auditLogEnabled` |
| `packages/web/src/app/routes/platform/security/audit-logs/index.tsx` | Response fields used by UI (`userEmail`, `projectId`, `data.project.displayName`, `projectDisplayName`, `ip`, `created`, `data.*`) |
| `packages/web/src/components/custom/data-table/data-table-filter.tsx` | Date filter writes `createdAfter` / `createdBefore` as ISO strings |
| `packages/web/src/app/components/sidebar/platform/index.tsx`, `app/routes/platform-routes.tsx`, `app/components/global-search/static-pages.ts`, `features/billing/components/features-status.tsx`, `app/components/request-trial.tsx` (grep) | Web gating and routes |
| `packages/server/api/test/integration/cloud/audit-event/audit-event.test.ts` | Binding list-endpoint tests |
| `packages/server/api/test/helpers/mocks/index.ts` (`createAuditEvent`, plan mock) | Row shape the test inserts |
| `packages/server/api/test/helpers/db.ts`, `test-context.ts` (grep) | `db.save('audit_event', ...)` resolves the repository by entity schema name |
| `packages/server/api/test/helpers/application-events.ts` | `actionsEmitted` helper |
| `packages/server/api/test/integration/ce/app-connection/app-connection-events.test.ts`, `ce/flows/folder/folder-events.test.ts`, `ce/flows/flow/flow-lifecycle-events.test.ts` (grep of cases) | Emission contract of CE call sites |
| `packages/server/api/test/integration/cloud/signing-key/signing-key-events.test.ts`, `cloud/project-role/project-role-events.test.ts` (cases), `cloud/project-members/project-members.test.ts`, `cloud/user-invitations/user-invitations.test.ts` (grep), `cloud/event-destinations/event-destination-trigger.test.ts` (grep) | Emissions owned by other features; plan flag usage |
| `docs/admin-guide/security/audit-logs/overview.mdx` (+ file list of per-event pages) | User-facing description and documented event catalogue |
| `docs/admin-guide/guides/project-replace-cli.mdx` (audit paragraph) | When `project.replaced` is emitted |
| `docs/openapi.json` (scanned for `audit` paths: none) | No public OpenAPI entry for the list endpoint |
| `packages/core/shared/package.json` (version line) | Shared version 0.120.1 at base |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, content-searched, or viewed through git history. Greps were run over `packages/server/api/src` with `/app/ee/` filtered out of the results.

EE symbols seen only in import lines of MIT files: `auditEventModule` (`./ee/audit-logs/audit-event-module`), `AuditEventEntity` (`./ee/audit-logs/audit-event-entity`), plus the module names already listed in foundation.md (`signingKeyModule`, `projectRoleModule`, `projectReleaseModule`, `projectReplaceModule`, `enterpriseLocalAuthnModule`, `managedAuthnModule`, `authnSsoSamlModule`, `federatedAuthModule`, `platformWebhooksModule`). `.agents/features/audit-logs.md` names `audit-event-service.ts` with `setup()` and `list()`; that file was not opened.

## 4. Behavioural spec

### 4.1 Overview
Audit logs are a persistence consumer of the existing CE event bus in `helper/application-events.ts`. The feature:
1. On startup, registers a listener pair on `applicationEvents(log).registerListeners(log, { userEvent, workerEvent })`. Both listeners save the event they receive as one row in `audit_event`.
2. Exposes `GET /v1/audit-events` for platform admins to list the rows of their own platform, filtered and cursor-paginated.

Nothing else: no emails, websockets, jobs, caching or external services. There is no retention or cleanup job (none exists in MIT sources). Rows go away only via the FK cascade when a platform is deleted.

### 4.2 Event bus contract (CE, already exists; do not change)
`applicationEvents(log)` exposes:
- `registerListeners(log, { userEvent: (log) => (event: ApplicationEvent) => void, workerEvent: (log) => (projectId: string, event: ApplicationEvent) => void })`. Listeners are pushed into a module-level array; there is no unregister. Register exactly once per process, otherwise rows are duplicated.
- `sendUserEvent(requestOrMeta, { action, data })`, fire-and-forget. It builds the event asynchronously, then calls each user listener synchronously with the finished event:
  - Request form (`FastifyRequest`): the event is dropped (no listener call) when `request.principal` is missing or its type is `UNKNOWN` or `WORKER`. Otherwise:
    - `platformId = principal.platform.id`
    - `projectId = request.projectId ?? principal.projectId`
    - `userId = authenticationUtils.extractUserIdFromRequest(request)`. For USER principals this is `principal.id`. For SERVICE/ENGINE principals it is the **owner of the project**, so API-key actions are attributed to the project owner.
    - `ip = networkUtils.extractClientRealIp(request, AP_CLIENT_REAL_IP_HEADER)`. This is the value of that header if the prop is set, otherwise `request.ip`.
  - Meta form (`{ platformId, userId?, projectId?, ip? }`): used as-is.
  - Enrichment: it loads the user (`userService.getOneOrFail`) when there is a userId, the user identity for `userEmail`, and the project (`projectService.getOne`) when there is a projectId. The event is:
    `{ id: apId(), created: now ISO, updated: now ISO, userId, userEmail: identity.email, projectId, projectDisplayName: project.displayName, platformId, ip, action, data: { ...data, project: <full Project or undefined>, user: <full User or undefined> } }`
    It is passed through `JSON.parse(JSON.stringify(...))`, so Dates become ISO strings and `undefined` keys are dropped.
  - If the user or identity lookup throws, the promise rejection is logged and no listener is called.
- `sendWorkerEvent({ projectId, platformId, action, data })` is synchronous. Each worker listener receives `(projectId, { action, data, projectId, platformId, id: apId(), created, updated })`. There is **no** userId, userEmail, projectDisplayName, ip or `data.project`, and no JSON round-trip, so `data` may hold Date objects.

The feature must persist what it receives without changing it. In particular it must keep the bus-assigned `id`, `created` and `updated`, and store `data` verbatim, including the injected `project` and `user` objects.

### 4.3 Persistence listeners
- `userEvent` listener: save the event as an `audit_event` row (columns in 4.6). Fire-and-forget. Errors must be caught and logged, never thrown, because the bus calls listeners without awaiting them and without a catch. An unhandled rejection is a crash risk.
- `workerEvent` listener: same. Use the `event.projectId` / `event.platformId` already set by the bus. `projectDisplayName`, `userId`, `userEmail` and `ip` are stored as NULL.
- Optional fields missing from the event are stored as NULL.
- Writes are not filtered by action: every `ApplicationEventName`, including flow-run events for every run, is persisted.
- Writes are not gated by plan flag (assumption, see section 6). In Community `auditLogEnabled` is always true anyway.

### 4.4 Event catalogue (all `ApplicationEventName` values)
`data` below is the payload the emitter passes. User events also get `data.project` and `data.user` added by the bus (4.2). Schemas are named from `packages/core/shared/src/lib/ee/audit-events/index.ts`.

| Action | Shared schema | `data` payload | Emitted by (CE file or owning oss-ee feature) | Bus path |
| --- | --- | --- | --- | --- |
| `flow.created` | `FlowCreatedEvent` | `{ flow: <full created Flow> }` | CE `flows/flow/flow.controller.ts` `POST /v1/flows` | user (request) |
| `flow.updated` | `FlowUpdatedEvent` | `{ flow: { id, externalId, created, updated }, request: <FlowOperationRequest body as sent>, flowVersion: <version before the operation> }` | CE `flow.controller.ts` `POST /v1/flows/:id`, every operation | user |
| `flow.published` | `FlowPublishedEvent` | `{ flow: <updated flow>, flowVersion: <updated flow.version> }` | same, when op = `LOCK_AND_PUBLISH` | user |
| `flow.activated` / `flow.deactivated` | `FlowActivatedEvent` / `FlowDeactivatedEvent` | same as published | same. A `LOCK_AND_PUBLISH` whose `request.status` (default ENABLED) differs from the previous status, or a `CHANGE_STATUS` whose status differs. ENABLED gives activated, anything else gives deactivated. Order is updated, then published, then activated/deactivated. | user |
| `flow.deleted` | `FlowDeletedEvent` | `{ flow: <deleted flow>, flowVersion: flow.version }` | CE `flow.controller.ts` `DELETE /v1/flows/:id` | user |
| `flow.run.started` | `FlowRunEvent` | `{ flowRun: <FlowRun> }` | CE `flow-run-service.ts` after enqueue (`flowRunSideEffects.onStart`) | worker |
| `flow.run.finished` | `FlowRunEvent` | `{ flowRun }` | CE `flow-runs-queue.ts`, terminal state with finishTime (`onFinish`, internal errors ignored) | worker |
| `flow.run.resumed` | `FlowRunEvent` | `{ flowRun }` | CE `waitpoint/resume-service.ts` (`onResume`) | worker |
| `flow.run.retried` | `FlowRunEvent` | `{ flowRun }` | CE `flow-run-service.ts` retry (`onRetry`) | worker |
| `folder.created` / `folder.updated` / `folder.deleted` | `FolderEvent` | `{ folder: <Folder> }`. Deleted is emitted **before** the delete. | CE `flows/folder/folder.module.ts` `POST /v1/folders`, `POST /v1/folders/:id`, `DELETE /v1/folders/:id` | user |
| `connection.upserted` | `ConnectionEvent` | `{ connection: <AppConnection returned by upsert> }` | CE `app-connection.controller.ts` `POST /v1/app-connections` (not emitted by `POST /:id` value update) | user |
| `connection.deleted` | `ConnectionEvent` | `{ connection }` | CE `app-connection.controller.ts` `DELETE /v1/app-connections/:id` | user |
| `variable.upserted` | `VariableEvent` | `{ variable: { id, name, created, updated } }` | CE `variable/variable.controller.ts` `POST /` and `POST /:id` | user |
| `variable.value.revealed` | `VariableEvent` | same | CE `variable.controller.ts` reveal route | user |
| `variable.deleted` | `VariableEvent` | same | CE `variable.controller.ts` `DELETE /:id` | user |
| `user.signed.up` | `SignUpEvent` | `{ source: 'credentials' }` | CE `authentication.controller.ts` `POST /sign-up`, only if the response has a platformId. Meta form: `{ platformId, userId: response.id, projectId: response.projectId ?? undefined, ip }`. Sources `'sso'` and `'managed'` are emitted by the sso / managed-auth features (not CE). | user (meta) |
| `user.signed.in` | `AuthenticationEvent` | `{}` | CE `authentication.controller.ts` `POST /sign-in`, only if platformId is set; meta form as above | user (meta) |
| `user.password.reset` / `user.email.verified` | `AuthenticationEvent` | `{}` (shape per schema: `{ user?: UserMeta }`) | Not emitted in CE. Owner: local-authn-otp feature. | user |
| `signing.key.created` | `SigningKeyEvent` | `{ signingKey: { id, created, updated, displayName } }` | Not in CE. Owner: embedding feature (signing keys). Binding test: `cloud/signing-key/signing-key-events.test.ts`. | user |
| `project.role.created` / `.updated` / `.deleted` | `ProjectRoleEvent` | `{ projectRole: { id, created, updated, name, permissions, platformId } }` | Not in CE. Owner: project-roles-rbac. Binding test: `cloud/project-role/project-role-events.test.ts`. | user |
| `project.release.created` | `ProjectReleaseEvent` | `{ release: { name, description, type, projectId, importedByUser? } }` | Not in CE. Owner: project-releases. | user |
| `project.replaced` | `ProjectReplacedEvent` | `{ sourceActivepiecesVersion, applied: {...counts}, failedCount, outcome: 'SUCCESS' \| 'PARTIAL_FAILURE', durationMs }` | Not in CE. Owner: project-releases (project replace). Per docs, emitted only when the apply phase ran. | user |

The audit-logs feature does not emit anything itself. The rows above that say "Not in CE" belong to the specs of those features. Audit logs only stores whatever arrives.

Note: `.agents/features/audit-logs.md` says "27 event action strings". The enum has 28 (`project.replaced` was added later).

### 4.5 HTTP endpoint
`GET /v1/audit-events`. The mount prefix is `/v1/audit-events` and the route is `/`. Tests call `/api/v1/audit-events` through `app.inject` and `/v1/audit-events` through `ctx.get`.
- Security: `securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE])`. A USER whose platform role is not ADMIN gets **403** (binding test). ENGINE, WORKER and UNKNOWN principals are not allowed.
- Plan gating: `platformMustHaveFeatureEnabled((platform) => platform.plan.auditLogEnabled)` throws `ErrorCode.FEATURE_DISABLED`, which becomes **402**. The admin check must run before (or independently of) the plan check: the binding 403 test uses a context with the default test plan (`auditLogEnabled` false in the cloud mock) and still expects 403. In Community the foundation plan has `auditLogEnabled: true`, so 402 never happens there.
- Scoping: always `platformId = request.principal.platform.id`. Rows from other platforms must never be returned (binding test).
- Query: shared `ListAuditEventsRequest` (zod):
  - `limit?: number` (coerced from string)
  - `cursor?: string`, an opaque seek cursor from a previous page's `next` / `previous`
  - `action?: string[]` (`OptionalArrayFromQuery`: `?action=a&action=b`, or a single value). Filter: `action IN (...)`. An empty or absent value means no filter.
  - `projectId?: string[]`, same pattern. Filter: `projectId IN (...)`.
  - `userId?: string`. Filter: `userId = :userId`. The web sends only the first selected user.
  - `createdAfter?: string` (ISO). Filter: `created >= createdAfter`.
  - `createdBefore?: string` (ISO). Filter: `created <= createdBefore`.
  All filters are ANDed.
- Response 200: `SeekPage<ApplicationEvent>` = `{ data: ApplicationEvent[], next: string | null, previous: string | null }`, ordered by `created` DESC. Use the CE paginator (`buildPaginator` + `paginationHelper`), whose default key is `created` DESC. Each item is the stored row, with these fields: `id, created, updated, platformId, projectId, projectDisplayName, userId, userEmail, ip, action, data`. `created` and `updated` are ISO strings.
- Default limit: unspecified in MIT sources. Assumption: 10 when `limit` is absent, matching other CE list endpoints (`DEFAULT_PAGE_SIZE = 10` in flow and folder controllers). The binding test inserts 2 rows and expects 2. The web always sends `limit` from the data table.
- Errors: 401 unauthenticated, 403 non-admin, 402 feature disabled. Validation errors on malformed query return the standard 400.

Response fields the web relies on (`audit-logs/index.tsx`): `action`, `userEmail` (the "Performed By" column), `projectId` together with `'project' in data` and `data.project.displayName` (the Project column links to `/projects/:projectId`), `projectDisplayName`, `ip`, `created`, and `data` (shown raw in "Full Payload" and read by `summarizeApplicationEvent`).

### 4.6 Database: table `audit_event`
The table already exists in Community: `1764867709704-UnifyCommunityWithEnterprise.ts` creates it for `ApEdition.COMMUNITY`. EE and Cloud got the same final shape via `1707614902283` + `1723489038729` + `1731711188507`. **No new migration is needed.** The entity must match this schema exactly so a generated migration diff is empty.

| Column | Type | Null | Notes / source |
| --- | --- | --- | --- |
| `id` | `character varying(21)` | NOT NULL | PK `PK_481efbe8b0a403efe3f47a6528f`. Use `BaseColumnSchemaPart.id`. |
| `created` | `timestamp with time zone` | NOT NULL, default `now()` | `BaseColumnSchemaPart.created` |
| `updated` | `timestamp with time zone` | NOT NULL, default `now()` | `BaseColumnSchemaPart.updated` |
| `platformId` | `character varying` (no length) | NOT NULL | FK `FK_8188cdbf5c16c58d431efddd451` -> `platform(id)` ON DELETE CASCADE, ON UPDATE NO ACTION |
| `projectId` | `character varying` | NULL | No FK (project deletion keeps audit rows) |
| `action` | `character varying` | NOT NULL | `ApplicationEventName` value. Legacy EE rows may hold `CREATED_SIGNING_KEY`. |
| `userEmail` | `character varying` | NULL | |
| `projectDisplayName` | `character varying` | NULL | Snapshot at event time |
| `data` | `jsonb` | NOT NULL | Event payload |
| `ip` | `character varying` | NULL | |
| `userId` | `character varying` | NULL | No FK |

Indexes (Unify migration):
- `audit_event_platform_id_project_id_user_id_action_idx` on (`platformId`, `projectId`, `userId`, `action`)
- `audit_event_platform_id_user_id_action_idx` on (`platformId`, `userId`, `action`)
- `audit_event_platform_id_action_idx` on (`platformId`, `action`)

Entity schema name must be **`audit_event`**. The test helper resolves repositories with `getRepository('audit_event')`, and foundation.md says clean-room schemas override licensed ones by `EntitySchema.options.name`. The relation to `platform` is many-to-one with `onDelete: CASCADE`, and the FK name must match the one above. Register it in `oss-ee/audit-logs/audit-logs.entities.ts`.

### 4.7 Hooks into CE / registration
- Community on main never registered audit logs; ENTERPRISE/CLOUD register the licensed `auditEventModule` through `ee-loader.ts`, which stays as-is. The clean-room feature registers only through `auditLogsFeature.register({ app })` in `oss-ee/audit-logs/audit-logs.feature.ts`. It (a) mounts the controller at `/v1/audit-events` and (b) registers the bus listeners once.
- No CE file imports the EE audit implementation. The only CE references are `ee-loader.ts` (EE/Cloud path, untouched) and the licensed `AuditEventEntity` in the legacy entity list. The clean-room entity named `audit_event` supersedes it in Community. There is no `ossEeLegacy` switch for this feature.
- CE emitters (4.4) need no changes.
- Do not confuse this feature with `helper/audit-events.ts` / `wideEvent.audit` (evlog `connection.listed` etc.). That is a separate structured-log audit stream and stays untouched.

### 4.8 Web UI gating
- Sidebar "Observability > Audit Logs" (`/platform/security/audit-logs`) is `locked: !platform.plan.auditLogEnabled`. There is no edition check.
- The page wraps its content in `LockedFeatureGuard featureKey="AUDIT_LOGS" locked={!platform.plan.auditLogEnabled}`. The query is `enabled: platform.plan.auditLogEnabled`, with `meta.showErrorDialog: true`.
- `/platform/security` redirects to `/platform/security/audit-logs`. Global search lists the page for platform admins.
- Filters: action (all `ApplicationEventName` values), performed-by (platform users), project (all projects), and created date range (`createdAfter`/`createdBefore`).
- In Community the plan flag is true (foundation), so the page is unlocked with no web change.

## 5. Tests used as spec
- **Integration (binding)**: `packages/server/api/test/integration/cloud/audit-event/audit-event.test.ts`
  - "should list audit events": two platforms, 2 rows each, saved via `db.save('audit_event', createAuditEvent({ platformId, userId }))` (`projectId` absent, so NULL; `data` `{}`; random action/ip/email; created within the recent past). `GET /v1/audit-events` as admin of platform one returns 200 with exactly its 2 rows (matched by `id`).
  - "should return forbidden if the user is not the owner": a `PlatformRole.MEMBER` USER token gets 403.
  - They must pass under CE once the test is moved or copied under `test/integration/ce/` (or the suite is run with `AP_EDITION=ce`), with import paths unchanged (the test only imports helpers and shared types). With the Community plan, `auditLogEnabled` is true regardless of `createTestContext`'s plan argument.
- **Integration (binding, emission side, already passing in CE)**: `ce/app-connection/app-connection-events.test.ts`, `ce/flows/folder/folder-events.test.ts`, `ce/flows/flow/flow-lifecycle-events.test.ts`. They spy on `applicationEvents().sendUserEvent`. Registering listeners must not change which actions are emitted or their order.
- **Integration owned by other features**: `cloud/signing-key/signing-key-events.test.ts`, `cloud/project-role/project-role-events.test.ts` (emission of `signing.key.created`, `project.role.*`).
- Unit tests: none found for this feature.

## 6. Open questions and assumptions
1. **Write-time plan gating** (assumption): persist every event unconditionally, with no `auditLogEnabled` lookup per event. In Community the flag is always true. Alternative: skip the write when the platform plan has the flag off. MIT sources are silent.
2. **Default page size** (assumption): 10 when `limit` is omitted. The paginator's own default is 100.
3. **Date bound inclusivity** (assumption): `createdAfter` is inclusive (`>=`) and `createdBefore` inclusive (`<=`). Values are ISO strings and should be compared as timestamps.
4. **Invalid filter values** (assumption): unknown `action` strings are not rejected; they just match nothing. Malformed dates return 400 via validation, or are ignored. Recommend passing the string to Postgres and letting the query fail with 400 only if the existing validation layer does so. Do not add custom validation.
5. **Flow-run volume**: every run produces `flow.run.started` and `flow.run.finished` rows, including test runs. That matches the `.agents` description ("both listeners persist"). No retention exists. Flag it for the maintainers as a self-hosting storage concern, but implement as specified.
6. **Listener failure isolation**: a DB failure on save must be logged and swallowed. It must never affect the originating request.
7. **Response projection**: return rows as stored. Do not strip `data.user` / `data.project`, because the UI reads `data.project.displayName`. Note that `data.user` is the full `User` object (no password hash; identity is separate).
8. **Ordering ties**: rows with identical `created` are ordered by the paginator's default. No secondary key is specified.

## 7. Implementation notes
**Implementer sources:**
- Spec/foundation: `oss-ee/specs/audit-logs.md`, `specs/_orchestrator-decisions.md`, `oss-ee/README.md` (partly), `oss-ee/FEATURES.md`, `oss-ee-feature.ts`, `oss-ee.module.ts`, `oss-ee-entities.ts`, `oss-ee-legacy.ts`, `authorization/oss-ee-authorization.ts`, `platform/platform-plan.entity.ts`
- CE server: `helper/application-events.ts`, `helper/pagination/*`, `database/database-common.ts`, `event-destinations/event-destinations.{entity,service}.ts`, `app-connection/platform-app-connection.controller.ts`, `pieces/community-piece-module.ts`, `core/security/authorization/fastify-security.ts`, `app.ts` and `ee-loader.ts` (grep of audit lines / import lines only)
- Shared: `packages/core/shared/src/lib/ee/audit-events/index.ts`
- Tests: `test/integration/cloud/audit-event/audit-event.test.ts`, `test/helpers/mocks/index.ts` (grep)

**Files created or changed:** `oss-ee/audit-logs/audit-logs.{entities,service,controller,feature}.ts`; `test/integration/ce/oss-ee/audit-logs/audit-event.test.ts` (copy of the cloud test, only helper import depth changed).

**Divergences / decisions:**
- No legacy switch exists for this feature and no CE importer of the licensed implementation exists, so nothing was replaced or flipped.
- The `plan.auditLogEnabled` gate runs as a route `preHandler`; `adminOnly` is enforced earlier by the security middleware, so 403 precedes 402.
- Listeners call `repo.save(event)` unchanged and attach `.catch` that logs, so they never throw. Default page size 10 (spec assumption 2).
- Entity row type reuses `ApplicationEvent & { platform }` to avoid casts.

**Tests:** `test/integration/ce/oss-ee/audit-logs/audit-event.test.ts` under `AP_EDITION=ce`: 2 passed, 0 failed. Typecheck clean. The sqlite3 native binding had to be fetched with `prebuild-install` because install used `--ignore-scripts`. `turbo build --filter=api` failed in this worktree; tsc itself is clean (cause not investigated).

**Clean-room disclosures:** none.

