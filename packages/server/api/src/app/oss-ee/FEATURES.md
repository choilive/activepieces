# oss-ee feature map

> The licensed code (`src/app/ee/`, `packages/ee/`, `ee-loader.ts`) has been removed. The "CE importers" columns below record where
> Community code used to import the licensed counterpart and are kept as history. ee and cloud editions run this same code path.

Paths below are relative to `packages/server/api/src/app/`. "CE importers" are Community files that still import the
licensed counterpart statically (from `grep -rlE "from '(\.\./)+ee/|from '\./ee/" src/app | grep -v src/app/ee/`).
Replacing an import means: write the clean-room implementation in `oss-ee/<feature>/`, point the importer at it, and keep
ENTERPRISE/CLOUD working (until the end state, EE/Cloud importers can keep the licensed symbol through a hook, or the
importer can switch to the oss-ee symbol if behaviour is equivalent).

## How to plug in

- Module / hook / job registration: `oss-ee/<feature>/<feature>.feature.ts` (`register({ app })`, runs in every edition, after `communityPiecesModule`).
- Entities: `oss-ee/<feature>/<feature>.entities.ts`. The schema `name` MUST equal the licensed schema name (repositories resolve by name). Licensed schema names: `alert, project_role, chat_conversation,
  chat_rollout_user, piece_set, concurrency_pool, project_member, project_plan, signing_key, oauth_app, otp, api_key, git_repo,
  audit_event, project_release, embed_subdomain, secret_manager_connection, appsumo, connection_key, app_credential, platform_plan`.
  Table/column facts: introspect (README) and the shared types. No migrations are written or changed.
- Plan flags: `platform.plan.<flag>`; in Community it is read from the `platform_plan` row via `ossEePlanService.getOrCreateForPlatform({ platformId })`
  (`oss-ee/platform/platform-plan.service.ts`). A missing row is created on first read (and at platform creation) with every in-scope flag on and no limits; an existing row is respected as is.
  Gate routes with `ossEeAuthorization.platformMustHaveFeatureEnabled((platform) => platform.plan.<flag>)` (402 `FEATURE_DISABLED`).
  Other guards: `platformMustBeOwnedByCurrentUser`, `platformToEditMustBeOwnedByCurrentUser`, `projectMustBeTeamType` (all in `oss-ee/authorization/`).
- Email: `ossEeEmailService(log).send({ platformId, to, template, variables })` (`oss-ee/helper/email`), no-op without SMTP; `isSmtpConfigured()`.
- Branding/theme: `ossEeAppearanceHelper` (`oss-ee/helper/appearance`). Flags: extend `oss-ee/flags/oss-ee-flags.hooks.ts` (only the line you need).
- Hooks: `projectHooks.set(...)` is NOT set yet; `platform-projects-users` owns it. `flagHooks`/`resumePageHooks` are set by `oss-ee-core.ts`.

## Features

Plan flag column: flag(s) on `PlatformPlan` (`packages/core/shared/src/lib/management/platform/platform.model.ts`).

| Feature | Plan flag(s) | CE importers (symbol) | Notes |
| --- | --- | --- | --- |
| sso (SAML, federated Google/GitHub, saml-discover) | ssoEnabled | `flags/flag.service.ts` (federatedAuthnService); `platform/platform.service.ts` (invalidateSamlClientCache); `platform.service.ts` update() already gates SAML on `getPlan(...).ssoEnabled` | Flags: `THIRD_PARTY_AUTH_PROVIDER_REDIRECT_URL`, `THIRD_PARTY_AUTH_PROVIDERS_TO_SHOW_MAP`, `SAML_AUTH_ACS_URL` via the flags hook. |
| local-authn-otp (OTP, email verification, password reset) | none | `authentication/authentication.service.ts` (otpService) | Web hides "Forgot your password?" in Community (`sign-in-form.tsx`). Uses `ossEeEmailService` templates `verify-email`, `reset-password`. |
| project-roles-rbac | projectRolesEnabled, customRolesEnabled | `core/security/v2/authz/authorize.ts` (rbacService); `mcp/mcp-permissions.ts` (getPrincipalRoleOrThrow from rbac-middleware); `user-invitations/user-invitation.module.ts` (assertRoleHasPermission, projectRoleService); `user-invitations/user-invitation.service.ts` (projectRoleService); `flows/flow/flow.controller.ts` (assertUserHasPermissionToFlow); `database/seeds/role-seed.ts` (ProjectRoleEntity) | Owns the rbac preHandler (`rbacMiddleware` switch). Web: `hooks/authorization-hooks.ts` returns full access in Community and skips the project-role fetch; must use the plan flag instead. |
| project-members | projectRolesEnabled | `core/websockets.service.ts`, `core/security/v2/authz/authorize.ts`, `app-connection/app-connection-service/app-connection-service.ts`, `user-invitations/user-invitation.service.ts` (projectMemberService); `user/user-service.ts` (projectMemberRepo from project-role.service) | Flag `SHOW_PROJECT_MEMBERS` already true in Community. |
| api-keys | apiKeysEnabled | `core/security/v2/authn/authenticate.ts` (apiKeyService) | Authentication must be wired for Community. |
| audit-logs | auditLogEnabled | none | Event emitting hooks are part of the feature. |
| embedding (signing keys + managed authn) | embeddingEnabled | none directly; `platform/platform.service.ts` handles `allowedEmbedOrigins` | Web: `platform/security/embed/index.tsx` checks `edition === CLOUD`. |
| project-releases (git sync, releases, project replace/state) | environmentsEnabled | `tables/table/table.controller.ts` (gitRepoService); `flows/flow/flow.controller.ts` (gitRepoService); `tables/table/table.service.ts` (projectStateService) | |
| global-connections (+ platform oauth2 service, app-connection ee bits) | globalConnectionsEnabled | `app.ts` used `setPlatformOAuthService(platformOAuth2Service(app.log))` (moved to ee-loader); `app-connection/app-connection-service/app-connection-service.ts` | Register with `setPlatformOAuthService` from `app-connection/app-connection-service/oauth2`. |
| secret-managers | secretManagersEnabled | `app-connection/app-connection-service/oauth2/oauth2-util.ts`, `.../oauth2/services/credentials-oauth2-service.ts`, `app-connection/app-connection-worker-controller.ts` (secretManagersService); `app-connection/app-connection-service/app-connection-service.ts` (containsSecretManagerReference, secretManagersService) | Schema name is `secret_manager_connection`. |
| scim | scimEnabled | none | Email template `scim-user-welcome`. |
| alerts (+ flow-run tracking) | none | `flows/flow-run/flow-run-hooks.ts` (alertsService) | Email template `issue-created`; `SHOW_ALERTS` flag already true. Owns `alertsModule` and `flowRunTrackingModule` switches. |
| oauth-apps | none (platform OAuth apps) | none | Web: `features/connections/hooks/oauth-apps-hooks.ts` returns an empty list when `edition === COMMUNITY`. |
| pieces (platform pieces, piece sets, project-plan piece filtering) | managePiecesEnabled | `pieces/metadata/piece-metadata-controller.ts`, `pieces/metadata/piece-metadata-service.ts` (resolveVisibility) | `communityPiecesModule` is registered in the Community case; `PRIVATE_PIECES_ENABLED` already true. |
| platform-webhooks / event destinations | eventStreamingEnabled | none | Event destination entity (`event-destinations/`) is CE; platform-webhooks module is licensed. |
| chat (AI chat incl. worker job) | chatEnabled | `mcp/oauth/mcp-oauth.controller.ts` (ChatConversationEntity, chatHelpers, CONVERSATION_ID_HEADER); `platform/platform.controller.ts` (chatVisibilityHelper); `workers/rpc/worker-rpc-service.ts` (chatRpcHandlers) | Owns `chatStaleSweep` switch. Entities `chat_conversation`, `chat_rollout_user`. |
| embed-subdomain | embeddingEnabled | `helper/embed-security.ts` (embedSubdomainService) | Web: `features/platform-admin/hooks/embed-subdomain-hooks.ts` requires `edition === CLOUD`. |
| concurrency-pools | none known | `workers/job-queue/interceptors/rate-limiter-interceptor.ts` (concurrencyPoolService, workerGroupService); `workers/job-queue/job-queue.ts`, `workers/machine/machine-service.ts`, `flows/pre-warm-workers.ts`, `core/canary/canary-routing.middleware.ts` (workerGroupService) | Worker groups are not in scope (`workerGroupsEnabled` false in the Community plan): a Community `workerGroupService` can report "no group". |
| templates (platform templates) | manageTemplatesEnabled | `template/template.service.ts` (platformTemplateService); `template/template.controller.ts` (platformMustBeOwnedByCurrentUser) | `TemplateEntity` is CE and stays in the core entity list. |
| platform-projects-users | teamProjectsLimit, analyticsEnabled | `platform/platform.controller.ts` (platformProjectService, platformPlanService, stripeHelper); `user/user-service.ts` (platformProjectService); `flows/flow/flow.controller.ts` (projectLimitsService, platformPlanService); `analytics/platform-analytics.module.ts` (platformMustHaveFeatureEnabled) | Owns `projectHooks.set(...)`, `userModule`, `platformProjectModule`, hard-delete jobs. |

## Infrastructure (done in the foundation)

| Concern | CE importers of the licensed counterpart | Replacement |
| --- | --- | --- |
| Authorization helpers | `platform/platform.controller.ts` (platformToEditMustBeOwnedByCurrentUser); `template/template.controller.ts` (platformMustBeOwnedByCurrentUser); `user-invitations/user-invitation.module.ts` (platformMustBeOwnedByCurrentUser, platformMustHaveFeatureEnabled, projectMustBeTeamType); `analytics/platform-analytics.module.ts` (platformMustHaveFeatureEnabled) | `ossEeAuthorization` (same call shape: `await guard(request, reply)`) |
| SMTP / email | `flags/flag.service.ts` (smtpEmailSender); `user-invitations/user-invitation.service.ts` (smtpEmailSender, emailService) | `ossEeSmtpEmailSender`, `ossEeEmailService` |
| Platform plan | `platform/platform.service.ts` and `platform.controller.ts`, `ai/ai-provider-service.ts`, `flows/flow-run/ai-usage-tracker.ts`, `flows/flow/flow.controller.ts` (platformPlanService) | Community `platform.plan` now comes from `ossEePlanService.getOrCreateForPlatform` in `platform.service.ts` `getPlan`. The licensed service is gone; the other callers use the oss-ee service or a hook default. |
| DB entity registry | `database/database-connection.ts` | `getEntities()` is the base entities plus `ossEeEntities` (static, no loader step) |
| Migrations | `database/postgres-connection.ts` | clean-room replacements in `database/migration/postgres/legacy-ee/` (same class names and identities); see `specs/migrations.md` |

## Web edition checks that hide features in Community (not changed by the foundation)

- `app/components/sidebar/platform/index.tsx`: Billing locked when `edition === COMMUNITY` (billing is out of scope, keep).
- `hooks/authorization-hooks.ts`: project role never fetched in Community, `checkAccess` always true.
- `features/connections/hooks/oauth-apps-hooks.ts`: platform OAuth2 apps skipped in Community.
- `features/authentication/components/sign-in-form.tsx`: "Forgot password" hidden in Community.
- `features/authentication/components/sign-up-form.tsx`: Community branch of the sign-up flow.
- `features/platform-admin/hooks/embed-subdomain-hooks.ts`, `app/routes/platform/security/embed/index.tsx`, `app/routes/platform/infra/workers/index.tsx`: CLOUD only (leave).
- Flags that already carry the Community decision server-side: `SHOW_ALERTS`, `SHOW_PROJECT_MEMBERS`, `PRIVATE_PIECES_ENABLED` (forced true by `oss-ee-flags.hooks.ts`).
