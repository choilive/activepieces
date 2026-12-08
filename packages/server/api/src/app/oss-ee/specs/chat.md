# Spec: chat

## 1. Feature
- Feature: AI chat. Covers the conversation entity, the rollout-user entity, sending and streaming messages through the worker, history, MCP and tools, prompt assembly, the eval endpoints, credit and provider gating, the rate limit, feedback, and stale-STREAMING recovery (on read and in the `CHAT_STALE_SWEEP` job).
- Author: spec agent: chat
- Date: 2026-12-07
- Base commit SHA: d8eb1d31ad38bcf8784159ee89ad7dbfe7371d18 (`git rev-parse main`). HEAD of `feat/oss-ee-clean-room` is 6f116be6a2, which only adds oss-ee docs on top of the base. Every MIT file below was read in the working tree, where it matches the base. The exceptions are `app.ts` and `platform.controller.ts`, which were read with `git show main:<path>` (both MIT), and the uncommitted `oss-ee/**` files, which were read as they stand in the working tree.

## 2. Sources consulted

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| tmp/spec-agent-common.md | working tree | Instructions and output format |
| LICENSE | d8eb1d31ad | Confirms only `packages/ee/**` and `packages/server/api/src/app/ee/**` are licensed. `packages/server/worker/src/lib/execute/jobs/ee/chat/**`, `packages/core/shared/src/lib/ee/**` and `packages/server/api/src/assets/**` are MIT |
| packages/server/api/src/app/oss-ee/README.md, SPEC_TEMPLATE.md, FEATURES.md, specs/foundation.md | working tree | Process, layout, schema-name rule, legacy switch `chatStaleSweep`, Community plan |
| packages/server/api/src/app/oss-ee/chat/chat.feature.ts, chat/chat.entities.ts, oss-ee-legacy.ts, oss-ee.module.ts (rg lines), platform/platform-plan.service.ts and platform-plan.entity.ts (rg `chatEnabled`), authorization/*.ts (function signatures), helper/email/email-service.ts | working tree | Plug-in points, Community plan sets `chatEnabled: true`, the email service API and the `chat-notification` template name |
| .agents/features/chat.md | d8eb1d31ad | Architecture, endpoints, data model, timeouts, gates, rate limit, stale recovery, eval scoping, rollout (descriptive, MIT) |
| .agents/features/platform-copilot.md | d8eb1d31ad | Read and found unrelated (a separate RAG copilot, not part of this feature) |
| packages/core/shared/src/lib/ee/chat/index.ts | d8eb1d31ad | `ChatConversation`, request schemas, persisted UI message/part schemas, feedback, `ChatToolOutputs`, `ConnectionOption`, MIME/size limits |
| packages/core/shared/src/lib/ee/chat/chat-visibility.ts | d8eb1d31ad | `chatVisibility.resolveChatEnabled` (returns false for COMMUNITY) |
| packages/core/shared/src/lib/ee/chat/tool-classification.ts, tool-phases.ts | d8eb1d31ad | Read/write classification, preview rules, build-only and hidden tool sets |
| packages/core/shared/src/lib/management/ai-providers/index.ts (lines 195-395) | d8eb1d31ad | `enabledForChat`, `ALLOWED_CHAT_MODELS_BY_PROVIDER`, `ACTIVEPIECES_CHAT_TIERS`, `DEFAULT_CHAT_TIER_ID`, `aiProviderUtils.getMaxContextTokens` |
| packages/core/shared/src/lib/management/ai-tools/index.ts (rg) | d8eb1d31ad | `GetEnabledAiToolsResponse` (webSearch/webScraping/imageGeneration) |
| packages/core/shared/src/lib/core/file/index.ts | d8eb1d31ad | Available `FileType` values (none is chat-specific) |
| packages/core/shared/src/lib/management/platform/platform.model.ts (rg) | d8eb1d31ad | `PlatformUsage` fields, `plan.chatEnabled` |
| packages/core/execution/src/lib/workers/worker-contract.ts | d8eb1d31ad | Worker→API chat RPC contract (all request/response types) |
| packages/core/execution/src/lib/workers/chat-agent-events.ts | d8eb1d31ad | `ChatAgentEvent` union and payload types |
| packages/core/execution/src/lib/workers/job-data.ts (rg) | d8eb1d31ad | `ExecuteChatAgentJobData`, `ChatPromptOverride`, priority `high`, `LATEST_JOB_DATA_SCHEMA_VERSION` |
| packages/core/utils/src/lib/activepieces-error.ts (rg) | d8eb1d31ad | Chat error codes and their params |
| packages/server/api/src/app/helper/error-handler.ts (rg) | d8eb1d31ad | HTTP status mapping (402/429/400/404/409) |
| packages/server/api/src/app/app.ts (`git show main:`) | d8eb1d31ad | `CHAT_STALE_SWEEP` registration and cron for all editions, chat module registration in EE/Cloud only |
| packages/server/api/src/app/platform/platform.controller.ts (`git show main:`), platform.service.ts (rg) | d8eb1d31ad | CE call site of `chatVisibilityHelper.resolveChatEnabledForUser`, platform usage |
| packages/server/api/src/app/workers/rpc/worker-rpc-service.ts | d8eb1d31ad | CE call sites of `chatRpcHandlers`, `sendChatEvent` (already CE) |
| packages/server/api/src/app/workers/job-queue/job-queue.ts (lines 30-75) | d8eb1d31ad | Chat jobs are enqueued ONE_TIME with `attempts: 1` |
| packages/server/api/src/app/mcp/oauth/mcp-oauth.controller.ts | d8eb1d31ad | CE call sites of `ChatConversationEntity`, `chatHelpers.getUserProjects`, `CONVERSATION_ID_HEADER` |
| packages/server/api/src/app/mcp/oauth/token/mcp-oauth-token.service.ts (lines 100-160), mcp-server-controller.ts (lines 20-60), mcp-project-selection.ts, mcp-permissions.ts, tools/ap-run-action.ts, tools/ap-set-project-context.ts, tools/flow-run-utils.ts (signatures and result formatting) | d8eb1d31ad | `issueInternalAccessToken` (client `internal-chat`), MCP URL shape, permission-denied text, `executeAdhocAction` / `executeAdhocCode` |
| packages/server/api/src/app/ai/ai-provider-service.ts, ai-tool-config-service.ts | d8eb1d31ad | `getChatProvider` (skips the ACTIVEPIECES provider when AI credits are disabled), `getEnabledTools` |
| packages/server/api/src/app/project/project-service.ts | d8eb1d31ad | `getAllForUser` |
| packages/server/api/src/app/app-connection/app-connection-service/app-connection-service.ts, app-connection.controller.ts (rg) | d8eb1d31ad | `list({ externalIds })`, `revalidate` |
| packages/server/api/src/app/file/files-controller.ts, signed-file-transport.ts, file.module.ts, files-service.ts (rg) | d8eb1d31ad | `filesService.constructReadUrl`, token read URLs |
| packages/server/api/src/app/helper/system-jobs/common.ts, helper/system/system-props.ts, system-validator.ts, system.ts, flags/flag.service.ts (rg) | d8eb1d31ad | `CHAT_STALE_SWEEP`, `CLOUD_CHAT_ROLLOUT_CAP`, `CONSOLE_API_SECRET_KEY`, `API_KEY`, `aiCreditsEnabled()` |
| packages/server/api/src/app/core/security/authorization/fastify-security.ts (rg) | d8eb1d31ad | `securityAccess.publicPlatform`, `nonEmbedUsersOnly`, `public` |
| packages/server/api/src/app/database/migration/postgres/{1776200000000-AddChatTables, 1782000000000-DropChatTokenColumns, 1785000000000-ReplacesSandboxWithVercelAiSdk, 1786000000000-AddChatCompactionColumns, 1787000000000-MakeChatConversationPlatformWide, 1798000000000-AddChatConversationActiveRunId, 1799000000000-AddChatRolloutUserTable, 1802000000000-AddChatRolloutFreeCreditGrant, 1810000000000-AddChatConversationStreamingUpdatedIndex}.ts; migration/common/{1778983371000-AddUiMessagesToChatConversation, 1779500000000-AddStatusToChatConversation}.ts | d8eb1d31ad | Every table, column, index and FK fact |
| packages/server/api/src/app/database/postgres-connection.ts, pglite-connection.ts, database-connection.ts (rg) | d8eb1d31ad | The migrations above run on Postgres and PGlite; tests use `synchronize` |
| packages/server/api/src/assets/prompts/** (template placeholders, section headings, system prompt lines 1-17 and 268-313, both project-context files, head of the compaction prompt) | d8eb1d31ad | Prompt files and placeholders the server must fill (MIT, reused as-is) |
| packages/server/api/src/assets/emails/chat-notification.html (placeholders) | d8eb1d31ad | Email template variables for `ap_send_email` |
| packages/server/api/test/integration/ee/chat/chat-credit-gate.test.ts | d8eb1d31ad | Binding: provider/credit gate |
| packages/server/api/test/integration/cloud/chat/chat.test.ts | d8eb1d31ad | Binding: CRUD, isolation, list projection, feedback, rate limit, tool permission |
| packages/server/api/test/integration/cloud/chat/chat-stuck-streaming.test.ts | d8eb1d31ad | Binding: stale recovery on read and in the sweep, eval exclusion |
| packages/server/api/test/unit/app/ee/chat/chat-rpc-handlers.test.ts, system-prompt-guard.test.ts | d8eb1d31ad | Hints: run fencing, no-shrink guard, error save; prompt contract |
| packages/server/api/test/unit/app/chat/{chat-compaction, ai-event-utils, stream-adapter, sandbox-agent}.test.ts | d8eb1d31ad | Compaction hints (full read); the rest are describe/it names only. All four import `src/app/chat/*`, which does not exist, so they are stale |
| packages/server/api/test/helpers/mocks/index.ts, test-context.ts (rg) | d8eb1d31ad | ACTIVEPIECES mocks default `enabledForChat: true`; `plan.chatEnabled` is overridable |
| packages/server/api/package.json (scripts), vitest.config.ts | d8eb1d31ad | Edition per test folder; `check-migrations` runs under CE |
| packages/server/worker/src/lib/execute/jobs/ee/chat/execute-chat-agent.ts, run-chat-turn.ts (lines 1-140), chat-mcp-client.ts, chat-worker-tools.ts (most of the file) | d8eb1d31ad | MIT worker job: the RPC calls it makes, internal `__*` tool names, gates, timeouts, events |
| packages/server/worker/src/lib/execute/job-registry.ts (rg), worker.ts (lines 310-335) | d8eb1d31ad | The worker registers the chat job in every edition |
| packages/server/worker/test/lib/execute/jobs/ee/chat/*.test.ts | d8eb1d31ad | Worker behaviour hints (MIT, keep passing as-is) |
| packages/server/worker/test/lib/chat-eval/README.md, live/README.md, live/client.ts, core/prompts.ts | d8eb1d31ad | Eval endpoint contract (`api-key` header, turn/start body and response, state polling); PROJECT_LIST format |
| packages/server/utils/src/chat-ai-utils.ts (lines 1-130, 195-260, exports) | d8eb1d31ad | `chatAiUtils` (model factory, web-search support, token estimate, stale tool-output collapse, large-result preview) |
| packages/web/src/features/chat/lib/chat-api.ts | d8eb1d31ad | Exact HTTP contract used by the UI |
| packages/web/src/features/chat/lib/use-chat.ts (parts), use-streaming-reducer.ts (lines 180-320), chat-store.ts (lines 1-60), chat-utils.ts (rg), chat-types.ts (rg), use-credits-state.ts | d8eb1d31ad | runId supplied by the client, websocket event filtering, approval payloads, history format detection, credit banner |
| packages/web/src/app/routes/chat-with-ai/index.tsx (lines 50-100), ai-chat-box.tsx, components/connection-picker-card.tsx (rg), components/chat-model-selector.tsx | d8eb1d31ad | Landing call, setup-required state, picker payload, tier selector |
| packages/web/src/app/guards/index.tsx, lib/route-utils.ts, components/project-layout/index.tsx, components/sidebar/platform/index.tsx, components/sidebar/dashboard (rg), lib/api.ts (rg), features/billing/components/features-status.tsx (rg) | d8eb1d31ad | UI gating on `platform.plan.chatEnabled` and on embedding |
| docs/** (keyword search) | d8eb1d31ad | No chat documentation found |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, cat-ed or viewed through git history, and no ee/ file was deliberately searched. However, several search commands did run over directory trees that contain `src/app/ee/`, and their ee/ matches were filtered out of the output afterwards (`| grep -v ee/`). These are disclosed below.

**Content shown by mistake (one occurrence).** From `packages/server/api/src/app/database` I ran `grep -rn "grantedFreeCreditAt" .. --include='*.ts' | grep -v "/app/ee/"`. The relative paths started with `../ee/`, so the filter missed them. Six matching lines from two licensed files were printed:
- `ee/chat/chat-rollout-user-entity.ts` lines 13 and 41: the field name `grantedFreeCreditAt` and its column key.
- `ee/chat/chat-rollout-service.ts` lines 103, 116, 124-125 and 139: SQL fragments that upsert a rollout row returning whether it was inserted and whether a credit decision is pending, set `grantedFreeCreditAt = now()` where it is NULL, and reset it to NULL. Line 116 is a comment about a free-tier credit grant decision.

Nothing from these lines is used in this spec. The `grantedFreeCreditAt` column comes from the MIT migration `1802000000000-AddChatRolloutFreeCreditGrant.ts`, and the free-credit grant is declared out of scope (cloud-only).

**Searches over trees containing ee/, with ee/ results filtered from the output:**
- `grep -rln -e getChatConfig ...` over `packages/server/api/src` (file names only).
- `grep -rn "ee/chat"` over `packages/server/api/src` and `test`, to list import lines in MIT files.
- `grep -rln "chat_conversation|chat_rollout_user"` over `src/app` (file names only).
- From `src/app`: `grep -rln "executeAdhocCode|findConnectionsForPiece|ap_run_action|ap_test_flow|revalidate"`, `grep -rn "executeAdhocCode|adhoc"`, `grep -rn "getUserProjects|getAllForUser"`, `grep -rn "resolvePermissionChecker|checkWriteRunPermission"`, `grep -rn "mcpOAuthHttpController|mcpPlatformHttpController"`, and `grep -rn "issueInternalAccessToken" ../` (run from `src/app/mcp`).
- `grep -rn "ALLOWED_CHAT_MODELS_BY_PROVIDER|chatModel|defaultChatModel"` over `packages/server/api/src`.
- `grep -rn -i "chat/eval|prompt-sources|eval/simulate|evalconv"` over the repo root.

None of these printed ee/ content apart from the incident above. Later searches used `rg -g '!packages/server/api/src/app/ee/**'`.

**EE symbols seen only in import lines (or `vi.mock` targets) of MIT files:**
- `chatRpcHandlers` (ee/chat/chat-rpc-handlers)
- `chatHelpers` (ee/chat/chat-helpers)
- `ChatConversationEntity` (ee/chat/chat-conversation-entity)
- `ChatRolloutUserEntity` (ee/chat/chat-rollout-user-entity)
- `CONVERSATION_ID_HEADER` (ee/chat/mcp/chat-mcp)
- `chatVisibilityHelper` (ee/chat/chat-visibility-helper)
- `chatModule` (ee/chat/chat.module)
- `chatEvalModule` (ee/chat/chat-eval-controller)
- `executeCrossProjectTool` (ee/chat/tools/chat-tools)
- `chatApprovalGate` (ee/chat/chat-approval-gate)
- `chatAnalyticsTelemetry` (ee/chat/chat-sync-job)
- `getPrincipalRoleOrThrow` (ee/authentication/project-role/rbac-middleware)
- `openRouterApi`, `platformPlanService`, `platformAiCreditsService`, `stripeHelper`, `platformProjectService`, `platformToEditMustBeOwnedByCurrentUser`

The file names `chat-compaction.ts`, `chat-history-hygiene.ts`, `chat-model-factory.ts`, `chat-file-utils.ts`, `chat-prompt.ts`, `chat-history.ts` and `chat-rollout-service.ts` are known only from the MIT doc `.agents/features/chat.md`.

## 4. Behavioural spec

### 4.0 Scope and edition behaviour
- **In scope (Community):**
  - the `/v1/chat/*` user endpoints
  - the worker→API chat RPC handlers
  - the `chat_conversation` and `chat_rollout_user` entity schemas
  - stale-STREAMING recovery (on read and in the `CHAT_STALE_SWEEP` job)
  - the `/v1/chat/eval/*` endpoints
  - the replacement symbols for the CE importers (§4.9)
- **Out of scope (cloud-only, implement as no-ops):**
  - console.activepieces.com analytics sync and the `POST /v1/admin/chat/sync-all` endpoint
  - PostHog billing events
  - the cloud rollout cap, grandfathering and funnel push
  - the free-credit grant (`grantedFreeCreditAt`)

  The `chat_rollout_user` entity must still be registered with the exact schema, because the migrations create the table and the CE schema-drift check compares entities against them.
- **The worker side is MIT and stays unchanged.** That covers `packages/server/worker/src/lib/execute/jobs/ee/chat/**`, which the job registry loads in every edition. The API must implement the RPC contract it calls (§4.5).
- **Community visibility.** The Community plan already sets `plan.chatEnabled = true`. Chat is visible to a user when `plan.chatEnabled && !isEmbedded`. The shared `chatVisibility.resolveChatEnabled` returns `false` for `ApEdition.COMMUNITY`, so the CE helper must not delegate to it for COMMUNITY. ENTERPRISE and CLOUD keep the shared rule.

### 4.1 Data model
Entity schema names must equal the licensed names: `chat_conversation` and `chat_rollout_user`. Every fact below comes from the CE migrations listed in §2. Tests build the schema with `synchronize`, and `check-migrations` diffs entities against the migrations under CE, so the entity must reproduce the migrated schema exactly. Confirm by PGlite introspection (see the README).

**`chat_conversation`** (shared type `ChatConversation`)

| Column | Type | Null | Default | Source |
| --- | --- | --- | --- | --- |
| id | varchar(21) PK (`pk_chat_conversation`) | no | | AddChatTables |
| created, updated | timestamptz | no | now() | AddChatTables |
| platformId | varchar(21) | no | | MakeChatConversationPlatformWide |
| projectId | varchar(21) | yes | | AddChatTables, made nullable in MakeChatConversationPlatformWide |
| userId | varchar(21) | no | | AddChatTables |
| title | varchar | yes | | AddChatTables |
| modelName | varchar | yes | | AddChatTables |
| status | varchar | no | 'IDLE' | AddStatusToChatConversation (values: `ChatConversationStatus`) |
| activeRunId | varchar | yes | | AddChatConversationActiveRunId |
| messages | jsonb | no | '[]' | ReplacesSandboxWithVercelAiSdk |
| uiMessages | jsonb | yes | | AddUiMessagesToChatConversation |
| summary | text | yes | | AddChatCompactionColumns (re-added after being dropped) |
| summarizedUpToIndex | integer | yes | | AddChatCompactionColumns |

- **Foreign keys:**
  - `fk_chat_conversation_platform_id`: platformId → platform.id, ON DELETE CASCADE
  - `fk_chat_conversation_project_id`: projectId → project.id, ON DELETE SET NULL
  - `fk_chat_conversation_user_id`: userId → user.id, ON DELETE CASCADE
- **Indexes:**
  - `idx_chat_conversation_platform_user_created_id` on (platformId, userId, created, id)
  - partial index `idx_chat_conversation_streaming_updated` on (updated) WHERE status = 'STREAMING' (created CONCURRENTLY on Postgres)
- **Dropped columns that must not appear in the entity:** totalInputTokens, totalOutputTokens, sandboxSessionId.

**`chat_rollout_user`** (AddChatRolloutUserTable, AddChatRolloutFreeCreditGrant)
- **Columns:**
  - id varchar(21), PK `PK_chat_rollout_user`
  - created, updated: timestamptz, not null, default now()
  - userId: varchar(21), not null
  - platformId: varchar(21), not null
  - landedAt, chattedAt, grantedFreeCreditAt: timestamptz, nullable
- **Indexes:**
  - unique `idx_chat_rollout_user_user_id` (userId)
  - partial `idx_chat_rollout_user_chatted` (chattedAt) WHERE chattedAt IS NOT NULL
  - partial `idx_chat_rollout_user_landed` (landedAt) WHERE landedAt IS NOT NULL
- **Foreign keys:** `fk_chat_rollout_user_user_id` → user, and `fk_chat_rollout_user_platform_id` → platform. Both ON DELETE CASCADE, ON UPDATE NO ACTION.
- **Community behaviour:** the entity is registered and never written.

**Related, already CE:** `ai_provider.enabledForChat` (boolean, default false), and `platform_plan.chatEnabled`, which is owned by the foundation.

**Reserved id prefix.** Eval conversations use ids of the form `('evalconv' + apId()).slice(0, 21)` (from chat-stuck-streaming.test.ts). The regular endpoints treat any id that starts with `evalconv` as not found.

### 4.2 Gating, scoping and permissions
- **Route prefix and principal.** All user endpoints live under `/v1/chat`. Each requires a `PrincipalType.USER` principal at platform scope (`securityAccess.publicPlatform([PrincipalType.USER])`).
- **Visibility gate.** A preHandler on the whole `/v1/chat` user module rejects users for whom chat is not visible (see §4.0; embedded users never see chat). The MIT sources don't give the error code. Assumption: `FEATURE_DISABLED` (402), the same as `platformMustHaveFeatureEnabled((p) => p.plan.chatEnabled)`, plus the embed check.
- **Ownership.** Every conversation query filters by `platformId = principal.platform.id` AND `userId = principal.id`. A missing row, another user's row, another platform's row and any `evalconv*` id all return 404 `ENTITY_NOT_FOUND`. Integration tests cover cross-user and cross-platform GET, update and delete.
- **Project scoping.** A conversation is platform-wide. `projectId` is the *selected* project. It must be one of the user's accessible projects: `projectService.getAllForUser({ platformId, userId, isPrivileged: userService.isUserPrivileged(user) })`.
- **Write permission for tools.** Tools that execute (`ap_execute_action`, `ap_run_code`) require `Permission.WRITE_RUN` on the target project. Read-only tools (`ap_explore_data`, listing, discovery) do not.
  - On denial, return a result whose text contains `Permission denied`, matching `/permission denied/i`. Reuse the wording of `mcp/mcp-permissions.ts`.
  - The check must run before connection resolution or execution.
  - In Community, resolve the role the same way the CE MCP server does (`resolvePermissionChecker`). Once project roles exist in Community, the VIEWER case must deny.
- **Eval endpoints.** `/v1/chat/eval/*` are `securityAccess.public()` routes. They require the request header `api-key` to equal `system.get(AppSystemProp.API_KEY)`. If the key is missing or wrong, or no API_KEY is configured, respond 401 `INVALID_API_KEY` (assumption). They do not check `chatEnabled`.

### 4.3 HTTP endpoints (user)
Unless noted, request and response types come from `@activepieces/shared` (`ee/chat/index.ts`).

| Method and path | Request | Response | Notes |
| --- | --- | --- | --- |
| POST `/v1/chat/conversations` | body `CreateChatConversationRequest` (optional; `{}` is valid) | 201 `ChatConversation` | `platformId` and `userId` come from the principal; `projectId: null`; `status: IDLE`; `messages: []`; `uiMessages: null`; title and modelName default to null |
| GET `/v1/chat/conversations` | query `limit?` (web sends 20 or 100), `cursor?` | 200 `SeekPage<ChatConversation>` | Order created DESC, id DESC (seek paginator). Omit the keys `messages`, `uiMessages` and `summary` entirely (test: `toBeUndefined()`). Exclude `evalconv*` ids. Apply stale recovery (§4.7) to the returned rows (assumption; read-path consistency) |
| GET `/v1/chat/conversations/:id` | | 200 `ChatConversation` | Applies stale recovery on read (§4.7). The web polls this for `status` and `modelName` |
| POST `/v1/chat/conversations/:id` | body `UpdateChatConversationRequest` | 200 updated `ChatConversation` | Updates only `title` and `modelName`, each only when present |
| DELETE `/v1/chat/conversations/:id` | | 204 | 404 when missing or not owned. Refused while `status = STREAMING`; the error code is unknown (assumption: `VALIDATION` → 409) |
| GET `/v1/chat/conversations/:id/messages` | | 200 `{ data: PersistedChatMessage[] \| ChatHistoryMessage[] }` | If `uiMessages` is non-null, return it as-is. Otherwise reconstruct `ChatHistoryMessage[]` from `messages` (§4.6). A new conversation returns `{ data: [] }`. Unknown id returns 404 |
| POST `/v1/chat/conversations/:id/messages` | body `SendChatMessageRequest` `{ content, runId?, files? }` | 200 `{ conversationId, runId }` | See §4.4 |
| POST `/v1/chat/conversations/:id/messages/:messageIndex/feedback` | body `SetChatMessageFeedbackRequest` | 200 (empty body, assumption) | `messageIndex` indexes `uiMessages`. If the index is out of range, the target role is not `assistant`, or `uiMessages` is null → 404 `ENTITY_NOT_FOUND`. `rating: 'up'\|'down'` sets `feedback = { rating, reasons?, comment? }` on that message. `rating: null` removes the `feedback` key (test: `toBeUndefined()`). Must not change `status`, `updated` semantics or other messages |
| POST `/v1/chat/conversations/:id/cancel` | no body | 200 | If STREAMING with an `activeRunId`, set the cancel signal for that run (§4.5, `__cancel_check`). Idempotent |
| POST `/v1/chat/tool-approvals/:gateId` | body `{ approved: boolean, payload?: Record<string, unknown> }` (no shared schema; define it locally) | 200 | Records the gate decision. The first decision wins (atomic set-if-absent) and later ones are ignored. Clears the conversation's pending gate when it matches. Bind the decision to the caller: if the gate was registered by `__store_pending_gate`, only the conversation owner may decide it (otherwise 404). Payload examples from the web: connection picker `{ connectionExternalId, projectId, label }`; questions and project picker send answers or selection |
| GET `/v1/chat/conversations/:id/connections?pieceName=` | query `pieceName` (required) | 200 `ConnectionOption[]` | Returns the server-side connection store for (conversation, piece). If it is empty, fall back to a fresh lookup of the user's connections for that piece across accessible projects (plus platform/global connections if available), store the result and return it. `status` is the `AppConnectionStatus`; `project` is the project display name |
| GET `/v1/chat/conversations/:id/pending-gate` | | 200 `PendingGate \| null` (`{ gateId, toolName, displayName, toolInput }`, type in web chat-api.ts) | The gate stored by `__store_pending_gate`, or null |
| POST `/v1/chat/funnel/landing` | no body | 200 | Cloud rollout funnel. No-op in Community. The web calls it on every chat page mount and ignores errors |

### 4.4 Sending a message (`POST /conversations/:id/messages`)
1. Validate the body with `SendChatMessageRequest`:
   - `content` is at most 51200 characters.
   - Content or files must be present (i18n message `formErrors.messageRequiresContentOrFiles`).
   - At most 10 files, each `{ name ≤255 with no control characters, mimeType ∈ CHAT_ALLOWED_MIME_TYPES, data: base64 ≤ ceil(10 MiB·4/3) chars }`.
2. Load the owned conversation, or return 404.
3. **Rate limit.**
   - Redis key `chat-message-rate:{platformId}:{userId}` (exact key from the test).
   - INCR the key and set a 600 s TTL when the key is new.
   - If the counter is above 40, throw `CHAT_MESSAGE_LIMIT_EXCEEDED` with `{ limit: 40, windowSeconds: 600 }` (HTTP 429).
   - The test pre-sets the key to `40` and expects 429.
4. **Provider gate.** The order of checks matters: a doomed job must never be enqueued.
   - `aiProviderService(log).getChatProvider({ platformId })` (CE) returns null → throw `ENTITY_NOT_FOUND` with `params.entityType = 'ChatAiProvider'` (404). This already treats an `ACTIVEPIECES` row as absent when `flagService.aiCreditsEnabled()` is false (no `OPENROUTER_PROVISION_KEY`), which is the self-hosted case in the tests.
   - If the provider is `ACTIVEPIECES` and the remaining credits are ≤ 0, throw `AI_CREDIT_LIMIT_EXCEEDED` with `{ usage, limit }` (402). Remaining credits are `platform.usage.aiCreditsLimit - platform.usage.totalAiCreditsUsed`, taken from `platformService.getOneWithPlanAndUsageOrThrow` when usage is present (assumption). Skip this check when usage is unavailable.
   - A BYOK provider with `enabledForChat` wins even when a stale ACTIVEPIECES row is also flagged (test).
5. If `status = STREAMING`: set the cancel signal for the current `activeRunId` and reset `status` to IDLE (the old run is preempted).
6. `runId = body.runId ?? apId()`. The web generates `runId` with `apId()` and sends it.
7. Update the conversation to `status = STREAMING`, `activeRunId = runId` (which bumps `updated`). Do NOT append the user message here; `getChatConfig` persists it (see §4.5). The web relies on an empty reconcile not wiping the optimistic user message when the worker never ran.
8. Enqueue the job: `jobQueue(log).add({ id: apId(), type: JobType.ONE_TIME, data })` with `data: ExecuteChatAgentJobData`:
   - `schemaVersion: LATEST_JOB_DATA_SCHEMA_VERSION`, `jobType: EXECUTE_CHAT_AGENT`
   - `conversationId`, `runId`, `projectId: conversation.projectId`, `platformId`, `userId`
   - `userMessage: content`, `modelName: conversation.modelName`, `files`

   The queue already applies `attempts: 1` and priority `high`.
9. Respond 200 `{ conversationId, runId }`. The tests only assert `runId` is defined.
10. Cloud only: record the user in the rollout cohort. Skip in Community.

### 4.5 Worker→API RPC handlers (`chatRpcHandlers(log)`)
The interface comes from `WorkerToApiContract` in `packages/core/execution/src/lib/workers/worker-contract.ts`. `sendChatEvent` already exists in CE. It emits `WebsocketClientEvent.CHAT_MESSAGE_CHUNK` to the room `userId` with payload `{ conversationId, runId, ...event }`. The web drops events whose `conversationId` doesn't match, or whose `runId` doesn't match the active run.

**`getChatConfig(GetChatConfigRequest) → ChatConfigResponse`**

Called once at the start of a turn. Steps:
1. Load the conversation by id, platformId and userId. Eval ids are allowed here.
2. Resolve the provider with `getChatProvider`. If none, throw `ENTITY_NOT_FOUND` `ChatAiProvider`.
3. Resolve the tier from `ACTIVEPIECES_CHAT_TIERS` by `modelName` (the web sends tier ids `fast|smart|premium`). Default to `DEFAULT_CHAT_TIER_ID` when the name is null or unknown. Then:
   - `tier = { id, thinkingBudget, modelId }`.
   - For `ACTIVEPIECES` and `OPENROUTER`: `modelId = tier.modelId` and `fastModelId` = the `fast` tier's modelId.
   - For BYOK providers the MIT sources don't say how a tier maps to a model id (see §6).
4. `projects` = the user's accessible projects as `{ id, displayName, type }`.
5. Selected project: keep `conversation.projectId` if it is still accessible. Otherwise default to `projects[0]?.id ?? null` and **persist** that default. The worker makes the same choice.
6. Append the new user message and **persist** it:
   - LLM history: a `ModelMessage` with role `user`. Content is the text plus attachments: image MIME types as image parts, other types as file parts. Add a short note listing each attachment's name, MIME type and `fileId`, so the agent can pass them to `ap_run_code.inputFileIds`.
   - `uiMessages`: `{ role: 'user', parts: [{ type: 'text', text: userMessage }] }`. The web adds file chips client-side.
   - Save each attachment as a file (same storage as `saveChatFile`) to get its `fileId`.
7. Compaction (§4.6). Then build `messages`, the payload for the LLM: summary + recent window, with `chatAiUtils.collapseStaleToolOutputs` applied. `allMessages` is the full stored history including the new user message.
8. Response fields:
   - `previousUiMessages` = stored `uiMessages ?? []` plus the new user UI message. The worker treats length 1 as the first turn and generates a title.
   - `systemPrompt`: see §4.8. `guides`: the map of topic → markdown, see §4.8.
   - `mcpCredentials`: `{ mcpServerUrl: ${FRONTEND_URL}/mcp/platform, mcpToken: mcpOAuthTokenService.issueInternalAccessToken({ userId, platformId, projectId: null }) }` (assumption: a platform-scoped token). The CE MCP endpoint narrows to the conversation's project through the `x-ap-conversation-id` header. Return `null` when `dryRun`.
   - `aiTools = aiToolConfigService(log).getEnabledTools({ platformId })`.
   - `emailEnabled = ossEeEmailService(log).isSmtpConfigured()`.
   - `userEmail` = the user's email.
   - `provider`, `auth` and `providerConfig` come from the resolved provider (`config` → `providerConfig`).
9. `promptOverride` (from eval) replaces the system or project-context templates. `promptOverride.guides` is shallow-merged over the default guides.

**`updateChatProgress({ conversationId, runId?, uiMessages, messages? })`**
- Write `uiMessages`, plus `messages` only when provided, and `updated = now()`.
- The write is fenced in SQL: `WHERE id = :id AND activeRunId = :runId`. A superseded run therefore writes nothing (unit test: `where({ id })`, `andWhere({ runId })`).
- Return void even when 0 rows are affected.

**`saveChatMessages({ conversationId, runId?, messages, uiMessages, title?, modelName? })`** is the final save of a turn.
- **Fence:** on `activeRunId = runId` (assumption, consistent with progress).
- **Error save:** `messages = []` AND `uiMessages = []` means the turn failed. Set `status = ERROR` and do NOT touch messages or uiMessages.
- **No-shrink guard:** if the incoming `messages.length` is smaller than the stored `messages.length`, write only the status (IDLE). Don't write messages or uiMessages; this is the aborted-turn clobber case.
- **Otherwise:** write `messages`, `uiMessages` and `status = IDLE`.
- In every case: set `title` / `modelName` when provided (the worker sends the auto-title, and sends `modelName = tier.id` when the conversation had none), set `activeRunId = null` (assumption), and clear the pending gate.
- Unit-test hints: shorter history → `set()` has no `messages` or `uiMessages`; longer history → both are written; empty → `status: 'ERROR'`.

**`heartbeatChatConversation({ conversationId, runId? })`**
- Sets `updated = now()` WHERE id, `activeRunId = runId` and `status = 'STREAMING'`.
- The worker calls it every 15 s, which keeps a live turn out of stale recovery.

**`updateProjectContext({ conversationId, runId?, projectId | null })`**
- Persists `conversation.projectId`, after checking the project is one of the user's accessible projects; null clears it.
- Called when the agent runs `ap_select_project` / `ap_deselect_project`.

**`saveChatFile({ platformId, projectId?, conversationId, data: Buffer, mediaType, fileName? }) → { fileId, url }`**
- Stores the bytes with `fileService`. The FileType is not specified; assumption: `FLOW_STEP_FILE` with the given projectId.
- Returns a URL the browser and sandboxed code can fetch: `filesService.constructReadUrl({ fileId, fileType, platformId })`.
- Used for generated images, large tool-result offloads (`<tool>-result.json`) and code-produced files.

**`sendChatEmail({ conversationId, runId?, platformId, userId, to[], subject, body, gateId? }) → { sent, message, blockedRecipients? }`**
- Sends a plain-text email with the `chat-notification` template. Variables: `subject`, `body`, `senderName` (the user's full name) and `senderEmail` (the user's email); branding comes from the email service.
- Defence in depth: any recipient that isn't the user's own email requires a recorded `approved` decision for `gateId`. Such recipients are otherwise refused and listed in `blockedRecipients`, with `sent: false`.
- If SMTP is not configured, return `sent: false` with an explanatory message. The worker only exposes the tool when `emailEnabled` is true.
- The worker asks for a reply-to of the user's address, but the current `ossEeEmailService` cannot set one (see §6).

**`executeChatTool({ toolName, toolInput, platformId, userId, conversationId? }) → { result }`** dispatches on `toolName`:

*Internal tools:*
- **`__cancel_check`**
  - Input: `{ conversationId, runId }`.
  - Returns `result: true` when a cancel signal exists for that run.
  - Signal: Redis key `chat-cancel:{conversationId}:{runId}`, TTL 600 s (from chat.md). The cancel endpoint and the send-preemption path set it.
  - The worker polls every 3 s.
- **`__approval_wait`**
  - Input: `{ gateId, timeoutMs }`; `timeoutMs` is at most 50 s per call, and the worker loops up to 5 min.
  - Blocks until a decision exists or `timeoutMs` elapses.
  - Returns `'pending'` on timeout, else `{ approved: boolean, payload?: Record<string, unknown> }`.
  - Only return decisions recorded for gates owned by `userId`.
- **`__store_pending_gate`**
  - Input: `{ conversationId, runId, gateId, toolName, displayName, toolInput }`.
  - Stores the conversation's current pending gate and records its owner. TTL ≥ 10 min (assumption).
  - Read back by `GET /pending-gate`.
- **`__store_selected_connection`**
  - Input: `{ pieceName, connectionExternalId, label, projectId }` plus `conversationId`.
  - Records the selected connection for (conversation, normalized piece name).
- **`__flow_write_check`**
  - Input: `{ flowId }`. The flow must belong to the conversation's project; scope the query by projectId.
  - Returns `{ hasWrites, writeSteps: string[], flowName }`. `writeSteps` are the display names of PIECE steps whose `actionName` satisfies `chatToolClassification.isWriteActionName`.
  - Errors are tolerated: the worker fails open.

*Agent tools executed on the server.* Inputs are as defined in `chat-worker-tools.ts`. Use `normalizePieceName`-equivalent piece names (`gmail` → `@activepieces/piece-gmail`).
- **`ap_discover_action_auth { pieceName }`**
  - Looks up the piece's auth requirement and the user's matching connections across accessible projects, and stores them in the connection store.
  - Returns one of the `ChatToolOutputs['ap_execute_action']` discovery shapes: `{ noAuthRequired: true, piece }`, `{ needsConnection: true, piece, displayName }`, or `{ pickConnection: true, piece, displayName, connections: ConnectionOption[] }`.
- **`ap_execute_action { pieceName, actionName, input?, title? }`**
  1. Resolve the target project: the selected connection's projectId, else the conversation's projectId, else the user's first accessible project.
  2. Check `WRITE_RUN` before anything else.
  3. Resolve the connection: the selected-connection store, else the only available connection, else `input.auth`. If auth is required and none is found, return `{ needsConnection: true, piece, displayName }`.
  4. Run `executeAdhocAction({ projectId, pieceName, actionName, input, connectionExternalId, offload, log })` (CE `mcp/tools/flow-run-utils.ts`). For offload, use a 64 KiB threshold (assumption, mirrors `MCP_OFFLOAD_BYTES`): save the JSON as a file and return `chatAiUtils.buildLargeResultPreview`.
  5. Add `_meta.connectionLabel`. Keep `_meta.errorSummary` from the adhoc result.
  6. Results use the MCP shape `{ content: [{ type: 'text', text }] }`. Failures start with `❌`; the worker relies on `hasFailureTextPrefix`.
- **`ap_explore_data`**
  - Same as `ap_execute_action`, without `WRITE_RUN`.
  - Re-check `chatToolClassification.isReadOnlyActionCall` on the server, and return `readOnlyRejection` when it fails.
- **`ap_run_code { code, packageJson?, inputFileIds?, input?, title?, recipe? }`**
  1. Check `WRITE_RUN` on the target project first.
  2. Load `inputFileIds`; files must belong to the platform. Each becomes `inputs.files[i] = { name, mimeType, base64 }`. JSON files are also parsed into `inputs.data`: the value itself for one JSON file, an array in order for several.
  3. Merge `input`.
  4. Run `executeAdhocCode({ projectId, code, packageJson, input, log })`.
  5. If the output contains `files: [{ name, mimeType, base64 }]`, save each one and return `producedFiles: [{ fileId, url, mediaType, fileName, byteSize }]`. Strip the base64 from the text.
  6. Return `{ text, producedFiles }`. Failures are text with a `❌` prefix.
- **`ap_list_across_projects { resource: flows|tables|runs|connections, status? }`**
  - Lists that resource across all accessible projects, bounded per project.
  - Returns `{ content: [{ type: 'text', text }] }`.
- **`ap_revalidate_connection { connectionExternalId }`**
  - Find the connection with `appConnectionService.list({ projectIds: accessible, externalIds: [id] })`, then call `appConnectionService.revalidate({ id, projectId, platformId })`.
  - Return `{ status, working: status === ACTIVE }`, or an error text if it isn't found.
- **Unknown tool name:** return `{ result: { success: false, error: 'Unknown tool' } }`.

The same tool executor must also be exported as `executeCrossProjectTool({ toolName, toolInput, platformId, userId, conversationId?, log })` for tests (§5). When `conversationId` is absent, fall back to the user's first accessible project.

### 4.6 History, compaction and reconstruction
- **Storage.** `messages` holds the full AI-SDK `ModelMessage[]`: every step's tool calls and results, not just the final text. `uiMessages` holds `PersistedChatMessage[]`. The worker builds them with `chatAiUtils.buildStepParts` and sends them through progress and save.
- **Compaction (hints from the stale unit test):**
  - Token estimate: `ceil((JSON.stringify(messages).length + systemPromptLength) / 4)`, which equals `chatAiUtils.estimateTokenCount`.
  - Compact when message count ≥ a minimum (between 6 and 20 per the tests; assumption: 10) AND the estimate is above 70% of `aiProviderUtils.getMaxContextTokens({ provider })`.
  - To compact: summarise the older messages with the chat model and `chat-compaction-prompt.md`, then persist `summary` and `summarizedUpToIndex`. Keep the 5 most recent messages verbatim (assumption, from the test shape).
  - Payload: if there is no summary, send the messages unchanged. Otherwise send `[{ role: 'user', content: '[Previous conversation summary]\n' + summary }, ...messages.slice(summarizedUpToIndex)]`, after dropping leading orphaned `tool` messages from the recent window.
  - If the payload is still above 70%, drop the oldest recent messages. If even the summary plus the last message doesn't fit, throw `CHAT_CONTEXT_LIMIT_EXCEEDED` (400).
- **Reconstruction for GET `/messages` when `uiMessages` is null.** Map `ModelMessage[]` to `ChatHistoryMessage[]`:
  - User messages → `{ role: 'user', content: <text> }`.
  - Assistant messages → `{ role: 'assistant', content: <text parts joined>, thoughts?: <reasoning joined>, toolCalls?: [{ toolCallId, title: toolName, status: 'completed'|'error', input, output: <stringified matching tool-result> }] }`.
  - Tool messages are folded into the preceding assistant message.
  - The web detects the format by whether items have `parts` and no `content`.

### 4.7 Stale-STREAMING recovery
- **Threshold:** 90 s, from chat.md. The tests need 60 s and 30 s to stay STREAMING and 5 min and 20 min to recover.
- **On read** (`GET /conversations/:id`, and the internal fetch used by the other user endpoints): if `status = STREAMING` and `updated < now - 90 s`, persist `status = IDLE` and `activeRunId = null` (assumption: clearing fences out a zombie run), then return the recovered row. IDLE and ERROR rows are never touched.
- **Sweep:** `chatHelpers.recoverAllStaleStreamingConversations({ log })` runs one bulk UPDATE of all rows with `status = 'STREAMING' AND updated < now - 90 s AND id NOT LIKE 'evalconv%'`, using the partial index. This is a deliberate cross-tenant maintenance query. Eval conversations are skipped even when stale (test).
- **The eval state endpoint does NOT recover.** It is a pure observer.
- **Job.** `SystemJobName.CHAT_STALE_SWEEP` (`'chat-stale-sweep'`, data `{}`) is registered with `systemJobHandlers.registerJobHandler`. It is upserted with `systemJobsSchedule(log).upsertJob({ job: { name, data: {}, jobId: name }, schedule: { type: 'repeated', cron: '* * * * *' } })`.
  - On main, app.ts registers it for all editions, because the worker consuming the system queue must own the handler.
  - In Community, register it from the chat feature and flip `ossEeLegacy.chatStaleSweep` off.
- **Liveness:** the worker's 15 s heartbeat (`heartbeatChatConversation`, plus an empty CHUNK event) keeps live turns fresh.

### 4.8 Prompt assembly (observable behaviour)
The prompt files are MIT and already in the repo under `packages/server/api/src/assets/prompts/`. Load them as they are; do not rewrite them.
- **System prompt:** `promptOverride.system ?? chat-system-prompt.md` (it must keep the sections checked by `system-prompt-guard.test.ts`).
- **`{{PROJECT_LIST}}`:** one line per accessible project, `- <displayName> (id: <id>)` (format from the eval harness).
- **`{{PROJECT_CONTEXT}}`:**
  - With a project selected: `promptOverride.projectSelected ?? chat-project-context-selected.md`, with `{{PROJECT_NAME}}`, `{{PROJECT_ID}}` and `{{FRONTEND_URL}}` filled in.
  - Otherwise: `promptOverride.noProject ?? chat-project-context-none.md`.
- **`{{FRONTEND_URL}}`:** `system.getOrThrow(AppSystemProp.FRONTEND_URL)`. Replace every occurrence.
- **Session note:** append a short "Web access (current session)" note at the very end. The prompt's `<web_access>` section tells the model to trust it. The note gives:
  - today's date
  - whether provider-native web search is on (`chatAiUtils.supportsWebSearch(provider)` and no Tavily config)
  - whether `ap_web_search` (Tavily) and scraping are configured
  - that `ap_fetch_url` is available
  - that all web tools are off during dry runs
- **Guides:** load `guides/*.md` for the topics `build_flow, one_time_task, error_handling, http_fallback, control_flow, state, tables, ai, about_activepieces` (the worker's `ap_load_guide` enum), then shallow-merge `promptOverride.guides` over them.

### 4.9 CE call sites that import the EE implementation (interface to provide)

| CE file | Symbol | Expected behaviour |
| --- | --- | --- |
| `workers/rpc/worker-rpc-service.ts` | `chatRpcHandlers(log)` | Object with `getChatConfig`, `saveChatMessages`, `saveChatFile`, `updateChatProgress`, `heartbeatChatConversation`, `updateProjectContext`, `executeChatTool`, `sendChatEmail` (§4.5). Called in every edition |
| `mcp/oauth/mcp-oauth.controller.ts` | `ChatConversationEntity` | EntitySchema named `chat_conversation`, used with `repoFactory` and `findOne({ where: { id, userId }, select: ['projectId','platformId'] })` |
| `mcp/oauth/mcp-oauth.controller.ts` | `chatHelpers.getUserProjects({ platformId, userId, log })` | `Promise<{ id: string, ... }[]>` of accessible projects |
| `mcp/oauth/mcp-oauth.controller.ts` | `CONVERSATION_ID_HEADER` | The string `'x-ap-conversation-id'` (the worker sends this header) |
| `platform/platform.controller.ts` | `chatVisibilityHelper.resolveChatEnabledForUser({ userId, platform, isEmbedded })` | `Promise<boolean>`. In Community: `platform.plan.chatEnabled && !isEmbedded` |
| `app.ts` (now the legacy switch) | `chatHelpers.recoverAllStaleStreamingConversations({ log })` | §4.7 |
| tests | `chatHelpers.conversationRepo()` | TypeORM repository for `chat_conversation` |
| tests | `executeCrossProjectTool(...)` | §4.5 |
| `ee-loader.ts` (Community path) | `chatModule`, `chatEvalModule`, `ChatConversationEntity`, `ChatRolloutUserEntity` | Replaced by the oss-ee chat feature and entities |

### 4.10 Eval endpoints (`/v1/chat/eval`, api-key header)
All of these run as the platform **owner** (`platform.ownerId`) with chat visibility bypassed.
- **`GET /prompt-sources`** → 200 with the raw template sources, shaped like `ChatPromptOverride`: `{ system, projectSelected, noProject, guides }` (shape is an assumption).
- **`GET /sandbox-platform`** → 200 `{ platformId }` of the oldest platform (`created` ASC). Used by the live harness.
- **`POST /turn/start`**
  - Body (from the live harness): `{ platformId, userMessage, conversationId?, promptOverride?, executeTools?, discoveryOnly? }`.
  - Without `conversationId`, create a conversation with id `('evalconv' + apId()).slice(0, 21)` owned by the platform owner.
  - With `conversationId`: a non-`evalconv` id → 404; an id that is STREAMING → 409 (assumption: `ErrorCode.VALIDATION`).
  - Enqueue one turn with `dryRun = !executeTools`, `discoveryOnly`, `promptOverride` and a fresh `runId`, then set the conversation to STREAMING with that `activeRunId`.
  - Returns immediately: 200 `{ conversationId, runId, priorAssistantTurns }`, where `priorAssistantTurns` counts the assistant entries in `uiMessages` before this turn.
- **`GET /conversations/:id/state`** → 200 `{ status, uiMessages }`. Reads the row directly with no stale recovery. A non-`evalconv` id → 404.
- **`POST /simulate`**
  - Body: `SimulateChatRequest` `{ platformId, userMessage? | userMessages?, promptOverride? }`.
  - Replays the user turns one after another in one new `evalconv` conversation with `dryRun = true` (no MCP, no tool execution, no side effects). After each turn, poll until it settles.
  - Returns synchronously: assumption `{ conversationId, status: 'IDLE'|'ERROR'|'TIMEOUT', uiMessages }`.
  - Assumption: per-turn timeout of 10 min, polled every 1.5 s, matching the harness client.

### 4.11 Side effects, background work, external services
- **Websocket:** `CHAT_MESSAGE_CHUNK` events go through the existing CE `sendChatEvent`.
- **Jobs:** `EXECUTE_CHAT_AGENT` (worker, MIT) and `CHAT_STALE_SWEEP` (API system job).
- **Redis:** use the CE `redisConnections` / `distributedStore`.
  - Rate-limit counter (key fixed by the test).
  - Cancel keys (`chat-cancel:{conversationId}:{runId}`).
  - Gate decisions, written atomically with set-if-absent.
  - Pending gate per conversation.
  - Connection store per (conversation, piece): available and selected.
- **External services** (all already configured outside this feature):
  - the LLM provider (worker side)
  - Tavily, Firecrawl, Apify and fal from `aiToolConfig` (worker side, through `safeHttp`)
  - SMTP (`ossEeEmailService`)
  - Redis
- **No audit events.**

### 4.12 Error codes used
- `ENTITY_NOT_FOUND` (404): conversation; `ChatAiProvider`.
- `CHAT_MESSAGE_LIMIT_EXCEEDED` (429).
- `AI_CREDIT_LIMIT_EXCEEDED` (402). The worker also emits it as an `ERROR` event code; the web shows the red credits banner.
- `CHAT_CONTEXT_LIMIT_EXCEEDED` (400).
- `FEATURE_DISABLED` (402, assumed for the visibility gate).
- `INVALID_API_KEY` (401, eval endpoints, assumed).
- `VALIDATION` (409, assumed for delete-while-streaming and eval continue-while-streaming).

### 4.13 Web UI gating (for verification)
- **Visibility flag.** `GET /v1/platforms/:id` returns `plan.chatEnabled` computed per user (§4.9). It drives:
  - the dashboard sidebar `/chat` item (`show: platform.plan.chatEnabled`)
  - the default route (`determineDefaultRoute`: `/chat` when chatEnabled)
  - the platform sidebar and sidebar header
- **Embedded users.** The project-layout "Chat" tab is hidden when embedded.
- **Routes.** `/chat` and `/chat/:conversationId` (logged-in guard).
- **No provider.** If no provider in `GET /v1/ai-providers` has `enabledForChat`, the page shows `SetupRequiredState`. CE's list already hides ACTIVEPIECES when AI credits are disabled.
- **Credits banner.** Shown when the chat provider is ACTIVEPIECES and usage is at least 70% of `platform.usage.aiCreditsLimit`. A 402 on send marks credits as exhausted.
- **Tier selector.** Always shows `ACTIVEPIECES_CHAT_TIERS`. The default `modelName` is `smart`, and changes are persisted with `POST /conversations/:id { modelName }`.

## 5. Tests used as spec

**Binding integration tests.** These must pass under CE. Copy them into `test/integration/ce/chat/` and repoint the imports from `src/app/ee/chat/*` to the oss-ee exports. The originals keep running under EE and Cloud.
- `test/integration/ee/chat/chat-credit-gate.test.ts` (no ee imports):
  - ACTIVEPIECES chat provider with managed AI unavailable → 404 `ENTITY_NOT_FOUND` / `ChatAiProvider`
  - no provider → 404
  - `/v1/ai-providers` excludes ACTIVEPIECES (already CE)
  - BYOK OpenAI with `enabledForChat` and a stale ACTIVEPIECES row → 200 with `runId`
  - BYOK only → 200 with `runId`
- `test/integration/cloud/chat/chat.test.ts`:
  - create, with a body and with no body (201, defaults)
  - list isolation per user and per platform, and the list omits `messages`, `uiMessages` and `summary`
  - cross-user and cross-platform GET, update and delete → 404
  - GET non-existent → 404; owner GET → 200
  - update persists
  - delete → 204, then GET → 404; delete of a non-existent id → 404
  - feedback: set down with reasons and comment, clear with null; user message or out of range → 404 (seeds `uiMessages` via `chatHelpers.conversationRepo().update`)
  - rate limit: key preset to 40 → 429
  - tool permission parity: VIEWER blocked from `ap_execute_action` and `ap_run_code` with "permission denied". Called through `executeCrossProjectTool` without a conversationId. Needs role resolution in CE; see §6.
  - messages of a new conversation → `[]`; messages of an unknown conversation → 404
- `test/integration/cloud/chat/chat-stuck-streaming.test.ts`:
  - recovery on read: thresholds as in §4.7, the recovery persists, rows recover independently, IDLE and ERROR are untouched
  - sweep: recovers a stale row, leaves a 30 s-old row, skips a stale `evalconv` row (inserted directly with `db.save('chat_conversation', …)`)

**Hints only.**
- `test/unit/app/ee/chat/chat-rpc-handlers.test.ts`: progress fencing (`where({id})`, `andWhere({runId})`); progress writes `messages` only when given; save's no-shrink guard and error save. It mocks EE internals (query builder shape), so rewrite it against the oss-ee module instead of repointing.
- `test/unit/app/ee/chat/system-prompt-guard.test.ts`: MIT and passes as-is (prompt size ≤ 25k tokens, required sections).
- `test/unit/app/chat/*.test.ts`: stale (they import `src/app/chat/*`, which no longer exists). Only the compaction test was used, for hints (§4.6).
- `packages/server/worker/test/lib/execute/jobs/ee/chat/*.test.ts`: MIT worker tests, unaffected.

## 6. Open questions and assumptions
1. **Tier to model for BYOK providers.** The MIT sources only define tier model ids for OpenRouter-style ids (`ACTIVEPIECES_CHAT_TIERS`). *Assumption:* map tiers over `ALLOWED_CHAT_MODELS_BY_PROVIDER` for that provider:
   - OPENAI: fast `gpt-5.4-mini`, smart `gpt-5.5`, premium `gpt-5.5`
   - ANTHROPIC: `claude-haiku-4-5` / `claude-sonnet-4-6` / `claude-opus-4-7`
   - GOOGLE: `gemini-2.5-flash` / `gemini-2.5-pro` / `gemini-3.1-pro-preview`
   - OPENROUTER: the tier `modelId`s

   For AZURE, BEDROCK, CLOUDFLARE_GATEWAY, CUSTOM and MISTRAL there is no source. *Assumption:* use the first model returned by the CE provider model list (`aiProviderService` models) for all tiers, and fail with a clear `ENTITY_NOT_FOUND` if none.
2. **Visibility guard error code.** Unknown; *assume* 402 `FEATURE_DISABLED` for `!chatEnabled`, and the same for embedded users.
3. **Delete while STREAMING / eval continue while STREAMING.** chat.md says "blocked" and "409". *Assume* `ErrorCode.VALIDATION` (maps to 409).
4. **Eval auth and response shapes.** The `api-key` header and the turn/start and state shapes are from the MIT harness. The 401 code and the `prompt-sources` / `simulate` response shapes are assumptions.
5. **MCP token lifetime.** `issueInternalAccessToken` tokens expire after 15 min, but a turn can run up to 2 h (worker wall clock). *Assumption:* accept this. Long turns lose MCP tools after 15 min, and the worker degrades to an MCP error. Alternatively, mint a longer-lived internal token if the MCP service allows it.
6. **When the user message is persisted.** The worker's comment says `getChatConfig` returns the "just-saved" user message, and the web tolerates a worker that never runs. *Assumption:* `getChatConfig` persists it, not the send endpoint.
7. **Compaction constants.** Minimum message count, size of the recent window, and which model summarises: assumptions (10, 5, the chat model).
8. **Connection IDs visible to the LLM.** chat.md says externalIds are hidden, but the current MIT worker returns `connectionExternalId` from the picker, and `ChatToolOutputs` includes `connections: ConnectionOption[]` with `externalId`. *Assumption:* follow the shared type and the worker.
9. **Chat file storage.** There is no chat `FileType`. *Assume* `FLOW_STEP_FILE` (which expires on the cleanup schedule) and a token read URL from `filesService.constructReadUrl`.
10. **Feedback, cancel and approval responses.** *Assume* 200 with an empty body; the web ignores the body.
11. **`ap_send_email` reply-to.** `ossEeEmailService.send` has no reply-to parameter. Either extend the foundation service (out of this feature's folder) or ship without reply-to. Recommend asking the foundation owner.
12. **RBAC in Community.** The VIEWER `WRITE_RUN` denial needs project roles in Community (owned by project-members / project-roles-rbac). Until those exist, `resolvePermissionChecker` allows everything outside EE/Cloud, and the CE copy of that test case would fail.
13. **`__approval_wait` scoping.** The RPC carries no conversationId. *Assume* gates are keyed by gateId (the AI-SDK toolCallId, which is effectively unique), with the owner userId checked.
14. **Clearing `activeRunId`** on final save and on stale recovery is an assumption that strengthens fencing.
15. **Credits computation** for the 402 gate in Community: *assume* `platform.usage` when present, otherwise skip. This only matters when `OPENROUTER_PROVISION_KEY` is set.
16. **Cloud-only paths:** console sync, the PostHog billing event, the rollout cap (`CLOUD_CHAT_ROLLOUT_CAP`), the funnel push, the free-credit grant, and `/v1/admin/chat/sync-all`. Not implemented in Community; `/funnel/landing` is a 200 no-op.
17. **Stale-threshold inconsistency.** The test comments mention a 2-minute threshold while chat.md says 90 s. Both satisfy the tests; 90 s is chosen.
18. **Data isolation exception.** The stale sweep is a global maintenance update with no tenant filter, by design.

## 7. Implementation notes

**Implementer sources.**
- Spec and foundation: `oss-ee/specs/chat.md`, `specs/_orchestrator-decisions.md`, `oss-ee/README.md`, `FEATURES.md`, `oss-ee-*.ts`, `oss-ee/platform/*`, `oss-ee/helper/email/*`, `oss-ee/authorization/*`, `oss-ee/flags/*`, `oss-ee/chat/*` stubs.
- Core: `packages/core/shared/src/lib/ee/chat/*`, `core/shared/.../ai-providers/index.ts`, `core/execution/.../workers/{worker-contract,job-data,chat-agent-events}.ts`, `core/execution/.../flows/util/flow-structure-util.ts`, `core/utils/.../{activepieces-error,base-model,object-utils}.ts`.
- Server (outside forbidden paths): `app.ts`, `ee-loader.ts` (import lines), `workers/rpc/worker-rpc-service.ts`, `workers/job-queue/job-queue.ts`, `mcp/oauth/*`, `mcp/mcp-permissions.ts`, `mcp/tools/{flow-run-utils,mcp-utils,ap-run-action,ap-list-*}.ts`, `platform/platform.{controller,service}.ts`, `ai/ai-provider-service.ts`, `ai/ai-tool-config-service.ts`, `app-connection/app-connection-service/app-connection-service.ts`, `file/{file.service,files-service}.ts`, `project/project-service.ts`, `user/user-service.ts`, `database/{database-common,redis-connections,redis/*}`, `database/migration/**` (chat migrations), `helper/{hooks-factory,domain-helper,pagination/*,system-jobs/common,user-identity-helper}.ts`, `core/db/repo-factory.ts`, `core/security/authorization/fastify-security.ts`, `variable/*` and `trigger/trigger-run/*` (controller patterns), `pieces/metadata/piece-metadata-service.ts`.
- Assets: `src/assets/prompts/**`, `src/assets/emails/chat-notification.html` (placeholders).
- Worker (MIT): `packages/server/worker/src/lib/execute/jobs/ee/chat/{execute-chat-agent,chat-worker-tools}.ts`; `packages/server/utils/src/chat-ai-utils.ts`.
- Tests: `test/integration/{ee,cloud}/chat/*`, `test/unit/app/ee/chat/system-prompt-guard.test.ts`, `test/helpers/*` (names only).
- Web: grep of `chatEnabled` and edition checks in `packages/web/src`.

**Files created or changed.**
- New: `oss-ee/chat/{chat.entities,chat.module,chat.controller,chat-eval.controller,chat.service,chat-rpc-handlers,chat-tools,chat-store,chat-files,chat-history,chat-prompt,chat-compaction,chat-visibility}.ts`; `app/chat/chat-hooks.ts` (CE-side hook: RPC handlers and per-user chat visibility, default throws/false).
- Changed: `oss-ee/chat/chat.feature.ts` (registers hook, module, `CHAT_STALE_SWEEP` handler and cron), `oss-ee/oss-ee-legacy.ts` (Community `chatStaleSweep: false`; the all-enabled map for EE/Cloud is unchanged), `ee-loader.ts` (EE/Cloud set the hook to the licensed implementations), `workers/rpc/worker-rpc-service.ts`, `platform/platform.controller.ts`, `mcp/oauth/mcp-oauth.controller.ts` (local `CONVERSATION_ID_HEADER`, `chat_conversation` entity from oss-ee, accessible projects via `projectService.getAllForUser`).
- Tests: `test/integration/ce/oss-ee/chat/{chat,chat-credit-gate,chat-stuck-streaming}.test.ts` (imports repointed only).
- Web: no change needed; all gating reads `platform.plan.chatEnabled`, which the platform controller now computes through the hook.

**Divergences and decisions.**
- Visibility gate error is 402 `FEATURE_DISABLED` for disabled plan flag or embedded user (as assumed).
- RPC handlers that receive no platformId (`updateChatProgress`, `saveChatMessages`, `heartbeat`) filter by conversation id (globally unique) plus run fence; the worker is a trusted caller.
- User message persisted in `getChatConfig`; stored copy carries a text note of attachments (name, MIME, fileId) rather than base64, the model payload for the current turn carries the real image/file parts.
- jsonb writes go through `jsonColumn` (JSON round trip after zod validation) because TypeORM deep-partial typing cannot express the schemas.
- BYOK tier mapping, compaction constants (10 messages, keep 5, 70% budget), stale threshold 90 s, 40 msgs/600 s, MCP URL via `domainHelper.getInternalUrl('/mcp/platform')` (instead of FRONTEND_URL, so a worker with INTERNAL_URL reaches the API), token minted platform-wide: as specified/assumed.
- `ap_send_email` ships without reply-to (the email service cannot set one).
- `ap_execute_action` returns `{needsConnection}` when auth is required and no connection is chosen; with several known connections and no pick it does not guess.
- Cloud-only pieces (rollout cap, funnel, console sync, free credit grant, `/v1/admin/chat/sync-all`) not implemented; `/funnel/landing` is a 200 no-op; `chat_rollout_user` is registered but never written.
- Approval decisions carry the deciding user id; `__approval_wait` only returns decisions by the gate owner. `GET pending-gate` returns null once a decision exists (the decision endpoint does not know the conversation).
- The unit test `chat-rpc-handlers.test.ts` (EE mock-based) was not ported.

**Tests.**
- `test/integration/ce/oss-ee/chat` (3 files) plus `test/unit/app/ee/chat/system-prompt-guard.test.ts` under `AP_EDITION=ce`: 37 passed, 2 skipped.
- Skipped: the two "Tool permission parity" VIEWER cases. They need project-roles-rbac (`resolvePermissionChecker` allows everything outside EE/Cloud today); re-enable once it lands.
- `tsc` clean; eslint 0 errors on touched files, no new warnings. `check-migrations` shows only the pre-existing `platform_plan` unique-constraint drift from the foundation; none for chat tables.
- Not run: EE/Cloud suites for the hook wiring in `ee-loader.ts` (type-checked only).

**Clean-room disclosures.**
- Running `ts-node` for the migration check from the wrong cwd printed a stack trace naming `app/ee/chat/prompt/chat-prompt.ts` (function `loadPromptTemplate`, an `ENOENT` on the prompt path). No code content was shown and nothing was used.
- No other file under `ee/` or `packages/ee/` was opened or searched.
- Environment note: the worktree started on `main`, not the clean-room branch; fast-forwarded to it before any work.
