# Spec: scim

## 1. Header
- Feature: `scim`, a SCIM 2.0 provisioning server (Users, Groups mapped to TEAM projects, discovery endpoints)
- Author: spec agent: scim
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`). The `oss-ee/` files listed below are untracked working-tree files on `feat/oss-ee-clean-room` (foundation work). They were read as they stood on 2026-12-07.

## 2. Sources consulted
All paths are relative to the repo root. Every file was read at the base commit, except the `oss-ee/` working-tree files.

| Path | Contribution |
| --- | --- |
| `tmp/spec-agent-common.md` | Spec-author rules and required sections |
| `packages/server/api/src/app/oss-ee/README.md`, `oss-ee/SPEC_TEMPLATE.md`, `oss-ee/FEATURES.md`, `oss-ee/specs/foundation.md` | Clean-room process, how to plug in, the fixed Community plan, the `scim` row in the feature map (no CE importers; email template `scim-user-welcome`) |
| `packages/server/api/src/app/oss-ee/scim/scim.feature.ts`, `scim.entities.ts` | Empty stubs the implementer fills (register + entities, no entities needed) |
| `packages/server/api/src/app/oss-ee/oss-ee.module.ts` (grep `scim`), `oss-ee/oss-ee-legacy.ts` | `scimFeature` is already in the ordered feature list. No legacy switch exists for scim. |
| `packages/server/api/src/app/oss-ee/authorization/oss-ee-authorization.ts` | `platformMustHaveFeatureEnabled` (402 FEATURE_DISABLED; 403 AUTHORIZATION for principals without a platform) |
| `packages/server/api/src/app/oss-ee/platform/platform-plan.service.ts` | Community plan has `scimEnabled: true` (fixed) |
| `packages/server/api/src/app/oss-ee/helper/email/email-service.ts` | `ossEeEmailService(log).send({ platformId, to, template: 'scim-user-welcome', variables })`, a no-op without SMTP |
| `packages/server/api/src/assets/emails/scim-user-welcome.html` | Template variables: `loginLink` plus branding (`platformName`, `primaryColor`, `primaryColorLight`, `fullLogoUrl`); subject "Welcome to {{platformName}} 🎉" |
| `packages/core/shared/src/lib/ee/scim/index.ts` | All SCIM constants, request/response zod schemas, `ScimError`, `parseScimFilter` (the API contract) |
| `packages/core/shared/src/lib/core/user/user.ts`, `core/user/index.ts` | `User`, `PlatformRole`, `UserStatus` |
| `packages/core/shared/src/lib/core/authentication/user-identity.ts` | `UserIdentity`, `UserIdentityProvider.SAML` |
| `packages/core/shared/src/lib/management/project/project.ts` | `Project` (`externalId`, `type`, `deleted`), `ProjectType.TEAM` |
| `packages/core/shared/src/lib/management/project/project-member.ts` | `DefaultProjectRole` values `Admin`/`Editor`/`Viewer` |
| `packages/core/shared/src/lib/ee/project-members/project-member.ts` | `ProjectMember` shape (`platformId`, `userId`, `projectId`, `projectRoleId`) |
| `packages/core/utils/src/lib/project-role.ts` | `ProjectRole` shape (`name`, `permissions`, `platformId`, `type`) |
| `packages/core/shared/src/lib/ee/audit-events/index.ts` (enum only) | No SCIM-specific audit event exists |
| `packages/core/shared/src/lib/management/platform/platform.model.ts`, `core/license-keys/index.ts`, `ee/billing/index.ts` (grep `scim`) | `plan.scimEnabled: boolean`; off in the shared default plans |
| `.agents/features/scim.md` | Endpoint list, principal types, provisioning steps, group-to-project mapping, capabilities table, the content-type parser, `SCIM_DEFAULT_PROJECT_ROLE` |
| `docs/admin-guide/guides/scim/overview.mdx`, `providers/okta.mdx`, `providers/microsoft-entra-id.mdx` | Base URL `/api/v1/scim/v2`, Bearer API key, attribute mappings, the custom `platformRole` attribute (Okta namespace and Entra `…:CustomUserAttributes:platformRole` path), Okta deprovision = deactivate, group delete deletes the project, welcome email leads to SAML sign-in, default project role `Editor` |
| `docs/install/reference/environment-variables.mdx` (grep), `docs/docs.json` (grep), `docs/openapi.json` (scanned, no SCIM paths) | `AP_SCIM_DEFAULT_PROJECT_ROLE` (default `Editor`); SCIM is not in the public OpenAPI |
| `packages/server/api/test/integration/ee/scim/scim.test.ts` | Binding integration spec (see section 5) |
| `packages/server/api/test/helpers/mocks/index.ts` (`createMockApiKey` + import lines), `test/helpers/auth.ts` (import lines) | API keys are `api_key` rows; the plain secret starts with `sk-` |
| `packages/server/api/package.json` (scripts) | `test/integration/ee/**` normally runs with `AP_EDITION=ee` |
| `packages/server/api/src/app/core/security/v2/authn/authenticate.ts` | `Bearer sk-…` resolves to a SERVICE principal with `platform.id = apiKey.platformId`. An invalid key gives AUTHENTICATION (401). No header gives an UNKNOWN principal. |
| `packages/server/api/src/app/core/security/v2/authz/authorize.ts`, `core/security/authorization/common.ts`, `core/security/authorization/fastify-security.ts` (grep) | `securityAccess.platformAdminOnly([...])`. A disallowed principal type gives AUTHORIZATION (403). The admin check passes SERVICE principals. |
| `packages/server/api/src/app/app.ts` (lines 120-170) | Global preHandler order: authentication, then authorization, then (later) plugin/route hooks |
| `packages/server/api/src/app/helper/error-handler.ts` | Error-code-to-HTTP map (FEATURE_DISABLED 402, AUTHORIZATION 403, ENTITY_NOT_FOUND 404, EXISTING_USER 409, VALIDATION 409, PROJECT_EXTERNAL_ID_ALREADY_EXISTS 409, AUTHENTICATION 401). Non-AP errors use `error.statusCode ?? 500`. |
| `packages/server/api/src/app/user/user-service.ts` (signatures, `create`, `getOrCreateWithProject`, `update`, `getByPlatformAndExternalId`, import lines) | CE user operations, including the owner-deactivation guard ("Admin cannot be deactivated", VALIDATION) |
| `packages/server/api/src/app/user/user-entity.ts` | `user` table columns and unique indexes |
| `packages/server/api/src/app/authentication/user-identity/user-identity-service.ts`, `user-identity-entity.ts` (grep) | Identity creation lowercases and trims the email, emails are globally unique, the password is hashed |
| `packages/server/api/src/app/authentication/authentication.service.ts` (grep) | Federated identities are created with `cryptoUtils.generateRandomPassword()` and `verified: true` |
| `packages/server/api/src/app/project/project-service.ts`, `project/project-entity.ts` (grep) | `projectService.create/update/getOne`. TypeORM soft delete (`deleted` deleteDate), so `findOneBy` excludes deleted rows. Unique `(platformId, externalId) WHERE deleted IS NULL`. Team-only `displayName` update. |
| `packages/server/api/src/app/platform/platform.controller.ts` (lines 145-185) | How CE calls `platformProjectService.markForDeletion({ id, platformId })` |
| `packages/server/api/src/app/helper/system-jobs/common.ts` (grep) | `HARD_DELETE_PROJECT` job data shape |
| `packages/server/api/src/app/helper/system/system-props.ts`, `system.ts`, `system-validator.ts` (grep) | `AppSystemProp.SCIM_DEFAULT_PROJECT_ROLE`, default `DefaultProjectRole.EDITOR`, validated as a `DefaultProjectRole` value |
| `packages/server/api/src/app/helper/domain-helper.ts` | `domainHelper.getPublicUrl({ path })` and `getPublicApiUrl({ path })` for links |
| `packages/server/api/src/app/database/seeds/role-seed.ts` | Default project roles are seeded with fixed ids, `name` = `DefaultProjectRole` value, `type = RoleType.DEFAULT` |
| `packages/server/api/src/app/database/migration/postgres/1769720000000-AddScimEnabled.ts` | `platform_plan."scimEnabled" boolean NOT NULL` (backfilled false) |
| `packages/server/api/src/app/database/migration/postgres/1764867709704-UnifyCommunityWithEnterprise.ts` (project_member block) | `project_member` columns and unique index |
| `packages/server/api/src/app/database/migration/postgres/1731424289830-CreateProjectRoleTable.ts` (CREATE TABLE block) | `project_role` columns |
| `packages/server/api/src/app/database/postgres-connection.ts` (grep), `ee-loader.ts` (grep/import lines) | `scimModule` is registered for ENTERPRISE and CLOUD only. The migration is registered. |
| `packages/web/src/features/billing/components/features-status.tsx` (+ grep of `packages/web/src` for `scim`) | The only web reference: a "SCIM" label in the license feature list. There is no SCIM UI. |
| `packages/web/src/app/routes/platform/security/api-keys/index.tsx` (grep) | API keys page is locked by `platform.plan.apiKeysEnabled` |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, catted, or viewed through git history.

**Disclosure of one incident.** Three recursive content greps did not exclude the forbidden path in the search command itself. Each one traversed `packages/server/api/src/app/ee/**`, and the EE results were filtered out of the output afterwards. `packages/ee/**` was never searched. The exact commands:
1. In `packages/server/api`: `grep -rn "loginLink\|sign-in" src/app | grep -v "/app/ee/"`. The filter worked, so no EE content was displayed.
2. In `packages/server/api`: `grep -rn "loginLink\|'sign-in'\|/sign-in" src/app | grep -v "/app/ee/"`. The filter worked, so no EE content was displayed.
3. In `packages/server/api/src/app`: `grep -rn "ContentTypeParser\|scim+json" . | grep -v "/app/ee/"`. Paths started with `./ee/`, so the filter missed them, and exactly one line of a licensed file was displayed: from `./ee/scim/scim-module.ts`, an `addContentTypeParser('application/scim+json', …)` call. The line also showed a parse option.

The fact that SCIM registers an `application/scim+json` parser was already stated in the MIT file `.agents/features/scim.md`. This spec relies only on that MIT statement. It deliberately does not prescribe the parse option seen in the leaked line, and it leaves the parser mechanics to the implementer. Nothing else from these greps was used. All other recursive searches either used `--exclude-dir=ee` or targeted MIT paths only. Searches under `packages/server/api/test/**` (MIT, including `test/integration/ee/**`) are allowed.

EE symbol and module names seen only in import lines of MIT files:
- `scimModule` (`./ee/scim/scim-module`, in `ee-loader.ts`)
- `apiKeyService`, `generateApiKey` (`ee/api-keys/api-key-service`)
- `rbacService`
- `projectMemberService`
- `projectMemberRepo` (from `ee/projects/project-role/project-role.service`)
- `platformProjectService` (`ee/projects/platform-project-service`)
- `ProjectRoleEntity`
- `ProjectMemberEntity`
- `platformProjectBackgroundJobs`
- `OAuthAppWithEncryptedSecret`
- `PlatformPlanEntity`

`.agents/features/scim.md` (MIT) also names the licensed files `scim-user-controller/service`, `scim-group-controller/service`, `scim-discovery-controller`, and `emailService.sendScimUserWelcome`. None of them were opened.

## 4. Behavioural spec

### 4.1 Registration, prefix, content type
- In COMMUNITY, `scimFeature.register({ app })` registers one Fastify plugin. In ENTERPRISE and CLOUD the licensed `scimModule` stays in place (`ee-loader.ts`), so nothing changes there.
- Route prefix: `/v1/scim/v2`. With the global `/api` prefix, the external base URL is `https://<domain>/api/v1/scim/v2`; IdPs are configured with this URL (docs).
- Content type (source: `.agents/features/scim.md`):
  - The plugin must accept request bodies sent as `application/scim+json`, with or without a `; charset=utf-8` parameter. Okta and Entra send SCIM+JSON.
  - It must parse them as JSON exactly like `application/json`, which must also keep working.
  - Malformed JSON gives 400.
  - Register the parser inside the encapsulated SCIM plugin so it doesn't affect other routes.
- Unknown query-string parameters must not cause 400:
  - Entra appends feature-flag params such as `aadOptscim062020`.
  - IdPs may send `attributes` / `excludedAttributes`.
  - Accept and ignore them.
- The response content type is not asserted by tests (see section 6, A9).

### 4.2 Security and gating (applies to every SCIM route)
- Authentication: the API key goes in `Authorization: Bearer sk-…` (CE `authenticate.ts`). The resulting principal is `SERVICE`, scoped to `principal.platform.id`. An invalid key gives 401 (AUTHENTICATION). This already works through the CE middleware once API keys are wired (owned by `api-keys`).
- Authorization (route `config.security`):
  - Users and Groups routes: `securityAccess.platformAdminOnly([PrincipalType.SERVICE])`. A USER token, even the platform owner's, gets 403 (binding test). No auth header gives an UNKNOWN principal and 403 (binding test).
  - Discovery routes: `securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE])`, per the feature doc. USER principals must be platform ADMIN.
- Plan gate: the whole plugin uses `ossEeAuthorization.platformMustHaveFeatureEnabled((p) => p.plan.scimEnabled)`, as a plugin-level preHandler hook or a per-route preHandler.
  - Disabled gives FEATURE_DISABLED, which is 402 (binding test).
  - The gate must run after the global authn/authz preHandlers, so an unauthenticated request yields 403, not 402. Fastify already runs root hooks before plugin hooks.
- Data isolation: every read and write is restricted to `platformId = principal.platform.id`. A user or project id from another platform behaves as not found (404).

### 4.3 Error format
| Case | Status | Body |
| --- | --- | --- |
| Resource not found or not visible | 404 | SCIM error (assumption A1) |
| Uniqueness conflict (externalId, existing user on platform, project externalId) | 409 | SCIM error with `scimType: "uniqueness"` (assumption A1) |
| Invalid body (zod validation) | 400 | Fastify default (assumption A1) |
| Unsupported PATCH op/path | 400 | SCIM error with `scimType: "invalidPath"`, or ignore (see 4.5/4.6) |
| Auth / plan errors | 401 / 403 / 402 | Existing `ActivepiecesError` shape |

The SCIM error body uses shared `ScimErrorResponse` / `ScimError.toString()`: `{ schemas: [SCIM_ERROR_SCHEMA], status: "<code as string>", detail, scimType? }`.

The global error handler turns any non-`ActivepiecesError` without `statusCode` into 500. If the shared `ScimError` class is thrown, the plugin must map it to the right status and body itself, for example with a plugin-scoped error handler that delegates non-SCIM errors to the global behaviour.

### 4.4 Resource mapping

**User** (shared `ScimUserResource`; SCIM User → AP `user` row + its `user_identity`)

| SCIM attribute | AP source |
| --- | --- |
| `schemas` | `[SCIM_USER_SCHEMA]`, plus `SCIM_CUSTOM_USER_ATTRIBUTES_SCHEMA` when the extension is emitted |
| `id` | `user.id` |
| `externalId` | `user.externalId`; omit when null (the shared schema is `string \| undefined`) |
| `userName` | `user_identity.email`. This must equal the request `userName`; see the rule in 4.5. |
| `name.givenName` / `name.familyName` | `user_identity.firstName` / `lastName` |
| `emails` | `[{ value: identity.email, primary: true }]` (assumption A2) |
| `active` | `user.status === UserStatus.ACTIVE` |
| `[SCIM_CUSTOM_USER_ATTRIBUTES_SCHEMA].platformRole` | `user.platformRole` |
| `meta` | `{ resourceType: 'User', created: user.created, lastModified: user.updated, location: <publicApiUrl>/v1/scim/v2/Users/<id> }` |

**Group** (shared `ScimGroupResource`; SCIM Group → AP `project` with `type = TEAM`)

| SCIM attribute | AP source |
| --- | --- |
| `schemas` | `[SCIM_GROUP_SCHEMA]` |
| `id` | `project.id` |
| `externalId` | `project.externalId`; omit when null |
| `displayName` | `project.displayName` |
| `members` | One `{ value: userId, display: <identity email> }` per `project_member` row of the project. `[]` when empty, never omitted (binding test). |
| `meta` | `{ resourceType: 'Group', created, lastModified: project.updated, location: …/Groups/<id> }` |

A group is visible only if:
- `project.platformId` = the principal's platform,
- `type = TEAM`,
- it is not soft-deleted.

Personal projects never appear.

**List responses** (shared `ScimListResponse`):
- `schemas`: `[SCIM_LIST_RESPONSE_SCHEMA]`
- `totalResults`: total number of matches, before paging
- `startIndex`: the request value (1-based, default 1)
- `itemsPerPage`: the number of `Resources` returned
- `Resources`: the matching resources

Query (shared `ScimListQueryParams`):
- `count` defaults to 100 and is capped at 100 (ServiceProviderConfig `filter.maxResults = 100`).
- `startIndex < 1` is treated as 1.
- Order is stable (assumption: `created ASC, id ASC`).
- This is SCIM index paging, not the AP `SeekPage`/cursor.

### 4.5 Users endpoints

| Method + path | Body | Success |
| --- | --- | --- |
| `GET /v1/scim/v2/Users` | query `ScimListQueryParams` | 200 `ScimListResponse` of users |
| `GET /v1/scim/v2/Users/:id` | params `ScimResourceId` | 200 `ScimUserResource`, or 404 |
| `POST /v1/scim/v2/Users` | `CreateScimUserRequest` | 201 `ScimUserResource` |
| `PUT /v1/scim/v2/Users/:id` | `ReplaceScimUserRequest` | 200 `ScimUserResource` |
| `PATCH /v1/scim/v2/Users/:id` | `ScimPatchRequest` | 200 `ScimUserResource` |
| `DELETE /v1/scim/v2/Users/:id` | (none) | 204, empty body |

**List / filter**
- Returns all users with `user.platformId` = the principal's platform. This includes the platform owner and inactive users.
- `filter` is parsed with shared `parseScimFilter(filter, 'userName')`. That supports only `userName eq "<v>"`, case-insensitive on the operator and attribute, and the value is lowercased and trimmed.
  - When it matches, return the users whose identity email equals the value (0 or 1 result). A non-existent userName returns `totalResults: 0`, `Resources: []` with status 200. Okta and Entra rely on this lookup before POST, and Entra's "Test connection" uses it with a random value.
  - When a filter is present but unsupported, see assumption A3.

**Create (POST)**, in order:
1. `email = userName.toLowerCase().trim()`. The identity email is taken from `userName`, not from `emails[]`: in the binding test, `userName` and `emails[0].value` are different random addresses, and the response `userName` must equal the request `userName`.
2. If `externalId` is given and a user on this platform already has it, return 409 uniqueness. Index `idx_user_platform_id_external_id` is unique on `(platformId, externalId)`.
3. Find the `user_identity` by email. If there is none, create one with:
   - `provider = UserIdentityProvider.SAML`
   - `firstName = name.givenName`, `lastName = name.familyName` (fallback: assumption A4)
   - a random password (like CE federated authn)
   - `verified = true`, `trackEvents = false`, `newsLetter = false`
4. If a user already exists on this platform for that identity, return 409 uniqueness.
5. Create the platform user the same way CE `userService.getOrCreateWithProject` does. That creates a `MEMBER` user and a PERSONAL project named `<firstName>'s Project`.
6. Then set:
   - `status`: `active` (absent means ACTIVE)
   - `platformRole`: `body[SCIM_CUSTOM_USER_ATTRIBUTES_SCHEMA]?.platformRole` (absent means MEMBER, per docs)
   - `externalId`
7. Send the welcome email: `ossEeEmailService(log).send({ platformId, to: email, template: 'scim-user-welcome', variables: { loginLink } })`. `loginLink` is the platform sign-in URL (assumption A5). Without SMTP this is a no-op and must never fail the request.
8. Return 201 with the resource. `active: false` in the request must yield `active: false` (binding test).

SCIM provisioning bypasses the sign-up gates: open sign-up, invitation-only, and allowed email domains (assumption A6).

**Replace (PUT)**
- Load the user, scoped to the platform; return 404 otherwise.
- Apply:
  - `externalId` (if present). Conflicts with another user give 409.
  - `active` → status (if present)
  - custom `platformRole` (if present)
  - `name.givenName` / `name.familyName` → identity first/last name (if present)
- A change to `userName` is not applied to the identity (assumption A7).
- Return 200 with the full resource; `id` is unchanged.
- Deactivating the platform owner must fail. CE `userService.update` throws VALIDATION (409) "Admin cannot be deactivated", and keeping that is acceptable.

**PATCH.** The op name is case-insensitive (the shared schema allows `add|remove|replace|Add|Remove|Replace`; Entra capitalizes). For each operation:
- `replace` or `add` **without** `path`: `value` is an object. Apply every recognised key:
  - `active`
  - `externalId`
  - `userName` (ignored, A7)
  - `name` (object) or `name.givenName` / `name.familyName` (Entra-style dotted keys)
  - `SCIM_CUSTOM_USER_ATTRIBUTES_SCHEMA` (object with `platformRole`)
  - `"<SCIM_CUSTOM_USER_ATTRIBUTES_SCHEMA>:platformRole"`

  Okta deactivate/reactivate is `{ op: 'replace', value: { active: false|true } }` (binding tests).
- `replace` or `add` **with** `path`, compared case-insensitively:
  - `active`
  - `externalId`
  - `name.givenName`, `name.familyName`
  - `userName` (ignored)
  - `urn:ietf:params:scim:schemas:activepieces:1.0:CustomUserAttributes:platformRole`
  - `emails[...]…` (ignored)
- Boolean values may arrive as the strings `"True"`/`"False"` (Entra); coerce them case-insensitively.
- `platformRole` must be a `PlatformRole` value; otherwise return 400.
- `remove` ops and unrecognised attributes are ignored (assumption A8).
- Return 200 with the full resource. Owner deactivation is guarded as in PUT.

**DELETE** sets `status = INACTIVE` (a soft deprovision; the row, identity, memberships and personal project are kept) and returns 204. A later `GET` returns `active: false` (binding test). An unknown id gives 404.

### 4.6 Groups endpoints

| Method + path | Body | Success |
| --- | --- | --- |
| `GET /v1/scim/v2/Groups` | query `ScimListQueryParams` | 200 `ScimListResponse` of groups |
| `GET /v1/scim/v2/Groups/:id` | params `ScimResourceId` | 200 `ScimGroupResource`, or 404 |
| `POST /v1/scim/v2/Groups` | `CreateScimGroupRequest` | 201 `ScimGroupResource` |
| `PUT /v1/scim/v2/Groups/:id` | `ReplaceScimGroupRequest` | 200 `ScimGroupResource` |
| `PATCH /v1/scim/v2/Groups/:id` | `ScimPatchRequest` | 200 `ScimGroupResource` |
| `DELETE /v1/scim/v2/Groups/:id` | (none) | 204, empty body |

**Membership semantics** (shared by every write below):
- A member `value` is an AP user id. Ids that are not users of this platform are skipped silently (assumption A10).
- Adding a member upserts a `project_member` row `{ projectId, userId, platformId, projectRoleId }`. `projectRoleId` is the id of the DEFAULT `project_role` whose `name` equals `system.get(AppSystemProp.SCIM_DEFAULT_PROJECT_ROLE)` (`Admin` | `Editor` | `Viewer`; default `Editor`; env `AP_SCIM_DEFAULT_PROJECT_ROLE`). For an existing membership, see A11.
- Removing a member deletes that `project_member` row.
- Do not touch membership rows of other projects or platforms.
- Load members for list responses in one query per page (`projectId IN (...)` joined to user → identity for `display`), never per group (N+1 rule).

**List / filter**
- Returns all visible TEAM projects of the platform.
- `filter` uses `parseScimFilter(filter, 'displayName')`. The value comes back lowercased, so the match is case-insensitive on `displayName` (`LOWER(displayName) = value`).
- An unsupported filter is handled as in A3.

**Create (POST)**
- Create a project with:
  - `type = ProjectType.TEAM`
  - `displayName`
  - `externalId` (if given)
  - `platformId`
  - `ownerId` = the platform owner (assumption A12)

  Use CE `projectService.create`, which runs the project post-create hooks.
- If a non-deleted project on this platform already has the `externalId`, return 409 uniqueness. The unique index is `idx_project_platform_id_external_id`, with `WHERE deleted IS NULL`.
- Then add `members` (if any).
- Return 201. `members` is `[]` when none were given (binding test).
- Verified by the test: the DB row has `type = TEAM` and `externalId` equal to the request's.

**Replace (PUT)**
- Load the group (404 if it is not visible).
- Set `displayName` and `externalId` (if present; conflicts give 409).
- If `members` is present, make the membership set exactly equal to it: add missing members and remove the extra ones. Members not present: see A13.
- Return 200 with the full resource. Entra-style full replacement {u1,u2} → {u2,u3} must yield exactly {u2,u3} (binding test).

**PATCH.** The op name is case-insensitive; `path` is compared case-insensitively on the attribute name.

| Op | Path | Value | Effect |
| --- | --- | --- | --- |
| add | `members` | array of `ScimGroupMember` | add each |
| remove | `members[value eq "<userId>"]` | (none) | remove that member (binding test; Okta style). Parse with a case-insensitive regex. |
| remove | `members` | array of `{ value }` | remove each (Entra style) |
| remove | `members` | (none) | remove all members (RFC 7644 §3.5.2.2) |
| replace | `members` | array | replace the set exactly |
| replace | `displayName` | string | rename (binding test) |
| replace | `externalId` | string | update externalId (409 on conflict) |
| replace / add | (none) | object `{ displayName?, externalId?, members?, id? }` | apply the recognised keys. Okta rename sends `{ op: 'replace', value: { id, displayName } }`; `id` is ignored. |

Any other path gives 400 SCIM error with `scimType: "invalidPath"`. Return 200 with the full, current resource; the tests require a body, so don't use 204.

**DELETE**
- Load the group (404 if it is not visible).
- Mark the project for deletion with the same behaviour as platform project deletion: CE calls `platformProjectService.markForDeletion({ id, platformId })`, owned by the `platform-projects-users` feature. That behaviour soft-deletes the project (`deleted` set) and schedules the `HARD_DELETE_PROJECT` system job (`hard-delete-project-<projectId>`), which later removes flows, connections and so on (docs warning).
- Return 204. A later `GET /Groups/:id` returns 404 (binding test).
- Users who were members are not changed.

### 4.7 Discovery endpoints
All are `GET`, all return 200, and all are gated as in 4.2. URIs come from the shared constants.

**`/v1/scim/v2/ServiceProviderConfig`**
```
{ schemas: [SCIM_SERVICE_PROVIDER_CONFIG_SCHEMA],
  patch: { supported: true },
  bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 },
  filter: { supported: true, maxResults: 100 },
  changePassword: { supported: false },
  sort: { supported: false },
  etag: { supported: false },
  authenticationSchemes: [{ type: 'oauthbearertoken', name: 'OAuth Bearer Token',
      description: 'Authentication using a platform API key as a Bearer token', primary: true }],
  meta: { resourceType: 'ServiceProviderConfig', location: …/ServiceProviderConfig } }
```
Tests assert `schemas`, `patch.supported = true`, `bulk.supported = false` and `filter.supported = true`.

**`/v1/scim/v2/ResourceTypes`**

A ListResponse with `totalResults: 2` and `Resources` of length 2, with ids exactly `User` and `Group` (binding test). Each resource:
`{ schemas: [SCIM_RESOURCE_TYPE_SCHEMA], id, name, endpoint: '/Users' | '/Groups', description, schema: SCIM_USER_SCHEMA | SCIM_GROUP_SCHEMA, meta: { resourceType: 'ResourceType', location } }`

The User entry also carries `schemaExtensions: [{ schema: SCIM_CUSTOM_USER_ATTRIBUTES_SCHEMA, required: false }]`.

**`/v1/scim/v2/Schemas`**

A ListResponse with `totalResults: 2` and exactly two Resources, whose ids are `SCIM_USER_SCHEMA` and `SCIM_GROUP_SCHEMA` (binding test). The custom extension schema must therefore **not** be listed as a third resource.

Each schema is `{ schemas: [SCIM_SCHEMA_SCHEMA], id, name, description, attributes: [...], meta: { resourceType: 'Schema', location } }`. The attribute definitions follow RFC 7643 §7 (`name, type, multiValued, required, caseExact, mutability, returned, uniqueness`, and `subAttributes` where relevant).
- User: `userName` (string, required, `uniqueness: server`), `name` {givenName, familyName, formatted}, `emails` {value, type, primary}, `active` (boolean), `externalId`.
- Group: `displayName` (required), `members` {value, display, $ref}, `externalId`.

### 4.8 DB tables
No new tables, columns or migrations. All tables are existing:

| Table | Columns used | Source |
| --- | --- | --- |
| `platform_plan` | `scimEnabled boolean NOT NULL` | `1769720000000-AddScimEnabled.ts`. In Community the plan is the fixed `ossEePlanService` plan (`scimEnabled: true`); no row is read. |
| `user` | `id`, `created`, `updated`, `status` (string), `platformRole` (string NOT NULL), `identityId` (NOT NULL), `externalId` (nullable), `platformId` (nullable), `lastActiveDate` | `user/user-entity.ts`. Unique `(platformId, identityId)` and unique `(platformId, externalId)`. |
| `user_identity` | `email` (unique, lowercased), `firstName`, `lastName`, `password`, `provider`, `verified`, `trackEvents`, `newsLetter`, `tokenVersion` | `user-identity-entity.ts`, shared `UserIdentity` |
| `project` | `id`, `displayName`, `ownerId`, `platformId`, `type`, `externalId` (nullable), `deleted` (soft-delete date) | `project/project-entity.ts`, shared `Project`. Unique `(platformId, externalId) WHERE deleted IS NULL`. |
| `project_member` | `id varchar(21)`, `created`, `updated`, `projectId`, `platformId`, `userId`, `projectRoleId` (all `varchar(21) NOT NULL`) | `1764867709704-UnifyCommunityWithEnterprise.ts`. Unique `(projectId, userId, platformId)`. The entity schema is owned by `project-members` (licensed schema name `project_member`). |
| `project_role` | `id`, `name`, `permissions varchar[]`, `platformId` (nullable), `type` | `1731424289830-CreateProjectRoleTable.ts`. Default roles are seeded with fixed ids (`role-seed.ts`); the schema is owned by `project-roles-rbac`. |
| `api_key` | (read by authn only) | owned by `api-keys` |

No FKs were checked for `project_member`/`project_role`; that is not needed for this feature.

### 4.9 Side effects, jobs, caching, external services
- **Email:** `scim-user-welcome` on user creation only (4.5).
- **Jobs:** none of SCIM's own. Group DELETE triggers the `HARD_DELETE_PROJECT` scheduling that is part of the mark-for-deletion behaviour.
- **Audit events / websockets:** none. No `ApplicationEventName` exists for SCIM.
- **Caching:** none.
- **External services:** none. SCIM is inbound only; SMTP is used for the email.

### 4.10 CE call sites and dependencies
No CE file imports the licensed SCIM code directly, except `ee-loader.ts` (`scimModule`, ENTERPRISE/CLOUD path, which stays). The only interface to provide is `scimFeature.register({ app })`, which registers the plugin described above in Community.

Runtime dependencies on other clean-room features:
- `api-keys`: SERVICE principal resolution in `authenticate.ts` must work in Community.
- `project-members`: the `project_member` entity/repo.
- `project-roles-rbac`: the `project_role` entity and seeded default roles.
- `platform-projects-users`: mark-for-deletion and the `HARD_DELETE_PROJECT` handler.

Until those land, the licensed entities stay registered through `ossEeLegacy.entities`, and repositories resolve by schema name.

### 4.11 Web UI gating
There is no SCIM UI. `packages/web/src/features/billing/components/features-status.tsx` only lists `scimEnabled` as "SCIM" in the license feature status. Admins create the Bearer token on the API keys page (`/platform/security/api-keys`), which is locked by `platform.plan.apiKeysEnabled` (on in Community).

## 5. Tests used as spec
**Integration (binding):** `packages/server/api/test/integration/ee/scim/scim.test.ts`. It uses `setupServer()` directly, `mockAndSaveBasicSetup({ plan: { scimEnabled, projectRolesEnabled } })`, and an `api_key` row saved through `createMockApiKey`. The scenarios:

**Users**
- create gives 201 with `id`, `userName`, `name.*`, `externalId`, `active`, the User schema URN, and `meta.resourceType = 'User'`
- create with `active: false` gives `active: false`
- get by id
- list gives the ListResponse schema and at least 2 users
- `filter=userName eq "<email>"` gives exactly 1 result
- PATCH `replace {active:false}` deactivates; PATCH `replace {active:true}` reactivates
- PUT gives 200 with `active: false` and the same id
- DELETE gives 204, then GET returns `active: false`
- no auth gives 403
- a USER (owner) token gives 403
- `scimEnabled: false` gives 402

**Groups**
- create gives 201 with `displayName`, `externalId`, the Group URN, `meta.resourceType = 'Group'` and `members: []`; the DB row has `type TEAM` and `externalId`
- create with 2 members
- get by id
- list
- PATCH add members
- PATCH remove `members[value eq "id"]`
- PATCH replace `displayName`
- PUT replaces name and members
- DELETE gives 204, then GET gives 404

**Discovery**
- ServiceProviderConfig flags
- ResourceTypes = {User, Group}
- Schemas = {User URN, Group URN} with `totalResults` 2

**Lifecycle**
- Okta-style: create users, create group, remove one member, deactivate user, verify
- Entra-style: PUT membership replacement

These must pass under CE once the import paths are repointed. The test file imports nothing from `ee/`, though its helpers import `generateApiKey`, `OAuthAppWithEncryptedSecret` and `PlatformPlanEntity` from licensed paths (owned by api-keys / oauth-apps / foundation). **Caveat:** "should reject requests when SCIM is disabled" expects 402 with `plan.scimEnabled: false`. Under the fixed Community plan (always `true`, no `platform_plan` row read), this scenario cannot pass in `AP_EDITION=ce`. It keeps its meaning under `ee`/`cloud`. See Q1.

**Unit tests:** none exist for SCIM.

## 6. Open questions and assumptions
- **Q1 (needs decision):** the 402 test conflicts with the Community fixed plan. Recommendation: keep the gate in code, so that ENTERPRISE/CLOUD behaviour is unchanged and Community passes trivially. Run this test file only under `ee`/`cloud`, or skip that single case when `AP_EDITION=ce`. Do not change the Community plan.
- **A1:** SCIM-specific errors (404, 409, 400 on PATCH paths) use the SCIM error body and the correct HTTP status. Auth and plan errors keep the AP error shape, because they come from the shared middleware. The tests check status codes only.
- **A2:** `emails` in responses is derived from the identity email, as one primary entry. Incoming `emails` are not stored; there is no column for them.
- **A3:** a `filter` that is present but unsupported (`parseScimFilter` returns undefined) returns an empty ListResponse with status 200, rather than all resources. Returning everything could make an IdP match the wrong user. (RFC alternative: 400 `invalidFilter`.)
- **A4:** if `name.givenName` / `familyName` is missing on create, use the email local part as `firstName` and `''` as `lastName`.
- **A5:** `loginLink = domainHelper.getPublicUrl({ path: '/sign-in' })` (the web route `app/routes/sign-in`). The docs say the user then signs in with SAML. The email is sent for every newly created platform user, including inactive ones.
- **A6:** SCIM creation bypasses the sign-up checks: `ALLOW_OPEN_SIGN_UP`, invitation-only, and allowed domains. The platform admin's API key is the authority.
- **A7:** identities are shared across platforms, so `userName`/email changes through PUT/PATCH are not applied (no cross-platform account takeover). Name changes are applied to the identity. Open question: whether name updates should be skipped when the identity also belongs to other platforms.
- **A8:** unknown PATCH attributes and `remove` ops on Users are ignored with 200. Entra sends many unmapped attributes, and failing on them breaks sync.
- **A9:** responses use `Content-Type: application/scim+json; charset=utf-8` per RFC 7644 §3.1; Okta and Entra also accept `application/json`. Either passes the tests.
- **A10:** unknown or foreign member ids in group writes are skipped rather than rejected.
- **A11:** when an add or replace touches an existing membership, the existing role is kept (so a manual promotion is not downgraded). Only new memberships get `SCIM_DEFAULT_PROJECT_ROLE`. `.agents/features/scim.md` says "upserts project membership with SCIM_DEFAULT_PROJECT_ROLE", which is ambiguous; flagged as an open question.
- **A12:** a SERVICE principal has no user, so the project `ownerId` for SCIM-created groups is `platform.ownerId`.
- **A13:** PUT on a group without `members` leaves membership unchanged (defensive; strict RFC would clear it).
- **A14:** creating a group must respect any team-project limit that CE/platform-projects-users enforces on project creation. The Community plan is unlimited, so in practice there is no limit.
- **A15:** a USER principal can call the discovery endpoints only as platform ADMIN; Users and Groups are SERVICE-only (binding).

## 7. Implementation notes
**Implementer sources:**
- Specs: oss-ee/specs/scim.md, _orchestrator-decisions.md, oss-ee/README.md, FEATURES.md
- oss-ee foundation and features: oss-ee-feature.ts, authorization/oss-ee-authorization.ts, helper/email/email-service.ts, project-members/project-members.service.ts and .entities.ts, platform-projects-users/platform-projects-users.service.ts, api-keys/api-keys.feature.ts and controller (pattern only)
- Core: packages/core/shared/src/lib/ee/scim/index.ts, packages/core/utils try-catch.ts
- Server (non-ee): user/user-service.ts, user/user-entity.ts, authentication/user-identity/user-identity-service.ts, authentication/authentication.service.ts (import lines), project/project-service.ts, project/project-repo.ts, helper/domain-helper.ts, helper/error-handler.ts, app.ts, ee-loader.ts (grep scim only), core/db/repo-factory.ts
- Tests: test/integration/ee/scim/scim.test.ts, test/integration/ce/oss-ee/api-keys/api-key.test.ts (imports)

**Files created or changed:** oss-ee/scim/{scim.feature,scim.module,scim-errors,scim-paging,scim-user.service,scim-user.controller,scim-group.service,scim-group.controller,scim-discovery.controller}.ts; test/integration/ce/oss-ee/scim/{scim.test,scim-content-type.test}.ts. No legacy switch exists for scim and no CE importer needed replacing. No web changes.

**Divergences and decisions:**
- Assumptions A1-A13 followed as written. SCIM errors use a ScimError subclass that adds scimType; a plugin-scoped error handler renders them and delegates everything else to the global errorHandler.
- Content type parser is a regexp for application/scim+json (any parameters), registered inside the encapsulated plugin. Responses are not forced to scim+json except for SCIM errors.
- New members get the role from SCIM_DEFAULT_PROJECT_ROLE via projectMemberService.upsert; existing members are left untouched (A11). Group DELETE uses platformProjectsUsersService.markForDeletion.
- Name changes are applied to the (possibly shared) identity; userName/email changes are never applied (A7).
- PATCH remove on users is ignored; an invalid platformRole gives 400 invalidValue.

**Tests:** test/integration/ce/oss-ee/scim under AP_EDITION=ce: 27 passed, 0 failed. 26 are the copied binding tests with only import paths changed (the 402 case passes because the gate reads the platform_plan row). 1 is new: scim+json with charset, malformed JSON gives 400, SCIM 404 body.

**Clean-room disclosures:** none by the implementer. The spec author's own disclosure in section 3 stands.
