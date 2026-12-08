# Spec: alerts

## 1. Feature
- Feature: alerts (project flow-failure alert receivers: CRUD endpoints, the failure email sent when a production run fails, the
  post-create auto-subscribe contract, and the `flow-run-tracking` module that is registered in every edition today)
- Author: spec agent: alerts
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`)

## 2. Sources consulted
All read at the base commit, or in the working tree of `feat/oss-ee-clean-room` for the oss-ee scaffolding files.

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| tmp/spec-agent-common.md | n/a (scratch brief) | Spec-author rules and output format |
| packages/server/api/src/app/oss-ee/README.md, SPEC_TEMPLATE.md, specs/foundation.md, specs/api-keys.md (header only) | working tree | Process, layout, foundation helpers (email service, flags, Community plan), spec format |
| packages/server/api/src/app/oss-ee/alerts/alerts.feature.ts, alerts.entities.ts | working tree | Empty stubs the implementer fills in |
| packages/server/api/src/app/oss-ee/oss-ee-legacy.ts | working tree | `alertsModule` and `flowRunTrackingModule` switches are owned by alerts |
| packages/server/api/src/app/oss-ee/oss-ee-feature.ts (grep) | working tree | `register({ app })` feature contract |
| packages/server/api/src/app/oss-ee/helper/email/email-service.ts | working tree | `ossEeEmailService.send({ platformId, to, template: 'issue-created', variables })`; subject = rendered `<title>`; no-op without SMTP |
| packages/server/api/src/app/oss-ee/flags/oss-ee-flags.hooks.ts (grep) | working tree | Community already serves `SHOW_ALERTS = true` |
| packages/server/api/src/app/oss-ee/platform/platform-plan.service.ts, platform-plan.entity.ts (grep `licenseKey`) | working tree | Community plan has `licenseKey: null` |
| packages/server/api/src/app/ee-loader.ts (lines 70-200: registration code and import lines only) | working tree | `alertsModule` / `flowRunTrackingModule` registered for every edition behind the legacy switches; `projectHooks.set(projectEnterpriseHooks)` only in CLOUD/ENTERPRISE |
| packages/server/api/src/app/app.ts (`git show main:` lines 236-262 and grep) | d8eb1d31ad | On main both modules were registered unconditionally for all editions |
| packages/core/shared/src/lib/ee/alerts/alerts-dto.ts, alerts-requests.ts, index.ts | d8eb1d31ad | `Alert`, `AlertChannel`, `ListAlertsParams`, `CreateAlertParams` |
| packages/core/shared/src/index.ts (grep) | d8eb1d31ad | alerts types are exported from `@activepieces/shared` |
| packages/core/shared/src/lib/ee/authn/access-control-list.ts | d8eb1d31ad | ADMIN role holds `READ_ALERT` + `WRITE_ALERT`; EDITOR does not |
| packages/core/utils/src/lib/permission.ts (grep) | d8eb1d31ad | `Permission.READ_ALERT`, `Permission.WRITE_ALERT` |
| packages/core/utils/src/lib/activepieces-error.ts (grep) | d8eb1d31ad | `ErrorCode.EXISTING_ALERT_CHANNEL` with params `{ email }` |
| packages/core/shared/src/lib/core/flag/flag.ts (grep) | d8eb1d31ad | `ApFlagId.SHOW_ALERTS` |
| packages/core/shared/src/lib/management/project/project-requests.ts | d8eb1d31ad | `CreatePlatformProjectRequest.alertReceiverEmail`, `UpdateProjectPlatformRequest.notifyFlowOwnerOnFailure` |
| packages/core/shared/src/lib/management/project/project.ts (grep) | d8eb1d31ad | `Project.notifyFlowOwnerOnFailure: boolean` |
| packages/core/execution/src/lib/flow-run/flow-run.ts | d8eb1d31ad | `FailedStep = { name, displayName, message? }` |
| packages/core/execution/src/lib/flows/flow.ts (grep) | d8eb1d31ad | `Flow.ownerId` is nullable |
| packages/core/execution/src/lib/flows/util/flow-structure-util.ts | d8eb1d31ad | `flowStructureUtil.getStepNumber(trigger, stepName)` (1-based DFS index, trigger = 1, 0 if not found) |
| .agents/features/alerts.md (+ `git log -p main` on it, grepped) | d8eb1d31ad | Behaviour of service, dedup, personal/team rules, email, post-create hook, UI |
| .agents/features/flow-runs.md | d8eb1d31ad | `failedStep` semantics, `FLOW_RUN_TRACKING` daily billing job description |
| .agents/features/projects.md, ee-overview.md (grep) | d8eb1d31ad | `postCreate` context and auto-subscribe; no plan flag for alerts |
| docs/install/reference/breaking-changes.mdx (grep) | d8eb1d31ad | Platform owner is no longer auto-added to team projects' receivers |
| docs/openapi.json (grep) | d8eb1d31ad | No `/v1/alerts` paths documented; only `alertReceiverEmail` field |
| packages/server/api/src/app/flows/flow-run/flow-run-hooks.ts | d8eb1d31ad | CE call site of `alertsService.sendAlertOnRunFinish` and its gating |
| packages/server/api/src/app/flows/flow-run/flow-run-side-effects.ts, flow-runs-queue.ts (lines 95-135) | d8eb1d31ad | Where `onFinish` runs (runs-metadata worker), what follows it (FLOW_RUN_FINISHED event) |
| packages/server/api/src/app/project/project-hooks.ts | d8eb1d31ad | `ProjectHooks.postCreate(project, { alertReceiverEmail? })` contract |
| packages/server/api/src/app/project/project-service.ts, project-entity.ts (grep) | d8eb1d31ad | `notifyFlowOwnerOnFailure` default false, updatable via project update |
| packages/server/api/src/app/database/migration/postgres/1716989780835-AddAlertsEntityPostgres.ts | d8eb1d31ad | `alert` table DDL (Postgres) |
| packages/server/api/src/app/database/migration/sqlite/1717239613259-AddAlertsEntitySqlite.ts | d8eb1d31ad | `alert` table DDL (SQLite) |
| packages/server/api/src/app/database/migration/postgres/1811000000000-AddNotifyFlowOwnerOnFailureToProject.ts | d8eb1d31ad | `project.notifyFlowOwnerOnFailure boolean NOT NULL DEFAULT false` |
| packages/server/api/src/app/database/postgres-connection.ts, sqlite-connection.ts (grep import lines) | d8eb1d31ad | Only CE alert migration is `AddAlertsEntity*` |
| Local PGlite schema after running all migrations (information_schema.columns, pg_indexes, pg_constraint for `alert`) | working tree | Final column types/nullability; only PK, no FK or other index |
| packages/server/api/src/app/helper/error-handler.ts (grep) | d8eb1d31ad | `EXISTING_ALERT_CHANNEL` → 409, `VALIDATION` → 409, `ENTITY_NOT_FOUND` → 404, `AUTHORIZATION`/`PERMISSION_DENIED` → 403 |
| packages/server/api/src/app/flags/flag.service.ts (grep) | d8eb1d31ad | `SHOW_ALERTS` = edition !== COMMUNITY in the base flag list |
| packages/server/api/src/app/core/security/v2/authz/authorize.ts, authorization-middleware.ts, projectIdExtractor.ts; core/security/authorization/common.ts | d8eb1d31ad | Project resolution from query/body/table, project access delegated to rbac |
| packages/server/api/src/app/helper/system-jobs/common.ts, job-handlers.ts, system-job.ts (relevant parts) | d8eb1d31ad | `SystemJobName.FLOW_RUN_TRACKING`; missing handler throws; known job names are not auto-removed |
| packages/server/api/src/app/helper/telemetry.utils.ts | d8eb1d31ad | `captureBillingEvent`, `BillingEvents.TOTAL_RUNS_PER_DAY`, `TotalRunsPerDayProperties` |
| packages/server/api/src/app/helper/domain-helper.ts (lines 1-30) | d8eb1d31ad | `domainHelper.getPublicUrl({ path })` = FRONTEND_URL + path |
| packages/server/api/src/app/trigger/dedupe-service.ts, trigger/trigger-run/trigger-run-stats.ts (grep) | d8eb1d31ad | Existing CE pattern of Redis `incr` + `expire` |
| packages/server/api/src/assets/emails/issue-created.html (+ `git log -p main`, grepped for variables) | d8eb1d31ad | Template variables, title (= subject) |
| packages/web/src/features/alerts/api/alerts-api.ts, hooks/alert-hooks.ts, index.ts | d8eb1d31ad | HTTP contract, 409 handling, bulk subscribe/unsubscribe flows, list limit 100 |
| packages/web/src/app/components/project-settings/index.tsx (grep), alerts/index.tsx, personal-project-alerts.tsx, team-project-alerts.tsx, add-alert-email-form.tsx | d8eb1d31ad | UI gating (`SHOW_ALERTS`, `READ_ALERT`, `WRITE_ALERT`+`WRITE_PROJECT`), personal vs team UI, notify-owner toggle |
| packages/web/src/features/projects/components/platform-admin-project-alert-subscription-bulk-actions.tsx, new-project-dialog.tsx (grep) | d8eb1d31ad | Bulk actions by platform admin; `alertReceiverEmail` on create |
| packages/web/src/app/routes/platform/projects/index.tsx (lines 180-235) | d8eb1d31ad | Personal projects are not selectable for bulk alert actions |
| packages/web/src/lib/route-utils.ts (grep) | d8eb1d31ad | Run page route `/runs/:runId` under a project |
| packages/server/api/test/integration/cloud/alert/alert.test.ts | d8eb1d31ad | Binding scenarios (section 5) |
| packages/server/api/test/integration/cloud/project/project.test.ts (lines 92-167) | d8eb1d31ad | `alertReceiverEmail` auto-subscribe scenarios |
| packages/server/api/test/integration/cloud/authn/cloud-authn.test.ts (lines 1-60), otp.test.ts (grep) | d8eb1d31ad | Email service method names mocked in tests (`sendIssueCreatedNotification`) |
| packages/server/api/test/helpers/test-context.ts (lines 1-30, grep) | d8eb1d31ad | Test token has no projectId; project comes from query/body; owner is platform owner |
| packages/server/api/test/unit/app/ee/flow-run-tracking/flow-run-tracking-service.test.ts | d8eb1d31ad | Behaviour hint for the flow-run-tracking billing job |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, `cat`ed, or viewed through git history
(`git show` / `git log -p` were used only on MIT files: `app.ts`, `.agents/features/alerts.md`, `issue-created.html`).

Disclosure of searches that touched the forbidden paths. Several recursive greps were run over a tree that contains
`src/app/ee/`, and the `ee/` results were removed afterwards by piping through `grep -v`. The forbidden path was not excluded in
the search command itself. No `ee/` line or path reached the output, so no content from those files was seen:
- `grep -rlni "alert" packages/server/api/src/app | grep -v "/app/ee/"` (file names only)
- in `packages/server/api/src/app`: `grep -rn "ProjectResourceType" -l . | grep -v "/ee/"` (file names only)
- in `packages/server/api/src/app`: `grep -rn "\.incr(\|\.incrby(\|\.expire(" . | grep -v "^./ee/"`
- in `packages/server/api/src/app`: `grep -rn "flowRunHooks" . | grep -v "^./ee/"` and
  `grep -rn "flowRunSideEffects(.*onFinish\|\.onFinish(" . | grep -v "^./ee/"`
- `grep -rln "notifyFlowOwnerOnFailure\|notify_flow_owner" packages/server/api/src packages/server/api/test | grep -v "/app/ee/"` (file names only)
- in `packages/server/api/src/app`: `grep -rn "export const distributedStore\|export const redisConnections" -r . ../../../utils/src`.
  This one had no filter, so it scanned `ee/` too. Its output contained only the CE files `database/redis/distributed-store-factory.ts`,
  `database/redis/index.ts` and `database/redis-connections.ts`, and no `ee/` match.
- A repo-wide `grep -rn -i "flow-run-tracking|flowRunTracking|..." --exclude-dir=ee .` excluded every directory named `ee` in
  the command. It also printed the path `src/app/ee/flow-run-tracking/flow-run-tracking-service.ts` as a line inside
  `packages/server/api/.turbo/turbo-lint.log`. That log was not opened further.
Three other attempts (`grep ... --include=*.ts`) failed with a zsh glob error and never ran.

The PGlite schema introspection ran all migrations, including the licensed ones imported by `postgres-connection.ts`. They were
executed, not read, and only the resulting `alert` table schema was queried. A temporary copy of `packages/server/api/tmp/introspect.ts`
(git-ignored, with `databaseEntities.load()` added) was used and then deleted. The scratch DB is `tmp/pg-alerts/`.

EE symbols seen only in import lines of MIT files:
- `alertsService` (`ee/alerts/alerts-service`), imported by CE `flows/flow-run/flow-run-hooks.ts`
- `AlertEntity` (`ee/alerts/alerts-entity`), `alertsModule` (`ee/alerts/alerts-module`), `flowRunTrackingModule`
  (`ee/flow-run-tracking/flow-run-tracking-module`), `projectEnterpriseHooks` (`ee/projects/ee-project-hooks`), imported by `ee-loader.ts`
- `flowRunTrackingService` (`ee/flow-run-tracking/flow-run-tracking-service`) and `platformPlanRepo`
  (`ee/platform/platform-plan/platform-plan.service`), in the flow-run-tracking unit test
- `emailService` (`ee/helper/email/email-service`), spied on in cloud integration tests (methods `sendIssueCreatedNotification`,
  `sendOtp`, `sendInvitation`, `sendQuotaAlert`, `sendTrialReminder`, `sendReminderJobHandler`, `sendExceedFailureThresholdAlert`, `sendProjectMemberAdded`)
- `rbacService`, `projectMemberService` (imported by CE `core/security/v2/authz/authorize.ts`)
- `.agents/features/alerts.md` names `smtp-email-sender.ts#getEmailSubject`, `alerts-controller.ts`, `platform-project-controller.ts`, `platform-project-service.ts` as file names only.

## 4. Behavioural spec

### 4.1 Data model: table `alert`
Source: CE migrations `1716989780835-AddAlertsEntityPostgres.ts` / `1717239613259-AddAlertsEntitySqlite.ts`, confirmed by PGlite
introspection after all migrations. No new migration is needed.

| Column | Postgres type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | `varchar(21)` | NO | | PK (`alert_pkey`) |
| `created` | `timestamptz` | NO | `now()` | |
| `updated` | `timestamptz` | NO | `now()` | |
| `projectId` | `varchar(21)` | NO | | No FK, no index |
| `channel` | `varchar` | NO | | `AlertChannel` value; only `EMAIL` exists |
| `receiver` | `varchar` | NO | | Stored lowercased (see 4.3) |

- Only the primary key exists. There is no FK to `project`, no unique constraint, and no index on `projectId`. Uniqueness of
  `(projectId, LOWER(receiver))` is enforced by the application. The entity schema must not declare extra indexes/FKs, or TypeORM
  schema sync/migration checks would diverge. Entity schema name must be `alert`, because the licensed entity is matched by
  schema name while `ossEeLegacy.entities` is true (see foundation spec).
- API shape is the shared `Alert` (`BaseModelSchema` + `projectId`, `channel`, `receiver`).

### 4.2 HTTP endpoints
Prefix `/v1/alerts` (served under `/api/v1/alerts`). None of the routes are plan-gated (no `platform.plan.*` flag; no 402).

| Method | Path | Principals | Project resolved from | Permission | Request | Success |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/v1/alerts` | USER | query `projectId` | `READ_ALERT` | querystring `ListAlertsParams` (`projectId`, `cursor?`, `limit?` 1..100) | 200 `SeekPage<Alert>` |
| POST | `/v1/alerts` | USER | body `projectId` | `WRITE_ALERT` | body `CreateAlertParams` (`projectId`, `channel`, `receiver`) | 200 `Alert` (the created row) |
| DELETE | `/v1/alerts/:id` | USER | `alert` table row by `:id` (its `projectId`) | `WRITE_ALERT` | params `{ id }` | 200, empty body |

Authorization is the standard CE project security (`securityAccess.project(...)` with QUERY/BODY/TABLE resources). Project access and
permission checks are done by the RBAC layer (owned by `project-roles-rbac`), which lets platform admins act on any project of their
platform (the platform-admin bulk actions rely on this) and returns 403 for users without access.

Errors:
- Principal has no access to the project, or lacks the permission: 403 (`AUTHORIZATION`/`PERMISSION_DENIED`, from the RBAC layer).
- DELETE with an unknown alert id: 404 `ENTITY_NOT_FOUND` (raised by the TABLE project resolver before the handler).
- POST with a receiver already present for the project (case-insensitive): 409 `EXISTING_ALERT_CHANNEL`, params `{ email: <receiver> }`.
  The web relies on 409 and on the error code `EXISTING_ALERT_CHANNEL` (bulk subscribe counts it as "already subscribed").
- POST on a PERSONAL project with a receiver that is not the owner's identity email: `VALIDATION` (409 via error-handler).
- Request validation (bad channel, limit out of range): 400 from the schema validator.

List: cursor pagination over the project's alerts, filtered by `projectId` only. Order and default limit are not specified by MIT
sources (see section 6).

Delete: removes the row matching `id` and the resolved `projectId` (data isolation). No other side effects.

### 4.3 Business rules for creating a receiver (`add`)
1. Lowercase the receiver (`receiver.toLowerCase()`), store the lowercased value. The list response returns the lowercased value
   (binding test: `data[0].receiver === mockReceiver.toLowerCase()`).
2. Load the project. If `project.type === PERSONAL`, the receiver must equal the project owner's identity email, compared
   case-insensitively (owner = `project.ownerId` → user → user identity → `email`). Otherwise throw `VALIDATION`.
   TEAM projects accept any string (the server does not validate email format; the web validates it).
3. If an alert with the same `projectId` and `LOWER(receiver)` exists, throw `EXISTING_ALERT_CHANNEL` (`params.email` = receiver).
4. Insert with a new `apId()`, the given `channel` and `projectId`.

No audit events, application events, websockets or emails are emitted on create/delete.

### 4.4 Failure alert on run finish (`sendAlertOnRunFinish`)
Called from CE `flows/flow-run/flow-run-hooks.ts#onFinish` with:
```
{ issueToAlert: { projectId, flowVersionId, flowId, created /* ISO string of flowRun.created */ }, flowRunId, failedStep: FailedStep }
```
CE only calls it when the run is terminal (ignoring INTERNAL_ERROR), `isFailedState(status)`, `environment === PRODUCTION`, and
`failedStep` is not nil. The function returns `Promise<void>`.

Behaviour:
1. Dedup: Redis key `flow_fail_count:<flowVersionId>`. Increment it; set a TTL of 86 400 s. If the value after increment is > 1, stop.
   Result: at most one email per flow version per 24 h window ("Only the first failure per flow each day sends an alert").
2. Load the run's own flow version (`flowVersionId` from the run, not the latest/published one), the project, and the receivers
   (all `alert` rows of `projectId`, channel EMAIL).
3. If `project.notifyFlowOwnerOnFailure` is true: load the flow (`flowId`), and if `flow.ownerId` is set resolve its user's identity
   email and add it to the recipients, deduplicated case-insensitively against the receivers. Any error while resolving the owner is
   logged and ignored; the receiver emails are still sent.
4. If there are no recipients, stop.
5. For each recipient send the `issue-created` template (platform = `project.platformId`, for branding and SMTP) with variables:
   - `projectName`: `project.displayName`
   - `flowName`: flow version `displayName`
   - `createdAt`: the run's `created` time (format: see section 6)
   - `failedStepNumber`: `flowStructureUtil.getStepNumber(flowVersion.trigger, failedStep.name)` as a string (trigger = 1)
   - `failedStepDisplayName`: `failedStep.displayName`
   - `failedStepMessage`: `failedStep.message` when present (the template hides the Reason row when absent)
   - `runUrl`: `domainHelper.getPublicUrl({ path: 'projects/<projectId>/runs/<flowRunId>' })`
   Subject is the template `<title>`: `[<projectName>] Flow has an issue "<flowName>" ⚠️` (the foundation email service derives it).
   Sending is a no-op when SMTP is not configured (foundation behaviour), so the feature needs zero setup in self-hosted installs.
6. Failures in this function must not break run processing (see section 6, recommended: catch and log).

### 4.5 Project post-create auto-subscribe (contract for whoever owns `projectHooks.postCreate` in Community)
CE `ProjectHooks.postCreate(project, context?: { alertReceiverEmail?: string | null })`. Licensed behaviour (from alerts.md / projects.md,
confirmed by `project.test.ts`):
- PERSONAL project (or null type): subscribe the owner's identity email. Skip when the identity has no email (JWT-only identities).
- TEAM project: if `context.alertReceiverEmail` is set, subscribe it (stored lowercased). Swallow `EXISTING_ALERT_CHANNEL`; rethrow other errors.
- TEAM project without `alertReceiverEmail`: subscribe nobody (the platform owner is not auto-added, per breaking-changes 0.85.x note).
`alertReceiverEmail` arrives on `POST /v1/projects` (`CreatePlatformProjectRequest`, handled by the platform project module, owned by
platform-projects-users). Alerts should expose its `add` operation for that hook; wiring the hook is shared with platform-projects-users.

### 4.6 `notifyFlowOwnerOnFailure`
Column already exists on `project` (CE migration `1811000000000`, boolean NOT NULL DEFAULT false) and is set through the project
update endpoint (`UpdateProjectPlatformRequest.notifyFlowOwnerOnFailure`, CE `project-service.update` already spreads it). Alerts only
reads it (4.4 step 3).

### 4.7 flow-run-tracking module
What CE expects: `ee-loader.ts` registers `flowRunTrackingModule` (a Fastify plugin) in every edition, including Community today. No CE
file calls into it otherwise, the web does not call any endpoint for it, and no HTTP route is known from MIT sources.
From `flow-runs.md` and its unit test, it owns the system job `SystemJobName.FLOW_RUN_TRACKING` (`'flow-run-tracking'`, data `{}`),
scheduled once a day, whose handler emits one `BillingEvents.TOTAL_RUNS_PER_DAY` PostHog event per platform that has a license key
(`captureBillingEvent({ licenseKey, event, properties: TotalRunsPerDayProperties })`, properties `platform_id`, `active_flows`,
`projects`, `users`, `daily_executions: [{ date, count }]` summed across the platform's projects per day, `reported_at`). When no
platform has a license key it does nothing after the license query.

Community requirement: Community has no license keys (`ossEePlanService` plan has `licenseKey: null`), so this billing report never
has anything to send. The clean-room replacement must not send any billing/telemetry. It must, however, prevent a stale
`flow-run-tracking` repeatable job (left in Redis by earlier Community boots that ran the licensed module) from failing every day with
"No handler for job flow-run-tracking": `removeDeprecatedJobs` does not remove it because the name is still in `SystemJobName`.
Recommended: register a no-op handler for `SystemJobName.FLOW_RUN_TRACKING` in Community and do not schedule the job. Then flip
`ossEeLegacy.flowRunTrackingModule` to false.

### 4.8 CE call sites that import the licensed implementation
| CE file | Symbol | What CE expects |
| --- | --- | --- |
| `src/app/flows/flow-run/flow-run-hooks.ts` | `alertsService(log).sendAlertOnRunFinish({ issueToAlert, flowRunId, failedStep })` | 4.4. Today it is called only when `paidEditions` (CLOUD/ENTERPRISE). For Community to send alerts, this call site must invoke the clean-room implementation when the edition is COMMUNITY, and keep the licensed one for CLOUD/ENTERPRISE (no import of `src/app/ee/` from CE code). The AI-usage tracker gating in the same function stays paid-only. |
| `src/app/ee-loader.ts` (via `oss-ee-legacy.ts`) | `alertsModule`, `AlertEntity` | Routes in 4.2 and the `alert` entity. Replace in Community and flip `ossEeLegacy.alertsModule` to false. |
| `src/app/ee-loader.ts` (via `oss-ee-legacy.ts`) | `flowRunTrackingModule` | 4.7. Flip `ossEeLegacy.flowRunTrackingModule` to false. |
| `src/app/ee-loader.ts` | `projectEnterpriseHooks` (CLOUD/ENTERPRISE only) | 4.5 auto-subscribe, needed in Community only if Community sets its own `projectHooks`. |

### 4.9 Web UI gating
- Project Settings → "Alert Emails" tab is disabled unless `ApFlagId.SHOW_ALERTS` is true and the user has `READ_ALERT`.
  Base flag service returns `SHOW_ALERTS = edition !== COMMUNITY`; the oss-ee flag hook already returns true in Community.
- PERSONAL project: one switch "Email me when my flows fail" that creates/deletes the alert for the current user's email.
  It is disabled unless the user has `WRITE_ALERT` and `WRITE_PROJECT`.
- TEAM project: the receiver list, a delete button and the "Notify flow owners" switch (project update), disabled unless
  `WRITE_ALERT` and `WRITE_PROJECT`; the inline add-email form needs `WRITE_ALERT`. The web validates email format and shows
  "The email is already added." on 409.
- The list query always sends `limit: 100` and uses only `page.data` (no paging).
- Platform admin → Projects table: bulk "Subscribe to alerts" / "Unsubscribe from alerts" for the admin's own email over selected
  TEAM projects (personal projects are not selectable). Subscribe = POST per project, 409 `EXISTING_ALERT_CHANNEL` counted as
  already subscribed. Unsubscribe = list (limit 100) then DELETE each alert whose receiver matches case-insensitively.
- New Project dialog sends optional `alertReceiverEmail` (null when empty).

## 5. Tests used as spec
Integration (binding). They live under `test/integration/cloud/` today. They must pass in Community once the import paths are repointed
and the files are run against the Community app:
- `packages/server/api/test/integration/cloud/alert/alert.test.ts`
  - create returns 200
  - duplicate receiver returns 409; duplicate differing only in case returns 409
  - list returns the row with lowercased `receiver`, `channel: EMAIL`, `projectId`
  - listing another platform's project returns 403
  - delete returns 200 and the list is then empty
  - delete by a platform MEMBER with no project membership returns 403
  - PERSONAL project: owner email accepted (any case); other email rejected with 409; empty list on a fresh personal project
    (test fixtures save the project directly, so no post-create hook runs)
- `packages/server/api/test/integration/cloud/project/project.test.ts` (two cases, lines 95-166): `POST /v1/projects` with
  `alertReceiverEmail` makes `GET /v1/alerts` return exactly `[alertReceiverEmail.toLowerCase()]`; without it, `[]`. These depend on
  the platform project module and the post-create hook (4.5).

Unit tests (hints only):
- `test/unit/app/ee/flow-run-tracking/flow-run-tracking-service.test.ts`: daily `TOTAL_RUNS_PER_DAY` per licensed platform, keyed by
  license key, nothing sent when no license key, zero defaults, per-day sums across projects. This informs 4.7, where the conclusion
  is that Community sends nothing. Do not port this test to Community.

No test covers `sendAlertOnRunFinish`. A new Community test is recommended: a failed production run sends one `issue-created` email
per receiver, a second failure of the same flow version within 24 h sends none, and the owner is added when `notifyFlowOwnerOnFailure` is on.

## 6. Open questions and assumptions
- **Run-finish errors (assumption):** wrap the whole alert dispatch in try/catch and log at warn/error. A throw inside
  `flowRunHooks.onFinish` would skip the `FLOW_RUN_FINISHED` application event and fail the runs-metadata job.
- **Redis TTL (assumption):** set `EXPIRE 86400` only when the incremented value is 1 (fixed window from the first failure). MIT
  sources say only "incremented on each failure and expires after 86 400 seconds". Use the existing Redis connection
  (`redisConnections.useExisting()`), as `dedupe-service.ts` does. If Redis is unavailable (e.g. in-memory queue mode), treat it as the first failure.
- **Dedup ordering (assumption):** increment the counter before checking receivers, so a project without receivers still consumes the window (matches the documented order).
- **`createdAt` format (assumption):** not specified. Recommended `dayjs(created).format('MMM D, YYYY HH:mm')` plus ` UTC`, or the
  raw ISO string if simpler. It is display-only.
- **Edition gating of the dispatch (assumption):** alerts.md says the service checks `paidEditions` at runtime. In Community the
  clean-room service sends without an edition check; only SMTP configuration matters.
- **List order and default limit (assumption):** order by `created` DESC, then `id`, using the CE paginator; default `limit` 10 when
  absent. The web always sends 100.
- **SERVICE principals (assumption):** alerts.md lists only USER. Keep USER only.
- **Alerts on project deletion:** there is no FK and no MIT-visible cleanup. Recommended: the project hard-delete path
  (platform-projects-users) deletes `alert` rows by `projectId`. Orphaned rows are harmless otherwise.
- **"Other failures are summarized in a daily email"** (team UI copy): no MIT source shows a daily summary email. The related
  `issue-reminder` job is in the deprecated-jobs list. Assumption: no daily summary is implemented, and the copy is stale.
- **Personal-project receiver check (assumption):** compare against the owner's identity email; if the owner has no email
  (JWT identity), reject every receiver with `VALIDATION`.
- **Post-create hook ownership:** Community's `projectHooks` is not set today. Whether alerts or platform-projects-users wires
  4.5 into Community must be coordinated. Alerts provides `add`.
- **Flow owner lookup when `notifyFlowOwnerOnFailure` is on:** if the flow has been deleted, skip the owner silently.

## 7. Implementation notes

**Implementer sources**
- Spec/foundation: `oss-ee/README.md`, `oss-ee/FEATURES.md`, `oss-ee/specs/alerts.md`, `oss-ee/specs/_orchestrator-decisions.md`, `oss-ee/oss-ee-legacy.ts`, `oss-ee/oss-ee-feature.ts`, `oss-ee/oss-ee.module.ts`, `oss-ee/oss-ee-entities.ts`, `oss-ee/helper/email/*`, `oss-ee/flags/oss-ee-flags.hooks.ts`, `oss-ee/alerts/*` (stubs)
- CE server: `ee-loader.ts` (the legacy loader, import lines and registration code only), `flows/flow-run/flow-run-hooks.ts`, `project/project-hooks.ts`, `project/project-service.ts`, `helper/hooks-factory.ts`, `helper/system-jobs/{common,job-handlers}.ts`, `database/database-common.ts`, `database/redis-connections.ts`, `trigger/dedupe-service.ts`, `variable/*` (controller/service/module as patterns), `tables/record/record.controller.ts` (TABLE resource pattern), `core/security/authorization/common.ts`, `core/db/repo-factory.ts`, `user/user-service.ts`, `authentication/user-identity/user-identity-service.ts`, `flows/flow/flow.service.ts`, `helper/domain-helper.ts`, `app.ts` (grep)
- Core: `packages/core/shared/src/lib/ee/alerts/*`, `packages/core/execution/src/lib/flows/util/flow-structure-util.ts`
- Tests: `test/integration/cloud/alert/alert.test.ts`, `test/integration/ce/project/project.test.ts` (head), `test/helpers/{db,test-context}.ts`, `test/helpers/mocks/index.ts` (grep), `test/integration/ce/flows/flow-run/run-logs-file-fk.test.ts` (head)

**Files created or changed**
- Created: `oss-ee/alerts/{alerts.service,alerts.controller,alerts.module}.ts`, `flows/flow-run/flow-run-alert-hooks.ts`, `test/integration/ce/oss-ee/alerts/{alert,failure-alert}.test.ts`
- Changed: `oss-ee/alerts/{alerts.entities,alerts.feature}.ts`, `flows/flow-run/flow-run-hooks.ts`, `ee-loader.ts` (sets the alert hook for CLOUD/ENTERPRISE), `oss-ee/oss-ee-legacy.ts` (`alertsModule` and `flowRunTrackingModule` set to false)

**Decisions and divergences**
- `flow-run-hooks.ts` no longer imports `ee/`. It calls the new `flowRunAlertHooks` (no-op default). The alerts feature sets the CE implementation and `ee-loader.ts` sets the licensed one for CLOUD/ENTERPRISE. The call is wrapped in tryCatch and the service itself never throws.
- flow-run-tracking: a no-op handler is registered for `FLOW_RUN_TRACKING` and the job is not scheduled in CE. No telemetry is sent.
- Dedupe: `INCR flow_fail_count:<flowVersionId>`, `EXPIRE 86400` only when the count is 1. If Redis is unreachable, the error is caught and logged and no alert is sent (no in-memory fallback).
- List order is `created` DESC, default limit 10. `createdAt` is `Date#toUTCString()`.
- The duplicate check uses `ILIKE` with escaped wildcards on the lowercased receiver. Receivers are stored lowercased, so this is case-insensitive.
- Auto-subscribe: `ossEeAlertsService(log).subscribeOnProjectCreate({ project, alertReceiverEmail })`. PERSONAL subscribes the owner; TEAM subscribes only `alertReceiverEmail`; `EXISTING_ALERT_CHANNEL` is swallowed. TODO(platform-projects-users): call it from `projectHooks.postCreate` in CE.
- TODO(platform-projects-users): hard delete should remove `alert` rows by `projectId`.
- The `project.test.ts` `alertReceiverEmail` cases depend on that hook and are not ported.
- Auth and RBAC on the routes use `securityAccess.project`; 403 behaviour comes from the legacy rbac preHandler (project-roles-rbac).
- No web changes. `SHOW_ALERTS` is already true in CE via the flags hook.

**Tests** (`AP_EDITION=ce`, `npx vitest run test/integration/ce/oss-ee/alerts test/integration/ce/project`): 16 passed, 0 failed. This covers the 11 cases copied from `alert.test.ts` (assertions unchanged, imports repointed), 3 new failure-email cases (email sent to the receiver, none without receivers, deduped per flow version) and the CE project tests. `tsc` is clean, and eslint reports 0 errors on changed files.

**Clean-room disclosures:** none. The `bun install`/`node-gyp` for sqlite3 only built native bindings.
