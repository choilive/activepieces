# Spec: foundation

## 1. Feature
- Feature: oss-ee foundation (registries, EE loader, edition-aware entities, Community plan, authorization helpers, SMTP email, appearance/flag hooks)
- Author: foundation agent
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad

## 2. Sources consulted
All read at base commit d8eb1d31ad (the working tree was clean).

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| CLAUDE.md, .claude/rules/*.md, packages/server/AGENTS.md, packages/server/api/AGENTS.md | d8eb1d31ad | Repo conventions, entity/edition rules |
| packages/server/api/src/app/app.ts | d8eb1d31ad | Edition switch, registrations to move into the loader |
| packages/server/api/src/app/database/database-connection.ts, pglite-connection.ts, database/index.ts, migration-data-source.ts | d8eb1d31ad | Entity list and DataSource construction |
| packages/server/api/src/app/database/database-common.ts, core/db/repo-factory.ts | d8eb1d31ad | Entity column helpers; repo lookup by schema name |
| packages/server/api/src/app/platform/platform.service.ts, platform.controller.ts, platform.entity.ts | d8eb1d31ad | How Community derives platform.plan (OPEN_SOURCE_PLAN), entity conventions |
| packages/core/shared/src/lib/ee/billing/index.ts, packages/core/shared/src/lib/management/platform/platform.model.ts | d8eb1d31ad | PlatformPlan shape, plan constants |
| packages/core/shared/src/lib/core/authentication/model/principal.ts, packages/core/utils/src/lib/activepieces-error.ts | d8eb1d31ad | Principal types, FEATURE_DISABLED error |
| packages/server/api/src/app/helper/error-handler.ts | d8eb1d31ad | FEATURE_DISABLED maps to HTTP 402 |
| packages/server/api/src/app/core/security/v2/authz/*.ts, core/security/v2/authn/authentication-middleware.ts, types/fastify.d.ts | d8eb1d31ad | Principal/project extraction, platform-admin semantics |
| packages/server/api/src/app/user-invitations/user-invitation.module.ts, user-invitation.service.ts, template/template.controller.ts, platform.controller.ts, analytics/platform-analytics.module.ts | d8eb1d31ad | Call shape of the authorization helpers (`fn.call(app, request, reply)`), email service call sites |
| packages/server/api/src/app/flags/*.ts, flows/flow-run/waitpoint/resume-page-hooks.ts, resume-controller.ts, project/project-hooks.ts, helper/hooks-factory.ts | d8eb1d31ad | Hook contracts and defaults |
| packages/server/api/src/assets/emails/*.html | d8eb1d31ad | Template variables and titles |
| packages/server/api/src/app/helper/system/system-props.ts, system-validator.ts, domain-helper.ts | d8eb1d31ad | SMTP env props |
| packages/server/api/src/app/database/postgres-connection.ts (import lines + datasource construction only), database/seeds/role-seed.ts (import line) | d8eb1d31ad | Which EE symbols CE files import |
| packages/server/api/src/app/database/migration/postgres/* (file names via grep -l only) | d8eb1d31ad | Located platform_plan migrations |
| packages/web/src (grep for ApEdition.COMMUNITY and edition flags; sidebar/platform/index.tsx, oauth-apps-hooks.ts, sign-in-form.tsx, sign-up-form.tsx, authorization-hooks.ts) | d8eb1d31ad | Web edition checks that hide features in Community |
| packages/server/api/package.json, webpack.config.js, vitest.config.ts, vitest.setup.ts, Dockerfile | d8eb1d31ad | Build/runtime layout, test setup |
| Local PGlite schema produced by running all migrations (information_schema, pg_indexes, pg_constraint for `platform_plan`) | d8eb1d31ad | Column names/types/defaults, indexes, FK of platform_plan |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, grepped for content, or viewed
through git history. Name-only listings were made: `ls src/app/ee`, `grep -l` over src/app/ee that printed file paths
only, and a `grep -l` over packages/server that printed compiled paths under `packages/server/api/dist/src/app/ee/`
(paths only, nothing opened). Running the migrations (which are imported from ee/ by postgres-connection.ts, kept as-is)
was used only to read the resulting database schema.
No `git log`, `git show` or pickaxe (`-S`/`-G`) command was run on any path (including the old licensed locations `packages/backend/src/app/ee`, `packages/server/src/app/ee`, `packages/server/job-executor/**/ee`).
Disclosure of searches that scanned EE file contents (no matching EE line was displayed or used; only file paths or, where noted, entity schema names appeared in output):
- `grep -rlE "from '(\.\./)+ee/|from '\./ee/" src/app | grep -v src/app/ee/` (given in the task; `-l`, ran over the whole tree and the EE paths were filtered out afterwards).
- Several `grep -rn <symbol> src test | grep -v "src/app/ee"` searches (commonProperties/getEntities, platformMustHaveFeatureEnabled and the other ee-authorization helpers, SMTP_, initializeDatabase, databaseConnection, emails/); the post-filter dropped EE lines before I saw them.
- `grep -rl "ee-authorization\|platformMustHave" src/app/ee`: ran inside the licensed tree with `-l`; printed three file names (audit-event-module, scim-module, project-replace.module) and nothing else. Not used.
- `grep -rl "default.cf\|src/assets" packages/server`: scanned compiled output under `packages/server/api/dist/src/app/ee/`; printed paths only. Not used.
- Runtime check: a script imported `src/app/ee-loader.ts` and printed `entity.options.name` for the licensed `EntitySchema`s (names only), to verify that the clean-room `platform_plan` schema name matches and to give feature agents the exact schema names. Running the migrations and the licensed editions in tests executes EE code but reads no source.

EE symbols seen only in import lines of MIT files: alertsModule, apiKeyModule, appCredentialModule, appSumoModule,
auditEventModule, enterpriseLocalAuthnModule, federatedAuthModule, otpModule, rbacMiddleware, authnSsoSamlModule,
chatEvalModule, chatHelpers, chatModule, connectionKeyModule, embedSubdomainModule, enterpriseFlagsHooks,
flowRunTrackingModule, globalConnectionModule, appearanceHelper, licenseKeysModule, managedAuthnModule, oauthAppModule,
pieceSetModule, platformPieceModule, adminPlatformModule, platformAiCreditsService, platformPlanModule,
platformWebhooksModule, projectEnterpriseHooks, platformProjectBackgroundJobs, platformProjectModule,
projectMemberModule, gitRepoModule, projectReleaseModule, projectReplaceModule, projectRoleModule, scimModule,
secretManagersModule, signingKeyModule, userModule, platformOAuth2Service, platformPlanService, rbacService,
projectMemberService, smtpEmailSender, emailService, ee-authorization helpers, plus the 38 CE importers listed in FEATURES.md.

## 4. Behavioural spec
- Edition switch: ENTERPRISE/CLOUD run the existing registrations, moved verbatim into `src/app/ee-loader.ts` and
  `import()`ed dynamically. COMMUNITY calls `ossEe.register({ app })`.
- Entities: `getEntities()` is edition-aware. COMMUNITY = core entities + `ossEeEntities` (+ licensed schemas not
  overridden by name while `ossEeLegacy.entities` is true). ENTERPRISE/CLOUD = core entities + loader entities.
  Schemas are matched by `EntitySchema.options.name` (also how `repoFactory` resolves repositories).
- Community plan: `platform.plan` is read from the `platform_plan` row (flags switched off in the row are respected, as binding integration tests
  set them to assert 402). A missing row is created on first read and at platform creation with every non-billing flag on and no limits.
  Source: `getPlan` in platform.service.ts previously returned shared `OPEN_SOURCE_PLAN` for COMMUNITY; replaced by `ossEePlanService.getOrCreateForPlatform`.
  Test helper `mockAndSaveBasicSetup` (test/helpers/mocks/index.ts) upserts the row for CE as well.
- `platform_plan` table: columns/indexes/FK taken from the PGlite introspection (see section 2).
- Authorization helpers: `platformMustHaveFeatureEnabled(fn)` throws `FEATURE_DISABLED` (HTTP 402 via error-handler);
  platform-admin guards throw `AUTHORIZATION` unless the principal is a SERVICE principal or a USER with `PlatformRole.ADMIN`
  on the principal's platform; `projectMustBeTeamType` requires the request's project to be `ProjectType.TEAM`.
- Email: SMTP via nodemailer using the existing `AP_SMTP_*` props; HTML templates from `src/assets/emails`; subject is the rendered `<title>`; no-op if SMTP is unset.
- Appearance: theme/branding from the platform row (oldest platform when no platform id is known) through `generateTheme`.
- Flags (Community): THEME from the platform, EMAIL_AUTH_ENABLED from the platform, SHOW_ALERTS / SHOW_PROJECT_MEMBERS / PRIVATE_PIECES_ENABLED true.
- DB changes: none (no migrations).
- Jobs / side effects: none added.

## 5. Tests used as spec
- Integration: existing test/integration/ce/** must keep passing (Community boot, flags, platform).
- Unit tests as hints: none.

## 6. Open questions and assumptions
- Meaning of "platform owned by current user" was not specified in MIT sources; chose platform admin of the principal's platform (matches the existing `adminOnly` check in core/security/v2/authz/authorize.ts).
- `projectMustBeTeamType` error code unspecified; chose `AUTHORIZATION`. **Revised at integration (orchestrator):** the binding test `user-invitations.test.ts` ("should reject invitation to personal project") expects `VALIDATION` (409) with message `Project must be a team project`; changed to match.
- Which licensed schema name each table uses is not visible; feature agents must use the table name as schema name, and verify against the licensed list by registering and booting.
- `chatEnabled`/`eventStreamingEnabled` are on in the Community plan because chat and platform webhooks are in scope; `workerGroupsEnabled` stays off (not in scope).

## 7. Implementation notes
Files: `src/app/ee-loader.ts` (new, the only dynamic gateway to ee/), `src/app/app.ts` (edition switch, loader calls), `src/app/database/database-connection.ts`
(edition-aware entities, `databaseEntities.load()`), `database/index.ts`, `migration-data-source.ts`, `src/rollback.ts` (await the load),
`platform/platform.service.ts` (Community plan from `ossEePlanService`), and under `oss-ee/`: registries, per-feature stubs, `oss-ee-core.ts`,
`oss-ee-legacy.ts`, `platform/`, `authorization/`, `helper/email`, `helper/appearance`, `flags/`, `FEATURES.md`.
Divergences from the spec: (1) Community still loads `ee-loader` while any `ossEeLegacy` switch is on, so Community keeps booting on the
licensed registrations until each feature is replaced (the task's end state forbids this; it is temporary and flagged). (2) Registries import
per-feature stub files instead of each agent appending a line, so parallel features never touch shared files. (3) `tool-search.test.ts`
awaits `databaseEntities.load()` because it builds the connection without `initializeDatabase`.
