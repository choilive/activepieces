# Route coverage after removing the licensed code

Method: the 218 distinct `/v1/...` calls found in `packages/web/src` were compared with every route registered by the API
booted as Community (`AP_EDITION=ce`, collected with an `onRoute` hook through the integration-test harness). Engine and
worker HTTP calls were checked the same way. Scripts live in the git-ignored `packages/server/api/tmp/routes/`.

## Missing before the fixes

- `POST/DELETE/POST:id /v1/ai-tools` and `GET /v1/ai-tools`: `aiToolConfigModule` (MIT) was only registered by the removed
  licensed edition loader.

## Fixes

| Item | Decision |
| --- | --- |
| `aiToolConfigModule` (`/v1/ai-tools`, platform-admin only) | Registered in `app.ts` for all editions. |
| `SystemJobName.HARD_DELETE_PLATFORM` handler (`platformBackgroundJobs.hardDeletePlatformHandler`, MIT) | Registered next to `DELETE_FLOW`. The scheduling route is Cloud-only, so it is inert elsewhere, but a scheduled job now always has a handler. |
| `EDITION` flag served to the web | Always `ce` (in `oss-ee/flags`). ee/cloud now run the Community code, so the web must not show Billing, the Cloud platform switcher, or the purchase dialogs, which call routes that no longer exist. |
| `exceptionHandler.initializeSentry` | Already called from `server.ts` for every edition. No change. |
| Hooks never set by oss-ee (`workerGroupHooks`, `aiCreditsHooks`) | The CE default is the intended behaviour (`workerGroupHooks` defaults to the oss-ee worker-group service). No change. |

## Intentionally left out (routes absent in Community)

| Web call | Reason |
| --- | --- |
| `GET /v1/platform-billing/info`, `POST /v1/platform-billing/*` (portal, checkout, ai-credits, active-flows add-on) | Stripe billing. The Billing page is behind `LockedFeatureGuard` and the sidebar entry is locked when the edition flag is `ce`. |
| `POST /v1/license-keys`, `POST /v1/license-keys/verify` | License keys are out of scope. Only reachable from billing/lock screens (`showContactSales={false}` on Billing). |
| `DELETE /v1/platforms/:id` | Cloud-only in the MIT controller (`edition === CLOUD`); the web only shows delete-account for the cloud (non-enterprise) plan, which the fixed Community plan never is. |
| `SystemJobName.TRIAL_TRACKER`, `AI_CREDIT_UPDATE_CHECK` | Billing / managed AI credits; no handler in Community (unchanged from before). |

The remaining three "missing" paths in the raw diff are false positives (`lib/api.ts` path prefixes, and
`/v1/webhooks/${id}${suffix}` which is served by the `/v1/webhooks/:flowId*` routes).

## Worker and engine to API

All present: `POST /v1/engine/{step-progress,run-progress,run-logs,flow-response}`, `GET /v1/engine/populated-flows`,
`GET /v1/worker/{project,app-connections/:id,variables/:name}`, `/v1/store-entries`, `/v1/files/:id`, `POST /v1/waitpoints`,
`/v1/health`, webhook and app-event routes. Worker RPC handlers are compile-checked against the contract in
`worker-rpc-service.ts`; the chat RPC handlers come from the oss-ee chat hook.
