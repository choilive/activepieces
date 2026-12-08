# Spec: project-members

## 1. Header
- Feature: project-members (the `project_member` table, list / update-role / delete member endpoints, current-user role lookup, membership lookups used by Community code, and the membership side of invitation acceptance)
- Author: spec agent: project-members
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`). The files were read in the working tree of `feat/oss-ee-clean-room` (HEAD 6f116be6a2 = main + clean-room docs). Files that `git status` lists as modified or untracked (app.ts, ee-loader.ts, database-connection.ts, oss-ee/**) were read in their working-tree state.

## 2. Sources consulted

| Path | Contribution |
| --- | --- |
| tmp/spec-agent-common.md | Spec-author rules and output format |
| packages/server/api/src/app/oss-ee/README.md, SPEC_TEMPLATE.md, oss-ee-legacy.ts, oss-ee.module.ts, oss-ee-entities.ts, project-members/project-members.entities.ts, project-members/project-members.feature.ts | Clean-room process, the feature stub slot, registration order (project-roles-rbac is registered before project-members) |
| packages/server/api/src/app/oss-ee/specs/foundation.md | Community plan (every non-billing flag on, so `projectRolesEnabled` is true), SHOW_PROJECT_MEMBERS flag is true in Community, email service, authorization helpers |
| packages/core/shared/src/lib/ee/project-members/project-member.ts | `ProjectMember`, `ProjectMemberWithUser`, `ProjectMemberId` |
| packages/core/shared/src/lib/ee/project-members/project-member-request.ts | `ListProjectMembersRequestQuery`, `UpdateProjectMemberRoleRequestBody`, `GetCurrentProjectMemberRoleQuery`, `AcceptInvitationRequest`, `AcceptProjectResponse` |
| packages/core/shared/src/lib/management/project/project-member.ts | `DefaultProjectRole` (Admin / Editor / Viewer) |
| packages/core/shared/src/lib/ee/authn/access-control-list.ts | `rolePermissions`: the permission sets of the default roles |
| packages/core/shared/src/lib/management/project-role/project-role.request.ts | `ListProjectMembersForProjectRoleRequestQuery` |
| packages/core/shared/src/lib/core/user/user.ts (`UserWithMetaInformation`, `PlatformRole`) | Shape of `ProjectMemberWithUser.user`; the OPERATOR role exists |
| packages/core/shared/src/lib/management/project/project.ts (`ProjectMetaData`) | Shape of `ProjectMemberWithUser.project` |
| packages/core/utils/src/lib/project-role.ts | `ProjectRole` shape (includes optional `userCount`) |
| packages/core/utils/src/lib/permission.ts (grep only) | READ/WRITE_PROJECT_MEMBER and READ/WRITE_INVITATION permission names |
| packages/core/utils/src/lib/activepieces-error.ts (grep) | `PERMISSION_DENIED` params `{ userId, projectId, projectRole, permission }` |
| packages/core/shared/src/lib/ee/audit-events/index.ts (grep for member/invit) | No audit event exists for project-member changes |
| .agents/features/ee-projects.md | Entity summary, service method list (upsert / list / getRole / update / delete / getIdsOfProjects), getRole returns Admin for owner or platform admin, RBAC routing |
| .agents/features/user-invitations.md | How invitations are created, accepted and provisioned into memberships; auto-accept rules |
| .agents/features/users.md | PlatformRole semantics (ADMIN / MEMBER / OPERATOR) |
| .agents/features/projects.md, authentication.md, ee-authentication.md, managed-auth.md (grep for "member") | Project visibility for members; managed-auth upserts membership with a role (default EDITOR) |
| docs/admin-guide/guides/permissions.mdx | Role/permission table for end users |
| docs/install/reference/breaking-changes.mdx (Operator / Project Members entries) | 0.78.1: "Platform Operator role can now edit all projects"; history of the EXTERNAL_CUSTOMER and OPERATOR roles |
| docs/endpoints/project-members/{list,delete,schema}.mdx, docs/docs.json (grep) | The public API documents only list and delete |
| docs/openapi.json (paths containing `project-member`, schemas named `*member*`) | Exact public contract: query params, 200/204 responses, `project-member` schema, `/v1/project-roles/{id}/project-members` |
| packages/server/api/src/app/app.ts (lines 365-385 + import line) | `globalRegistry.add(ProjectMember, { id: 'project-member' })` (OpenAPI schema id) |
| packages/server/api/src/app/ee-loader.ts (import lines, entity list, registerEdition) | Licensed module/entity names registered in ENTERPRISE/CLOUD |
| packages/server/api/src/app/user-invitations/user-invitation.service.ts | `provisionUserInvitation` calls `upsert({ projectId, userId, projectRoleName })`; accept and auto-accept flow |
| packages/server/api/src/app/user-invitations/user-invitation.module.ts | Invitation routes, auto-accept rule, `securityAccess` usage pattern, the `/accept` contract |
| packages/server/api/src/app/user-invitations/user-invitation.entity.ts | EntitySchema conventions (index/FK naming) |
| packages/server/api/src/app/core/websockets.service.ts | `getRole({ projectId, userId })` gates socket connect; role permissions gate events |
| packages/server/api/src/app/core/security/v2/authz/authorize.ts | `hasPermissionOnAnyProject({ userId, platformId, permission })` for non-embed members |
| packages/server/api/src/app/core/security/v2/authz/projectIdExtractor.ts, authorization-middleware.ts | How a `TABLE` project resource resolves `projectId` from a row id (404 when the row is missing) |
| packages/server/api/src/app/core/security/authorization/common.ts, fastify-security.ts (grep) | `securityAccess.project/publicPlatform/unscoped`, `ProjectResourceType.TABLE` |
| packages/server/api/src/app/app-connection/app-connection-service/app-connection-service.ts (getOwners) | `list({ platformId, projectId, cursorRequest: null, limit: 1000, projectRoleId: undefined })`, reads `user.firstName/lastName/email`; returns only admins in COMMUNITY |
| packages/server/api/src/app/user/user-service.ts (getUsersForProject, listProjectUsers, delete, removeFromPlatform, isUserPrivileged) | Uses `projectMemberRepo().find({ where: { projectId, platformId } })`; returns only admins in COMMUNITY; ADMIN and OPERATOR are "privileged" |
| packages/server/api/src/app/project/project-service.ts (getAllForUser, applyProjectsAccessFilters) | Raw SQL on `project_member` (`"projectId"`, `"userId"`, `"platformId"`) decides which projects a non-privileged user sees |
| packages/server/api/src/app/authentication/authentication.service.ts, authentication-utils.ts (grep + excerpts) | Sign-up / sign-in call `provisionUserInvitation`; default project selection |
| packages/server/api/src/app/database/seeds/role-seed.ts | Fixed ids of the default roles (Admin `461ueYHzMykyk5dIL8HzQ`, Editor `sjWe85TwaFYxyhn2AgOha`, Viewer `aJVBSSJ3YqZ7r1laFjM0a`) |
| packages/server/api/src/app/database/migration/postgres/1701647565290-ModifyProjectMembersAndRemoveUserId.ts, 1717961669938-ModifyProjectMembers.ts, 1731424289830-CreateProjectRoleTable.ts, 1732790673766-AddProjectRelationInUserInvitation.ts, 1764867709704-UnifyCommunityWithEnterprise.ts, 1769613456917-RemoveOperatorRole.ts | Schema history of `project_member` (CE migrations only) |
| packages/server/api/src/app/database/postgres-connection.ts (import lines) | Names of the licensed migrations that originally created the table |
| packages/server/api/src/app/database/database-connection.ts (loadEditionEntities) | Needed to run the schema introspection |
| packages/server/api/src/app/helper/error-handler.ts (status map) | AUTHORIZATION / PERMISSION_DENIED → 403, ENTITY_NOT_FOUND → 404, FEATURE_DISABLED → 402, VALIDATION → 409 |
| packages/server/api/package.json (`check-migrations`) | CE schema-drift check that the entity must pass |
| Local PGlite (AP_EDITION=ce) after all migrations: information_schema.columns, pg_indexes, pg_constraint for `project_member` (script `packages/server/api/tmp/introspect-pm.ts`, a copy of the foundation's git-ignored introspect.ts plus `databaseEntities.load()`) | Exact columns, types, nullability, PK, unique index, FKs. An EE introspection was attempted, but PGlite refuses `ee`. |
| packages/server/api/test/integration/cloud/project-members/project-members.test.ts | Binding endpoint behaviour |
| packages/server/api/test/integration/cloud/user-invitations/user-invitations.test.ts (grep of scenarios) | Invitation scenarios that create memberships |
| packages/server/api/test/integration/cloud/authn/cloud-authn.test.ts (lines 150-225) | Sign-up with an ACCEPTED project invitation creates a membership |
| packages/server/api/test/integration/cloud/managed-authn/external-token.test.ts (lines 270-325) | External token upserts a membership with the role named in the token |
| packages/server/api/test/integration/cloud/core/authorization-v2-project.test.ts | RBAC via membership; "No role found for the user" for non-members |
| packages/server/api/test/integration/cloud/project/project.test.ts (membership excerpts, operator section) | Project visibility via membership; operator sees all projects |
| packages/server/api/test/integration/cloud/user/platform-user.test.ts (lines 60-120) | `hasPermissionOnAnyProject` path (WRITE_INVITATION custom role) |
| packages/server/api/test/integration/cloud/store-entry/store-entry-controller.test.ts (grep) | Saves `project_member` rows directly |
| packages/server/api/test/integration/cloud/websockets/manual-trigger-rbac.test.ts | `getRole` returns the membership role (with permissions) even with `projectRolesEnabled: false` |
| packages/server/api/test/helpers/test-context.ts, helpers/mocks/index.ts (createMockProjectMember, createMockProjectRole, createMockProject, mockAndSaveBasicSetup, createMockPlatformPlan), helpers/permission-test.ts | How tests seed memberships (`db.save('project_member', ...)`, random `platformId` default), default plan has `projectRolesEnabled: false`, default project type TEAM |
| packages/web/src/features/members/api/project-members-api.ts | HTTP contract: GET list, POST update, DELETE |
| packages/web/src/features/members/hooks/project-members-hooks.ts | List query enabled only when SHOW_PROJECT_MEMBERS and `plan.projectRolesEnabled`; limit 100 |
| packages/web/src/features/members/components/edit-role-dialog.tsx, project-member-card.tsx | Update body sends the role **name**; owner row is not editable |
| packages/web/src/app/components/project-settings/members/index.tsx, columns.tsx | Members table: ACTIVE members, platform admins/operators, pending invitations; owner and admin/operator rows are read-only |
| packages/web/src/app/components/project-settings/index.tsx, project-layout/project-dashboard-page-header.tsx | Members tab is enabled only for TEAM projects + READ_PROJECT_MEMBER + SHOW_PROJECT_MEMBERS |
| packages/web/src/api/authentication-api.ts, hooks/authorization-hooks.ts | `GET /v1/project-members/role?projectId=` → `ProjectRole \| null`; not called in COMMUNITY |
| packages/web/src/features/connections/hooks/app-connections-hooks.ts, features/automations/hooks/use-owner-options.ts, features/flows/components/change-owner-dialog.tsx, app/components/flow-actions-menu.tsx, app/routes/automations/index.tsx, features/automations/components/automations-table*.tsx, features/members/components/invite-user/{invite-user-dialog.tsx,use-user-suggestions.ts} | Other list consumers: use `userId`, `user.email/firstName/lastName/imageUrl/status` |
| packages/web/src/features/platform-admin/api/project-role-api.ts, hooks/project-role-hooks.ts, app/routes/platform/security/project-role/project-role-users-table.tsx | `GET /v1/project-roles/:id/project-members` → `SeekPage<ProjectMemberWithUser>` using `user` and `project.{id,displayName}` |
| packages/web/src/features/members/components/role-selector.tsx | Operator described as "Access and edit flows in all projects" |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, read or viewed through git history. The following incidents are disclosed exactly. In each case no licensed content was displayed to me.

1. Recursive content searches whose scope included `packages/server/api/src/app/ee/` were run, and their output was piped through `grep -v` to drop ee paths. The coordinator later forbade this pattern. These were:
   - `grep -rlnE "project-member|projectMember|ProjectMember|project_member" packages/server/api/src packages/server/api/test packages/server/worker packages/web/src packages/core/shared/src --include='*.ts' --include='*.tsx' | grep -v "/src/app/ee/"` (file names only; ee lines filtered out).
   - `grep -rn "ee/projects/project-members\|projectMemberRepo\|projectMemberService\|ProjectMemberEntity\|projectMemberModule" --include='*.ts' api/src api/test worker | grep -v "api/src/app/ee/"` (run from packages/server).
   - `grep -rn "provisionUserInvitation\|hasAnyAcceptedInvitations" packages/server/api/src --include='*.ts' | grep -v "/app/ee/"`.
   - `grep -rn "getIdsOfProjects\|getRole(\|hasPermissionOnAnyProject" --include='*.ts' . | grep -v "^./ee/"` (run from packages/server/api/src/app).
2. `rg -n "listProjectUsers" -g '!packages/server/api/src/app/ee/**' -g '!packages/ee/**' /Users/.../packages/server /Users/.../packages/web/src`. Because the search roots were absolute, the exclusion globs may not have applied. The only output was a line from `user/user-service.ts`.
3. Schema introspection: running the migrations with tsx loads `ee-loader.ts` and the licensed migrations/entities (the foundation spec did the same). Two failed runs printed stack traces that contained the path `packages/server/api/src/app/ee/chat/prompt/chat-prompt.ts` with line numbers, caused by a missing asset file. No source lines were printed. Only the resulting `project_member` schema was used.

EE symbols and modules seen only in import lines (or call sites) of MIT files:
- `projectMemberService` (`ee/projects/project-members/project-member.service`), with methods `list`, `getRole`, `hasPermissionOnAnyProject` and `upsert` at CE call sites.
- `projectMemberRepo` (`ee/projects/project-role/project-role.service`).
- `ProjectMemberEntity` (`ee/projects/project-members/project-member.entity`) and `projectMemberModule` (`ee/projects/project-members/project-member.module`).
- `projectRoleService`, `ProjectRoleEntity` and `projectRoleModule` (`ee/projects/project-role/*`).
- `rbacService` (`ee/authentication/project-role/rbac-service`) and `assertRoleHasPermission` / `rbacMiddleware` (`ee/authentication/project-role/rbac-middleware`).
- `platformMustBeOwnedByCurrentUser`, `platformMustHaveFeatureEnabled` and `projectMustBeTeamType` (`ee/authentication/ee-authorization`).
- `smtpEmailSender` and `emailService` (`ee/helper/email/*`), `platformProjectService` (`ee/projects/platform-project-service`) and `otpService`.
- The licensed migrations `AddProjectMembers1689177797092` and `ProjectMemberRelations1694381968985`.
- The other ee-loader names already listed in foundation.md.
- The method list in `.agents/features/ee-projects.md`: `upsert`, `list`, `getRole`, `update`, `delete` and `getIdsOfProjects`.

## 4. Behavioural spec

### 4.1 Domain
A project member links a user to a project with a project role on a platform. It is the only way a platform `MEMBER` gets access to a TEAM project. The role is a `project_role` row: one of the default roles (type DEFAULT, `platformId` null, names `Admin` / `Editor` / `Viewer`, fixed ids in role-seed.ts, permissions = `rolePermissions`) or a platform CUSTOM role. Roles are owned by the project-roles-rbac feature, and this feature reads them.

### 4.2 DB table `project_member` (no migration needed, the table already exists in every edition)
Source: CE migration `1764867709704-UnifyCommunityWithEnterprise.ts` (creates the table for Community), confirmed by PGlite introspection (AP_EDITION=ce). Edition history: 1717961669938 and 1731424289830 / 1732790673766 for EE/Cloud.

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | varchar(21) | NOT NULL | (PK `PK_64dba8e9dcf96ce383cfd19d6fb`) |
| created | timestamptz | NOT NULL | now() |
| updated | timestamptz | NOT NULL | now() |
| projectId | varchar(21) | NOT NULL | |
| platformId | varchar(21) | NOT NULL | |
| userId | varchar(21) | NOT NULL | |
| projectRoleId | varchar(21) | NOT NULL | |

- Unique index `idx_project_member_project_id_user_id_platform_id` on (`projectId`, `userId`, `platformId`).
- FK `fk_project_member_project_id`: `projectId` → `project(id)` ON DELETE CASCADE.
- FK `fk_project_member_user_id`: `userId` → `user(id)` ON DELETE CASCADE.
- FK `fk_project_member_project_role_id`: `projectRoleId` → `project_role(id)` ON DELETE CASCADE.
- There is **no FK on `platformId`**. Tests insert rows with a random `platformId`.
- The EntitySchema must be named `project_member` (tests use `db.save('project_member', …)` and `getRepository('project_member')`). It must reproduce exactly these columns, the index and the three FK names and ON DELETE rules, so that `npm run check-migrations` (run with AP_EDITION=ce) finds no drift. Do not declare a relation that would create a `platformId` FK.
- Cascade consequences: deleting a project, user or project role deletes its memberships. Deleting a custom role silently removes every membership that uses it.

### 4.3 HTTP endpoints (prefix `/v1/project-members`, served under `/api`)

#### GET `/v1/project-members` (list, public API)
- Principals: USER and SERVICE. Project-scoped; the project comes from query `projectId`. Required permission is `READ_PROJECT_MEMBER`, which all three default roles have.
- The project-scoped security means a SERVICE principal must belong to the project's platform, otherwise 403. A USER needs a role on the project with the permission, otherwise 403 (`AUTHORIZATION` when there is no role, `PERMISSION_DENIED` when the permission is missing). The RBAC check is owned by project-roles-rbac and uses `getRole` (4.5).
- Query: `ListProjectMembersRequestQuery` = `{ projectId: string (required), projectRoleId?: string, cursor?: string, limit?: number }`. Default limit: assumption A6.
- Response 200: `SeekPage<ProjectMemberWithUser>` = `{ data, next, previous }`. Each item is a `ProjectMember` plus:
  - `user`: `UserWithMetaInformation` with email, first and last name from the identity, `status`, `platformRole`, `imageUrl`, `externalId`, `lastActiveDate`, …
  - `projectRole`: the full `ProjectRole`.
  - `project`: `{ id, displayName }`.
- Filters: `projectId` (always), `platformId` = principal's platform (multi-tenant rule), and `projectRoleId` when given. Inactive users are included; the web filters on `user.status === ACTIVE` itself.
- OpenAPI: tag `project-members`, `security: [SERVICE_KEY_SECURITY_OPENAPI]`, response `SeekPage(ProjectMemberWithUser)`. The list is documented in docs/openapi.json, so it must not be hidden.

#### POST `/v1/project-members/:id` (update role, not in the public docs)
- Principals: USER and SERVICE. Project-scoped; the project is resolved from the member row with id `:id`. If the row is missing → 404 `ENTITY_NOT_FOUND`. Required permission is `WRITE_PROJECT_MEMBER`.
- Body: `UpdateProjectMemberRoleRequestBody` = `{ role: string }`. This is a role **name**, not an id. The web sends `projectRole.name` values such as `Editor` or a custom role name. The binding test sends `'VIEWER'` and expects 200, so name resolution must accept the upper-case enum spelling of a default role (assumption A2).
- Effect: set `projectRoleId` to the resolved role and bump `updated`. The role must be a default role or a custom role of the project's platform; otherwise 404 `ENTITY_NOT_FOUND` (entityType `project_role`).
- Response 200. The web ignores the body; assumption A5 returns the updated `ProjectMember`.
- Errors per the binding tests:
  - A VIEWER member updating anyone (even themselves) → 403.
  - A user with no membership in the member's project (for example the owner of a different project) → 403.

#### DELETE `/v1/project-members/:id` (public API)
- Principals: USER and SERVICE. Project-scoped; the project is resolved from the member row `:id`. If missing → 404. Required permission is `WRITE_PROJECT_MEMBER`.
- Effect: hard-delete the row. Scope the delete by `id` **and the resolved `projectId`**, not by the principal's `platformId`. The binding test seeds a member with a random `platformId` in the caller's project and expects a real 204.
- Response 204, empty body (OpenAPI: `[StatusCodes.NO_CONTENT]: z.never()`, tag `project-members`, `security: [SERVICE_KEY_SECURITY_OPENAPI]`).
- Errors per the binding tests:
  - An EDITOR or VIEWER member → 403 with body `code: 'PERMISSION_DENIED'`, `params.userId` = caller, and `params.projectId` = the member's project.
  - An API key of platform A deleting a member of a platform-B project → 403.
- No server-side guard against removing the project owner (assumption A7); the UI hides that action.

#### GET `/v1/project-members/role` (current user's role, not in the public docs)
- Principal: USER. Platform-scoped (`publicPlatform([USER])`), with no project RBAC, so that non-members get `null` instead of a 403 (assumption A4).
- Query: `GetCurrentProjectMemberRoleQuery` = `{ projectId: string }`.
- Response 200: `ProjectRole | null`, the result of `getRole({ userId: principal.id, projectId })`. Return `null` if the project does not belong to the principal's platform.
- The web calls it only outside COMMUNITY and only when `plan.projectRolesEnabled` is true; with `retry: false` it falls back to "allow".
- Route-registration note: register `/role` so that it is not captured by `/:id` (Fastify resolves static segments first for GET; there is no GET `/:id`).

#### GET `/v1/project-roles/:id/project-members` (boundary with project-roles-rbac)
This route is documented in openapi.json under tag `project-members` and is used by the platform-admin "role users" sheet:
- Query: `ListProjectMembersForProjectRoleRequestQuery` = `{ cursor?, limit? }`.
- Response: `SeekPage<ProjectMemberWithUser>` with `project` filled in.
- Semantics: all memberships on the principal's platform whose `projectRoleId` = `:id`, across projects.

Whichever feature registers the `/v1/project-roles` prefix serves this route. This feature must provide the list lookup with `projectId` optional (4.5 `list`). The `ProjectRole.userCount` field shown by the roles feature is the count of `project_member` rows per role; this feature may expose a count helper for it.

### 4.4 Plan-flag gating
- None of the four project-member endpoints is gated by a plan flag. Evidence: the role-permission list test and the websocket RBAC test run with the default mock plan (`projectRolesEnabled: false`) and expect success. In Community the fixed plan has `projectRolesEnabled: true` anyway (foundation).
- The gating that does exist lives in CE invitation code and must stay as is:
  - creating or deleting a PROJECT invitation requires `projectRolesEnabled` (402 `FEATURE_DISABLED` otherwise);
  - provisioning a PROJECT invitation asserts `projectRolesEnabled` (`assertEqual … 'PROJECT_ROLES_NOT_ENABLED'`).

### 4.5 Service interface that Community code calls
Community currently imports these from licensed paths. The clean-room feature must provide equivalents with identical behaviour, and the Community importers are repointed to them.

| CE file | Symbol / call | Expected behaviour |
| --- | --- | --- |
| user-invitations/user-invitation.service.ts | `projectMemberService(log).upsert({ projectId, userId, projectRoleName })` | Resolve the role by name (default role, or a custom role of the project's platform; A2). `platformId` = the project's `platformId`. Insert, or on conflict on (`projectId`,`userId`,`platformId`) update `projectRoleId` (and `updated`). Returns the `ProjectMember`. Unknown role or project → `ENTITY_NOT_FOUND`. Idempotent. |
| core/websockets.service.ts | `projectMemberService(log).getRole({ projectId, userId })` → `ProjectRole \| null` | `null` means no access. Socket connect is then rejected with `AUTHORIZATION`. The returned role's `permissions` gate per-event handlers. |
| core/security/v2/authz/authorize.ts | `projectMemberService(log).hasPermissionOnAnyProject({ userId, platformId, permission })` → boolean | True when the user has at least one membership on `platformId` whose role's `permissions` include `permission`. Used for non-embed platform MEMBERs (for example `GET /v1/users` needs WRITE_INVITATION somewhere). |
| app-connection/app-connection-service/app-connection-service.ts (getOwners) | `projectMemberService(log).list({ platformId, projectId, projectRoleId: undefined, cursorRequest: null, limit: 1000 })` → `SeekPage<ProjectMemberWithUser>` | Same data as the GET endpoint. The caller reads `data[].user.{firstName,lastName,email}`. Currently skipped in COMMUNITY by an edition check in the caller (A9). |
| user/user-service.ts (getUsersForProject) | `projectMemberRepo().find({ where: { projectId, platformId } })` | A TypeORM repository for `project_member` (read `userId`). Currently skipped in COMMUNITY by an edition check in the caller (A9). |
| project/project-service.ts (applyProjectsAccessFilters) | raw SQL `SELECT "projectId" FROM project_member WHERE "userId" = :userId AND "platformId" = :platformId` | No import; depends only on table and column names. Memberships must be written with the project's `platformId`. |
| (RBAC, project-roles-rbac feature) | `getRole` | The RBAC check for USER principals resolves the role through `getRole`. "No role" → `AUTHORIZATION` with message `No role found for the user`. Role without the permission → `PERMISSION_DENIED { userId, projectId, projectRole, permission }`. |
| (managed-auth / embedding feature) | `upsert` | The external-token exchange upserts the membership with the role name from the token. The test expects `projectRoleId` = id of `Viewer` and `platformId` = the platform. |

`getRole({ projectId, userId })` resolution, in this order (A1, A3):
1. Load the project; if missing (or soft-deleted) → `null`. Load the user; if missing, or `user.platformId !== project.platformId` → `null`.
2. User is platform `ADMIN` of that platform → default `Admin` role.
3. User is the project owner (`project.ownerId === userId`) → default `Admin` role.
4. A membership row exists for (`projectId`, `userId`) → that row's role (with `permissions`).
5. User is platform `OPERATOR` → default `Editor` role.
6. Otherwise `null`.

Steps 2-3 are required for Community, where the websocket and RBAC paths call `getRole` for single-user personal and team projects.

`list` parameters: `{ platformId, projectId?: string, projectRoleId?: string, cursorRequest: string | null, limit: number }`. Use seek pagination (CE `buildPaginator` + `paginationHelper`) and join or enrich `user` (with identity), `projectRole` and `project`. When `projectId` is omitted, list across the platform (the role users sheet).

Repo rule (packages/server/CLAUDE.md, "N+1 Query Prevention"): build list enrichment and `hasPermissionOnAnyProject` with joins (`project_member` ⋈ `project_role` ⋈ `user`/`user_identity` ⋈ `project`) instead of per-row lookups.

Also expose `delete` and `update` (used by the routes), and `getIdsOfProjects({ userId, platformId })` → `string[]`, which the platform-projects-users feature may need.

### 4.6 Invitations → memberships (CE code, unchanged; the contract this feature must satisfy)
- `POST /v1/user-invitations` with `type: PROJECT`:
  - The project must be TEAM, the caller needs WRITE_INVITATION on it, and `projectRolesEnabled` must be on.
  - The role is looked up **by name** in the request (`projectRole`) and stored as `projectRoleId` on the invitation.
  - Status is ACCEPTED immediately for a SERVICE caller, or for an email that already has a user on the platform; otherwise PENDING.
- On accept (immediate, via `POST /v1/user-invitations/accept` with the JWT, or at sign-up / sign-in through `authenticationService` → `provisionUserInvitation({ email })`), for every ACCEPTED invitation of that email:
  - get or create the platform user;
  - for PROJECT invitations, assert `projectRolesEnabled`, load the role by id and, if the project exists and is not soft-deleted, call `upsert({ projectId, userId, projectRoleName: role.name })`;
  - delete the invitation.
  - The binding sign-up test expects a membership with `platformId` = the platform and `projectRoleId` = Editor's id.
- When auto-accepted and SMTP is configured, CE sends `emailService.sendProjectMemberAdded` (foundation email service). This feature sends no other email.
- Because `upsert` receives a name derived from an id, the name resolution must round-trip to the same role (A2).

### 4.7 Side effects, jobs, caching, external services
None. There are no audit events (shared has no project-member event), no websocket broadcasts, no jobs, no cache and no external service. The OpenAPI schema id `project-member` is registered by app.ts.

### 4.8 Web UI gating (no web change needed)
- `projectMembersHooks.useProjectMembers` runs only when flag `SHOW_PROJECT_MEMBERS` is true **and** `platform.plan.projectRolesEnabled` is true. In Community both are true after the foundation work, so the list endpoint **is** called in Community (on the dashboard header, the flow actions menu, the automations owner filter, the change-owner dialog, the invite dialog and the connections owners).
- The Members tab is enabled for TEAM projects with READ_PROJECT_MEMBER and the SHOW_PROJECT_MEMBERS flag.
- In COMMUNITY, `useAuthorization.checkAccess` always returns true and `/v1/project-members/role` is never called.
- The members table merges three kinds of row:
  - ACTIVE members;
  - ACTIVE platform ADMIN/OPERATOR users who are not members, shown with their platform role as read-only;
  - pending PROJECT invitations.
- Owner rows (`project.ownerId === member.userId`) are read-only.

## 5. Tests used as spec
Integration tests (binding). They must pass under CE once their imports point to the clean-room implementations; for example user-invitations.test.ts imports `emailService` from `src/app/ee/helper/email/email-service`, which becomes the foundation's oss-ee email service.
- `test/integration/cloud/project-members/project-members.test.ts`:
  - update (admin with a custom WRITE_PROJECT_MEMBER role, body `role: 'VIEWER'` → 200);
  - VIEWER → 403;
  - non-member owner of another project → 403;
  - list via API key (1 row, correct id);
  - list via API key on another platform's project → 403;
  - list allowed for Admin/Editor/Viewer members (default plan, `projectRolesEnabled` false);
  - delete by owner → 204 (member row has a random `platformId`);
  - delete by Editor/Viewer → 403 `PERMISSION_DENIED` with `userId`/`projectId` params;
  - delete via API key → 204;
  - delete via API key of another platform → 403.
- `test/integration/cloud/user-invitations/user-invitations.test.ts`: project invitations via user and API key (auto-accept → `upsert`), cross-platform → 403, personal project → 409, Editor/Viewer cannot invite.
- `test/integration/cloud/authn/cloud-authn.test.ts` ("auto verify invited users…"): sign-up provisions the membership (Editor, correct platformId).
- `test/integration/cloud/managed-authn/external-token.test.ts` ("Adds new user as a member…"): `upsert` with role name `Viewer`.
- `test/integration/cloud/core/authorization-v2-project.test.ts`: membership-based RBAC; non-member → `AUTHORIZATION` "No role found for the user"; custom role permissions honoured.
- `test/integration/cloud/websockets/manual-trigger-rbac.test.ts`: `getRole` returns the Viewer/Editor membership role; permissions gate MANUAL_TRIGGER_RUN_STARTED.
- `test/integration/cloud/user/platform-user.test.ts`: `hasPermissionOnAnyProject` (a member with a WRITE_INVITATION custom role can list users; one without cannot).
- `test/integration/cloud/project/project.test.ts`: membership grants project visibility (raw SQL path), and operators see all projects.
- `test/integration/cloud/store-entry/store-entry-controller.test.ts`, plus `helpers/test-context.ts#createMemberContext`: the `project_member` entity must be registered under that name.
- All of `test/integration/ce/**` must keep passing. In particular, websocket-using CE flows rely on `getRole` returning Admin for the platform admin / owner.

Unit tests: none reference project members.

## 6. Open questions and assumptions
- **A1 (getRole precedence):** platform ADMIN and project owner → Admin, ahead of any membership row. Source: .agents/features/ee-projects.md says "ADMIN if owner/platform admin". The ordering against an explicit membership is not specified; the most permissive choice was taken.
- **A2 (role name resolution):** used by `update` and `upsert`. Candidates are default roles plus custom roles with `platformId` = the project's platform. Take an exact name match first, then a case-insensitive match (needed by the `'VIEWER'` test and by legacy embed tokens that send `EDITOR`). If both a default and a custom role match, prefer the custom role. MIT sources are silent on name collisions.
- **A3 (operator):** OPERATOR gets the default Editor role on every project of the platform, based on breaking-changes 0.78.1 ("Operator role can now edit all projects") and the role-selector text. Whether others' PERSONAL projects are excluded is contradictory: .agents says excluded, while CE `applyProjectsAccessFilters` treats operators as privileged. Recommendation: include them, to match current CE project visibility.
- **A4 (`/role` security):** this is a USER-only, platform-scoped route that returns `null` for non-members instead of 403. Not covered by tests.
- **A5 (update response):** 200 with the updated `ProjectMember`. Tests check only the status, and the web ignores the body.
- **A6 (pagination):** order by `created` ASC (same as user invitations). Default `limit` 10 when omitted. The web always sends 100, and getOwners sends 1000.
- **A7 (owner protection):** no server-side protection against changing or removing the owner's membership; only the UI hides it.
- **A8 (TEAM-only):** member endpoints do not enforce `projectMustBeTeamType`. Invitations already do.
- **A9 (Community edition checks):** `appConnectionService.getOwners` and `userService.getUsersForProject` still short-circuit to "platform admins only" when the edition is COMMUNITY. Leaving them alone keeps current behaviour. If clean-room members should appear as connection owners or project users in Community, those two edition checks must be removed (a CE-code decision for the implementer and coordinator).
- **A10 (platform-removed users):** `userService.removeFromPlatform` keeps the user row, so memberships survive until the user is deleted. This feature does not clean them up (it belongs to platform-projects-users, if anywhere).
- Unknown: whether the licensed implementation emits any event or log on member changes. Assumed none.
- Unknown: the EE/Cloud schema of `project_member` could not be introspected (PGlite rejects `ee`). The CE schema above is authoritative for this work.

## 7. Implementation notes

**Implementer sources**
- Process/spec: /Users/mikechoi/Projects/activepieces/tmp/impl-agent-common.md, `oss-ee/README.md`, `oss-ee/FEATURES.md`, `specs/project-members.md`, `specs/_orchestrator-decisions.md`.
- Foundation: `oss-ee/oss-ee-legacy.ts`, `oss-ee.module.ts`, `oss-ee-entities.ts`, `oss-ee-feature.ts`, `authorization/oss-ee-authorization.ts`, `project-members/*` stubs.
- CE server code: `user-invitations/{user-invitation.entity,user-invitation.module,user-invitation.service}.ts`, `core/websockets.service.ts`, `core/security/v2/authz/{authorize,projectIdExtractor}.ts`, `core/security/authorization/{common,fastify-security}.ts`, `core/db/repo-factory.ts`, `app-connection/app-connection-service/app-connection-service.ts`, `user/{user-service,user-entity}.ts`, `project/{project-service,project-entity}.ts`, `helper/pagination/*`, `database/database-common.ts`, `ee-loader.ts` (lines 150-205, to see which editions register the licensed module; it is a CE-side MIT file).
- Shared: `packages/core/shared/src/lib/ee/project-members/*`, `.../core/user/user.ts`, `.../management/project/{project,project-member}.ts`, `packages/core/utils/src/lib/{project-role,permission}.ts`.
- Tests: `test/integration/cloud/{project-members,user,websockets,core,user-invitations,project}/*`, `test/helpers/{test-setup,mocks/index}.ts`.
- Not opened: anything under `ee/` or `packages/ee/`, `.agents/`, `docs/`.

**Files created or changed**
- Created: `oss-ee/project-members/project-members.{entities,service,module}.ts`; `test/integration/ce/oss-ee/project-members/*.test.ts` (6 files).
- Changed: `project-members.feature.ts` (registers the module), `core/websockets.service.ts`, `core/security/v2/authz/authorize.ts`, `app-connection/app-connection-service/app-connection-service.ts`, `user-invitations/user-invitation.service.ts`, `user/user-service.ts` (imports repointed to oss-ee; A9 edition short-circuits removed in `getOwners` and `getUsersForProject`).
- No legacy switch exists for project-members (the licensed module was only registered for ENTERPRISE/CLOUD), so `oss-ee-legacy.ts` is unchanged. No web change.

**Divergences and decisions**
- CE importers now import the oss-ee service directly (no hook): in ENTERPRISE/CLOUD the same service runs against the `project_member` table through `repoFactory` by schema name, so behaviour is equivalent; the licensed `projectMemberModule` still serves the routes there.
- A9 applied per the user decision.
- `getOneOrThrow`, `countByRole` and `getIdsOfProjects` are extra exports; the routes for `/v1/project-roles/:id/project-members` are NOT registered here (owned by project-roles-rbac, which should call `list({ platformId, projectId: undefined, projectRoleId, ... })`).
- `list` uses inner joins on user, identity, role and project in one query (no N+1); rows whose joins are missing are dropped.
- `upsert` is an `INSERT ... ON CONFLICT (projectId,userId,platformId) DO UPDATE projectRoleId, updated`.
- Update/delete resolve the member by id, then act by id + the member's projectId (the delete binding test seeds a random platformId). Update role lookup uses the caller's platform (A2 name resolution: exact custom, exact default, case-insensitive custom, case-insensitive default).
- `GET /role` is USER-only, platform-scoped, returns null when the project is in another platform (A4). Update returns the updated ProjectMember (A5). Default list limit 10 (A6).
- Project-role lookups use `getRepository('project_role')` by name, so this feature does not depend on a project-roles-rbac entity export; it relies on the `project_role` schema being registered (legacy entities today).

**Tests** (AP_EDITION=ce, Redis 6401)
- `test/integration/ce/oss-ee/project-members/`: project-members (13), platform-user (10), authorization-v2-project (10), manual-trigger-rbac (2), user-invitations (18), project (42, 1 skipped): 94 passed, 1 skipped.
- Skipped: project.test "subscribes alertReceiverEmail ..." needs the alerts feature (auto-subscribe hook), not this one.
- user-invitations.test keeps importing the licensed `emailService` from `ee/helper/email/email-service` because `user-invitation.service.ts` still sends invitation emails through it (the foundation email replacement for that importer is not part of this feature); the mock only takes effect on that symbol.
- Not copied: cloud-authn sign-up membership test and managed-authn external-token test (they depend on otp / embedding features); `store-entry` (not run).
- Other CE suites run to check A9: ce/app-connection, ce/user, ce/project, ce/authentication: 73 passed.
- `tsc --noEmit` clean; api lint 0 errors, warnings 449 to 447.

**Clean-room disclosures**
- Test runs print stack traces containing licensed paths (e.g. `ee/authentication/project-role/rbac-service.ts:147`) because the legacy rbac preHandler still runs; only file paths and line numbers appeared, no source was opened.
- Otherwise none.
