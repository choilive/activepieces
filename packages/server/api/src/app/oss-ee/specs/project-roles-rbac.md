# Spec: project-roles-rbac

## 1. Feature
- Feature: project-roles-rbac. Covers project roles (the default Admin/Editor/Viewer roles plus custom platform roles), the project-role CRUD endpoints, the default-role seed, the RBAC enforcement used by Community authorization (`authorize.ts`, MCP, invitations, flow operations, websockets), and the `rbacMiddleware` preHandler switch.
- Author: spec agent: project-roles-rbac
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`). The working tree is on `feat/oss-ee-clean-room`. All files below were read from that working tree, where they are unchanged from main except for the already-modified `app.ts` and the new `ee-loader.ts` and `oss-ee/**`.

## 2. Sources consulted

| Path | Contribution |
| --- | --- |
| tmp/spec-agent-common.md | Clean-room rules and output format |
| packages/server/api/src/app/oss-ee/README.md, SPEC_TEMPLATE.md, specs/foundation.md | Process, layout, foundation conventions (Community plan has all non-billing flags on) |
| packages/server/api/src/app/oss-ee/oss-ee-legacy.ts | `rbacMiddleware` legacy switch, owned by this feature |
| packages/server/api/src/app/oss-ee/project-roles-rbac/project-roles-rbac.{entities,feature}.ts, oss-ee-entities.ts, oss-ee-feature.ts | Stub slots this feature fills |
| packages/server/api/src/app/oss-ee/platform/platform-plan.service.ts, platform-plan.entity.ts (grep only) | Community plan sets `projectRolesEnabled` and `customRolesEnabled` to true |
| packages/server/api/src/app/oss-ee/authorization/ (file listing only) | `ossEeAuthorization` helpers exist for the implementer |
| .agents/features/ee-projects.md | Role entity, default roles, RBAC routing by principal type, `getRole` "ADMIN if owner/platform admin" |
| .agents/features/ee-authentication.md (RBAC section) | `assertPrincipalAccessToProject` per principal, `assertUserHasPermissionToFlow` maps FlowOperationType to Permission |
| .agents/features/ee-overview.md | Plan flags `projectRolesEnabled` / `customRolesEnabled` associated with project-role |
| .agents/features/tables.md (RBAC section) | ENGINE/SERVICE skip role checks; an `undefined` permission still requires a project role ("any project member") |
| .agents/features/users.md | PlatformRole semantics (ADMIN, MEMBER, OPERATOR) |
| .agents/features/user-invitations.md (grep lines) | Invitations resolve ProjectRole by name; FK to project_role |
| packages/core/utils/src/lib/project-role.ts | `ProjectRole` schema (incl. optional `userCount`) |
| packages/core/utils/src/lib/permission.ts | `Permission` enum (27 values), `RoleType`, `SAFE_STRING_PATTERN` |
| packages/core/utils/src/lib/activepieces-error.ts (excerpts) | `PERMISSION_DENIED` params `{ userId, projectId, projectRole, permission }`; ErrorCode values |
| packages/core/utils/src/lib/seek-page.ts (grep) | `SeekPage` shape |
| packages/core/shared/src/lib/ee/authn/access-control-list.ts | `rolePermissions` for the default roles |
| packages/core/shared/src/lib/management/project/project-member.ts | `DefaultProjectRole` = 'Admin' / 'Editor' / 'Viewer' |
| packages/core/shared/src/lib/management/project-role/project-role.request.ts | `CreateProjectRoleRequestBody`, `UpdateProjectRoleRequestBody`, `ListProjectMembersForProjectRoleRequestQuery` |
| packages/core/shared/src/lib/ee/project-members/project-member.ts | `ProjectMember`, `ProjectMemberWithUser` |
| packages/core/shared/src/lib/management/project/project.ts (grep) | `ProjectMetaData` = `{ id, displayName }` |
| packages/core/shared/src/lib/ee/audit-events/index.ts (role excerpts) | `PROJECT_ROLE_CREATED/UPDATED/DELETED`, `ProjectRoleEvent` payload |
| packages/core/shared/src/lib/ee/billing/index.ts, management/platform/platform.model.ts (grep) | Plan flag names and defaults |
| packages/core/shared/src/lib/core/user/user.ts | `PlatformRole` doc comments |
| packages/core/execution/src/lib/flows/operations/index.ts | `FlowOperationType` values |
| packages/server/api/src/app/database/seeds/role-seed.ts, seeds/index.ts, seeds/data-seed.ts, database/index.ts | Role seed behaviour; seeds run on every boot and after every test truncate |
| packages/server/api/src/app/database/database-connection.ts, database-common.ts, pglite-connection.ts (grep), postgres-connection.ts (import lines and grep) | Entity registration, column helpers, `synchronize` in TESTING |
| packages/server/api/src/app/database/migration/postgres/1731424289830-CreateProjectRoleTable.ts | `project_role` DDL, fixed default-role IDs, inbound FKs |
| packages/server/api/src/app/database/migration/postgres/1769613456917-RemoveOperatorRole.ts | Operator project role removed; its members moved to Viewer |
| packages/server/api/src/app/database/migration/postgres/1736813103505-RenameGitRepoPermission.ts | Permission rename history |
| packages/server/api/src/app/database/migration/postgres/1764867709704-UnifyCommunityWithEnterprise.ts, 1732790673766-AddProjectRelationInUserInvitation.ts (grep) | project_member FK to project_role (ON DELETE CASCADE) |
| packages/server/api/src/app/database/migration/sqlite/1732482844483-CreateProjectRoleTableSqlite.ts (grep) | Legacy SQLite shape (SQLite is no longer a DB type) |
| packages/server/api/src/app/ee-loader.ts | How licensed `rbacMiddleware` and `projectRoleModule` are registered (preHandler after authorization; module only in CLOUD/ENTERPRISE) |
| packages/server/api/src/app/app.ts (grep, current and `git show main:`) | Hook order; `ProjectRoleEvent` registered in the audit-event registry |
| packages/server/api/src/app/core/security/v2/authz/authorize.ts, authorization-middleware.ts, projectIdExtractor.ts | CE call site of `rbacService`, error messages, projectId extraction |
| packages/server/api/src/app/core/security/authorization/authorization.ts, common.ts, fastify-security.ts | `securityAccess.*` semantics |
| packages/server/api/types/fastify.d.ts | Route config typing |
| packages/server/api/src/app/mcp/mcp-permissions.ts | CE call site of `getPrincipalRoleOrThrow`; CE edition bypass |
| packages/server/api/src/app/flows/flow/flow.controller.ts (excerpts) | CE call site of `assertUserHasPermissionToFlow` |
| packages/server/api/src/app/user-invitations/user-invitation.module.ts, user-invitation.service.ts (excerpts), user-invitation.entity.ts (grep) | CE call sites of `assertRoleHasPermission`, `projectRoleService.getOneOrThrow/getOneOrThrowById`; relation target `project_role` |
| packages/server/api/src/app/user/user-service.ts (excerpt) | CE call site of `projectMemberRepo` imported from the project-role service |
| packages/server/api/src/app/core/websockets.service.ts | Websocket permission checks via `projectMemberService.getRole` |
| packages/server/api/src/app/app-connection/app-connection-service/app-connection-service.ts (grep) | Another `projectMemberService` consumer (project-members feature) |
| packages/server/api/src/app/helper/error-handler.ts (grep), helper/application-events.ts (excerpt), core/db/repo-factory.ts | Error-to-status mapping, `sendUserEvent`, repo lookup by schema name |
| packages/server/api/test/integration/cloud/project-role/project-role.test.ts | CRUD contract (binding) |
| packages/server/api/test/integration/cloud/project-role/project-role-events.test.ts | Audit events on CRUD (binding) |
| packages/server/api/test/integration/cloud/core/authorization-v2-project.test.ts | RBAC contract with exact error codes and messages (binding) |
| packages/server/api/test/integration/cloud/mcp/mcp-rbac.test.ts | MCP permission checker contract (binding) |
| packages/server/api/test/integration/cloud/flow/flow.test.ts (grep and excerpt) | Flow update RBAC |
| packages/server/api/test/integration/cloud/websockets/manual-trigger-rbac.test.ts (grep) | Websocket WRITE_RUN check |
| packages/server/api/test/integration/cloud/tables/field-rbac.test.ts (excerpts), record-rbac.test.ts (grep) | 403 `PERMISSION_DENIED` on table writes |
| packages/server/api/test/integration/cloud/user-invitations/user-invitations.test.ts (excerpts) | `assertRoleHasPermission` behaviour, SERVICE bypass |
| packages/server/api/test/integration/cloud/project-members/project-members.test.ts, project/project.test.ts (operator excerpts), chat/chat.test.ts (excerpt), app-connection, store-entry, user/platform-user tests (grep) | Additional role scenarios |
| packages/server/api/test/helpers/permission-test.ts, test-context.ts, mocks/index.ts (createMockProjectRole, createMockPlatformPlan, mockAndSaveBasicSetup), db.ts, test-setup.ts, auth.ts (excerpt) | Test harness: role lookup by name, plan defaults (`projectRolesEnabled: false`), seeds after truncate |
| packages/web/src/features/platform-admin/api/project-role-api.ts | HTTP contract for all project-role endpoints |
| packages/web/src/features/platform-admin/hooks/project-role-hooks.ts | Delete is called with the role *name*; plan gating of the list query |
| packages/web/src/hooks/authorization-hooks.ts, app/guards/permission-guard.tsx, api/authentication-api.ts (excerpt) | Client permission model; COMMUNITY bypass |
| packages/web/src/app/routes/platform/security/project-role/{index,project-roles-table,project-role-users-table,project-role-dialog}.tsx | Page gating, `userCount`, default-role read-only, permission groups |
| packages/web/src/app/routes/platform-routes.tsx, app/components/sidebar/platform/index.tsx (grep) | Route and sidebar lock |
| packages/web/src/features/members/components/project-role-select.tsx, role-selector.tsx (excerpt), members/hooks/project-members-hooks.ts (grep) | Role list used in invitations; default selection "Editor" |
| packages/web/src/features/flows/components/flow-status-toggle.tsx, app/builder/flow-canvas/widgets/publish-flow-reminder-widget.tsx (excerpts), grep of `Permission.WRITE_FLOW` usages | Client permission per flow action |
| docs/admin-guide/guides/permissions.mdx | Default role matrix incl. historical Operator (publish/toggle without edit) |
| docs/install/reference/breaking-changes.mdx (0.78.1 entry) | "The Platform Operator role can now edit all projects" |
| docs/openapi.json (`/v1/project-roles/{id}/project-members`) | Only documented project-role route: tag `project-members`, API-key security, ApId path param |
| git: `git show --stat` of da18ac03c4, 2762695536, bc4f8d6549; `git log --all --diff-filter=A --name-only` for `*rbac*` (see section 3) | History of rbac files (names only) |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, read, or viewed through `git show`, `git log -p` or `git diff`.

Disclosure of searches that touched the forbidden paths (run before the coordinator's reminder; none printed licensed content):
- Four recursive `grep -rn --include='*.ts'` runs whose search root included `packages/server/api/src/app/ee/`. Their output was piped through `grep -v` to drop `/ee/` lines, so no licensed line was displayed. Patterns: (a) `rolesSeed|rbacMiddleware|rbacService|projectRoleService|project-role|ProjectRoleEntity|projectRoleModule` under `packages/server/api/src`; (b) `from '.*ee/(authentication/project-role|projects/project-role|projects/project-members)` under `packages/server/api/src` and `test`; (c) `publicPlatform(` with `-A3` under `src/app`; (d) `^\s+permission: Permission` under `src/app`.
- `git show --stat` of commits da18ac03c4, 2762695536 and bc4f8d6549, piped through `grep -v "/ee/"`. This is file names only, no content.
- `git log --all --diff-filter=A --name-only -- '*rbac*' '*project-role-middleware*'`, piped through `grep -v "/ee/"`. This is file names only, no content.

EE symbols and modules seen only in import lines of MIT files: `rbacMiddleware`, `getPrincipalRoleOrThrow`, `assertRoleHasPermission`, `assertUserHasPermissionToFlow` (from `ee/authentication/project-role/rbac-middleware`), `rbacService` (from `ee/authentication/project-role/rbac-service`), `projectRoleService`, `projectMemberRepo` (from `ee/projects/project-role/project-role.service`), `ProjectRoleEntity` (from `ee/projects/project-role/project-role.entity`), `projectRoleModule` (from `ee/projects/project-role/project-role.module`), `projectMemberService` (from `ee/projects/project-members/project-member.service`), `ProjectMemberEntity`, `projectMemberModule`, `platformMustBeOwnedByCurrentUser`, `platformMustHaveFeatureEnabled`, `projectMustBeTeamType` (from `ee/authentication/ee-authorization`). The historical file name `project-role-middleware.ts` (renamed to `rbac-middleware.ts`) appeared in a `--stat` listing.

## 4. Behavioural spec

### 4.1 Domain
- **ProjectRole** (shared `ProjectRole`, `@activepieces/core-utils`) has `id`, `created`, `updated`, `name`, `permissions: string[]`, `platformId: string | null`, `type: string` (a `RoleType` value), and an optional `userCount`, which is computed and not stored.
- **Default roles**: `type = DEFAULT`, `platformId = null`, visible to every platform, and immutable through the API. Names come from shared `DefaultProjectRole` (`'Admin'`, `'Editor'`, `'Viewer'`). Permissions come from shared `rolePermissions`:
  - Admin: all 27 `Permission` values.
  - Editor: everything except `WRITE_PROJECT_MEMBER`, `WRITE_INVITATION`, `WRITE_ALERT`, `READ_ALERT` and `WRITE_PROJECT`.
  - Viewer: `READ_APP_CONNECTION`, `READ_FLOW`, `READ_PROJECT_MEMBER`, `READ_INVITATION`, `READ_PROJECT`, `READ_RUN`, `READ_FOLDER`, `READ_TABLE`, `READ_MCP`, `READ_KNOWLEDGE_BASE`, `READ_VARIABLE`.
  - There is no Operator *project* role any more: migration `RemoveOperatorRole1769613456917` deleted it (or turned it into a CUSTOM role on Enterprise when it was in use).
- **Custom roles**: `type = CUSTOM`, `platformId` set to the owning platform, with any list of permission strings. Platform admins create them.

### 4.2 Role seed (`rolesSeed`, run by `databaseSeeds.run()` at every boot and after every test DB truncate)
- For each `DefaultProjectRole`, upsert into `project_role`, keyed on `id`, the row `{ id: fixedId, name, permissions: rolePermissions[name], type: 'DEFAULT' }`. `platformId` stays NULL.
- The fixed IDs must never change: Admin `461ueYHzMykyk5dIL8HzQ`, Editor `sjWe85TwaFYxyhn2AgOha`, Viewer `aJVBSSJ3YqZ7r1laFjM0a`. The same IDs are inserted by migration 1731424289830 (under the old upper-case names). The seed's upsert renames them and refreshes their permissions on every boot.
- Log `info` `{ name: 'rolesSeed' }` "Seeding roles" (current behaviour).
- The seed runs in every edition, so `role-seed.ts` must import the clean-room entity. Repos resolve by schema name (`repoFactory`), so the seed works whichever `project_role` schema is registered.

### 4.3 DB table `project_role` (source: migration 1731424289830-CreateProjectRoleTable.ts; no later migration alters its columns)
| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | varchar(21) | NOT NULL | PK `PK_3c677495ab48997b2dc02048289` |
| created | timestamptz | NOT NULL | default now() |
| updated | timestamptz | NOT NULL | default now() |
| name | varchar | NOT NULL | no unique index |
| permissions | varchar[] (`character varying array`) | NOT NULL | |
| platformId | varchar | NULL | no FK and no index in migrations |
| type | varchar | NOT NULL | `DEFAULT` or `CUSTOM` |

- Inbound FKs, both `ON DELETE CASCADE`:
  - `project_member.projectRoleId` → `project_role.id` as `fk_project_member_project_role_id` (migrations 1731424289830, 1732790673766, 1764867709704).
  - `user_invitation.projectRoleId` → `project_role.id` as `fk_user_invitation_project_role_id` (migration 1731424289830; the CE `UserInvitationEntity` relation targets `'project_role'`).
- Entity schema name MUST be `project_role`. Tests call `db.save('project_role')` and `findOneByOrFail('project_role', { name })`, and the CE `user_invitation` relation targets it. Columns: `BaseColumnSchemaPart` plus `name` (String), `permissions` (String, `array: true`), `platformId` (String, nullable) and `type` (String).
- Tests run PGlite with `synchronize: true`, so do NOT declare indexes, uniques or FKs that the migrations don't have. They would exist in tests but not in production. No new migration is needed.
- Register the schema in `project-roles-rbac.entities.ts`. The clean-room schema overrides the licensed one by name.

### 4.4 HTTP endpoints (prefix `/v1/project-roles`; the server mounts under `/api`)
Contract source: `packages/web/src/features/platform-admin/api/project-role-api.ts` plus the integration tests. Today the module is registered only in CLOUD and ENTERPRISE (`ee-loader.ts`). The clean-room module is registered in Community from `project-roles-rbac.feature.ts`.

1. **GET `/v1/project-roles`**: list roles.
   - Security: `securityAccess.publicPlatform([USER, SERVICE])`. Any platform user may list; a MEMBER gets 200 (test).
   - No query params are sent by the web.
   - Response 200 `SeekPage<ProjectRole>`: the default roles (`platformId IS NULL`) plus the CUSTOM roles where `platformId = principal.platform.id`. Each role carries `userCount`, the number of `project_member` rows with `projectRoleId = role.id AND platformId = principal.platform.id`. `next` and `previous` are null.
   - No plan gate. Tests call it with `projectRolesEnabled=false` and expect 200.
2. **GET `/v1/project-roles/:id`**: get one role.
   - Security: `publicPlatform([USER, SERVICE])`.
   - Visible means default, or custom on the caller's platform. Otherwise `ENTITY_NOT_FOUND` (404).
   - Response 200 `ProjectRole`.
3. **POST `/v1/project-roles`**: create a role.
   - Security: `securityAccess.platformAdminOnly([USER, SERVICE])`. A MEMBER gets 403 `AUTHORIZATION` (test).
   - Body: `CreateProjectRoleRequestBody` (`name` must match `SAFE_STRING_PATTERN` `^[^./]+$`; `permissions: string[]`; `type: RoleType`). Unknown body keys are stripped, because tests post a full mock role including `id`, `platformId`, `created` and `updated`.
   - Stores `platformId = principal.platform.id`. Tests assert this even when the body contains another `platformId`.
   - Server generates `id` with `apId()`.
   - Permissions are stored exactly as given; strings are NOT validated against the enum. Tests use `['read', 'write']`.
   - Response **201** `ProjectRole`, and the response's `permissions` equal the request's.
   - Side effect: `applicationEvents(log).sendUserEvent(request, { action: PROJECT_ROLE_CREATED, data: { projectRole } })`, emitted exactly once.
4. **POST `/v1/project-roles/:id`**: update a role.
   - Security: `platformAdminOnly([USER, SERVICE])`. A MEMBER gets 403.
   - Body: `UpdateProjectRoleRequestBody` (optional `name` and `permissions`).
   - Look up `{ id, platformId: principal.platform.id }`; if not found, `ENTITY_NOT_FOUND` (404). Default roles are therefore not editable.
   - Apply only the provided fields. Do not reject because of the stored `type`: the test seeds a random `type` on a platform-owned role and still expects 200.
   - Response **200** `ProjectRole`.
   - Side effect: `PROJECT_ROLE_UPDATED`, emitted exactly once.
5. **DELETE `/v1/project-roles/:name`**: delete a role. The path param is the role **name**: the web passes `role.name`, and tests delete by name.
   - Security: `platformAdminOnly([USER, SERVICE])`. A MEMBER gets 403 before any lookup (the test passes an id).
   - Look up `{ name, platformId: principal.platform.id }`; if not found, `ENTITY_NOT_FOUND` (404). An unknown name returns 404 in tests, and default roles can't be deleted.
   - Delete the row. The DB cascade removes its `project_member` and `user_invitation` rows; the UI warns "will remove {count} project member(s) and all associated invitations".
   - Response **200** with an empty body. Tests expect `OK`, not 204.
   - Side effect: `PROJECT_ROLE_DELETED`, emitted exactly once, with the deleted role as data.
6. **GET `/v1/project-roles/:id/project-members`**: list the members holding a role.
   - Security: USER or SERVICE. OpenAPI documents API-key security with tag `project-members`, and `:id` matches the ApId pattern. Recommended: `platformAdminOnly([USER, SERVICE])`, see 6.2.
   - Query: `ListProjectMembersForProjectRoleRequestQuery` (`cursor?`, `limit?`; the web sends `limit: 10`).
   - The role must be visible (default or the caller's custom role), else 404.
   - Response 200 `SeekPage<ProjectMemberWithUser>`: `project_member` rows with `projectRoleId = :id AND platformId = principal.platform.id`, each joined with `user` (`UserWithMetaInformation`), `projectRole`, and `project` (`ProjectMetaData` `{ id, displayName }`). Cursor pagination uses the standard paginator.

Audit payload (`ProjectRoleEvent.data.projectRole`) picks `id, created, updated, name, permissions, platformId`. The event schema is already registered in `app.ts`.

### 4.5 Plan-flag gating
- RBAC enforcement does NOT depend on `projectRolesEnabled`. The test plan default is `projectRolesEnabled: false`, yet `describeRolePermissions` (flow, app-connection) and `authorization-v2-project.test.ts` still expect `PERMISSION_DENIED` for Viewers.
- Reads (endpoints 1, 2 and 6) are not plan-gated.
- Create, update and delete: see assumption 6.3. The recommendation is to gate on `customRolesEnabled`, returning 402 `FEATURE_DISABLED` via `ossEeAuthorization`'s feature gate. Run the gate after the admin check, so non-admins still get 403.
- In Community the fixed plan has `projectRolesEnabled` and `customRolesEnabled` both true.

### 4.6 RBAC enforcement (the interface CE code calls)
Error-to-status mapping (error-handler): `AUTHORIZATION` and `PERMISSION_DENIED` give 403, `ENTITY_NOT_FOUND` gives 404, `FEATURE_DISABLED` gives 402.

**Role resolution for a user in a project** (needed by every check below). This overlaps with the project-members feature (`projectMemberService.getRole`, consumed by `websockets.service.ts`), so the two specs must agree on one implementation.
- Returns the user's effective `ProjectRole`, or null when the user has no access:
  1. If the project doesn't exist (or is soft-deleted), or its `platformId` differs from the user's `platformId`, return null.
  2. A user with `platformRole = ADMIN` gets the default **Admin** role (ee-projects.md: "ADMIN if owner/platform admin").
  3. The project owner (`project.ownerId === userId`) gets **Admin**.
  4. If there's a `project_member` row for `(projectId, userId)`, return its `projectRoleId` role.
  5. A user with `platformRole = OPERATOR` on a project that is not another user's PERSONAL project gets **Editor** (assumption 6.5).
  6. Otherwise return null.
- Must read fresh from the DB with no caching: tests change memberships and roles between requests.

**`assertPrincipalAccessToProject({ principal, permission?, projectId })`**. The CE call in `authorize.ts` is `rbacService(log).assertPrinicpalAccessToProject({ principal, permission, projectId })` (note the typo; keep that name or update the call site). `authorize.ts` has already thrown `AUTHORIZATION` "Project ID is required" when `projectId` is nil.
- USER:
  - Resolve the role. If it's null, throw `AUTHORIZATION` with `params.message = 'No role found for the user'` (exact text, asserted with `objectContaining`).
  - If `permission` is defined and not in `role.permissions`, throw `PERMISSION_DENIED` with `params { userId: principal.id, projectId, projectRole: role, permission }`. Tests assert `code` plus `params.userId` and `params.projectId` in the JSON body.
  - If `permission` is undefined, any resolved role passes.
- ENGINE: if `principal.projectId !== projectId`, throw `AUTHORIZATION` with message `'Engine is not allowed to access this project'`. No role check.
- SERVICE: if the project doesn't exist or `project.platformId !== principal.platform.id`, throw `AUTHORIZATION` with message `'Service is not allowed to access this project'`. No role check.
- Other principal types never reach this function, because `authorize.ts` checks `allowedPrincipals` first.

**`getPrincipalRoleOrThrow(userId, projectId, log)`** (called by `mcp/mcp-permissions.ts`):
- Returns the resolved `ProjectRole`.
- Throws `ActivepiecesError` `AUTHORIZATION` when the role is null. MCP catches exactly that code and converts it into per-tool "no role found" errors.
- `mcp-rbac.test.ts` expects an Editor to run write tools, a Viewer to be denied `WRITE_FLOW` and `UPDATE_FLOW_STATUS` with text containing "Permission denied" and the permission name, a Viewer to run read tools, and tools without a permission to pass for any role.

**`assertRoleHasPermission(principal, projectId, permission, log)`** (called by `user-invitations/user-invitation.module.ts`):
- For a USER principal: resolve the role. If it's null, throw `AUTHORIZATION` ('No role found for the user'). If the permission is missing, throw `PERMISSION_DENIED` with the params above. Invitations tests: an Editor or Viewer inviting to a project gets 403 with `code: 'PERMISSION_DENIED'`.
- Non-USER principals return without checking. A SERVICE API key can invite to a project (201); the caller has already verified the platform.

**`assertUserHasPermissionToFlow(principal, projectId, operationType, log)`** (called by `flows/flow/flow.controller.ts` for `POST /v1/flows/:id`; the route itself already requires `UPDATE_FLOW_STATUS`):
- Non-USER principals return without checking.
- For a USER, the required permission depends on the operation:
  - `CHANGE_STATUS` and `LOCK_AND_PUBLISH` require `UPDATE_FLOW_STATUS`.
  - Every other `FlowOperationType` requires `WRITE_FLOW`.
- Failure throws `PERMISSION_DENIED` (params as above), or `AUTHORIZATION` when there is no role.
- Flow test: a Viewer's CHANGE_STATUS gets 403 `PERMISSION_DENIED`; Admin and Editor pass.

**`projectRoleService`** (called by the user-invitation module and service):
- `getOneOrThrow({ name, platformId })`: the role with that name that is either default (`platformId IS NULL`) or belongs to `platformId`. Invitations pass default names such as 'Editor' together with a platformId. Not found throws `ENTITY_NOT_FOUND` (404).
- `getOneOrThrowById({ id })`: the role by id, else `ENTITY_NOT_FOUND`. Used to enrich invitation lists (`projectRole` field) and on accept.

**`projectMemberRepo`** (imported by `user/user-service.ts` from the project-role service): a repo getter for the `project_member` entity, called as `projectMemberRepo().find({ where: { projectId, platformId } })`. The project-members feature owns that entity. The implementer may export the getter from either feature and repoint the import.

Callers currently use positional parameters. Repo convention prefers one destructured object, so the implementer may change these signatures and update the CE call sites, keeping the behaviour above.

### 4.7 `rbacMiddleware` preHandler
- Licensed behaviour: `app.addHook('preHandler', rbacMiddleware)` immediately after `authorizationMiddleware`, in every edition. On main it was registered unconditionally in `app.ts` (line 206).
- No MIT source shows any behaviour of this hook beyond what `authorizationMiddleware` → `authorizeOrThrow` → `assertPrincipalAccessToProject` already enforces. Every 403/`PERMISSION_DENIED` in the integration tests is explained by 4.6.
- Recommendation: see 6.1. Set `ossEeLegacy.rbacMiddleware = false` in the same commit that wires the 4.6 functions to the CE call sites.

### 4.8 Other side effects, jobs and external services
- Side effects: audit events only (4.4). No emails, websockets, jobs, external services or caching.
- Websockets: `websockets.service.ts` resolves the role at connect time (USER principals). A null role throws `AUTHORIZATION` "User not allowed to access this project". Per-event permissions are then checked against `role.permissions`; for example `MANUAL_TRIGGER_RUN_STARTED` needs `WRITE_RUN`, so a Viewer is blocked and an Editor allowed. This uses the role resolution in 4.6 through `projectMemberService.getRole` (project-members feature).

### 4.8a CE call sites that import licensed code (the interface to provide)
| CE file | Symbol | Expected behaviour |
| --- | --- | --- |
| core/security/v2/authz/authorize.ts | `rbacService(log).assertPrinicpalAccessToProject` | 4.6 |
| mcp/mcp-permissions.ts | `getPrincipalRoleOrThrow` | 4.6 |
| user-invitations/user-invitation.module.ts | `assertRoleHasPermission`, `projectRoleService.getOneOrThrow` | 4.6 |
| user-invitations/user-invitation.service.ts | `projectRoleService.getOneOrThrowById` | 4.6 |
| flows/flow/flow.controller.ts | `assertUserHasPermissionToFlow` | 4.6 |
| user/user-service.ts | `projectMemberRepo` | 4.6 |
| database/seeds/role-seed.ts | `ProjectRoleEntity` | 4.2 and 4.3 |
| ee-loader.ts (via `ossEeLegacy.rbacMiddleware`) | `rbacMiddleware` | 4.7 |
| ee-loader.ts (CLOUD/EE only) | `projectRoleModule` | 4.4; register it in Community via the feature |

Related, owned by project-members: `projectMemberService.getRole` (websockets.service.ts) and `projectMemberService.hasPermissionOnAnyProject({ userId, platformId, permission })` (authorize.ts, for `nonEmbedUsersOnly`).

### 4.9 Web UI gating (no web change required)
- `useAuthorization().checkAccess(permission)` returns true in COMMUNITY or while loading. In other editions, when `platform.plan.projectRolesEnabled` is true, it fetches `GET /v1/project-members/role?projectId=` (project-members feature) and checks `role.permissions`. When the flag is false it allows everything. `RoutePermissionGuard` redirects to /404 when access is denied.
- Sidebar, Platform → Security → "Project Roles" (`/platform/security/project-roles`): shown with a lock when `!plan.projectRolesEnabled`.
- `ProjectRolePage`: wrapped in `LockedFeatureGuard` (`projectRolesEnabled`), and only lists roles when the flag is on. The "New Role" button is disabled with "Contact sales to unlock custom roles" when `!plan.customRolesEnabled`.
- Rows show `role.userCount`. DEFAULT roles are view-only (the dialog is disabled) and have no delete button. CUSTOM roles are editable and deletable by name. The create dialog always sends `type: CUSTOM`.
- Any create or update error shows the toast "Role name already exists".
- Invite dialog `ProjectRoleSelect`: lists roles only when `projectRolesEnabled`, and defaults to "Editor".

## 5. Tests used as spec
Integration tests are binding. They live under `test/integration/cloud/` and currently run against the licensed code. The clean-room implementation must satisfy the same scenarios under Community once the CE import paths are repointed.
- `test/integration/cloud/project-role/project-role.test.ts`:
  - Create gives 201, with `platformId` equal to the caller's platform and permissions echoed back. A non-admin gets 403.
  - List gives 200 for both the admin and a MEMBER.
  - Update gives 200; a non-admin gets 403.
  - Delete by name gives 200; a non-admin gets 403; an unknown name gives 404.
- `test/integration/cloud/project-role/project-role-events.test.ts`: create, update and delete each emit exactly one event (`PROJECT_ROLE_CREATED`, `PROJECT_ROLE_UPDATED`, `PROJECT_ROLE_DELETED`).
- `test/integration/cloud/core/authorization-v2-project.test.ts`: USER with Admin membership passes; nil projectId fails; SERVICE on the same platform passes and on another platform fails; disallowed principal fails; ENGINE on its own project passes and on another fails; a Viewer needing WRITE_FLOW gets PERMISSION_DENIED; no role gives AUTHORIZATION 'No role found for the user'; a custom role with the permission passes. It imports only CE `authorize.ts`.
- `test/integration/cloud/mcp/mcp-rbac.test.ts`: the `resolvePermissionChecker` scenarios. Note the CE edition bypass (6.7).
- `test/integration/cloud/flow/flow.test.ts` (create, update and list role matrices), `app-connection/app-connection.test.ts`, `tables/field-rbac.test.ts`, `tables/record-rbac.test.ts`, `websockets/manual-trigger-rbac.test.ts`, `user-invitations/user-invitations.test.ts` (role-based invite and list), `user/platform-user.test.ts` (invite-permission path), `store-entry/store-entry-controller.test.ts`, and `chat/chat.test.ts` (tool permission parity). All rely on default roles found by name in `project_role` and on 4.6.
- Harness facts:
  - Seeds run after every truncate, so the default roles always exist.
  - `createTestContext` owners are platform ADMIN and project owner, with no `project_member` row; they must resolve to Admin.
  - `createMemberContext` creates a MEMBER with a `project_member` row for the named role.
- No unit tests were used.

## 6. Open questions and assumptions
1. **`rbacMiddleware` semantics are not visible in MIT sources** (assumption). Recommendation: register no extra preHandler and flip `ossEeLegacy.rbacMiddleware` to false, because all observable enforcement goes through `authorizeOrThrow`. If the implementer wants defence in depth: for authenticated routes with `AuthorizationType.PLATFORM` and a `projectResource`, and a USER principal, when a projectId is extracted, assert the project's `platformId` equals `principal.platform.id` (`AUTHORIZATION` otherwise). Nothing more, since the invitation handlers do their own permission checks.
2. **Access for the role-members list (endpoint 6)** (assumption): `platformAdminOnly([USER, SERVICE])`. Only the admin page calls it, and it exposes users across projects.
3. **Plan gating of create, update and delete** (assumption): gate on `customRolesEnabled` (402), matching the web, which disables "New Role" without it. Tests are compatible because the mock plan sets `customRolesEnabled: true`. Reads stay ungated.
4. **Duplicate names** (assumption): reject a create or rename when the name equals a default role name, or another role's name on the same platform. Use `VALIDATION` (400) with message "Role name already exists". Name lookups (invitations, delete) would be ambiguous otherwise. The DB has no unique constraint; don't add one.
5. **OPERATOR role resolution** (assumption): Editor on any project of the platform except other users' PERSONAL projects. An explicit `project_member` row takes precedence. Sources: docs breaking change 0.78.1 and the `PlatformRole.OPERATOR` doc comment. The project-members spec must use the same rule.
6. **Create `type`** (assumption): always store `CUSTOM`, whatever the body says. The web always sends CUSTOM, and stored DEFAULT rows with a platformId would render as uneditable.
7. **CE bypasses outside this feature**: `mcp-permissions.ts` returns `ALLOW_ALL` unless the edition is CLOUD or ENTERPRISE, and the web `useAuthorization` allows everything in COMMUNITY. Now that Community has real roles, the recommendation is to include COMMUNITY in `EDITION_REQUIRES_RBAC` (one-line CE edit). Leave the web unchanged (out of scope) and record the decision.
8. **SERVICE principal on a non-existent project** (assumption): `AUTHORIZATION` (403) rather than 404, to avoid an existence oracle.
9. **List order** (assumption): default roles first (Admin, Editor, Viewer), then custom roles by `created` ascending.
10. **`userCount` for default roles** (assumption): counts members only within the caller's platform.
11. **`LOCK_AND_PUBLISH` mapping** (assumption): `UPDATE_FLOW_STATUS`. Docs say the historical Operator role (UPDATE_FLOW_STATUS without WRITE_FLOW) could "Publish / Toggle Flows". Both Admin and Editor have both permissions, so tests can't tell the difference.
12. **Engine and worker**: no worker usage found (`packages/server/worker` has no Permission or projectRole references).

## 7. Implementation notes

**Implementer sources:**
- Spec: specs/project-roles-rbac.md, specs/_orchestrator-decisions.md, oss-ee/README.md, FEATURES.md.
- Foundation/wave 1: oss-ee/oss-ee-legacy.ts, oss-ee-entities.ts, oss-ee-feature.ts, oss-ee.module.ts, authorization/oss-ee-authorization.ts, project-members/*.ts, project-releases/project-release/*.ts.
- Server (non-ee): core/security/v2/authz/authorize.ts, mcp/mcp-permissions.ts, database/seeds/role-seed.ts, user-invitations/*, flows/flow/flow.controller.ts, app.ts, ee-loader.ts (legacy switch use only), project/project-service.ts, core/db/repo-factory.ts, helper/application-events.ts, database/database-connection.ts and database-common.ts.
- Core: packages/core/utils (project-role, permission, activepieces-error), packages/core/shared project-role request schemas, FlowOperationType.
- Tests: test/integration/cloud/{project-role,mcp}/*, test/integration/ce/oss-ee/{chat,project-members,project-releases}.
- Web: packages/web/src/hooks/authorization-hooks.ts.

**Files created or changed:**
- Created in oss-ee/project-roles-rbac/: project-roles-rbac.entities.ts, .service.ts, .module.ts, rbac.service.ts; feature.ts updated.
- Repointed: authorize.ts, mcp-permissions.ts (CE added to enforced editions), role-seed.ts, user-invitation.module.ts, user-invitation.service.ts, flow.controller.ts.
- oss-ee-legacy.ts: rbacMiddleware = false for CE.
- project-releases (TODO resolved): PROJECT-type release diff/create require READ_PROJECT_RELEASE on the source project for USER principals; the principal is threaded from the module.
- Web: authorization-hooks.ts no longer bypasses COMMUNITY.
- Tests: test/integration/ce/oss-ee/project-roles-rbac/{project-role,project-role-events,mcp-rbac}.test.ts; chat.test.ts: un-skipped the 2 VIEWER tool-permission-parity cases.

**Divergences and decisions:**
- No extra preHandler for rbacMiddleware (spec 6.1): all enforcement goes through authorizeOrThrow.
- Functions take a single object parameter; `assertPrinicpalAccessToProject` renamed `assertPrincipalAccessToProject`.
- Missing or soft-deleted project gives ENTITY_NOT_FOUND (404) for USER and SERVICE, not AUTHORIZATION (spec 6.8): existing binding tests (project update on deleted project, project-releases, /v1/projects/platforms) expect 404. A SERVICE on another platform still gets AUTHORIZATION.
- Create/update/delete gated on customRolesEnabled (402) after the admin check; create always stores CUSTOM; duplicate names (case-insensitive, vs defaults and same platform) give VALIDATION "Role name already exists" (409 under this repo's mapping).
- Members-list route is platformAdminOnly. List order: defaults (Admin, Editor, Viewer) then custom by created.
- projectMemberRepo import in user-service.ts already points at project-members (wave 1); the licensed ProjectRoleEntity is overridden by name.

**Tests:** test/integration/ce/oss-ee (all features) under AP_EDITION=ce: 388 passed, 1 skipped, 2 failed. The 2 failures are outside this feature (piece-sets default-set hook on project create; secret-managers test posting to /v1/global-connections, which is not implemented in this branch). The project-roles-rbac, chat, project-members and project-releases suites all pass. Typecheck clean. Lint: 0 errors in files I touched; 3 import-order errors remain in ee-loader/other features' files from the merge.

**Clean-room disclosures:** none.
