# Spec: project-releases

## 1. Header
- Feature: `project-releases` (environments): git sync (per-project git repo config, SSH key, push flows/tables, pull), project releases (from git / from another project / rollback, diff plan, apply), project state (serialize + diff a project's flows/tables/connections/folders), project replace endpoint (`POST /v1/projects/:projectId/replace`).
- Author: spec agent: project-releases
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`). The working tree was on `feat/oss-ee-clean-room` (6f116be6a2), whose only additional tracked commit is docs. Untracked branch files (`ee-loader.ts`, `oss-ee/**`) were read from the working tree.

## 2. Sources consulted
All paths are repo-relative. "grep" means only matching lines were viewed.

| Path | Contribution |
| --- | --- |
| tmp/spec-agent-common.md | Clean-room rules, output format |
| packages/core/shared/src/lib/ee/git-repo/index.ts | `GitRepo`, `GitRepoWithoutSensitiveData`, `GitBranchType`, `GitPushOperationType`, push request union, `ConfigureRepoRequest` with slug/branch/remote-URL regexes |
| packages/core/shared/src/lib/automation/project-release/project-release.ts | `ProjectRelease` response type (incl. optional `importedByUser`) |
| packages/core/shared/src/lib/automation/project-release/project-release.request.ts | `ProjectReleaseType`, `CreateProjectReleaseRequestBody`, `DiffReleaseRequest`, `ListProjectReleasesRequest` |
| packages/core/shared/src/lib/automation/project-release/project-state.ts | `ProjectState`, `FlowState`, `TableState`, `FieldState`, `ConnectionState`, `FolderState`, operation unions, `DiffState`, `FlowProjectOperation`, `ProjectSyncPlan`, `FlowSyncError` |
| packages/core/shared/src/lib/automation/project-release/project-replace.ts | `ProjectReplaceRequest`, preflight error kinds, `PieceInstallFailure`, `ProjectReplaceResponse`, `PROJECT_REPLACE_SCHEMA_VERSION` |
| packages/core/shared/src/lib/ee/audit-events/index.ts (excerpts) | `PROJECT_RELEASE_CREATED`, `PROJECT_REPLACED` event names and payload schemas, summary text |
| packages/core/shared/src/lib/ee/audit-events/mock-event-builder.ts (excerpt) | Example payloads for both events |
| packages/core/shared/src/lib/ee/authn/access-control-list.ts | ADMIN and EDITOR both have READ/WRITE_PROJECT_RELEASE |
| packages/core/shared/src/lib/core/file/index.ts (excerpt) | `FileType.PROJECT_RELEASE` ("snapshot ... for release versioning and rollback. Kept indefinitely") |
| packages/core/shared/src/lib/automation/app-connection/app-connection.ts (excerpt) | `AppConnectionStatus.MISSING` |
| packages/core/shared/src/lib/automation/pieces/dto/piece-requests.ts (excerpt) | `AddPieceRequestBody` REGISTRY variant |
| packages/core/shared/src/lib/automation/tables/field.ts (excerpt), lib/management/template/template.ts (excerpt) | Field `data.options` shape; `TableTemplate` built from `TableState` |
| packages/core/shared/src/lib/management/project/project.ts, project-requests.ts (grep) | `project.releasesEnabled`, updatable via project update |
| packages/core/utils/src/lib/permission.ts (grep), activepieces-error.ts (excerpts) | `READ_PROJECT_RELEASE`/`WRITE_PROJECT_RELEASE`; `INVALID_GIT_CREDENTIALS {message}`; `INVALID_RELEASE_TYPE {message}` |
| packages/core/execution/src/lib/flows/operations/index.ts (grep) | Existence of `IMPORT_FLOW`, `LOCK_AND_PUBLISH`, `CHANGE_STATUS`, `CHANGE_FOLDER`, `UPDATE_TRIGGER` |
| .agents/features/ee-projects.md | Release workflow (plan, then apply, snapshot to File, record), memory lock, git sync summary, edition availability, quota-bypass note |
| .agents/features/ee-overview.md, ee-platform.md, license-keys.md, projects.md (grep) | Gating flag `environmentsEnabled`; `project.releasesEnabled` per-project flag |
| .agents/designs/project-replace-cli.md | Replace endpoint design: lock, preflight, apply order, no-op detection, status codes |
| docs/admin-guide/guides/project-releases.mdx | User-facing behaviour: sources, placeholders, push only published flows, rollback, permission, troubleshooting |
| docs/admin-guide/guides/project-replace-cli.mdx | Authoritative replace behaviour: lock/409, preflight/422, install/502, apply order, 200/207, audit rules, connections placeholders, idempotency |
| docs/admin-guide/guides/permissions.mdx (excerpt) | Git Sync rows in the role table |
| docs/endpoints/git-repos/*.mdx, docs/endpoints/project-releases/*.mdx, docs/docs.json (grep) | Public API pages: `POST /v1/git-repos`, `POST /v1/project-releases` |
| docs/openapi.json (paths/schemas containing git, release, replace) | `POST /v1/git-repos` 201 "Upsert", `git-repo` schema without `sshPrivateKey`; `POST /v1/project-releases` body/response, apiKey security |
| packages/web/src/features/project-releases/api/git-sync-api.ts, api/project-release-api.ts | Exact HTTP paths, methods, bodies, response types |
| packages/web/src/features/project-releases/hooks/git-sync-hooks.ts, hooks/project-release-hooks.ts | Query keys, gating on `environmentsEnabled`, push visibility rule |
| packages/web/src/features/project-releases/components/connect-git-dialog.tsx, push-to-git-dialog.tsx, published-tooltip.tsx, index.ts | Configure form, `INVALID_GIT_CREDENTIALS` handling, push bodies |
| packages/web/src/app/routes/project-release/index.tsx, apply-plan.tsx, view-release.tsx, selection-dialog.tsx, create-release-dialog/index.tsx, create-release-dialog/operation-change.tsx, push-everything-dialog/index.tsx, selection-release-dialog/project-dialog.tsx | List columns (`importedByUser`), diff then create flow, `selectedFlowsIds` = `plan.flows[].flow.id`, rollback, push everything |
| packages/web/src/app/components/project-settings/environment/index.tsx, release-card.tsx; project-settings/index.tsx (excerpt) | Environment tab, LockedFeatureGuard, releasesEnabled toggle |
| packages/web/src/app/components/project-layout/project-dashboard-layout-header.tsx (excerpt) | Releases nav visibility |
| packages/web/src/app/components/flow-actions-menu.tsx (excerpts), features/tables/components/ap-table-actions-menu.tsx (excerpts) | Push-to-git entry points and gating |
| packages/web/src/features/billing/components/features-status.tsx (excerpt), app/routes/project-routes.tsx (excerpt), lib/route-utils.ts (grep), features/projects/stores/project-collection.ts (grep) | Plan label, routes `/releases`, `/releases/:releaseId` |
| packages/server/api/test/integration/cloud/git-repos/git-repos.test.ts | Binding spec for git-repos endpoints |
| packages/server/api/test/integration/cloud/project-release/project-release.test.ts | Binding spec for project-releases endpoints |
| packages/server/api/test/integration/cloud/project-replace/project-replace.test.ts | Binding spec for replace |
| packages/server/api/test/unit/app/ee/projects/project-release/project-state/project-state.service.test.ts, diff/flow-diff.test.ts, diff/table-diff.test.ts, flow-apply.test.ts | Behaviour hints: normalisation, diff matching/ordering/equality, apply semantics (their ee/ imports were not followed) |
| packages/server/api/test/helpers/mocks/index.ts (excerpts), flow-generator.ts, table-generator.ts, db.ts, test-context.ts (grep) | Fixture shapes: `git_repo` and `project_release` rows, schema names used by `db.save` |
| packages/server/api/src/app/database/migration/postgres/1704503804056-AddGitRepoMigrationPostgres.ts, 1709151540095-add-slug-to-git-repo.ts, 1709753080714-AddMappingStateToGit.ts, 1711073772867-AddBranchTypeToGit.ts, 1734418823028-CreateProjectReleaseTable.ts, 1735262417593-AddExternalIdForFlow.ts, 1735267452262-AddEnvironmentsEnabled.ts, 1736813103505-RenameGitRepoPermission.ts, 1764867709704-UnifyCommunityWithEnterprise.ts (excerpts), 1795000000000-AddExternalIdToFolder.ts, 1746356907629-AddExternalIdForTablesAndFields.ts (grep) | Table/column/index/FK facts for `git_repo`, `project_release`, folder/table/field externalId |
| packages/server/api/src/app/database/postgres-connection.ts (grep of import lines) | Migration registration (already CE) |
| packages/server/api/src/app/ee-loader.ts (lines 1-20, 85-230) | Which licensed modules/entities are registered per edition |
| packages/server/api/src/app/app.ts (grep) | OpenAPI registry ids `git-repo`, `project-release`, ProjectReleaseEvent |
| packages/server/api/src/app/flows/flow/flow.controller.ts (excerpt), flow.entity.ts (grep), flow.service.ts (method list) | CE call site `gitRepoService(...).onDeleted` for flows; flow externalId NOT NULL |
| packages/server/api/src/app/tables/table/table.controller.ts (excerpt), table.service.ts (excerpts), table.entity.ts (grep), tables/field/field.service.ts (method list) | CE call sites `onDeleted` for tables and `projectStateService(log).getTableState`; `fieldService.createFromState` exists |
| packages/server/api/src/app/flows/folder/folder.entity.ts, folder.service.ts (excerpts) | Folder externalId column/index; `upsertByExternalId`, `deleteByExternalId`; CE upsert sets `externalId = id` |
| packages/server/api/src/app/app-connection/app-connection.controller.ts, app-connection-service/app-connection-service.ts (excerpts) | Placeholder connection creation (`NO_AUTH`, `MISSING`), placeholder upsert semantics |
| packages/server/api/src/app/pieces/piece-install-service.ts (excerpt) | `pieceInstallService(log).installPiece(platformId, AddPieceRequestBody)` (mocked by replace test) |
| packages/server/api/src/app/core/security/v2/authz/projectIdExtractor.ts, authorize.ts; core/security/authorization/common.ts (grep) | Project resource resolution (BODY/QUERY/PARAM/TABLE), 404 on table lookup miss, 403 on principal mismatch |
| packages/server/api/src/app/helper/error-handler.ts (excerpts) | Status mapping: FEATURE_DISABLED 402, AUTHORIZATION/PERMISSION_DENIED 403, ENTITY_NOT_FOUND 404, INVALID_GIT_CREDENTIALS 400, VALIDATION 409, default 400 |
| packages/server/api/src/app/project/project-service.ts, project-entity.ts (grep) | `releasesEnabled` default false, settable |
| packages/server/utils/src/memory-lock.ts; packages/server/utils/src/ap-version.ts (grep) | `memoryLock.acquire/tryAcquire`; `apVersionUtil` |
| packages/server/api/src/app/oss-ee/README.md, SPEC_TEMPLATE.md, specs/foundation.md, oss-ee-legacy.ts, authorization/*.ts (head), project-releases/project-releases.feature.ts, project-releases.entities.ts | Clean-room process, CE plan is fixed (all flags on), feature stub to fill |
| packages/cli/src/lib/commands/replace-project.ts, packages/cli/package.json, LICENSE | MIT CLI client of the replace endpoint: exact request construction and status-code handling (outside the enumerated list but MIT and not forbidden; LICENSE confirms) |
| Dockerfile (grep), packages/server/api/package.json (grep) | `git` + `openssh-client` in image; `simple-git` 3.36.0 already a dependency of api |
| packages/server/worker/src/lib/execute/jobs/ee/chat/execute-chat-agent.ts (grep hits only) | Irrelevant (local variable named projectState) |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, catted, or viewed through git history (`git show`/`log -p`/`diff`).

Disclosure of searches whose scope included forbidden paths. Each was a recursive grep over a parent directory, with forbidden paths removed from the output afterwards by `grep -v`. No forbidden-file content line was displayed. Later searches excluded the paths in the command itself, as the coordinator asked.
1. `grep -rlE "ProjectRelease|ProjectState|ProjectOperation|GitRepo|git-repo|ProjectSyncPlan|projectState|project-release|gitSync|git-sync|GIT_SYNC|ENVIRONMENTS|environmentsEnabled" packages/core/shared/src packages/web/src packages/server/api/test packages/server/api/src packages/server/worker docs .agents | grep -vE "packages/server/api/src/app/ee/|packages/ee/"`. The scope included `packages/server/api/src/app/ee/`, and the search printed file names only.
2. `grep -rn "releasesEnabled" web/src core/shared/src server/api/src server/api/test | grep -v "/app/ee/"`, run from `packages/`. The scope included `server/api/src/app/ee/`, and matching lines there were filtered out unseen.
3. `grep -rn -E "ee/projects/project-release|ee/projects/project-replace|git-sync" api/src worker/src api/test | grep -v "^api/src/app/ee/"`, run from `packages/server`. The scope included `api/src/app/ee/`, and those lines were filtered out unseen.
4. `grep -rln "memoryLock =" utils/src api/src | grep -v "/ee/"`, run from `packages/server`. The scope included `api/src/app/ee/`, and the search printed file names only.
5. `grep -rn "export const apVersionUtil" . | grep -v node_modules | head -2`, run from `packages/server`. The scope included `api/src/app/ee/`. The only output was `./utils/src/ap-version.ts:32`.
6. `grep -rn "PIECE_VERSION_MISMATCH" api/src api/test ../core ../web/src ../cli/src | grep -v "/ee/"`, run from `packages/server`. The scope included `api/src/app/ee/`, and output was filtered.

Three other attempts with `--include=*.ts` failed under zsh glob expansion ("no matches found"), so they never ran. `ls packages` showed the directory name `ee`.

EE symbols and modules seen only in import lines of MIT files (targets never opened):
- `gitRepoService` from `ee/projects/project-release/git-sync/git-sync.service`. It is imported by flows/flow/flow.controller.ts and tables/table/table.controller.ts.
- `projectStateService` from `ee/projects/project-release/project-state/project-state.service`. It is imported by tables/table/table.service.ts and by unit tests.
- `projectDiffService` from `.../project-state/project-diff.service` (unit tests).
- `projectStateHelper` from `.../project-state/project-state-helper` (unit test mock).
- `GitRepoEntity` from `.../git-sync/git-sync.entity` and `gitRepoModule` from `.../git-sync/git-sync.module` (ee-loader.ts).
- `ProjectReleaseEntity` from `ee/projects/project-release/project-release.entity` and `projectReleaseModule` from `.../project-release.module` (ee-loader.ts).
- `projectReplaceModule` from `ee/projects/project-replace/project-replace.module` (ee-loader.ts).
- `rbacService` from `ee/authentication/project-role/rbac-service` and `projectMemberService` (core/security/v2/authz/authorize.ts; owned by other features).
- Directory names in `.agents/features/ee-projects.md`: `ee/project-release/`, `ee/git-sync/`.

## 4. Behavioural spec

### 4.1 Gating, scoping, permissions (all endpoints)
- **Plan flag:** every endpoint below requires `platform.plan.environmentsEnabled`. If it is false, throw `ErrorCode.FEATURE_DISABLED`, which returns HTTP 402 (`platformMustHaveFeatureEnabled((p) => p.plan.environmentsEnabled)` from oss-ee/authorization). Integration tests assert 402 for `GET /v1/project-releases` and for replace. Community's fixed plan has the flag on, so in CE the gate always passes.
- `project.releasesEnabled` is a web-only toggle for the Releases nav tab. Tests always set it true, and no MIT source shows the server enforcing it. Assumption: the server does not check it.
- **Permissions:** `Permission.READ_PROJECT_RELEASE` / `WRITE_PROJECT_RELEASE`. Migration 1736813103505 renamed `READ_GIT_REPO`→`READ_PROJECT_RELEASE` and `WRITE_GIT_REPO`→`WRITE_PROJECT_RELEASE`, so git-repo operations use the same pair. ADMIN and EDITOR default roles have both; VIEWER has neither (access-control-list.ts).
- **Principals:** USER and SERVICE (platform API key) for git-repos and project-releases. The openapi security entries are `apiKey`, and the tests use an API key on `GET /v1/git-repos` and `POST /v1/project-releases`. Replace is SERVICE only.
- Project scoping uses the CE `securityAccess.project(...)` resource kinds. A TABLE lookup miss gives 404 `ENTITY_NOT_FOUND`. A principal without access to the resolved project gives 403. A SERVICE key for an unknown `projectId` gives 404, which the release test asserts.
- Every DB query filters by `projectId` (data-isolation rule).

### 4.2 Git repo endpoints (prefix `/v1/git-repos`)
Response objects never include `sshPrivateKey`: return `GitRepoWithoutSensitiveData` (OpenAPI id `git-repo`, already registered in app.ts).

| Method & path | Project resource | Permission | Request | Response |
| --- | --- | --- | --- | --- |
| `GET /v1/git-repos` | QUERY `projectId` | READ_PROJECT_RELEASE | query `{ projectId: string }` | 200 `SeekPage<GitRepoWithoutSensitiveData>`: 0 or 1 items (`projectId` is unique), `next`/`previous` null |
| `POST /v1/git-repos` | BODY `projectId` | WRITE_PROJECT_RELEASE | `ConfigureRepoRequest` | **201** `GitRepoWithoutSensitiveData` |
| `DELETE /v1/git-repos/:id` | TABLE `git_repo` by `id` | WRITE_PROJECT_RELEASE | — | **204** empty |
| `POST /v1/git-repos/:id/push` | TABLE `git_repo` by `id` | WRITE_PROJECT_RELEASE | `PushGitRepoRequest` | 2xx, empty body. The web expects `void`; recommend 200. |

Configure (`POST`) rules:
- It is an upsert keyed by `projectId` (OpenAPI: "Upsert a git repository information for a project"). If a row exists for the project, update `remoteUrl`, `branch`, `branchType`, `sshPrivateKey`, `slug`; otherwise insert with `apId()`.
- Validation comes from the shared schema regexes and returns 400 on failure:
  - slug: `^(?!\.{1,2}$)[A-Za-z0-9._-]{1,128}$`
  - branch: `^(?!-)[A-Za-z0-9._/-]{1,255}$`
  - remoteUrl: `^git@[A-Za-z0-9.-]+:[A-Za-z0-9._/-]+(\.git)?$` (SSH only)
  - `sshPrivateKey` min length 1
- The test lists exact accepted and rejected values: path traversal, `--upload-pack=...`, `-M`, `https://`, `file://`, `ext::`, spaces and null bytes are all rejected. Messages are the existing i18n keys `formErrors.invalidGitRepo*`.
- **Configure must not fail because the remote is unreachable or the key is invalid.** The tests post `remoteUrl: git@<faker url>` and `sshPrivateKey: <random noun>` and expect 201. Assumption: no remote contact at configure time.
- A user who cannot access the target project gets 403 (test: a platform MEMBER configuring another user's project).

Delete: removes the row. A platform MEMBER without access gets 403 (test).

### 4.3 Git operations (push, pull, delete hook)
External service: an SSH git remote, using the git CLI. `git` and `openssh-client` are in the Docker image and `simple-git` is already an api dependency. This is SSH, not HTTP, so the safe-http rule does not apply. It still must never pass user values to git as options:
- Use `--` separators.
- Resolve `<slug>` paths and assert they stay inside the working directory.
- Write the private key to a temporary 0600 file and use it via `GIT_SSH_COMMAND` with `IdentitiesOnly=yes`. Host-key checking is an open question.
- Work in a fresh temp checkout of `branch` that is always cleaned up.

Docs say the key must have an empty passphrase and end with a newline. Recommend appending the newline if it is missing.

Failure mapping: a git clone, fetch or push failure caused by auth, a missing branch or an unreachable host throws `ErrorCode.INVALID_GIT_CREDENTIALS` with `params.message` = the git error text (400). The web displays that message.

**Repository layout.** Not visible in any MIT source; this is an assumption. Everything lives under the folder `<slug>/` on `branch`:
- `<slug>/flows/<flow.externalId>.json` holds a `FlowState`.
- `<slug>/tables/<table.externalId>.json` holds a `TableState`.
- `<slug>/connections/<externalId>.json` holds a `ConnectionState`.
- `<slug>/folders/<externalId>.json` holds a `FolderState`.

All files are pretty-printed JSON. Reading the repo into a `ProjectState` parses every `*.json` file in those folders. Files that fail to parse are skipped and logged. A missing folder means an empty list.

**Push** (`POST /v1/git-repos/:id/push`; all types require `commitMessage` min 1). Each request makes one commit and pushes it to `branch`. If nothing changed, it succeeds without committing.
- `PUSH_FLOW { externalFlowIds }`: for each id, find the flow in the repo's project by `externalId` and write its state. Docs and web say only published flows can be pushed: the web enables the action only when `publishedVersionId !== null` and `version.state === LOCKED`. Use the published version. Assumption: unknown or unpublished ids fail the whole push with `VALIDATION` and nothing is written.
- `DELETE_FLOW { externalFlowIds }`: delete those flow files.
- `PUSH_TABLE { externalTableIds }`: write the `TableState` of each table (by externalId). `DELETE_TABLE` deletes those files.
- `PUSH_EVERYTHING`: write the full project state. The web tooltip says "all published flows, connections, and tables"; folders are included under the assumed layout. Unpublished flows are skipped. Files for entities no longer in the project are removed so that the repo mirrors the project.
- Assumption: a push to a repo whose `branchType` is `PRODUCTION` is rejected with `VALIDATION`. The web only offers push when the branch type is `DEVELOPMENT`.
- Commit author: recommend the acting user's name and email when the principal is a USER, otherwise a fixed service identity.

**Pull** is the GIT release source: read `<slug>/` on `branch` into a `ProjectState`. It is used by diff and create with `type: GIT`.

**`onDeleted` hook.** CE calls this before deleting a flow or table (see 4.8): `{ type: DELETE_FLOW | DELETE_TABLE, externalId, userId, projectId, platformId, log }`.
- If the project has a git repo, the platform has `environmentsEnabled`, and `branchType === DEVELOPMENT`, delete that one file and commit/push.
- Otherwise do nothing. It must be a fast no-op when no repo is configured, which is the common CE case.
- Assumption: git failures here are logged and swallowed so they never block the delete.

Concurrency: serialise git operations per repo id. CLAUDE.md asks for `distributedLock` in multi-server setups; memory lock is acceptable for single-node.

### 4.4 Project state (serialization)
"Project state of project P" is a `ProjectState`:
- `flows`: every flow in P as a `FlowState` (= `PopulatedFlow`), normalised (see below). Use the published version if the flow has one, otherwise its latest version. This is an assumption; the release integration test creates a release from a project whose only flow is an unpublished draft and expects 200.
- `connections`: app connections whose `projectIds` contain P, as `{ externalId, pieceName, displayName }`.
- `tables`: every table in P with its fields, through `getTableState`.
- `folders`: P's folders with non-null `externalId`, as `{ externalId, displayName, displayOrder }`.

**Normalisation contract** (unit tests are hints; `table.service.ts` is a CE call site):
- `getFlowState(flow) → Promise<FlowState>`:
  - parse/strip to the `FlowState` schema, so unknown properties are removed;
  - default a missing `operationStatus` to `FlowOperationStatus.NONE` (flows stored in git before that field existed);
  - run the CE flow-version migrations (`src/app/flows/flow-version/migrations`, `flowMigrations.apply`) on `version`.
- `getTableState(populatedTable) → TableState` (synchronous): `{ id, name, externalId, fields: [{ name, type, data, externalId }], status, trigger }`, with unknown properties stripped. `data` is `{ options }` for STATIC_DROPDOWN fields and `null` otherwise.

### 4.5 Diff (current state vs new state)
Inputs: `currentState` (the project being changed) and `newState` (the source). Output is a `DiffState { flows: ProjectOperation[], connections: ConnectionOperation[], tables: TableOperation[] }`. Operations hold the **same object references** that were passed in (unit tests use `toBe`).

**Flows**, matched by `externalId` on both sides:
- in current only → `DELETE_FLOW { flowState: current }`
- in new only → `CREATE_FLOW { flowState: new }`
- in both and different → `UPDATE_FLOW { flowState: current, newFlowState: new }`
- equal → no operation.

Output order: all DELETEs, then all CREATEs, then all UPDATEs (exact order asserted).

Flow equality is a deep comparison that ignores key order. It must ignore identity and metadata: `id`, `created`, `updated`, `projectId`, `folderId`, `status`, `operationStatus`, `publishedVersionId`, `version.id`, `version.flowId`, `version.created`/`updated`/`updatedBy`/`state`. It must compare version content: at least `version.displayName` and the whole `version.trigger` tree, including every step's `settings`. A change in piece version alone (patch or major) is a change. Recommend also ignoring per-step `lastUpdatedDate`, `valid`, and derived `connectionIds`/`agentIds`.

**Tables**, matched by `externalId`:
- current only → `DELETE_TABLE`
- new only → `CREATE_TABLE`
- in both and different → `UPDATE_TABLE { tableState: current, newTableState: new }`.

Output order is not asserted. Equality compares `name` and `fields` (each `{name, type, externalId, data}`, key-order-insensitive). It ignores `id`, which differs across projects. It compares `status`/`trigger` only when both sides are non-null. The tests compare a state that has `status: ENABLED` against one with no status and expect no diff, and the CLI sends `status: null, trigger: null`. Any added, removed or changed field, including dropdown options, is a change.

**Connections**, matched by `externalId`:
- new only → `CREATE_CONNECTION { connectionState: new }`
- both, with different `displayName` → `UPDATE_CONNECTION { connectionState: current, newConnectionState: new }`. The UI shows "renamed to".
- Connections are never deleted.

**Missing lists:** if `newState.tables`, `connections` or `folders` is `undefined` (old release files), produce **no** operations for that kind. Do not delete everything. If the current side is undefined, treat it as `[]`. This is an assumption made for safety.

### 4.6 Project releases endpoints (prefix `/v1/project-releases`)
Entity `project_release`; response type `ProjectRelease` (OpenAPI id `project-release`).

| Method & path | Project resource | Permission | Request | Response |
| --- | --- | --- | --- | --- |
| `GET /v1/project-releases` | QUERY `projectId` | READ_PROJECT_RELEASE | `ListProjectReleasesRequest` `{ projectId, cursor?, limit? (default 10) }` | 200 `SeekPage<ProjectRelease>`, newest first, each with `importedByUser` populated when `importedBy` is set |
| `GET /v1/project-releases/:id` | TABLE `project_release` | READ_PROJECT_RELEASE | — | 200 `ProjectRelease` with `importedByUser`; 404 if not found; 403 if the caller cannot access its project |
| `POST /v1/project-releases/diff` | BODY `projectId` | WRITE_PROJECT_RELEASE (assumption; diff of PROJECT type reveals another project's flow names) | `DiffReleaseRequest` | 200 `ProjectSyncPlan` |
| `POST /v1/project-releases` | BODY `projectId` | WRITE_PROJECT_RELEASE | `CreateProjectReleaseRequestBody` | **200** `ProjectRelease`. The integration test asserts `StatusCodes.OK`; OpenAPI says 201, and the test wins. |
| `DELETE /v1/project-releases/:id` | TABLE `project_release` | WRITE_PROJECT_RELEASE | — | 204. The web client has this but no UI calls it; assumption: delete the row, and its file cascades or is deleted. |

`importedByUser` is `UserWithMetaInformation` (the web reads `email`, `firstName`, `lastName`).

**Resolving the new (source) state by `type`:**
- `GIT`: the project's git repo, pulled (4.3). If no repo is configured, return `ENTITY_NOT_FOUND` (404), entityType `git_repo` (assumption).
- `PROJECT`: the project state of `targetProjectId`. Despite its name, this is the *source* project being copied *into* `projectId`. `targetProjectId` must exist **and** belong to the caller's platform; otherwise return **403** `AUTHORIZATION`. Tests assert 403 both for another platform's project and for a non-existent id, on create and on diff. Assumption: USER principals must also have READ_PROJECT_RELEASE on the target project.
- `ROLLBACK`: the `ProjectState` stored in the file of `projectReleaseId`. The release must belong to `projectId`, otherwise 404 (assumption). Old files may lack `connections`/`tables`/`folders` (see 4.5).

**Diff endpoint:** compute `DiffState(current = state of projectId, new = source)` and map it to a `ProjectSyncPlan`:
- `flows` become `FlowProjectOperation`:
  - CREATE: `flow = { id: new.id, displayName: new.version.displayName }`
  - UPDATE: `flow = { id: current.id, displayName: current.version.displayName }`, `targetFlow = { id: new.id, displayName: new.version.displayName }` (the UI shows `targetFlow.displayName`)
  - DELETE: `flow = { id: current.id, displayName: current.version.displayName }`
- `connections` and `tables` pass through unchanged.
- `errors: FlowSyncError[]`. Assumption: always empty at plan time.

**Create (apply) endpoint:**
1. Take a per-project lock (`.agents/features/ee-projects.md`: "uses memory lock to prevent concurrent releases"). Assumption: the key is `project-release:<projectId>` and the acquire blocks.
2. Resolve the source state and compute the diff exactly as above.
3. Filter flow operations by `selectedFlowsIds`. `null` means all. Otherwise keep an operation only if the plan `flow.id` it would have (CREATE: new id; UPDATE/DELETE: current id) is in the list. The web sends `Array.from(selectedChanges)` of `plan.flows[].flow.id`. Table and connection operations are always applied whole; the UI offers no table selection.
4. Apply the operations (4.7).
5. Serialise the project state of `projectId` **after** apply as JSON. Store it through the CE file service with `FileType.PROJECT_RELEASE`, `platformId`, and `projectId`. Assumption: post-apply state, so "rollback to release X" restores the project as it was right after X.
6. Insert the `project_release` row: `name`, `description`, `type`, `projectId`, `fileId`, and `importedBy` = user id for USER principals or null for SERVICE.
7. Emit audit event `ApplicationEventName.PROJECT_RELEASE_CREATED` (`project.release.created`) with `data.release = { name, description, type, projectId, importedByUser? }` through the CE application-events user-event path.
8. Return the release.

The release is created even when the diff is empty. The UI blocks that case, but the integration test's PROJECT release has no material changes and expects 200.

### 4.7 Apply semantics (releases; flows rules reused by replace)
Operations run sequentially. Order across kinds (assumption): connections, then tables, then flows, so that flows' references resolve.
- **Flows** (unit-test hints):
  - `CREATE_FLOW`: create a flow in the project that keeps the source `externalId` and imports the state's version. Then republish it with status **ENABLED**.
  - `UPDATE_FLOW`: replace the existing flow's (`flowState.id`) version content with `newFlowState`. Then republish with the **current flow's original status** (`flowState.status`).
  - `DELETE_FLOW`: delete flow `flowState.id` in the project, with no republish.
  - A create, update or delete error aborts the whole apply and propagates. Earlier operations stay applied, there is no transaction, and no release row is written.
  - A republish failure (validation or publish error) is collected as a `FlowSyncError { flowId, message }`, logged, and does **not** abort.
  - Unknown operation types are skipped.
  - Active-flow quota checks are not applied on this path (ee-projects.md notes that this path bypasses them).
- **Tables:**
  - `CREATE_TABLE`: create the table with `name` and `externalId`, its fields from `FieldState` (CE `fieldService.createFromState`), and status/trigger when non-null.
  - `UPDATE_TABLE`: rename; add, update and delete fields matched by field `externalId`; set status/trigger when non-null.
  - `DELETE_TABLE`: delete the table.
  - Row data is never copied.
- **Connections:**
  - `CREATE_CONNECTION`: create a **placeholder** project connection (`externalId`, `pieceName`, `displayName`, scope PROJECT, `projectIds: [projectId]`, type NO_AUTH, status `MISSING`). This matches the existing CE placeholder path in app-connection.controller.ts. Docs: "New connections ... are placeholders and need to be reconnected".
  - `UPDATE_CONNECTION`: update `displayName` only. Secrets never move.
- **Folders** (releases): `DiffState` has no folders, so releases do not change folders. When a created or updated flow's `folderId` matches a destination folder `externalId`, put the flow in that folder; otherwise leave it unfiled (assumption).

### 4.8 Project replace endpoint
`POST /v1/projects/:projectId/replace`. Allowed principal: **SERVICE only** (platform API key). Project resource: PARAM `projectId`. The key's platform must own the project, otherwise 403 (test). Gated by `environmentsEnabled` (402). Body: `ProjectReplaceRequest` (`schemaVersion` literal 1; a different value fails body validation with 400). The endpoint is not in openapi.json; recommend hiding it or adding it to OpenAPI.

Pipeline (docs, binding where the tests assert):
1. **Lock:** `memoryLock.tryAcquire(\`project-replace:${projectId}\`)` from `@activepieces/server-utils`. The test holds this exact key with `memoryLock.acquire`, so it must be this in-process lock and this key. If the lock is held, return **409** with body `{ "error": "REPLACE_IN_PROGRESS" }`; the design doc adds an optional `retryAfter`. Release the lock in `finally`.
2. **Preflight** collects all errors with no writes. On any error, return **422** with `ProjectReplacePreflightFailure` `{ errors: ProjectReplacePreflightError[] }`.
   - `AP_VERSION_MISMATCH { sourceVersion, destVersion, message }` unless the source and destination share the same semver major **and** `dest >= source`. The destination version is the current release (`apVersionUtil.getCurrentRelease()`). Test: `99.0.0` gives 422; `0.0.1` passes. Per packages/server/CLAUDE.md, `UNKNOWN_VERSION` (`'0.0.0'`) means the version read failed. If either side is `'0.0.0'`, fail closed with `AP_VERSION_MISMATCH` and never treat it as a real release.
   - `CONNECTION_PIECE_MISMATCH { externalId, expectedPieceName (source), foundPieceName (dest) }` for each source connection whose externalId already exists in the destination project with a different `pieceName`.
   - `PIECE_VERSION_MISMATCH` is defined in shared, but its trigger is unclear (see section 6).
3. **Install phase:** for each `requiredPieces` entry not already installed on the destination at exactly `name@version`, call `pieceInstallService(log).installPiece(platformId, { packageType: REGISTRY, scope: PLATFORM, pieceName, pieceVersion })` from `src/app/pieces/piece-install-service`. The test mocks that module path and signature.
   - Attempt every install.
   - If any fail, return **502** `{ failures: PieceInstallFailure[] }` (`pieceName`, `version`, `pieceType`, `message`). No other writes happen.
   - Successful installs go into `piecesInstalled: InstalledPiece[]`, which lists only pieces actually installed in this run.
4. **Apply:** compute ops by externalId against the destination project.
   - Order: connections create/update, folders create/update, tables create/update, flows create/update, then deletes in reverse (flows, tables, folders). Connections are never deleted.
   - CREATE always writes. UPDATE first runs the 4.5 equality check (folders compare `displayName` + `displayOrder`): if equal, count `*Unchanged` and skip. DELETE always writes.
   - Folders use the CE `folderService.upsertByExternalId` / `deleteByExternalId`.
   - Connections: a new one becomes a MISSING placeholder (`connectionsCreated`). A `displayName` change counts as `connectionsUpdated`; otherwise `connectionsUnchanged`.
   - Flows use 4.7 rules. Republish failures are logged and are **not** item failures: the multi-entity test expects `failed: []`.
   - The flow fixture has a trigger named `trigger` and no `nextAction`, and must create successfully.
   - **Per-item errors** become `failed[]` entries `{ kind: 'flow'|'table'|'folder'|'connection', externalId, op: CREATE|UPDATE|DELETE, error }`, and processing continues. A DB unique violation counts as per-item: the test creates two folders with the same `displayName`, expects one created, one `failed` with `kind: 'folder', op: 'CREATE'`, and status 207.
   - Systemic errors (e.g. DB unavailable) abort with 5xx.
   - There is no wrapping transaction, by design.
5. `connectionsAwaitingAuthorization`: every request connection whose destination connection is in status `MISSING` after apply, as `{ externalId, pieceName, displayName }`.
6. **Audit:** emit `PROJECT_REPLACED` (`project.replaced`) with `data = { sourceActivepiecesVersion, applied, failedCount, outcome: 'SUCCESS' | 'PARTIAL_FAILURE', durationMs }`, only when the apply phase ran. Lock contention, preflight failures and install failures are not audited.
7. **Response:** `ProjectReplaceResponse { applied, failed, connectionsAwaitingAuthorization, piecesInstalled, durationMs }`. Return **200** if `failed` is empty, **207** otherwise. An empty request against an empty project returns 200 with all counts 0.

Folder fixture rows exist in `folder` with `(projectId, externalId)` (test reads them back). Re-running with the same payload must report everything unchanged (idempotency test).

### 4.9 DB tables
No new migrations are needed: both tables already exist in CE through `1764867709704-UnifyCommunityWithEnterprise` (COMMUNITY only), and in EE/Cloud through the earlier migrations listed. Entity schema names must be **`git_repo`** and **`project_release`**: tests call `db.save('git_repo' | 'project_release', ...)` and the authz TABLE lookup uses the schema name. Register both in `projectReleasesEntities`.

`git_repo` (sources: 1704503804056, 1709151540095, 1711073772867, 1735262417593 drops `mapping`; 1764867709704 is the CE equivalent):

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | varchar(21) | no | PK |
| created, updated | timestamptz | no | default now() |
| projectId | varchar(21) | no | UNIQUE (`REL_5b59d96420074128fc1d269b9c`) + unique index `idx_git_repo_project_id`; FK `fk_git_repo_project_id` → project(id) ON DELETE CASCADE |
| remoteUrl | varchar | no | |
| branch | varchar | no | |
| branchType | varchar | no | default `'DEVELOPMENT'`; values `GitBranchType` |
| sshPrivateKey | varchar | yes | Fixture stores plaintext; never returned |
| slug | varchar | no | |

`project_release` (sources: 1734418823028; 1764867709704):

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | varchar(21) | no | PK |
| created, updated | timestamptz | no | default now() |
| projectId | varchar | no | index `idx_project_release_project_id`; FK `fk_project_release_project_id` → project(id) CASCADE |
| name | varchar | no | |
| description | varchar | yes | |
| importedBy | varchar(21) | yes | FK `fk_project_release_imported_by` → user(id) ON DELETE SET NULL |
| fileId | varchar | no | FK `fk_project_release_file_id` → file(id) ON DELETE CASCADE |
| type | varchar | no | `ProjectReleaseType` |

Related existing columns used: `flow.externalId` NOT NULL; `table.externalId`, `field.externalId` NOT NULL (1746356907629); `folder.externalId` nullable with unique partial index `idx_folder_project_id_external_id` (1795000000000); unique `(projectId, displayName)` on folder (entity); `project.releasesEnabled` boolean default false (1735267452262).

### 4.10 CE call sites that need this feature's interface
| CE file | Symbol used today | Expected behaviour |
| --- | --- | --- |
| src/app/flows/flow/flow.controller.ts (DELETE `/:id`) | `gitRepoService(log).onDeleted({ type: GitPushOperationType.DELETE_FLOW, externalId, userId, projectId, platformId, log })`, awaited before `flowService.delete` | 4.3 hook; must not throw when no repo is configured |
| src/app/tables/table/table.controller.ts (DELETE `/:id`) | same, with `DELETE_TABLE` | same |
| src/app/tables/table/table.service.ts (`getTemplate`) | `projectStateService(log).getTableState(populatedTable): TableState` (sync) | 4.4; its output is spread into `TableTemplate` |
| src/app/ee-loader.ts | `GitRepoEntity`, `gitRepoModule`, `ProjectReleaseEntity`, `projectReleaseModule`, `projectReplaceModule` (CLOUD/ENTERPRISE) | CE: `projectReleasesFeature.register({ app })` registers the git-repos, project-releases and replace routes; `projectReleasesEntities` provides `git_repo` and `project_release` |
| src/app/app.ts | OpenAPI registry for `GitRepoWithoutSensitiveData` (`git-repo`), `ProjectRelease` (`project-release`), `ProjectReleaseEvent` | already CE; keep schema ids |

### 4.11 Web UI gating (for reference; no web changes required)
- Project Settings → "Environment" tab: shown when the user has READ_PROJECT_RELEASE. Its content sits behind `LockedFeatureGuard featureKey="ENVIRONMENT"`, which is locked when `!platform.plan.environmentsEnabled`. The tab shows the repo URL, branch and folder; Connect (`ConnectGitDialog`) or Disconnect; and the `ReleaseCard` toggle for `project.releasesEnabled` (CE project update).
- The "Releases" nav tab shows when `project.releasesEnabled && READ_PROJECT_RELEASE && !embedded`. Routes: `/releases` and `/releases/:releaseId`.
- The git-sync query (`GET /v1/git-repos`) runs only when `platform.plan.environmentsEnabled` is true; `ApplyButton` runs it whenever a project id exists.
- "Push to Git" (flow menu and table menu) and "Push Everything" appear only when a repo exists with `branchType === DEVELOPMENT` and the user has WRITE_PROJECT_RELEASE. For flows, the flow must also be published and its version LOCKED.
- "Create Release" (From Git / From Project) and per-row Rollback require WRITE_PROJECT_RELEASE. "From Git" opens Connect Git instead when no repo exists.
- The billing feature list labels `environmentsEnabled` as "Team Collaboration via Git".
- No `ApEdition` checks exist in these web files.

## 5. Tests used as spec
Integration tests (binding). All live under `test/integration/cloud/` and must pass under CE once their imports are repointed. Under CE's fixed plan (all flags on), the cases that assert 402 when `environmentsEnabled: false` cannot pass unless the CE test harness honours the per-test plan; keep them in the cloud suite.
- `git-repos/git-repos.test.ts`:
  - create 201 without `sshPrivateKey`, with the expected fields;
  - 403 when creating for a project the user cannot access;
  - delete 204, and 403 for a user without access;
  - list 200 with exactly the project's repo, no `sshPrivateKey`;
  - list 403 for an API key or user asking about a project on another platform;
  - slug, branch and remoteUrl accept/reject tables (400 vs 201).
- `project-release/project-release.test.ts`:
  - create with a random `projectId` via API key returns 404;
  - PROJECT-type create returns **200**;
  - list returns ≥1 / empty, and pagination with `limit=2` returns ≤2;
  - get by id returns 200, and 404 when missing;
  - cross-project get returns 403;
  - `environmentsEnabled:false` returns 402;
  - create or diff with a `targetProjectId` from another platform returns 403, and a non-existent `targetProjectId` on create returns 403.
- `project-replace/project-replace.test.ts`:
  - empty mirror returns 200 with zeros and a numeric `durationMs`;
  - plan disabled returns 402;
  - foreign-platform key returns 403;
  - version `99.0.0` returns 422 `AP_VERSION_MISMATCH`;
  - an install failure returns 502 with `failures[0]` fields;
  - placeholder connection creation and `connectionsAwaitingAuthorization`;
  - 422 `CONNECTION_PIECE_MISMATCH` payload;
  - folder create, update (`displayName`/`displayOrder`), delete and idempotent "unchanged";
  - 409 `{error:'REPLACE_IN_PROGRESS'}` with `memoryLock` key `project-replace:<id>`;
  - `piecesInstalled` on a successful (mocked) install;
  - flows, tables and folders created in one request with `failed: []`;
  - 207 with a folder unique-constraint failure.
  - The test needs `setupTestEnvironment({ fresh: true })` and mocks `src/app/pieces/piece-install-service`, so the implementation must import `pieceInstallService` from that module.

Unit tests (hints only; their ee/ imports cannot be ported as-is):
- `project-state.service.test.ts`: `getFlowState` strips extra properties and defaults `operationStatus` to NONE; `getTableState` strips extra properties.
- `diff/flow-diff.test.ts`: match by externalId; DELETE/CREATE/UPDATE ordering; ignore metadata and key order; detect piece-version changes.
- `diff/table-diff.test.ts`: match by externalId; ignore `id` and key order; detect field and dropdown-option changes; missing status/trigger is not a change.
- `flow-apply.test.ts`:
  - CREATE then republish with ENABLED; UPDATE then republish preserving the old status; DELETE by current id with no republish;
  - create/update/delete errors propagate; republish errors do not;
  - sequential execution; unknown operation types are skipped.
  - Recommend porting these as new unit tests against the clean-room services.

## 6. Open questions and assumptions
1. **Git repo file layout** (`<slug>/flows|tables|connections|folders/<externalId>.json`). No MIT source shows it. Repos written by the licensed implementation may not be readable, and vice versa. If compatibility with existing customer repos matters, it needs a non-clean-room decision, such as inspecting a real repo produced by the product as user data.
2. Configure performs **no** remote validation (required by tests). `INVALID_GIT_CREDENTIALS` is raised by push and pull instead.
3. `sshPrivateKey` storage: plaintext varchar, matching the fixture and column. Alternative: encrypt with CE `encryptUtils`, at the risk of being unable to read rows written earlier. Recommend plaintext now and a follow-up for encryption at rest.
4. SSH host-key policy: recommend `StrictHostKeyChecking=accept-new` with a throwaway known_hosts file per operation.
5. Push to a PRODUCTION repo is rejected (`VALIDATION`). Push of unpublished or unknown flows fails the whole push.
6. The `onDeleted` hook swallows git errors and is a no-op unless the repo is DEVELOPMENT and the plan is enabled.
7. Project state uses the published version when one exists, else the latest draft. Git push uses published versions only.
8. Release snapshot = project state **after** apply. Tables and connections are always fully applied; only flows are selectable.
9. Diff endpoint permission is WRITE_PROJECT_RELEASE. A PROJECT source additionally requires READ_PROJECT_RELEASE on the source project for USER principals.
10. A missing git repo on a GIT diff or create returns 404. Rollback with a `projectReleaseId` from another project returns 404.
11. `ProjectSyncPlan.errors` is always `[]`.
12. `INVALID_RELEASE_TYPE` (400) exists in shared but has no known trigger. Reserve it for internal "unsupported type" paths.
13. `PIECE_VERSION_MISMATCH`: the docs say it means "the destination already has the piece at a different version". The install phase installs exact versions side by side, so recommend not emitting it in v1. It is kept in the union.
14. Replace flow status: reuse the release rules (create → ENABLED, update → keep destination status) rather than mirroring source `status`.
15. Replace flow → folder mapping: a source `flow.folderId` is matched to a destination folder `externalId` (CE sets `externalId = id` on folder creation), otherwise the flow stays unfiled.
16. Per-item vs systemic replace errors: ActivepiecesError and DB integrity violations (SQLSTATE class 23) are per-item; everything else aborts with 500.
17. Release lock: per-project memory lock as documented. CLAUDE.md prefers `distributedLock` for multi-server. The replace lock **must** be `memoryLock` for the test.
18. `project.releasesEnabled` is not enforced server-side.
19. Placeholder connections: CE `appConnectionService.upsert` resolves the piece version from installed metadata when none is given. The implementation must make sure placeholder creation works for pieces the destination may not have installed (`@activepieces/piece-slack` in the test).

## 7. Implementation notes

**Implementer sources**
- Spec and decisions: `oss-ee/specs/project-releases.md`, `oss-ee/specs/_orchestrator-decisions.md`, `oss-ee/README.md`, `oss-ee/FEATURES.md`, `oss-ee/oss-ee-legacy.ts`, `oss-ee/oss-ee.module.ts`, `oss-ee/oss-ee-entities.ts`, `oss-ee/oss-ee-feature.ts`, `oss-ee/authorization/oss-ee-authorization.ts`, `oss-ee/platform/platform-plan.entity.ts`, `oss-ee/flags/*` (head).
- Shared types: `packages/core/shared/src/lib/automation/project-release/*`, `lib/ee/git-repo/index.ts`, `lib/ee/audit-events/index.ts` (excerpts), `lib/automation/tables/{table,field}.ts`, `tables/dto/tables.dto.ts`, `app-connection/dto/upsert-app-connection-request.ts` (excerpt), `pieces/dto/piece-requests.ts` (excerpt); `packages/core/execution/src/lib/flows/{flow.ts,operations/index.ts,dto/create-flow-request.ts}`; `packages/core/utils/src/lib/{try-catch,object-utils,activepieces-error}.ts`.
- CE server code: `app.ts`, `ee-loader.ts` (import lines and registration), `database/database-connection.ts`, `database/database-common.ts`, `database/migration/postgres/1764867709704-*` (git_repo / project_release excerpts), `helper/{hooks-factory,application-events}.ts`, `helper/pagination/*`, `core/db/repo-factory.ts`, `core/security/authorization/{common,fastify-security}.ts`, `core/security/v2/authz/authorize.ts` (head), `flows/flow/{flow.controller,flow.service,flow.repo}.ts`, `flows/flow-version/{flow-version.service.ts,migrations/index.ts}`, `flows/folder/*`, `tables/table/*`, `tables/field/field.service.ts`, `app-connection/{app-connection.controller.ts,app-connection-service/*}`, `file/file.service.ts`, `project/project-service.ts`, `user/user-service.ts`, `pieces/piece-install-service.ts`, `pieces/metadata/piece-metadata-service.ts`, `packages/server/utils/src/{memory-lock,ap-version}.ts`, `packages/server/CLAUDE.md`.
- Tests/helpers: `test/integration/cloud/{git-repos,project-release,project-replace}/*.test.ts`, `test/unit/app/ee/projects/project-release/project-state/**` (test files only), `test/helpers/{flow-generator,mocks/index.ts,...}`.

**Files created or changed**
- Created in `oss-ee/project-releases/`: `project-releases.entities.ts` (git_repo, project_release), `project-releases.feature.ts`, `git-sync/{git-cli,git-sync.service,git-sync.module}.ts`, `project-release/{project-release.service,project-release.module}.ts`, `project-replace/{project-replace.service,project-replace.module}.ts`, `project-state/{project-state.service,project-state-helper,project-diff.service,table-state}.ts`.
- Created CE: `src/app/project-release/project-release-hooks.ts` (hooksFactory hook `onDeleted`, default no-op).
- Changed CE importers: `flows/flow/flow.controller.ts` and `tables/table/table.controller.ts` (now `projectReleaseHooks.get(log).onDeleted`), `tables/table/table.service.ts` (now `tableStateUtils.getTableState` from oss-ee; pure, avoids an import cycle; removed the unused `log` destructure in `getTemplate`), `ee-loader.ts` (CLOUD/ENTERPRISE set the hook to the licensed `gitRepoService`).
- Tests added: `test/integration/ce/oss-ee/project-releases/{git-repos,project-release,project-replace}.test.ts` (imports repointed only), `test/unit/app/oss-ee/project-releases/project-state/**` (ported from the ee unit tests; imports repointed).
- No `oss-ee-legacy.ts` switch exists for this feature (CE never registered the licensed modules), so none was flipped. The `entities` switch is unchanged; the clean-room `git_repo` / `project_release` schemas win by name.
- No web changes.

**Divergences and decisions**
- Repo layout `<slug>/flows|tables|connections|folders/<externalId>.json` (orchestrator decision). Git is driven through the `git` CLI (`execFile`, no shell) with a temp 0600 key, `GIT_SSH_COMMAND` with `IdentitiesOnly`, `StrictHostKeyChecking=accept-new` and a throwaway known_hosts, `GIT_ALLOW_PROTOCOL=ssh`, `--` separators, slug path containment check, externalId filename whitelist. Not exercised against a real remote (tests only cover configure/list/delete); failures map to `INVALID_GIT_CREDENTIALS`.
- Hook pattern: only `onDeleted` goes through the hook (EE keeps its licensed service). `getTableState` is pure and equivalent, so CE imports the oss-ee helper directly in all editions.
- `sshPrivateKey` stored in plaintext (matches fixtures), never returned.
- Push of unpublished/unknown flows fails with VALIDATION; push to a PRODUCTION branch is rejected; PUSH_EVERYTHING rewrites the slug folders (only published flows).
- `getFlowState` strips unknown top-level flow properties and defaults `operationStatus`, but does not re-validate `version` with zod (stored/generated trigger names may not match current rules); the unit test requires this.
- Release lock key `project-release:<projectId>` (memoryLock, blocking). Diff endpoint requires WRITE_PROJECT_RELEASE.
- Flow republish failures are logged/collected, never abort. A flow's folder is matched to a destination folder by `externalId`, otherwise left as is.
- Table UPDATE: fields matched by externalId; a changed field type/options is recreated (fieldService.update can only rename), so its cell data is lost.
- Placeholder connections resolve the piece version from installed metadata and fall back to `0.0.0` when the piece is unknown.
- Replace: per-item errors are `ActivepiecesError` and SQLSTATE class 23; others abort. Versions `0.0.0` on either side or non-semver fail closed.
- Hook `onDeleted` takes `userId: string` (the licensed implementation's signature).

**TODOs for other features**
- project-members/rbac: for PROJECT-type releases, also require READ_PROJECT_RELEASE on the source project for USER principals (currently only same-platform is enforced). Marked in `project-release.service.ts`.

**Tests**
- `AP_EDITION=ce vitest run test/integration/ce/oss-ee/project-releases test/unit/app/oss-ee/project-releases`: 7 files, 107 tests, all pass (git-repos 42, project-release 12 incl. 402 on `environmentsEnabled: false`, replace 15, unit 38). `tsc` clean; eslint 0 errors (remaining warnings are the repo-wide missing-return-type kind).
- Note: the sqlite3 native binding was built manually because install ran with `--ignore-scripts`.

**Clean-room disclosures**: none.
