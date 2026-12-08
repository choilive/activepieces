# Spec: gaps-pieces-members

## 1. Feature
- Feature: gaps-pieces-members. Closes the failing tag tests for piece sets (list pagination and name filter, project piece-set lookup, required actions), project members (last-project guard), project replace (flow publish failures, connection-reference diff), and the admin piece-upgrade routes. Classifies the plan-gating and release-pipeline tests as out of scope.
- Author (agent / feature name): spec agent: gaps-pieces-members
- Date: 2026-12-08
- Base commit SHA: 831fd7ff166e5eeead26a8d455b04c3ac139642b (HEAD of `feat/oss-ee-clean-room`, clean tree)

Failing list: `packages/server/api/tmp/tip-failures.txt` (31 tests in this group). Verdict counts: IN-SCOPE 27, OUT-OF-SCOPE 4 (section 4.0).

## 2. Sources consulted
All read at the base commit above. Test files are MIT behaviour specs.

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| packages/server/api/src/app/oss-ee/SPEC_TEMPLATE.md, specs/pieces.md (head), specs/project-members.md (head), specs/platform-lifecycle.md (head) | 831fd7ff16 | Spec layout and style |
| packages/server/api/tmp/tip-failures.txt, tmp/ee-tip.txt, tmp/cloud-tip.txt (grep) | 831fd7ff16 | Failing test list |
| packages/server/api/test/integration/ee/piece-sets/piece-sets.test.ts, required-actions.test.ts | 831fd7ff16 | Binding assertions (4.1, 4.2) |
| packages/server/api/test/integration/ee/pieces/piece-install.test.ts, cloud/pieces/piece-install.test.ts | 831fd7ff16 | Plan-gated install tests (4.0 out of scope) |
| packages/server/api/test/integration/cloud/piece-metadata/piece-metadata.test.ts (lines 455-492), custom-piece-install-ownership.test.ts (head) | 831fd7ff16 | Admin publish tests (4.0 out of scope) |
| packages/server/api/test/integration/cloud/flow/piece-upgrade.test.ts, test/helpers/draft-push.ts | 831fd7ff16 | Admin upgrade/revert routes and Draft Push assertions |
| packages/server/api/test/integration/cloud/project-members/project-members.test.ts | 831fd7ff16 | Last-project guard and `isLastProject` flag |
| packages/server/api/test/integration/cloud/project-replace/project-replace.test.ts, release-apply-connection-refs.test.ts | 831fd7ff16 | 207 results and connection-reference diff semantics |
| packages/server/api/test/helpers/flow-generator.ts | 831fd7ff16 | Why the incoming and destination trigger differ in the diff (4.6) |
| packages/server/api/test/unit/app/oss-ee/project-releases/project-state/flow-apply.test.ts, diff/flow-diff.test.ts (grep) | 831fd7ff16 | Release-apply behaviour that must not change (ENABLED on create, republish errors are collected, not thrown); diff compares `propertySettings` |
| packages/server/api/src/app/oss-ee/pieces/{piece-set.controller,piece-set.service,piece-set-config,piece-visibility,pieces.feature}.ts | 831fd7ff16 | Current piece-set implementation |
| packages/server/api/src/app/oss-ee/agents/agents.feature.ts | 831fd7ff16 | Registers `flowPublishHooks.set` and overrides `findMissingRequiredActions` with `null` (4.2.3) |
| packages/server/api/src/app/oss-ee/oss-ee.module.ts, oss-ee-core.ts | 831fd7ff16 | Feature registration order (pieces before agents) |
| packages/server/api/src/app/oss-ee/project-members/{project-members.module,project-members.service}.ts | 831fd7ff16 | Current member list/delete |
| packages/server/api/src/app/oss-ee/project-releases/project-replace/{project-replace.module,project-replace.service}.ts | 831fd7ff16 | Current replace apply loop, `attempt`, `isPerItemError`, 207 mapping |
| packages/server/api/src/app/oss-ee/project-releases/project-state/{project-state-helper,project-state.service,project-diff.service}.ts | 831fd7ff16 | `republishFlow` swallows errors; diff `flowContent`/`VOLATILE_STEP_KEYS` |
| packages/server/api/src/app/flows/flow/flow-publish-hooks.ts | 831fd7ff16 | `flowPublishHooks.findMissingRequiredActions` contract |
| packages/server/api/src/app/flows/flow/flow.service.ts (lines 340-370, 765-780, 845-925) | 831fd7ff16 | `publish()` calls `assertRequiredActionsPresent` before the trigger check; builds `REQUIRED_ACTIONS_MISSING` |
| packages/server/api/src/app/flows/flow-version/piece-upgrade.module.ts, piece-upgrade.service.ts, piece-upgrade-register.ts (head) | 831fd7ff16 | Admin upgrade/revert routes exist but are never registered; Draft Push already sent |
| packages/server/api/src/app/flows/flow/flow-service-side-effects.ts (lines 95-125) | 831fd7ff16 | `onDraftWritten` emits `FLOW_DRAFT_UPDATED` |
| packages/server/api/src/app/pieces/community-piece-module.ts, pieces/metadata/{piece-metadata-controller,piece-metadata-service}.ts, pieces/metadata/utils/index.ts (lines 20-45), pieces/piece-sync-service.ts (lines 100-145) | 831fd7ff16 | Install route (no plan gate), `get`/`list`/`create`, `includeHidden`, audience filter, no admin publish route |
| packages/server/api/src/app/oss-ee/platform/platform-plan.service.ts (grep) | 831fd7ff16 | Community plan has `customPiecesEnabled: true` |
| packages/server/api/src/app/core/security/authorization/fastify-security.ts, common.ts (grep) | 831fd7ff16 | `securityAccess.project`, `ProjectResourceType.PARAM` |
| packages/server/api/src/app/project/project-service.ts (lines 180-280) | 831fd7ff16 | `applyProjectsAccessFilters`: what "a project the user can see" means (membership or owned PERSONAL project) |
| packages/server/api/src/app/user/user-service.ts (`isUserPrivileged`) | 831fd7ff16 | ADMIN and OPERATOR are privileged |
| packages/server/api/src/app/helper/error-handler.ts (grep) | 831fd7ff16 | `LAST_PROJECT` 409, `VALIDATION` 409, `REQUIRED_ACTIONS_MISSING` 400, `FEATURE_DISABLED` 402 |
| packages/server/api/src/app/helper/hooks-factory.ts | 831fd7ff16 | `set` replaces the whole hook object |
| packages/server/api/src/app/database/migration/postgres/1860000000000-AddPieceSetRequiredActions.ts (grep) | 831fd7ff16 | `config.requiredActions` default |
| packages/core/shared/src/lib/ee/piece-set/{index,piece-set-config-util,required-actions-util}.ts | 831fd7ff16 | Schemas, `applyUpdate`, `requiredActionsUtil.*` (already implement the rule maths) |
| packages/core/shared/src/lib/ee/project-members/{project-member,project-member-request}.ts | 831fd7ff16 | `ProjectMemberWithUser.isLastProject` (optional boolean) already in the contract |
| packages/core/shared/src/lib/automation/project-release/project-state.ts (grep) | 831fd7ff16 | `FlowSyncError` |
| packages/core/utils/src/lib/activepieces-error.ts (grep) | 831fd7ff16 | `LAST_PROJECT`, `REQUIRED_ACTIONS_MISSING` params, `ActivepiecesError.message` is `CODE` or `CODE: msg` |
| packages/core/execution/src/lib/flows/operations/index.ts (lines 395-425) | 831fd7ff16 | IMPORT_FLOW applies UPDATE_TRIGGER operations |
| packages/web/src/features/piece-sets/api/piece-sets-api.ts, hooks/piece-sets-hooks.ts (grep) | 831fd7ff16 | Web call sites for list (`cursor`, `limit`, `name`) and `getForProject` |
| packages/web/src/app/builder/flow-canvas/widgets/required-actions-dialog.tsx (head) | 831fd7ff16 | Web reads `GET /v1/piece-sets/projects/:id` only when `managePiecesEnabled`; consumes `RequiredActionsMissingErrorParams` |
| packages/web/src/app/components/project-settings/members/columns.tsx (lines 175-320) | 831fd7ff16 | Web reads `isLastProject`, handles `ErrorCode.LAST_PROJECT` |
| Local runs of the failing test files (vitest, own Redis on port 6472, `AP_EDITION=ee` and `cloud`) | 831fd7ff16 | Actual failure reasons. Also three throwaway debug tests (created, run, deleted, nothing kept) that printed the destination/incoming trigger JSON and publish outcomes for the replace flows |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, grepped for content, or viewed through git history. Both directories are absent from the working tree (verified with `ls`). Two of my recursive greps had `packages/server/api/src` as root (`pieceUpgradeModule`, `admin/pieces`); that tree contains no `ee/` directory, so nothing licensed could be read. Accidental exposure: none.

EE symbol names seen only in import lines of MIT files: none new beyond those already listed in specs/pieces.md and specs/project-members.md.

## 4. Behavioural spec

### 4.0 Verdict table

| # | Failing test (file > name) | Verdict |
| --- | --- | --- |
| 1 | piece-sets.test.ts > List > paginates forward and back with cursors | IN (4.1.1) |
| 2 | piece-sets.test.ts > List > filters by name across all sets, not only the first page | IN (4.1.1, 4.1.2) |
| 3 | piece-sets.test.ts > List > matches a backslash in the name literally and keeps % and _ as wildcards | IN (4.1.2) |
| 4 | required-actions.test.ts > GET /v1/piece-sets/projects/:projectId > returns the Default Set with an empty rule for a project with no set | IN (4.1.3) |
| 5 | required-actions.test.ts > GET ... > returns the assigned set to a project member | IN (4.1.3) |
| 6 | required-actions.test.ts > GET ... > refuses a member of another project | IN (4.1.3) |
| 7 | required-actions.test.ts > Save rules > rejects requiring an action the set excludes | IN (4.2.1) |
| 8 | required-actions.test.ts > Publish > rejects a flow without the required action | IN (4.2.2, 4.2.3) |
| 9 | required-actions.test.ts > Publish > rejects a flow whose required step is skipped | IN (4.2.2, 4.2.3) |
| 10 | ee/pieces/piece-install.test.ts > should reject the install when the plan has custom pieces disabled | OUT |
| 11 | cloud/pieces/piece-install.test.ts > rejects a custom piece before it reaches a worker when the plan has custom pieces disabled | OUT |
| 12 | cloud/piece-metadata.test.ts > Publishing a piece through the admin endpoint > keeps the deprecated flag the release pipeline sends | OUT |
| 13 | cloud/piece-metadata.test.ts > ... > hides a deprecated piece from the selector, keeps a live one listed, and still resolves the deprecated one by name | OUT |
| 14-20 | cloud/flow/piece-upgrade.test.ts: all 7 tests (upgrade-pieces x5, revert-upgrade x2) | IN (4.3) |
| 21 | cloud/project-members.test.ts > Members list marks who has no other project > does not flag a deactivated member, who can still be removed | IN (4.4.1) |
| 22 | ... > flags a member whose only project this is, and nobody else | IN (4.4.1) |
| 23 | cloud/project-members.test.ts > Removing someone from their last project > refuses removing a member from the only project they have | IN (4.4.2) |
| 24 | ... > still refuses when the only other project is being deleted | IN (4.4.2) |
| 25 | ... > still refuses when their personal project is deleted | IN (4.4.2) |
| 26 | project-replace.test.ts > returns 207 when LOCK_AND_PUBLISH throws while registering the trigger | IN (4.5) |
| 27 | project-replace.test.ts > returns 207 with a flow failure when CREATE_FLOW publishes unsuccessfully | IN (4.5) |
| 28 | project-replace.test.ts > returns 207 with a flow failure when UPDATE_FLOW publishes unsuccessfully | IN (4.5) |
| 29 | release-apply-connection-refs.test.ts > an incoming step with no connection of its own still keeps the destination wiring | IN (4.6.2) |
| 30 | ... > a step whose incoming connection is empty settles after one apply instead of reporting a change forever | IN (4.6.1, 4.6.2) |
| 31 | ... > re-applying the same state twice reports no flow changes | IN (4.6.1) |

Count: 31 failing tests. IN-SCOPE 27 (piece sets 9, piece-upgrade 7, members 5, replace 3, connection refs 3). OUT-OF-SCOPE 4 (rows 10-13).

OUT-OF-SCOPE reasoning:
- Rows 10 and 11 assert `POST /v1/pieces` returns 402 `FEATURE_DISABLED` when the plan row has `customPiecesEnabled = false`. The Community plan is fixed (`ossEePlanService`, `customPiecesEnabled: true`, no plan row, no billing), so the 402 can never occur on Community. It is a billing-plan gate. Recommend: delete both "rejects when disabled" tests; keep the "installs when enabled" tests (they pass). Not recommended to add a gate to the CE install route: it would be dead code. (If the orchestrator wants the tests green anyway, the gate is `preHandler: ossEeAuthorization.platformMustHaveFeatureEnabled((p) => p.plan.customPiecesEnabled)` on the `POST /v1/pieces` route in `community-piece-module.ts`, and the test asserts the 402 body `code` is `FEATURE_DISABLED`.)
- Rows 12 and 13 call `POST /v1/admin/pieces` with an `api-key` header. That route is how the Activepieces release pipeline publishes OFFICIAL pieces to the cloud registry; self-hosted installs receive official pieces through `pieceSyncService` from the cloud registry and never publish them. No MIT source, doc or web code references the route. The behaviours the tests check beyond the route already work: `deprecated` is stored (`insertPieceVersion`), `list` hides deprecated pieces unless `includeHidden=true`, and `GET /v1/pieces/:name` still resolves them. Recommend: delete both tests, or adapt them to seed the pieces with `pieceMetadataService(log).create({ pieceMetadata, packageType: REGISTRY, pieceType: OFFICIAL })` (or `db.save('piece_metadata', createMockPieceMetadata({ deprecated: true }))`) and keep the three list/get assertions.

### 4.1 Piece sets: list and project lookup

Existing: `oss-ee/pieces/piece-set.controller.ts`, `piece-set.service.ts`. All routes sit behind `platformMustHaveFeatureEnabled(p => p.plan.managePiecesEnabled)` (402) as a controller-level `preHandler`. Keep that for the new route too (it is `true` on Community).

#### 4.1.1 `GET /v1/piece-sets` query coercion (rows 1, 2)
- Cause: `ListPieceSetsRequestQuery.limit` is `z.number()...` (shared `packages/core/shared/src/lib/ee/piece-set/index.ts`). A querystring value arrives as a string, so `?limit=2` returns 400 (`querystring/limit Invalid input: expected number, received string`). Web `pieceSetsApi.list` sends `limit` (`piece-sets-hooks.ts` `usePieceSets`), so the platform piece-sets table is broken the same way.
- Fix: change to `limit: z.coerce.number().int().min(1).max(100).optional().default(10)` (same pattern as `ListAlertsRequestQuery`). Per CLAUDE.md, bump `packages/core/shared/package.json` (patch).
- The service already uses `buildPaginator` (order DESC) and `paginationHelper`. Assertions (piece-sets.test.ts lines 94-130): `?limit=2` returns 2 items and non-null `next`; following `next` returns 2 different items and non-null `previous`; following `previous` returns exactly the first page ids. 5 sets exist. Not run after the fix; if `previous`/`next` misbehave, check `paginator` is given both `afterCursor` and `beforeCursor` from `paginationHelper.decodeCursor(cursor)` (already done).

#### 4.1.2 `name` filter (rows 2, 3)
- `ListPieceSetsRequestQuery.name` already exists and is ignored by the controller and `pieceSetService.list`. Pass `request.query.name` through to `list({ platformId, cursor, limit, name })`.
- Filter in SQL, before pagination (the test inserts 5 sets, `limit=2&name=finance`, expects exactly `['Finance Tools']` and `next === null`): `queryBuilder.andWhere('piece_set.name ILIKE :pattern', { pattern })` when `name` is a non-empty string.
- Pattern: `%` + `name` with every backslash doubled + `%`. Postgres `ILIKE` uses backslash as the default escape, so doubling makes a backslash match literally. `%` and `_` in the input are NOT escaped: they stay wildcards (test title and lines 175-180: `set_1` matches both `Set-1` and `set_1`; `ops\f` matches only `Ops\Finance`, not `OpsFinance`).
- Platform isolation is unchanged (`where({ platformId })`; test "does not return matching sets from another platform" passes today).
- Case-insensitive contains match.

#### 4.1.3 `GET /v1/piece-sets/projects/:projectId` (rows 4, 5, 6)
- New route in `piece-set.controller.ts`, registered as a static route next to `/:id` (find-my-way prefers static segments; no clash since it has two segments).
- `securityAccess.project([PrincipalType.USER, PrincipalType.SERVICE], undefined, { type: ProjectResourceType.PARAM })`. No permission: any member of the project, including VIEWER, may read (row 5 uses `DefaultProjectRole.VIEWER`). A user who is not a member and not a platform admin gets 403 (row 6; project exists on the same platform). Params: `z.object({ projectId: ApId })`. Response 200 `PieceSet`; add `schema.tags: ['piece-sets']`, `security: [SERVICE_KEY_SECURITY_OPENAPI]`.
- Handler: load `project.pieceSetId` with `repoFactory(ProjectEntity)().findOneBy({ id: projectId, platformId })`; if set and `findById({ id, platformId })` returns a row, return it; otherwise `getOrCreateDefault({ platformId })`. This mirrors `pieceVisibility.resolveVisibility`. Row 4 asserts `isDefault === true` and `config.requiredActions` equals `{ mode: 'any', actions: {} }`.
- Web: `pieceSetsApi.getForProject` (`packages/web/src/features/piece-sets/api/piece-sets-api.ts`), called from the builder's required-actions dialog and publish reminder only when `platform.plan.managePiecesEnabled`.
- No DB change.

### 4.2 Required actions

Schema, merge maths and error text already live in `@activepieces/shared`: `RequiredActions`, `PieceSetConfig.requiredActions`, `requiredActionsUtil.{checkRequiredActionsExistInFlowVersion, findExcludedRequiredActions, removeExcludedRequiredActions, buildExcludedRequiredActionsErrorMessage, buildRequiredActionsMissingErrorMessage}`, `ErrorCode.REQUIRED_ACTIONS_MISSING` (HTTP 400 via `error-handler.ts`). `flow.service.ts` already calls the hook and builds the error. Only the pieces side is missing.

#### 4.2.1 Save: reject requiring an excluded action (row 7)
- In `pieceSetService.update`, before writing: build the visibility part of the next config with `pieceSetConfig.applyUpdate({ current: current.config, request: { ...request, requiredActions: undefined } })`. Then `excluded = requiredActionsUtil.findExcludedRequiredActions({ config: thatConfig, requiredActions: request.requiredActions?.actions ?? {} })`. If `Object.keys(excluded).length > 0`, throw `ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message: requiredActionsUtil.buildExcludedRequiredActionsErrorMessage(excluded) } })` (409). Nothing is written.
- Only actions present in this request are checked. A request that only excludes a piece or action must keep today's behaviour: `applyUpdate` silently drops the now-excluded required actions (test "removes a required action when the same piece is excluded" passes today and must keep passing).
- Test setup: set actions `{ CRM: { mode: 'selected', selected: ['update_contact'] } }`, then `requiredActions: { actions: { CRM: ['create_deal'] } }` returns 409.

#### 4.2.2 Publish check (rows 8, 9)
Add `pieceSetService(log).findMissingRequiredActions({ projectId, platformId, flowVersion }): Promise<RequiredActionsCheckResult | null>`:
1. `platformService(log).getOneWithPlanOrThrow(platformId)`; if `!plan.managePiecesEnabled` return `null` (test "does not check when the plan has no Manage pieces").
2. Resolve the project's set as in 4.1.3 (assigned set, else Default). If `config.requiredActions.actions` has no entries, return `null`.
3. Build `actionExists: Record<pieceName, Record<actionName, boolean>>`: for each required piece, `pieceMetadataService(log).get({ name, platformId })` (no `projectId`, so no visibility policy; latest version). `actionExists[piece][action] = piece.actions[action] !== undefined && piece.actions[action].audience !== 'ai'`. Missing piece means false for all its actions. This implements "ignores a required action that is not in the latest piece version" (`log_call`) and "ignores a required action that only AI agents can use" (`audience: 'ai'`), both passing today only because the hook returns `null`.
4. `result = requiredActionsUtil.checkRequiredActionsExistInFlowVersion({ requiredActions: config.requiredActions, flowVersion, actionExists })`; return `result.passed ? null : result`.

Assertions (required-actions.test.ts lines 128-153): publishing (`POST /v1/flows/:id` with `{ type: LOCK_AND_PUBLISH, request: {} }`) a draft with an EMPTY trigger and no steps returns 400, `code === 'REQUIRED_ACTIONS_MISSING'`, `params.missingActions` equals `{ [CRM]: ['create_deal'] }`, `typeof params.message === 'string'`. A draft whose `create_deal` step has `skip: true` returns `params.skippedActions` equal to `{ [CRM]: ['create_deal'] }`. The check already runs before `assertTriggerIsSelected` in `flow.service.ts publish()`, which is why an empty trigger yields `REQUIRED_ACTIONS_MISSING` rather than `FLOW_OPERATION_INVALID`. The check is skipped for `skipRequiredActionsCheck` (connection replace); leave that as is (test "Connection replace" passes today).

#### 4.2.3 Hook wiring (the actual reason rows 8 and 9 fail)
`flowPublishHooks` is a single-owner hook: `set` replaces the whole object. `agents.feature.ts` calls `flowPublishHooks.set(...)` and returns `null` from `findMissingRequiredActions`. Pieces is registered before agents, so any `set` in `pieces.feature.ts` would be overwritten. Chosen fix (smallest): in `agents.feature.ts`, replace the `findMissingRequiredActions() { return null }` body with a delegation `return pieceSetService(log).findMissingRequiredActions(params)` (the hook creator already receives `log`: change `set(() => ...)` to `set((log) => ...)`). Do not call `flowPublishHooks.set` from `pieces.feature.ts`. Alternative if the orchestrator prefers no cross-feature import: move the single `flowPublishHooks.set` into `oss-ee-core.ts` composing both features' functions.

### 4.3 Admin piece upgrade routes (rows 14-20)
- Failure: `404`. `piece-upgrade.module.ts` (MIT, outside `ee`) defines `pieceUpgradeModule` with `POST /v1/admin/flows/upgrade-pieces` and `POST /v1/admin/flows/revert-upgrade`, guarded by an `api-key` header equal to `AP_API_KEY` (403 if unset or different). Nothing registers the module (`grep pieceUpgradeModule` finds only its definition).
- Fix: `await app.register(pieceUpgradeModule)` once, in all editions. Put it in `oss-ee-core.ts` `register` (it has `app`) so it is edition-independent. On Community without `AP_API_KEY` every call returns 403; harmless.
- The Draft Push behaviour the tests assert (push with `editorSessionId: null` only when the latest version changes; none when only the published version changes; push still sent when the published version later fails with 500) is already implemented in `piece-upgrade.service.ts` (`sendDraftPush` -> `flowSideEffects.onDraftWritten`). I did not run it after registering; if a test still fails after registration, the service is the place to look, not the route.
- Reads the `audit_event` table through `auditEventEntity` (oss-ee audit-logs) for revert; the entity exists.

### 4.4 Project members: last-project guard

Contract already exists: `ProjectMemberWithUser.isLastProject?: boolean` (shared), `ErrorCode.LAST_PROJECT` (409 via `error-handler.ts`, params `{}`). Web: `members/columns.tsx` shows a "last project" dialog when `isLastProject === true` and also handles the `LAST_PROJECT` error from DELETE.

Definition. A member row `(userId, projectId)` has "no other project" when ALL hold:
- the user's `platformRole` is `MEMBER` (ADMIN and OPERATOR are privileged, see `userService.isUserPrivileged`: they see every project anyway; test "removes an operator ...");
- the user's `status` is not `INACTIVE` (test "removes a deactivated member from their only project");
- there is no other project the user can see: no non-deleted project `p` on the platform with `p.id != projectId` that either has a `project_member` row for the user, or is `type = PERSONAL` with `ownerId = userId`. This mirrors `applyProjectsAccessFilters` in `project-service.ts`. "Non-deleted" means `project.deleted IS NULL`; raw SQL must add it explicitly (TypeORM only excludes soft-deleted rows in query-builder entity selects). Rows 24 and 25 assert that a soft-deleted other team project, and a soft-deleted personal project, do not count.

#### 4.4.1 List flag (rows 21, 22)
- `GET /v1/project-members` (module `project-members.module.ts`, service `list`): for a `PrincipalType.USER` principal, set `isLastProject` on every returned row (true or false). For a `PrincipalType.SERVICE` (API key) principal leave the property out entirely (existing passing test "leaves the flag out for an API key"). The controller passes the principal type into `list` (e.g. `includeLastProjectFlag: request.principal.type === PrincipalType.USER`).
- Compute for the page in one extra query (users on the page minus privileged and inactive), not per row. Row 21: INACTIVE member returns `false` (not `undefined`). Row 22 expectation with one project in play: plain MEMBER with only this project `true`; MEMBER with a non-deleted PERSONAL project `false`; MEMBER also in another team project `false`; OPERATOR `false`.
- The flag is computed relative to each row's own `projectId` (the list can also be called without `projectId` by `/v1/project-roles/:id/project-members`).

#### 4.4.2 Delete guard (rows 23, 24, 25)
- `DELETE /v1/project-members/:id`: after loading the member (existing `getOneOrThrow`), if the principal type is USER and the same predicate says the user has no other project, throw `ActivepiecesError({ code: ErrorCode.LAST_PROJECT, params: {} })` (409, body `code: 'LAST_PROJECT'`) and do not delete (assert `project_member` row still exists). SERVICE principals are never stopped (test "lets an API key remove a member from their only project", passes today). Still allowed: member also in another live team project, INACTIVE member, OPERATOR.
- Share one function (e.g. `projectMemberService.hasNoOtherProject({ userIds, projectIdByUser })` hmm: take `{ members: { userId, projectId }[], platformId }` and return the set of user ids with no other project) between list and delete.

### 4.5 Project replace: publish failures become 207 items (rows 26, 27, 28)
Endpoint `POST /v1/projects/:projectId/replace` (SERVICE principal, `environmentsEnabled`, hidden) already returns 207 `MULTI_STATUS` when `response.failed.length > 0`. Today flow create/update ignore the result of `projectStateHelper.republishFlow` (which catches every error and returns `FlowSyncError | null`), so failures never reach `failed`.

Changes (all in `project-replace.service.ts`; do NOT change `republishFlow` or `projectStateService.apply`: the release-apply unit tests pin that create republishes with ENABLED and that republish errors are collected, not thrown):
1. Add a local `publishOrThrow({ flow, projectId, status, helper })` used by the CREATE and UPDATE branches inside `attempt`'s `fn`:
   - if `flow.version.valid === false`, throw `ActivepiecesError({ code: ErrorCode.FLOW_OPERATION_INVALID, params: { message } })` with message `Failed to publish flow "<flow.version.displayName>": the flow is not valid`;
   - else `const error = await helper.republishFlow({ flow, projectId, status })`; if non-null, throw an `ActivepiecesError` (so `isPerItemError` records it instead of aborting) with message `Failed to publish flow "<displayName>": <reason>`, where `<reason>` is the `FlowSyncError.message`. Because `republishFlow` currently reports only `error.message` (`ENTITY_NOT_FOUND`, which for ActivepiecesError is just the code), change `republishFlow` to put `error.error.params.message` (when it is a string) before the code, e.g. `Trigger not found for piece X@1.0.0`. It is additive and release-apply tests only check that an error is returned. The final `failed[].error` text must not match `/^[A-Z_]+: \{/` (row 26).
   - `attempt` reads `error.message`; for an `ActivepiecesError` that is `CODE: <message arg>`. Pass the human text as the second constructor argument too, or build `failed[].error` from `error.error.params.message`; either way the stored string must contain `Failed to publish flow` and, for invalid flows, `is not valid` (row 27: `body.failed[0].error` contains `is not valid`; row 26: contains `Failed to publish flow`).
2. CREATE publishes with the source flow's status, not hard-coded ENABLED: `status: operation.flowState.status`. Reason: connection-ref tests create flows with `status: DISABLED` and a Slack trigger whose piece is not installed and expect 200 with `flowsCreated: 1`; publishing them ENABLED would try to register the trigger and fail. Row 26 uses `status: ENABLED` with an unregistered piece and expects the failure. UPDATE already uses `operation.flowState.status` (destination status). (This only changes project-replace; release apply keeps ENABLED.)
3. On failure the item is recorded `{ kind: 'flow', op: 'CREATE'|'UPDATE', externalId, error }` and the counters stay: `flowsCreated`/`flowsUpdated` not incremented, `flowsUnchanged` 0 (row 27 asserts `flowsCreated 0` and `flowsUnchanged 0`; row 28 `flowsUpdated 0`, `flowsUnchanged 0`). The half-created flow stays in the project as a draft (row 28 depends on it: its second request finds the flow from the first request and issues UPDATE).
- Observed baselines (debug run): LOCK_AND_PUBLISH with `status: DISABLED` on an invalid draft currently succeeds, on a valid draft succeeds without touching the piece; with `status: ENABLED` it fails with `ENTITY_NOT_FOUND` "Trigger not found for piece ..." because the piece is absent. That is why the explicit `valid` check is required for row 27 and row 28.
- After the change run the whole `project-replace.test.ts` file: previously-passing tests now see flows published (`publishedVersionId` set) as DISABLED, so "reports unchanged on a second run" depends on 4.6.1.

### 4.6 Release apply and project replace: connection references (rows 29, 30, 31)
Both apply paths diff through `projectDiffService.diff` (`project-diff.service.ts`), so fix it there.

#### 4.6.1 Ignore `sampleData` in the flow comparison (rows 30, 31)
- Observed: after a replace, re-sending the identical flow reports `flowsUpdated: 1`. The incoming state goes through `projectStateService.getFlowState` (`flowMigrations.apply`) which adds `settings.sampleData: {}` to piece steps; the stored destination trigger has no `sampleData`. `propertySettings` (also rewritten at import) already compare equal after migration. Nothing else differs (debug run printed both JSONs).
- Fix: add `'sampleData'` to `VOLATILE_STEP_KEYS` in `project-diff.service.ts` (sample data is runtime output, not flow definition, and apply never writes it). Unit test `diff/flow-diff.test.ts` does not reference `sampleData`.

#### 4.6.2 Keep destination wiring when the incoming step has no connection (rows 29, 30)
- Rule: in `diffFlows`, for a flow that exists on both sides, before comparing, produce `normalizedNew`: for every step of `newFlowState.version.trigger` (all nested steps, via `flowStructureUtil.getAllSteps` / `transferFlow`) with `settings.pieceName` set, find the destination step with the same `name` and the same `settings.pieceName`; if the incoming `settings.input.auth` is `undefined`, `null` or `''`, and the destination step has a non-empty `settings.input.auth`, copy the destination `auth` into the incoming step's `input`. Steps with a different piece (piece swap), or no destination step, are left untouched (existing passing test "swapping a step to a different piece never grafts the old connection when the incoming step has none").
- Compare `flowsAreEqual(flowState, normalizedNew)` and emit `newFlowState: normalizedNew` in the UPDATE operation, so the apply path (`updateFlowInProject` -> IMPORT_FLOW) writes the inherited `auth`. Row 29: incoming `input: {}` plus a rename keeps `{{connections['conn_old']}}` in the persisted trigger. Row 30: a third request with the same blank-auth state reports `flowsUpdated: 0`, `flowsUnchanged: 1` (needs both 4.6.1 and 4.6.2) and the stored auth is still `conn_old`.
- Applies to release apply too (same `diff` function); no release-specific code.
- Keep `diff` pure (no I/O).

## 5. Tests used as spec
- Integration (must pass), edition `ee`: `test/integration/ee/piece-sets/piece-sets.test.ts`, `ee/piece-sets/required-actions.test.ts`.
- Integration, edition `cloud`: `cloud/flow/piece-upgrade.test.ts`, `cloud/project-members/project-members.test.ts`, `cloud/project-replace/project-replace.test.ts`, `cloud/project-replace/release-apply-connection-refs.test.ts`.
- Recommended deletions (out of scope): `ee/pieces/piece-install.test.ts` "should reject the install when the plan has custom pieces disabled"; `cloud/pieces/piece-install.test.ts` "rejects a custom piece ... plan has custom pieces disabled"; `cloud/piece-metadata/piece-metadata.test.ts` both "Publishing a piece through the admin endpoint" tests (or adapt to seeding through `pieceMetadataService.create`).
- Unit tests that must keep passing: `test/unit/app/oss-ee/project-releases/project-state/flow-apply.test.ts` and `diff/flow-diff.test.ts` (4.5, 4.6).

## 6. Open questions and assumptions
- The 4.1.1 pagination `previous`/`next` assertions were not observed to pass after the coercion fix (the failure is 400 before the paginator runs).
- 4.3: assumed registering the existing module is enough; not verified because I may not edit source. The 404 is certain; downstream results were not observed.
- 4.4: "another project" counts membership or an owned PERSONAL project, taken from `applyProjectsAccessFilters`; a TEAM project merely owned (`ownerId`) by the user without a membership row does not count. If the orchestrator wants it to count, add `OR p."ownerId" = userId` to the predicate; no test distinguishes.
- 4.5: error text wording chosen to satisfy `toContain` assertions; the exact sentence is free. Leaving the half-created flow in place after a failed CREATE is inferred from row 28.
- 4.6.1: `sampleData` is ignored instead of normalising the incoming state; alternative is to strip an empty `sampleData` from the incoming trigger inside `getFlowState`. Either satisfies the tests.
- 4.6.2 only grafts `input.auth`; no test needs other fields.
- Web call sites need no change.
- No migrations, no new entities, no new env vars, no new plan flags. Shared change: `ListPieceSetsRequestQuery.limit` coercion (version bump of `@activepieces/shared`).

## 7. Implementation notes (added after implementation)
All in-scope items implemented as specced, no new files. Notes:
- 4.2.3: `agents.feature.ts` delegates to `pieceSetService(log).findMissingRequiredActions`.
- 4.3: `pieceUpgradeModule` registered in `oss-ee-core.ts`.
- 4.4: shared predicate is `projectMemberService.findUsersWithoutOtherProject({ platformId, members })` returning `userId:projectId` keys (two queries, no per-row lookups). Users are scoped to the platform.
- 4.5: `publishOrThrow` in `project-replace.service.ts`; `republishFlow` now prefixes the `ActivepiecesError` params message to the code.
- Shared: `ListPieceSetsRequestQuery.limit` coerced, `@activepieces/shared` 0.226.1.
- Tests: removed the 3 plan-gated install tests (ee and cloud piece-install, rows 10-11) and the admin publish tests; the deprecated-piece list/get test (row 13) was adapted to seed through `db.save`, row 12 deleted. The CE test "Deletes project member" contradicted the last-project guard (member's only project); adapted by adding a second project membership.
