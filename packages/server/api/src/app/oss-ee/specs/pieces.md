# Spec: pieces

## 1. Feature
- Feature: pieces (platform piece management, piece sets, per-project piece/action/trigger visibility, legacy project-plan piece filtering)
- Author: spec agent: pieces
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`)

## 2. Sources consulted
All read at base commit d8eb1d31ad (plus the uncommitted foundation files on `feat/oss-ee-clean-room`, noted as "working tree").

| Path | Contribution |
| --- | --- |
| `tmp/spec-agent-common.md` | Spec rules and output format |
| `packages/server/api/src/app/oss-ee/README.md`, `SPEC_TEMPLATE.md`, `specs/foundation.md` (working tree) | Clean-room process, foundation contracts (fixed Community plan, authorization helpers, flags) |
| `packages/server/api/src/app/oss-ee/pieces/pieces.feature.ts`, `pieces.entities.ts` (working tree) | Empty stubs this feature fills |
| `packages/server/api/src/app/oss-ee/oss-ee-legacy.ts`, `oss-ee-core.ts`, `oss-ee-feature.ts`, `oss-ee.module.ts` (grep), `oss-ee-entities.ts` (grep) (working tree) | Feature registration shape; projectHooks ownership note |
| `packages/server/api/src/app/oss-ee/platform/platform-plan.service.ts` (working tree) | Community plan has `managePiecesEnabled: true` |
| `packages/server/api/src/app/oss-ee/authorization/*.ts` (working tree, first 80 lines) | `platformMustHaveFeatureEnabled` throws `FEATURE_DISABLED` |
| `packages/server/api/src/app/oss-ee/flags/oss-ee-flags.hooks.ts` (grep) | `PRIVATE_PIECES_ENABLED` is already `true` in Community |
| `packages/server/api/src/app/ee-loader.ts` (working tree; import lines and registration switch only) | Which licensed piece modules/entities EE/Cloud register |
| `packages/server/api/src/app/app.ts` (grep + lines 230-275) | `communityPiecesModule` registered only for COMMUNITY, `pieceModule` for all editions |
| `packages/server/api/src/app/platform/platform.service.ts` (grep) | Community plan comes from `ossEePlanService.getPlan()` (fixed), not `platform_plan` |
| `packages/server/api/src/app/pieces/community-piece-module.ts` | CE `POST /v1/pieces` install route (contract for private/custom pieces) |
| `packages/server/api/src/app/pieces/piece-install-service.ts` | Install flow: archive save, engine metadata extraction, `CUSTOM` piece row, tool-search reindex |
| `packages/server/api/src/app/pieces/metadata/piece-metadata-service.ts` | CE call sites of `resolveVisibility` in `list()` and `get()`; delete rules for custom pieces |
| `packages/server/api/src/app/pieces/metadata/piece-metadata-controller.ts` | CE call sites of `resolveVisibility` in detail routes; principal → platformId rules; route security |
| `packages/server/api/src/app/pieces/metadata/piece-metadata-entity.ts` (grep), `utils/index.ts` (grep) | `PieceMetadataSchema` type; list pipeline types |
| `packages/server/api/src/app/project/project-entity.ts` (lines 80-135, 218-235) | `project.pieceSetId` column, index, relation to entity named `piece_set` with `SET NULL` |
| `packages/server/api/src/app/project/project-hooks.ts`, `project/project-service.ts` (grep) | `projectHooks.postCreate` contract, called after every project create |
| `packages/server/api/src/app/helper/hooks-factory.ts` | Hooks are single-implementation (`set` replaces) |
| `packages/server/api/src/app/helper/error-handler.ts` | ErrorCode → HTTP status (VALIDATION → 409, ENTITY_NOT_FOUND → 404, FEATURE_DISABLED → 402, AUTHORIZATION → 403) |
| `packages/core/utils/src/lib/activepieces-error.ts` (grep) | Available ErrorCode values |
| `packages/server/api/src/app/core/security/authorization/fastify-security.ts` (grep) | `securityAccess.platformAdminOnly`, `unscoped`, `publicPlatform` |
| `packages/server/api/src/app/helper/pagination/*` (export names only), `database/redis-connections.ts` (grep) | CE `buildPaginator` and `distributedLock` exist |
| `packages/server/api/src/app/flags/flag.service.ts` (grep) | CE default `PRIVATE_PIECES_ENABLED = edition !== COMMUNITY` |
| `packages/server/api/src/app/database/postgres-connection.ts` (import lines + migration list) | 1807/1808/1809 migrations run on every edition |
| `packages/server/api/src/app/database/migration/postgres/1807000000000-CreatePieceSetTable.ts` | `piece_set` DDL, `project.pieceSetId` + FK, legacy backfill rules (Default key `'default'`, allow-list → `exclude_all`) |
| `packages/server/api/src/app/database/migration/postgres/1808000000000-AddProjectPieceSetIdIndex.ts` | `idx_project_piece_set_id` |
| `packages/server/api/src/app/database/migration/postgres/1809000000000-DropPlatformPieceFilters.ts` | Platform `filteredPieceNames` / `filteredPieceBehavior` are dropped |
| `packages/core/shared/src/lib/ee/piece-set/index.ts` | `PieceSet`, `PieceSetConfig`, `PieceSelection`, `ComponentIntent`, request DTOs, `isPieceVisible`, `isComponentVisible` |
| `packages/core/shared/src/index.ts` (grep) | piece-set module is exported from `@activepieces/shared` |
| `packages/core/shared/src/lib/automation/pieces/dto/piece-requests.ts` | `AddPieceRequestBody`, `PieceScope`, list/get query schemas |
| `packages/core/shared/src/lib/management/project/project.ts`, `project-requests.ts` (lines 1-40) | `PiecesFilterType`, `ProjectPlan.pieces/piecesFilterType`, `Project.pieceSetId`, `UpdateProjectPlatformRequest.plan` |
| `packages/core/shared/src/lib/ee/billing/index.ts` (lines 1-30) | `ProjectPlanLimits.pieces/piecesFilterType` (legacy) |
| `packages/core/shared/src/lib/ee/audit-events/index.ts` (grep) | No piece-set audit events exist |
| `.agents/features/piece-sets.md`, `.agents/features/pieces.md` | Domain model, endpoints table, service behaviour, integration notes |
| `.agents/contexts/pieces/CONTEXT.md`, `.agents/contexts/pieces/docs/adr/0001-piece-set-visibility-derived-at-read.md` | Glossary; "managePiecesEnabled gates managing, never resolution"; read-time derivation; last-writer-wins |
| `docs/admin-guide/guides/manage-pieces.mdx`, `docs/embedding/customize-pieces.mdx`, `docs/embedding/provision-users.mdx` (grep), `docs/endpoints/pieces/install.mdx`, `docs/install/architecture/piece-syncing.mdx` (grep), `docs/openapi.json` (paths containing "piece") | User-facing behaviour; only `POST /v1/pieces` is in the public OpenAPI |
| `packages/web/src/features/piece-sets/api/piece-sets-api.ts`, `hooks/piece-sets-hooks.ts`, `index.ts` | HTTP contract for `/v1/piece-sets` and `managePiecesEnabled` query gating |
| `packages/web/src/features/pieces/api/pieces-api.ts`, `hooks/pieces-hooks.ts` (lines 160-200) | `/v1/pieces` contract, `projectId` passed on list, `skipProjectFilter` |
| `packages/web/src/features/pieces/components/install-piece-dialog.tsx` (parts) | Archive install disabled unless `managePiecesEnabled` and `PRIVATE_PIECES_ENABLED` |
| `packages/web/src/features/platform-admin/hooks/platform-pieces-hooks.ts` (grep) | Pin / selector config go through CE platform update, not this feature |
| `packages/web/src/app/routes/platform/setup/pieces/index.tsx`, `piece-actions.tsx` | Platform Pieces page, gating, delete-piece error handling |
| `packages/web/src/app/routes/platform/setup/pieces/piece-sets/*.tsx` (piece-sets-tab, piece-set-details-page, piece-set-projects-dialog, piece-set-pieces-tab, edit-piece-set-dialog, create-piece-set-dialog: relevant parts) | UI use of `isDefault`, `key`, mode flip, assign/remove semantics |
| `packages/web/src/app/routes/platform/setup/pieces/piece-component-visibility-sheet.tsx` (grep) | `ComponentIntent` usage from UI |
| `packages/web/src/app/components/project-settings/pieces/index.tsx` (lines 60-140), `project-settings/index.tsx` (lines 140-160) | Project settings "Pieces" tab and its piece-set badge |
| `packages/web/src/app/components/sidebar/platform/index.tsx` (parts), `app/routes/platform-routes.tsx` (grep) | Sidebar lock on `managePiecesEnabled`; routes; no edition gating |
| `packages/server/api/test/integration/ee/piece-sets/piece-sets.test.ts` | Binding spec for `/v1/piece-sets` and project post-create hook |
| `packages/server/api/test/integration/ee/pieces/piece-component-filtering.test.ts` | Binding spec for visibility resolution on list, detail, and `pieceMetadataService.get` |
| `packages/server/api/test/integration/ee/pieces/piece-install.test.ts` | Binding spec for private piece install |
| `packages/server/api/test/integration/ce/pieces/piece-install.test.ts` (parts) | Non-admin install → 403 |
| `packages/server/api/test/integration/ce/pieces/piece-metadata.test.ts` (grep + lines 30-60) | CE listing tests that must keep passing |
| `packages/server/api/test/integration/cloud/piece-metadata/piece-metadata.test.ts` (lines 150-260) | Listing with `projectId` across platforms |
| `packages/server/api/test/integration/cloud/managed-authn/external-token.test.ts` (lines 120-300) | Managed-auth assignment of piece sets by key/tag (consumer of this feature's service) |
| `packages/server/api/test/unit/app/ee/pieces/piece-set-config.test.ts` | Behaviour hints for declarative config merge |
| `packages/server/api/test/helpers/mocks/index.ts` (lines 80-200), `helpers/test-context.ts` (grep) | Mock plan defaults (`managePiecesEnabled: false`), `createTestContext` |
| `packages/server/api/package.json` (scripts), `vitest.config.ts` | Tests run per edition via `AP_EDITION` |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, cat'ed, listed with `ls`, or viewed through git history. No search targeted `packages/ee/**`.

**Disclosure: process deviations.** Before the coordinator's reminder, four recursive `grep` commands (run from `packages/server` or `packages/server/api/src/app`) had search roots that contain `packages/server/api/src/app/ee/`. Their output was piped through `grep -v` filters that dropped every line from an `ee/` path *before* it was printed or saved, so no line of licensed content reached me. The files were still read by grep, so I am disclosing the commands exactly:
1. `grep -rn "from '[./]*ee/" --include='*.ts' api/src worker/src | grep -v "^api/src/app/ee/" | grep -v "/migration/" | grep -iv "oss-ee" | grep -i -e piece -e plan -e filter` (cwd `packages/server`). Purpose: find CE import lines of EE modules.
2. `grep -rn -e "ee/pieces" -e "pieceSet" -e "platformPieceModule" -e "piece-set" -e "PieceSet" -e "communityPiecesModule" -e "resolveVisibility" --include='*.ts' api/src worker/src | grep -v "^api/src/app/ee/" | grep -v "/migration/"` (cwd `packages/server`). Purpose: CE call sites.
3. `grep -rn -e "PiecesFilterType" -e "piecesFilterType" -e "filteredPieceNames" -e "FilteredPieceBehavior" -e "managePiecesEnabled" -e "pieceSetId" -e "PRIVATE_PIECES_ENABLED" --include='*.ts' --include='*.tsx' packages/core packages/web/src packages/server/api/src packages/server/worker/src packages/server/api/test | grep -v "/ee/" | grep -v "migration/postgres" | grep -v node_modules` (cwd repo root). Purpose: legacy filter fields and flag usage.
4. `grep -rn "projectHooks" --include='*.ts' . | grep -v "^./ee/"` and `grep -rn "export const distributedLock" . ../../../utils/src | grep -v "/ee/"` (cwd `packages/server/api/src/app`). Purpose: hook and lock call sites.

Two earlier commands of the same shape failed before running (a zsh glob error, "no matches found") and read nothing. All later searches excluded the forbidden paths in the search roots. Nothing in this spec comes from licensed content. Every fact above is cited to an MIT source in section 2.

EE symbols seen only in import lines of MIT files:
- `resolveVisibility` from `ee/pieces/filters/piece-filtering-utils` (imported by CE `piece-metadata-service.ts` and `piece-metadata-controller.ts`).
- `PieceSetEntity` from `ee/pieces/piece-set/piece-set.entity`, `pieceSetModule` from `ee/pieces/piece-set/piece-set.module`, `platformPieceModule` from `ee/pieces/platform-piece-module` (imported by `ee-loader.ts`).
- `projectEnterpriseHooks` from `ee/projects/ee-project-hooks`, `ProjectPlanEntity` from `ee/projects/project-plan/project-plan.entity`, `projectLimitsService` from `ee/projects/project-plan/project-plan.service`, `managedAuthnModule` (import lines only).
- The unit test `piece-set-config.test.ts` imports `pieceSetConfig` from `ee/pieces/piece-set/piece-set-config` (not followed).
- `.agents/features/*.md` name further EE files and symbols (`pieceSetService`, `getOrCreateDefaultPieceSet`, `pieceSetConfig.applyUpdate`, `buildDefaultSet`, `emptyConfig`, `VisibilityPolicy`, `applyProjectPieceAccess`, `managed-authn-service.ts`, `ee-project-hooks.ts`). Only their documented behaviour was used.

## 4. Behavioural spec

### 4.1 What already exists in CE (do not re-implement)
- `GET /v1/pieces`, `GET /v1/pieces/:name`, `GET /v1/pieces/:scope/:name`, `GET /v1/pieces/registry`, `GET /v1/pieces/categories`, `POST /v1/pieces/sync`, `POST /v1/pieces/options`, `DELETE /v1/pieces/:id` are CE (`pieceModule`, all editions).
- `POST /v1/pieces` (install a private/custom piece) is CE `communityPiecesModule`, already registered in the COMMUNITY branch of `app.ts`. In EE/Cloud the licensed `platformPieceModule` registers the same route instead. The MIT tests show the same contract for both (§5). Community needs nothing new here. Do NOT register a second `POST /v1/pieces` in Community: Fastify rejects duplicate routes.
  - Contract: multipart body `AddPieceRequestBody` (`packageType` ARCHIVE with `pieceArchive` .tgz, or REGISTRY; `scope: PLATFORM`; `pieceName`; exact `pieceVersion`). Security `platformAdminOnly([USER, SERVICE])`, so a non-admin gets 403. Response 201 `PieceMetadataModel`, stored with `pieceType = CUSTOM`, `platformId = principal.platform.id`, and `archiveId` set for ARCHIVE. A duplicate name+version on the platform → VALIDATION (409); engine failure → `ENGINE_OPERATION_FAILURE`. Install is not gated on `managePiecesEnabled` (the EE install test uses the default mock plan, where it is `false`).
  - Delete (`DELETE /v1/pieces/:id`, CE): only the platform's own CUSTOM pieces. It refuses (VALIDATION) while any flow's published or latest version uses the piece, and otherwise deletes all versions.
- `PRIVATE_PIECES_ENABLED` flag: CE returns `false` for COMMUNITY, but the foundation's Community flag hooks already override it to `true`. Nothing to add.
- Pinned pieces and the piece-selector config are platform fields updated through the CE platform update endpoint. They are out of scope.

### 4.2 Plan-flag gating
- Flag: `platform.plan.managePiecesEnabled`. It is `true` in the Community plan (`ossEePlanService`).
- It gates every `/v1/piece-sets` route via `platformMustHaveFeatureEnabled((p) => p.plan.managePiecesEnabled)`, which throws `FEATURE_DISABLED` → HTTP 402. It runs after authentication.
- It gates the project post-create Default-set assignment (§4.6).
- It does NOT gate visibility resolution (§4.5). CONTEXT.md says: "`managePiecesEnabled` gates *managing* Piece Sets, never this resolution". The managed-auth test asserts that assignment works with the flag off.

### 4.3 Data model
#### `piece_set` (source: CE migration `1807000000000-CreatePieceSetTable.ts`; types: shared `PieceSet`)
| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| id | varchar(21) | NOT NULL | | PK `pk_piece_set` |
| created | timestamptz | NOT NULL | now() | |
| updated | timestamptz | NOT NULL | now() | |
| platformId | varchar(21) | NOT NULL | | FK `fk_piece_set_platform_id` → `platform(id)` ON DELETE CASCADE |
| name | varchar | NOT NULL | | |
| key | varchar | NULL | | Embed-facing handle, unique per platform when not null |
| isDefault | boolean | NOT NULL | false | |
| generatedForProjectId | varchar(21) | NULL | | Set only by the legacy backfill; no FK |
| config | jsonb | NOT NULL | `{"pieces":{"mode":"include_all","exceptions":[]},"selectedActions":{},"selectedTriggers":{}}` | `PieceSetConfig` |

Indexes (all from the migration):
- `idx_piece_set_platform_id_created_id` on (`platformId`, `created`, `id`). This is the pagination index.
- UNIQUE `idx_piece_set_platform_id_is_default` on (`platformId`) WHERE `"isDefault" = true`: at most one Default per platform.
- UNIQUE `idx_piece_set_platform_id_key` on (`platformId`, `key`) WHERE `key IS NOT NULL`.

Entity schema requirements:
- The TypeORM `EntitySchema` name MUST be `piece_set`, because CE `project-entity.ts` has a relation `target: 'piece_set'` and tests call `getRepository('piece_set')`.
- Index and constraint names must match the migration, or `check-migrations` will report drift. Register the schema via `pieces.entities.ts`.
- No new migration is needed: the table exists on every edition.

#### `project.pieceSetId` (CE; source: migrations 1807/1808, `project-entity.ts`)
- varchar(21), nullable.
- FK `fk_project_piece_set_id` → `piece_set(id)` ON DELETE SET NULL.
- Index `idx_project_piece_set_id`.
- Already mapped by the CE project entity. Read and write it through the CE project repository.

#### Legacy columns (do not implement behaviour)
- `platform.filteredPieceNames` / `filteredPieceBehavior` were dropped by `1809000000000-DropPlatformPieceFilters` (breaking). Platform-level allow/block filtering no longer exists. Implement nothing for it.
- `project_plan.pieces` (string[]) and `project_plan.piecesFilterType` (`PiecesFilterType` NONE/ALLOWED) still exist in shared `ProjectPlan`, `ProjectPlanLimits` and `UpdateProjectPlatformRequest.plan`. Since 1807 they are not enforced at read time. In EE/Cloud, migration 1807 converted ALLOWED projects into per-project sets (`generatedForProjectId`, `name = "Project (<projectId>)"`, `config.pieces = { mode: exclude_all, exceptions: <pieces> }`). The backfill is skipped for Community.
- The piece-visibility read path MUST ignore `project_plan.pieces/piecesFilterType`. Storing those fields belongs to whichever feature owns the project-plan update.

### 4.4 HTTP endpoints: `/v1/piece-sets`
Common to every route:
- Security `securityAccess.platformAdminOnly([PrincipalType.USER, PrincipalType.SERVICE])`. Non-admins get 403.
- Feature gate `managePiecesEnabled` (402).
- Every query scoped to `platformId = request.principal.platform.id`. A set id from another platform behaves exactly like an unknown id (404).
- Path param `id` is a `PieceSet` id (ApId).

| Method | Path | Body / query | Success | Errors |
| --- | --- | --- | --- | --- |
| GET | `/v1/piece-sets` | query `ListPieceSetsRequestQuery` (`cursor?`, `limit` 1..100, default 10) | 200 `SeekPage<PieceSet>` | 402 |
| POST | `/v1/piece-sets` | `CreatePieceSetRequestBody` (`name` min 1, `key?`) | 201 `PieceSet` | 409 key taken, 402 |
| GET | `/v1/piece-sets/:id` | | 200 `PieceSet` | 404 `ENTITY_NOT_FOUND` |
| POST | `/v1/piece-sets/:id` | `UpdatePieceSetRequestBody` | 200 `PieceSet` (updated) | 404, 409 key taken |
| DELETE | `/v1/piece-sets/:id` | | 204 | 404, 409 if Default |
| POST | `/v1/piece-sets/:id/duplicate` | `DuplicatePieceSetRequestBody` (`name` min 1) | 201 `PieceSet` (the clone) | 404 |
| POST | `/v1/piece-sets/:id/projects` | `AssignProjectsRequestBody` (`projectIds` ApId[], min 1) | 204 | 404 |
| DELETE | `/v1/piece-sets/:id/projects/:projectId` | | 204 | 404, 409 if Default |

"409" in this table means `ErrorCode.VALIDATION`, which the CE error handler maps to 409 CONFLICT.

Route semantics:
- **List**
  - Returns all sets of the platform, including the Default and backfill-generated ones.
  - Listing MUST NOT create the Default set. Test: a fresh platform lists `data.length === 0`; after creating one set it lists exactly 1.
  - Cursor pagination over (`created`, `id`) using the CE paginator.
  - The web calls it with no query, so it gets the default `limit` of 10 (see §6).
- **Create**
  - Inserts `{ platformId, name, key, isDefault: false, generatedForProjectId: null, config: emptyConfig }`, where `emptyConfig = { pieces: { mode: include_all, exceptions: [] }, selectedActions: {}, selectedTriggers: {} }` (test asserts `config` equals exactly that).
  - `key`: if provided and non-empty, it is used verbatim. Otherwise it is generated as `kebab-case(name) + "-" + <random alphanumeric suffix>`. Test regex for name "Sales Team": `/^sales-team-[a-zA-Z0-9]+$/`.
  - Creating a set never creates the Default set.
- **Get**: by id within the platform, else 404.
- **Update** (declarative, last-writer-wins, no row lock). Each field is applied independently:
  - `name`: replaced if present.
  - `key`:
    - absent/undefined → unchanged.
    - non-empty string → set verbatim.
    - empty string `''` → regenerate a fresh slug from the set's (resulting) name using the same rule as create. It must never store `''`. Two sets both updated with `key: ''` must get different, non-empty keys.
    - A collision with another set's key on the same platform → VALIDATION (409), never 500. A unique-index violation must be translated.
  - `pieces`: if present, replaces `config.pieces` wholesale (mode + exceptions exactly as sent). Switching the mode does NOT transform the exceptions server-side. The web computes the inverted list itself (`flipSelectionMode`).
  - `actions` / `triggers`: `Record<pieceName, ComponentIntent>`, merged into `config.selectedActions` / `config.selectedTriggers`:
    - `{ mode: 'all' }` deletes that piece's key.
    - `{ mode: 'selected', selected }` sets the key to `selected`, de-duplicated with first-occurrence order kept. An empty array is kept as `[]` (meaning "hide all components") and is never turned into a delete.
    - Piece keys not referenced in the request are untouched. If `actions` is sent alone, `selectedTriggers` is unchanged, and vice versa.
  - Response is the full updated `PieceSet`.
  - The Default set may be updated like any other set.
- **Delete**
  - Default set → VALIDATION (409).
  - Otherwise:
    1. Get or create the platform's Default set (§4.7).
    2. Reassign every project of this platform whose `pieceSetId = id` to the Default set's id. Test: the project ends up with `pieceSetId === defaultSet.id`, not null.
    3. Delete the row.
  - Do steps 2 and 3 in one transaction.
- **Duplicate**
  - Creates a new set with `name` from the body, `config` deep-copied from the source, `isDefault: false`, `generatedForProjectId: null`, and a newly generated key from the new name (the original's key is never reused; the key is non-null).
  - Project assignments are not copied.
  - Returns 201.
- **Assign projects**
  - Sets `project.pieceSetId = id` for each `projectIds` entry. Only projects whose `platformId` equals the caller's platform may be updated.
  - Returns 204.
  - Assigning projects to the Default set is allowed. It writes the Default's id explicitly.
- **Remove project**
  - If the set is the Default → VALIDATION (409): you cannot remove from Default.
  - Otherwise, if the project (on this platform) currently has `pieceSetId = id`, set it to the Default set's id (get-or-create).
  - Returns 204.
  - The web bulk-removes by calling this route once per project.

No audit events, websocket events, emails or jobs are emitted by these routes. Shared has no piece-set audit event types.

### 4.5 Visibility resolution (read path)
Contract the CE piece metadata code calls (today it imports `resolveVisibility` from `ee/pieces/filters/piece-filtering-utils`):

```
resolveVisibility({ platformId?: string, projectId?: string, log }): Promise<VisibilityPolicy | null>
VisibilityPolicy = {
  isPieceVisible(name: string): boolean
  filterPieces<T extends { name: string }>(pieces: T[]): T[]          // called with PieceMetadataSchema[]
  filterComponents(summaries: PieceMetadataModelSummary[]): PieceMetadataModelSummary[]
  filterPieceComponents<T extends PieceMetadataModel-like>(piece: T): T  // called with PieceMetadataSchema and PieceMetadataModel
}
```

Resolution:
1. If `platformId` or `projectId` is nil, return `null`, meaning no filtering. Callers include admin pages using `skipProjectFilter`, WORKER/UNKNOWN principals (the controller passes `platformId = undefined`), and internal `getOrThrow` calls without a project.
2. Load the project by `id = projectId AND platformId = platformId`. This is a data-isolation requirement, because `projectId` is an unvalidated query param on an unscoped route.
3. If the project has a `pieceSetId` that resolves to a set on the same platform, use that set.
4. Otherwise (null `pieceSetId`, dangling id, or project not found on this platform), use the platform Default set via get-or-create (§4.7). The migration comment documents that projects with a null `pieceSetId` "self-heal at runtime" via get-or-create Default. Do not write `project.pieceSetId` on read (assumption, §6).
5. Build the policy from `set.config`, using the shared pure functions:
   - `isPieceVisible(name)` = shared `isPieceVisible({ pieces: config.pieces, name })`. `include_all`: visible unless the name is in exceptions. `exclude_all`: visible only if in exceptions.
   - `filterPieces` keeps the pieces for which `isPieceVisible` is true.
   - `filterComponents` replaces each summary's `suggestedActions` / `suggestedTriggers` (when defined) with only the entries where shared `isComponentVisible({ selected: config.selectedActions[piece.name] /* or selectedTriggers */, name: entry.name })` is true. An absent key means everything is visible. Leave everything else on the summary unchanged.
   - `filterPieceComponents` returns a copy whose `actions` / `triggers` maps keep only the visible keys under the same rule.
6. Not gated on `managePiecesEnabled` (§4.2). No caching is required. The tests mutate `project.pieceSetId` and `piece_set` rows directly in the DB and read straight after, so any cache would serve stale data.

How the CE callers use it (existing code, behaviour must hold):
- `pieceMetadataService.list({ platformId, projectId, includeHidden, ... })`:
  - `includeHidden = true` skips the policy entirely.
  - Otherwise it drops hidden pieces after search/sort and deprecated filtering, then strips hidden suggested actions/triggers.
- `pieceMetadataService.get({ name, version, platformId, projectId })` (used by MCP flow-building tools):
  - Returns `undefined` if the piece is hidden at piece level.
  - Otherwise returns the piece with hidden actions/triggers removed.
- `pieceMetadataService.getOrThrow` never passes `projectId`, so it is unfiltered.
- `GET /v1/pieces/:name` and `/:scope/:name`:
  - Fetch via `getOrThrow` (no piece-level filtering).
  - Then apply `filterPieceComponents` when `?projectId=` is given, and the audience filter after that.

### 4.6 Project post-create hook
- When any project is created (`projectService.create` → `projectHooks.get(log).postCreate(project)`), if the platform's plan has `managePiecesEnabled`, assign `project.pieceSetId` to the platform's Default set (get-or-create). If the flag is false, do nothing, so `pieceSetId` stays null.
- Test: `POST /v1/projects` (platform project route) → 201, then a Default row exists for the platform and `project.pieceSetId === default.id`.
- `projectHooks` is a single-implementation hook. `oss-ee-core.ts` says it is owned by the platform-projects-users feature. This feature must therefore provide a callable "assign Default piece set on project create" behaviour that the owner's `postCreate` invokes, rather than calling `projectHooks.set` itself. Coordinate with the platform-projects-users implementer.
- In Community, `POST /v1/projects` is currently served by the licensed `platformProjectModule` (`ossEeLegacy.platformProjectModule: true`). That module calls CE `projectService.create`, so the hook fires either way.

### 4.7 Default set
- Exactly one per platform (`isDefault = true`), enforced by the partial unique index.
- Created lazily by get-or-create from these paths only: visibility resolution, project post-create (flag on), delete-set reassignment, remove-project reassignment, and the service used by managed auth (§4.8). It is never created by list/create/get/update/duplicate.
- Created values: `name: 'Default'`, `isDefault: true`, `generatedForProjectId: null`, `config: emptyConfig`, `key: 'default'`. The key matches the migration's Default; if `'default'` is already taken on the platform, use a generated slug (assumption).
- Concurrency: get-or-create must be safe across API replicas. Use CE `distributedLock` keyed by platform, and also tolerate a unique-violation on the partial index by re-reading the existing Default.
- Cannot be deleted (409). Projects cannot be removed from it (409).

### 4.8 Service surface needed by other clean-room features
The embedding / managed-auth feature (`POST /v1/managed-authn/external-token`) assigns piece sets. Per docs and tests:
- v4 token claim `pieceSet` = set key → the project is assigned the set with `key = claim` on the platform.
- Legacy v2/v3 `piecesTags`: only the first tag is honoured, matched against `key = tag`.
- If no set matches, the project is assigned the Default.
- This runs regardless of `managePiecesEnabled`.

This feature should therefore expose these operations for that feature to call:
- get-or-create Default for a platform.
- find a set by (`platformId`, `key`).
- assign a project to a set id.

The managed-auth endpoint itself is out of scope here.

### 4.9 CE call sites that import the licensed implementation
| CE file | Symbol | Expected behaviour |
| --- | --- | --- |
| `src/app/pieces/metadata/piece-metadata-service.ts` | `resolveVisibility` (from `../../ee/pieces/filters/piece-filtering-utils`) | §4.5. Community: real policy. Must not import `ee/` |
| `src/app/pieces/metadata/piece-metadata-controller.ts` | `resolveVisibility` (same) | §4.5 (only `filterPieceComponents` is used there) |
| `src/app/ee-loader.ts` | `PieceSetEntity`, `pieceSetModule`, `platformPieceModule` | EE/Cloud only. Community must not need them once `pieces.feature.ts` registers the clean-room routes and `pieces.entities.ts` provides the `piece_set` schema |

Repointing: both CE files must stop importing from `ee/` (edition-safety rule). EE/Cloud behaviour must stay the same. Recommended approach: a CE hook made with `hooksFactory.create` that defaults to "return `null`", set by `ee-loader.ts` to the licensed implementation for EE/Cloud and by `pieces.feature.ts` to the clean-room one for Community. Alternatively, have every edition use the clean-room resolver, since it reads the same `piece_set` / `project.pieceSetId` data. Either way, the CE files' observable behaviour per edition must not regress.

`pieces.feature.ts` register in Community:
- `/v1/piece-sets` routes.
- The `resolveVisibility` implementation.
- The Default-set assignment for project post-create (via the owner, §4.6).

It must not register `POST /v1/pieces` (already done by `communityPiecesModule`).

### 4.10 Web UI gating (no web changes expected)
- Platform sidebar "Pieces" (`/platform/setup/pieces`) is shown locked when `!platform.plan.managePiecesEnabled`. There is no edition check.
- Platform Pieces page: the pin, OAuth2 config, delete-custom-piece and customize-selector buttons are disabled when the flag is false, and a LockedAlert is shown. The "Piece Sets" tab is always rendered.
- Piece-set queries (`usePieceSets`, `usePieceSet`) are `enabled: managePiecesEnabled`.
- Install dialog: the "Packed Archive (.tgz)" option is disabled unless `managePiecesEnabled && PRIVATE_PIECES_ENABLED`. NPM install is always available.
- Project settings → Pieces tab:
  - Always visible.
  - Flag false: LockedAlert.
  - Flag true: an info alert plus a badge with the project's set name. The badge calls `GET /v1/piece-sets/:pieceSetId`; for non-admins that call gets 403, the query just fails, and no badge is shown.
- Piece set details (`/platform/setup/pieces/piece-sets/:id`):
  - Lists all pieces with `includeHidden=true` and no `projectId`.
  - "Include new pieces" toggles mode and sends the inverted exceptions list.
  - The component sheet sends `ComponentIntent`s.
  - The UI treats `isDefault` specially: no delete; projects with a null `pieceSetId` count as assigned to Default.
- The web reads `project.pieceSetId` from project list/get responses (`ProjectWithLimits`). The project features must keep returning it.

With the Community plan (`managePiecesEnabled: true`), everything above is unlocked in Community.

## 5. Tests used as spec
Integration (binding; must pass under CE with `AP_EDITION=ce` after repointing any import paths; none of them import `ee/` directly):
- `packages/server/api/test/integration/ee/piece-sets/piece-sets.test.ts`:
  - 402 when the flag is off.
  - list empty / list after create.
  - create defaults (exact `emptyConfig`, `isDefault false`), explicit key, auto key regex.
  - get 404 / get by id.
  - update: wholesale `pieces` replace, `exclude_all` keeps exceptions, actions allow-list leaves triggers `{}`, `key: ''` → distinct non-empty slugs, key collision → 409, `mode: 'all'` removes the key.
  - delete Default → 409; delete non-default → 204 and project reassigned to Default.
  - duplicate → 201, new name, new non-null key ≠ original, `generatedForProjectId` null, config copied.
  - project post-create assigns Default when the flag is on; leaves null when off.
  - assign project → 204; remove from Default → 409.
- `packages/server/api/test/integration/ee/pieces/piece-component-filtering.test.ts`:
  - list hides `include_all` exceptions; Default with an empty config shows all.
  - null `pieceSetId` falls back to the Default.
  - `suggestedActions` / `suggestedTriggers` are filtered by the selected lists.
  - detail endpoint with `?projectId` filters `actions`; without it everything is returned.
  - `pieceMetadataService.get` with `projectId` filters components and returns `undefined` for a piece-level hidden piece.
  - Fixtures include an `externalId: null` property that is not a column. TypeORM ignores it, so the entity must not require it.
- `packages/server/api/test/integration/ee/pieces/piece-install.test.ts`: archive install → 201, stored CUSTOM/ARCHIVE with `archiveId`. Already satisfied by CE `communityPiecesModule`.
- Must keep passing: `test/integration/ce/pieces/*.test.ts` (listing/detail with `projectId` now resolves a Default set; this must not change results), `ce/pieces/piece-install.test.ts` (non-admin → 403).
- Consumer (cloud edition, not run under CE): `test/integration/cloud/managed-authn/external-token.test.ts` piece-set cases (§4.8).

Unit tests (hints only):
- `packages/server/api/test/unit/app/ee/pieces/piece-set-config.test.ts` hints at the update-merge rules in §4.4:
  - wholesale `pieces` replace; `pieces` untouched when absent.
  - `selected` de-duplicated; empty `selected` kept.
  - `all` deletes the key; merge is per piece; triggers behave like actions.
  - empty config is fully permissive.
- To reuse it, repoint its import to the clean-room module and keep the `pieceSetConfig.applyUpdate({ current, request })` / `emptyConfig()` call shapes, or rewrite it against the HTTP API.

## 6. Open questions and assumptions
1. **Flag-off tests vs. the fixed Community plan.**
   - Under `AP_EDITION=ce`, `platformService.getPlan` returns the fixed Community plan (`managePiecesEnabled: true`) and ignores the `platform_plan` row that `mockAndSaveBasicSetup({ plan: { managePiecesEnabled: false } })` writes.
   - So "returns 402 when managePiecesEnabled is false" and "does not assign piece set when managePiecesEnabled is false" cannot pass in CE as things stand.
   - Recommendation: a foundation decision. Either the Community plan honours an existing `platform_plan` row's flags (tests only), or these two cases are documented as EE/Cloud-only. Flag this to the foundation owner. Do not special-case it inside this feature.
2. **List ordering.** MIT sources say nothing. Assumption: `created` DESC (CE paginator default), with `id` as tiebreaker.
3. **Web list size.** The web calls `GET /v1/piece-sets` without `limit` and never pages, so the UI shows at most 10 sets. Also, shared `ListPieceSetsRequestQuery.limit` is `z.number()`, which rejects query-string numbers unless coerced. Assumption: keep the shared schema as is (default 10). This is a pre-existing web/shared gap, not this feature's to fix.
4. **Create with a taken explicit key.** The test only covers update. Assumption: VALIDATION (409), same as update.
5. **Slug details.** Assumptions:
   - suffix = random alphanumeric (6-10 chars, e.g. a short `apId()` slice).
   - if `kebab-case(name)` is empty, use `piece-set` as the base.
   - on the very unlikely collision, retry with a new suffix.
6. **Runtime Default key.** Assumption: `'default'` (matches the migration), falling back to a generated slug if taken. Tests insert a Default with `key: null`, and that must also work.
7. **Fallback writes.** Assumption: resolving visibility for a project with a null or dangling `pieceSetId` does NOT persist `pieceSetId`; it only reads the Default (creating it if missing).
8. **Assign with foreign or unknown project ids.** Assumption: if any id is not a project of the caller's platform, reject with `ENTITY_NOT_FOUND` (404) and change nothing.
9. **Remove a project that is not on this set.** Assumption: no-op, 204.
10. **Summary counts.** `filterComponents` strips only `suggestedActions` / `suggestedTriggers`. Assumption: the `actions` / `triggers` counts on summaries are left as computed by CE (audience-filtered only), matching `.agents/features/pieces.md`.
11. **Hidden piece on the detail endpoint.** `GET /v1/pieces/:name?projectId=` filters only components; a piece hidden at piece level is still returned there. This is existing CE controller behaviour. Assumption: keep it.
12. **Legacy project-plan filtering (`PiecesFilterType` NONE/ALLOWED, `project_plan.pieces`).** Not enforced anywhere at read time; superseded by piece sets. Assumption: this feature implements nothing for it, and Community has no backfill (the migration skips non-EE/Cloud).
13. **Edition seam.** §4.9 lists two acceptable ways to remove the CE→EE import. Recommendation: the hook-based seam, so EE/Cloud keep the licensed resolver unchanged.

## 7. Implementation notes

**Implementer sources:**
- Spec/foundation: `oss-ee/specs/pieces.md`, `specs/_orchestrator-decisions.md`, `oss-ee/README.md`, `FEATURES.md`, `oss-ee-*.ts`, `authorization/oss-ee-authorization.ts`, `platform/platform-plan.entity.ts`.
- CE server code: `app/pieces/metadata/{piece-metadata-service,piece-metadata-controller}.ts`, `app/ee-loader.ts` (import lines and registration switch), `project/project-entity.ts`, `project/project-hooks.ts`, `helper/hooks-factory.ts`, `helper/pagination/*`, `variable/variable.{controller,service}.ts` (templates), `database/redis-connections.ts`, `core/db/repo-factory.ts`, `core/security/authorization/fastify-security.ts`, `platform/platform.service.ts`, migration `1807000000000-CreatePieceSetTable.ts`.
- Shared: `packages/core/shared/src/lib/ee/piece-set/index.ts`, `packages/core/utils` (error and try-catch helpers), `packages/pieces/framework/src/lib/piece-metadata.ts`.
- Tests: `test/integration/ee/piece-sets/piece-sets.test.ts`, `test/integration/ee/pieces/piece-component-filtering.test.ts`.

**Files created or changed:**
- Created in `oss-ee/pieces/`: `pieces.entities.ts` (`piece_set` schema), `piece-set.service.ts`, `piece-set.controller.ts`, `piece-set-config.ts`, `piece-visibility.ts`, `pieces.feature.ts`.
- Created: `app/pieces/metadata/piece-visibility-hooks.ts` (CE hook, default returns `null`).
- Changed: `piece-metadata-service.ts` and `piece-metadata-controller.ts` use the hook and no longer import `ee/`; `ee-loader.ts` sets the hook to the licensed `resolveVisibility` for CLOUD and ENTERPRISE.
- Tests: `test/integration/ce/oss-ee/pieces/{piece-sets,piece-component-filtering}.test.ts` (relative import depth only, plus one unused destructured var removed for lint).
- No web changes. No `oss-ee-legacy.ts` switch exists for pieces, so none was flipped.

**Divergences and decisions:**
- Hook seam (not shared resolver), as recommended by the spec.
- The visibility policy's `filterPieceComponents` / `filterPieces` are typed non-generically (`PieceMetadataModel`, `PieceMetadataSchema`) so the licensed resolver also satisfies the hook type without casts.
- Cross-feature API on `pieceSetService(log)`: `getOrCreateDefault`, `findByKey`, `assignProject`, `findById`, plus `assignDefaultOnProjectCreated({ project })` (flag-gated). Not wired into `projectHooks` here.
- List order `created DESC`; explicit key collision on create returns 409 (VALIDATION); slug suffix is `apId().slice(0, 8)` without retry; assigning foreign/unknown project ids returns 404 with no change; removing a project not on the set is a no-op.
- The `limit` query is shared `z.number()` (unchanged).

**Tests:** `ce/oss-ee/pieces`: 33 of 34 pass (21 piece-sets with 1 failing; piece-component-filtering all pass); `ce/pieces`: passes except `piece-options-e2e.test.ts` which cannot load (`@activepieces/sandbox` entry not built in this worktree; unrelated). Known failure: "assigns default piece set to newly created project" because `POST /v1/projects` still runs through the licensed module with `projectHooks` unset in CE; it passes once platform-projects-users sets `projectHooks.postCreate` to call `pieceSetService(log).assignDefaultOnProjectCreated`. The two flag-off tests pass because the foundation's CE plan honours the `platform_plan` row.

**Clean-room disclosures:** none. The worktree was initially at `main` and was reset to `feat/oss-ee-clean-room` before any work.
