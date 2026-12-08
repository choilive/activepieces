# Spec: agents (saved agents, flow-step agents, memory, personalization)

## 1. Feature
- Feature: the "saved agents" surface that upstream Activepieces 0.95 shipped in its licensed code and this fork lacks. It covers:
  - agent CRUD, publish (go live), move and delete, with per-agent visibility
  - `POST /v1/agents/runs` (the Run Agent flow step)
  - the run history of an agent (`/v1/agents/conversations/runs`)
  - agent conversations (`agentId`) and builder conversations (`builder: true`)
  - the agent tools the worker asks the API to run (`ap_list_agents`, `ap_create_agent`, `ap_update_agent`, `ap_add_agent_tool`, `ap_remove_agent_tool`, `ap_remember`)
  - the worker RPCs that `oss-ee/chat` currently stubs: `beginAgentTask`, `finishAgentTask`, `executePieceTool`, `executeKnowledgeBaseTool`, `executeFlowTool`, `updateFlowStepProgress`, `resumeFlowStep`, and the personalization RPCs
  - user memory (`/v1/agents/memory*`) and personalization (`/v1/agents/personalization`)
  - agent-run retention
  - the final shape of `getAgentConfig` for every `AgentRunSource`
- Author (agent / feature name): spec agent: agents
- Date: 2026-12-08
- Base commit SHA: `06ff83384b5c494a719a3de84ef97527282a1c26` (branch `merge/upstream-main`, the merge of upstream 0.95 into the clean-room branch, worktree `packages/server/api/tmp/mergewt`). Every file below was read in that worktree.
- Out of scope: billing and credit enforcement beyond what chat already does (the `aiCredits` column stays `null`, no new credit gates), the Apollo-based personalization prefill (needs a third-party key), cloud-only analytics.

## 2. Sources consulted

All reads were in the worktree at the base commit above. "(rg)" means searched or partially read.

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| LICENSE (rg) | 06ff83384b | Only `packages/ee/**` and `packages/server/api/src/app/ee/**` are licensed. `packages/server/worker/src/lib/execute/jobs/ee/**` is MIT |
| packages/server/api/src/app/oss-ee/{README.md, SPEC_TEMPLATE.md}, specs/{chat.md, _orchestrator-decisions.md (read), _contamination-check.md (head only)} | 06ff83384b | Process, style, existing chat decisions (`chat: CE visibility = plan.chatEnabled && !isEmbedded`) |
| packages/server/api/src/app/oss-ee/chat/{chat.module, chat.feature, chat.controller, chat.service, chat.entities, chat-rpc-handlers, chat-tools (rg), chat-prompt, chat-store (rg), chat-visibility, chat-files (rg)}.ts | 06ff83384b | What exists: `/v1/agents` and `/v1/chat` mounts, conversation CRUD, the TODO(spec) stubs, `fence()` run fencing, internal `__*` tools |
| packages/server/api/src/app/oss-ee/oss-ee-entities.ts, platform/platform-plan.service.ts (rg), authorization/oss-ee-authorization.ts | 06ff83384b | Entity registration, Community plan has `agentsEnabled: true` and `chatEnabled: true`, `platformMustHaveFeatureEnabled` |
| packages/server/api/src/app/chat/chat-hooks.ts, workers/rpc/worker-rpc-service.ts (rg), workers/job-queue/job-queue.ts (rg), ai/ai-rpc-handlers.ts | 06ff83384b | RPC hook list, agent jobs run with `attempts: 1`, the `resumeAiStep` template for `resumeFlowStep` |
| packages/server/api/src/app/agents/{agents-module, agent-tools-controller, mcp-tool-validator}.ts | 06ff83384b | `/v1/projects/:projectId/agent-tools/mcp/validate` already exists (MIT); do not re-implement |
| packages/server/api/src/app/flows/flow-version/flow-version.service.ts (rg), flows/flow/flow.service.ts (rg), flows/flow/flow-publish-hooks.ts | 06ff83384b | `publishedFlowsUsingAgent`, `publishedFlowVersionsUsingAgent`, `agentExternalIds` list filter, `flowPublishHooks.assertReferencesResolve` (default no-op) |
| packages/server/api/src/app/flows/flow-version/migrations/{migrate-v7-agents-to-flow-version, migrate-v22-agent-step-to-thin-client}.ts, test/unit/app/flows/flow-version/migrate-v22-agent-step-to-thin-client.test.ts | 06ff83384b | Run Agent step input shape; a pinned connection is stored as a plain connection externalId |
| packages/server/api/src/app/mcp/{mcp-server-builder, tools/flow-run-utils, tools/ap-get-piece-props (rg), mcp-permissions (rg)}.ts | 06ff83384b | `extractMcpTriggerInput`, `resolveRunnableFlow`, `runFlowAsTool`, `executePieceActionRun`, in-service permission checker |
| packages/server/api/src/app/ai/{ai-provider-service, ai-model-candidates, platform-model-tier-service, ai-model-resolution, ai-tool-config-service (rg)}.ts, ai/usage/{ai-usage-dimension, ai-usage-event} (rg) | 06ff83384b | `getChatProvider`, `getConfigOrThrow`, tier resolution (`aiModelCandidates.resolve`, `getDefaultForRun`), `agentId` is a 21-char id in usage dimensions |
| packages/server/api/src/app/knowledge-base/{knowledge-base.service, knowledge-base.controller (rg)}.ts | 06ff83384b | `embedderFor`, `search`, `getFileOrThrow` for the knowledge-base tool |
| packages/server/api/src/app/helper/retention/execution-data-retention.ts, helper/system-jobs/common.ts (rg), file/file.service.ts (rg) | 06ff83384b | `executionDataRetention.sweep` has no caller in MIT code; no agent retention job name exists |
| packages/server/api/src/app/helper/error-handler.ts (rg), flows/flow-run/engine-run-callback-service.ts, flags/flag.service.ts (rg), app.ts (rg) | 06ff83384b | Status code map (`VALIDATION` is 409, `FEATURE_DISABLED` is 402), `TEST_STEP_PROGRESS` websocket emit, `AGENTS_CONFIGURED` flag is already `true`, `agentsModule` registration |
| packages/server/api/src/app/core/security/authorization/{common, fastify-security}.ts | 06ff83384b | `securityAccess.project/publicPlatform/engine`, `ProjectResourceType.TABLE/QUERY/BODY` |
| packages/server/api/src/app/database/migration/postgres/{1817, 1819, 1821, 1822, 1825, 1826, 1831, 1832, 1833, 1842, 1843, 1850, 1858, 1864, 1867, 1868, 1876, 1880}*.ts, 1776200000000-AddChatTables (names only) | 06ff83384b | Every column, index, FK and default for `agent`, `agent_conversation`, `agent_task`, `user_memory`, `chat_personalization` |
| packages/server/api/src/assets/prompts/{agent-builder-prompt, chat-memory-extraction-prompt, chat-memory-instruction-prompt, task-subagent-prompt, chat-subagents-note, chat-research-note}.md, chat-system-prompt.md (rg) | 06ff83384b | Prompt files and placeholders (`{{AGENT_STATE}}`, `{{PROJECT_LIST}}`, `{{PROJECT_CONTEXT}}`), link format `/projects/{projectId}/agents/{id}` |
| packages/server/api/test/integration/ce/agent/agent-run-endpoint.test.ts | 06ff83384b | Binding: `POST /v1/agents/runs` contract |
| packages/server/api/test/integration/cloud/agent/chat-follows-plan.test.ts | 06ff83384b | Binding: agent CRUD body, run history readable with `chatEnabled: false`, chat gated (402) |
| packages/server/api/test/integration/cloud/mcp/{mcp-in-app-chat-access, mcp-analytics}.test.ts, test/unit/app/agents/mcp-tool-validator.test.ts, test/helpers/mocks/index.ts (rg) | 06ff83384b | `POST /v1/agents/conversations {}` and `agent_conversation` table name; `agentsEnabled` plan override |
| packages/core/shared/src/lib/ee/agent/{agent, index, chat-personalization, chat-billing, tool-skills, tool-phases, tool-classification, chat-visibility}.ts | 06ff83384b | The API contract: `Agent`, `AgentConfig`, `AgentSummary`, `AgentWithUsage`, request schemas, `AgentConversation`, `AgentRunListItem`, memory and personalization schemas, `SubagentTask`, `AGENT_SURFACE_TOOLS`, `AGENT_SELF_EDIT_TOOLS`, skills surface rules |
| packages/core/shared/src/lib/ee/audit-events/index.ts (rg), lib/ee/authn/access-control-list.ts, lib/management/platform/platform.model.ts (rg), lib/management/ai-providers/{index, platform-model-tier}.ts (rg), lib/automation/websocket/index.ts (rg), lib/automation/mcp/mcp.ts (rg), lib/management/template/template.ts (rg), lib/automation/project-release/project-state.ts (rg) | 06ff83384b | Audit event names and `AgentEventData`/`AgentActionEventData`, role to permission map, `agentsEnabled`, tier schema (`thinkingBudget`), websocket events, `MCP_TRIGGER_PIECE_NAME` |
| packages/core/piece-types/src/lib/agents.ts, core/execution/src/lib/agents/*.ts, core/execution/src/lib/workers/{worker-contract, job-data, agent-events}.ts, core/execution/src/lib/engine/{engine-operation, requests}.ts (rg), core/execution/src/lib/flows/util/flow-structure-util.ts (rg), core/execution/src/lib/flows/dto/list-flows-request.ts (rg), core/utils/src/lib/{permission, connection-template, activepieces-error}.ts (rg) | 06ff83384b | `AgentTool` union, `AgentPieceProps`, RPC request/response types, `ExecuteAgentRunJobData`, `AgentRunSource`, `AgentResult`, events, `extractAgentIds`, error codes |
| packages/server/worker/src/lib/execute/jobs/ee/agent/{execute-agent-run, run-agent-turn (rg), execute-personalization-research, tools/session-tools, tools/cross-project-tools (rg), tools/configured-tools, tools/task-subagent-tools, tools/task-context, tools/tool-primitives (rg), agent-tool-policy (rg)}.ts | 06ff83384b | Exactly which RPCs the worker calls, in what order, with what arguments, and what it does with the result and errors |
| packages/pieces/community/ai/src/lib/actions/agents/run-agent.ts, run-agent.test.ts (names) | 06ff83384b | The only caller of `POST /v1/agents/runs`: body, auth, resume payload |
| packages/web/src/features/agents/{api/agents, hooks/agents-hooks, hooks/agent-hooks, lib/blank-agent, lib/agent-run-utils, agent-tools/lib/*, agent-tools/mcp-tool-dialog/api, agent-tools/flow-tool-dialog/flow-dialog-utils}.ts(x) | 06ff83384b | Exact HTTP contract for agents, runs, move, usage; blank-agent create body; flow-tool eligibility (published and enabled) |
| packages/web/src/features/chat/lib/{chat-api, personalization-api, use-personalization, use-chat (rg), onboarding-prefill (rg)}.ts, features/automations/hooks/{use-automations-data, use-automations-mutations}.ts | 06ff83384b | Conversation, memory and personalization endpoints; `goLive: false` for rename/move/folder moves; list limits |
| packages/web/src/app/routes/agents/{index, id/index, id/agent-chat-view, id/configure-panel/index, id/runs/*, lib/agent-edit-state}.ts(x), app/builder/step-settings/agent-settings/{agent-link, agent-link-utils}.ts(x), app/builder/test-step/agent-test-step/index.tsx, app/builder/state/run-state.ts (rg) | 06ff83384b | Publish semantics (the Publish button sends no `goLive`), `agent.published ?? agent.draft` rules, the Run Agent step stores the agent's `externalId`, only `visibility === PROJECT` agents are runnable, `TEST_STEP_PROGRESS` consumer, builder prop is unused by any web caller |
| docs/agents/{overview, create, manage, in-flows, tools, knowledge}.mdx, docs/admin-guide/security/audit-logs/agent-action-executed.mdx, docs/install/reference/environment-variables.mdx (rg) | 06ff83384b | Behavioural statements: draft until Publish, move and delete rules, who can move or delete, restricted visibility, audit rules, retention variable |

Not read because it is outside the allowed list: `.agents/features/*.md` does not exist in this tree (the `.agents/` folder only holds `designs`, `rules`, `skills`; none were opened).

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, grepped for content, or viewed through git history. The worktree contains neither directory (confirmed by listing `src/app` and `packages`), so no search over the worktree could return licensed content.

Two slips, both harmless:
- Three early commands used a path relative to the wrong root and ran against the main checkout (`feat/oss-ee-clean-room`) instead of the worktree. They touched only `packages/web/src`, `packages/core/piece-types/src` and `packages/server/worker/src`, all MIT, and printed nothing licensed.
- The worker path `packages/server/worker/src/lib/execute/jobs/ee/agent/` contains `ee` in its name. It is MIT (LICENSE lists only the two directories above) and it is the primary evidence for the RPC contract.

EE symbols seen only in import lines of MIT files: `../ee/agent/model-tier-fixture` (test fixture path imported by `test/unit/app/mcp/ap-list-ai-models.test.ts`, `test/unit/app/ai/ai-model-resolution.test.ts`, `test/integration/ce/ai-provider/ai-execute.test.ts`; the fixture was not opened). No agent-related symbol of the licensed code was seen anywhere else.

Method note: the contract was reconstructed from the shared schemas, the web client, the worker callers, the migrations and the tests. Where those are silent the choice is recorded in section 6, never inferred from licensed code.

## 4. Behavioural spec

### 4.0 Route-prefix layout (resolves the `/v1/agents` collision)
There is no real collision. `oss-ee/chat/chat.module.ts` mounts the chat plugin at `/v1/agents` (and a legacy copy at `/v1/chat`), but every chat route lives below `/v1/agents/conversations`, `/memory`, `/personalization`, `/tool-approvals`, `/funnel`, `/eval`. Saved-agent routes take the bare `/v1/agents`, `/v1/agents/:id` and `/v1/agents/runs`. The web client (`agents.ts`, `chat-api.ts`) and the tests prove the layout:

| Prefix | Plugin | Gate (preHandler) |
| --- | --- | --- |
| `GET/POST /v1/agents`, `GET/POST/DELETE /v1/agents/:id`, `GET /v1/agents/:id/move-preview`, `POST /v1/agents/:id/move` | new `agents.controller` | `plan.agentsEnabled` (402 `FEATURE_DISABLED`) |
| `POST /v1/agents/runs` | new `agent-runs.controller` | none by plan for inline runs; saved agents need `agentsEnabled` (4.3). Engine principal only |
| `GET /v1/agents/conversations/runs`, `GET /v1/agents/conversations/runs/:id` | new `agent-runs.controller` | `plan.agentsEnabled`. NOT the chat gate |
| `/v1/agents/conversations/**` (everything else), `/memory*`, `/personalization`, `/tool-approvals/:gateId`, `/funnel/landing` | existing `chatController` inside `chatUserModule` | existing chat gate (`plan.chatEnabled && !isEmbedded`, 402) |
| `/v1/agents/eval/**` | existing `chatEvalController` | unchanged |

Rules the implementer must follow:
- Register the two new plugins as siblings of `chatUserModule` under the same `/v1/agents` prefix, not inside it. The chat `preHandler` is encapsulated per plugin, so putting the runs routes inside it would wrongly return 402 when `chatEnabled` is false. `chat-follows-plan.test.ts` binds this: with `agentsEnabled: true, chatEnabled: false`, `GET /v1/agents/conversations/runs?projectId&agentId` must be 200 while `GET /v1/agents/conversations` is 402.
- Static segments beat `:id` in find-my-way, so `POST /v1/agents/runs`, `GET /v1/agents/conversations`, `/memory`, `/personalization` never reach `/v1/agents/:id`. Agent ids are 21-char ids, so a real id cannot equal a static segment.
- `/v1/chat/**` stays a chat-only alias. Do NOT mount agent CRUD or runs under `/v1/chat`.
- Add a feature `agents` to `oss-ee.module.ts` (new folder `oss-ee/agents/`, files `agents.feature.ts`, `agents.entities.ts`, `agents.module.ts`, `agent.service.ts`, `agent.controller.ts`, `agent-runs.controller.ts`, `agent-run.service.ts`, `agent-tools.service.ts`, `agent-flow-step.service.ts`, `agent-retention.ts`) and put its entities into `oss-ee-entities.ts` through `agents.entities.ts`.

### 4.1 Data model
Table and column facts come from the CE Postgres migrations listed in section 2. Tests build the schema with `synchronize`, and `check-migrations` diffs entities against the migrations, so each entity must reproduce the migrated schema exactly (verify by PGlite introspection as in the other specs). Do NOT create new migrations: every table already exists. The compatibility views `chat_conversation` and `user_chat_memory` (migrations 1822 and 1823) must not be used by entities.

**`agent`** (new entity, name `agent`; migrations 1825 and 1858)

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | varchar(21), PK `pk_agent` | no | |
| created, updated | timestamptz | no | now() |
| projectId | varchar(21) | no | |
| ownerId | varchar(21) | no | |
| externalId | varchar | no | |
| folderId | varchar(21) | yes | |
| displayName | varchar | no | |
| description | varchar | yes | |
| icon | varchar | no | |
| color | varchar | no | |
| visibility | varchar | no | |
| sharedWithUserIds | varchar array | no | '{}' |
| draft | jsonb | no | |
| published | jsonb | yes | |

- FKs: `fk_agent_project_id` projectId to project, ON DELETE CASCADE; `fk_agent_owner_id` ownerId to user, no ON DELETE action (NO ACTION); `fk_agent_folder_id` folderId to folder, ON DELETE SET NULL.
- Indexes: `idx_agent_project_created_id` (projectId, created, id); unique `idx_agent_project_external_id` (projectId, externalId); `idx_agent_folder_id` (folderId).
- Shared type: `Agent` (`draft` and `published` are `AgentConfig`).

**`agent_conversation`** (existing entity `chat.entities.ts`; extend it)
- The existing entity already has `agentId`, `flowRunId`, `waitpointId`, `aiCredits`, `source`, `modelTierId`, `providerConfigId` columns. Add what it lacks:
  - FK `fk_agent_conversation_agent_id`: agentId to agent.id, ON DELETE CASCADE (migration 1826). Conversations of a deleted agent disappear with it.
  - Index `idx_agent_conversation_agent_user_created_id` on (agentId, userId, created, id) WHERE "agentId" IS NOT NULL (1826).
  - Index `idx_agent_conversation_flow_step_created` on (created, projectId) WHERE "source" = 'FLOW_STEP' (1821, renamed by 1822). It serves retention.
  - Index `idx_agent_conversation_agent_runs_created_id` on (projectId, agentId, created, id) WHERE "source" = 'FLOW_STEP' AND "agentId" IS NOT NULL (1842). It serves the runs list.
- Column facts to confirm against the entity: `agentId`, `flowRunId`, `waitpointId`, `providerConfigId`, `modelTierId` are varchar(21) null; `aiCredits` integer null; `source` varchar not null default 'CHAT' (`AgentRunSource`).

**`agent_task`** (new entity, name `agent_task`; migration 1867; shared type `SubagentTask`)

| Column | Type | Null | Default |
| --- | --- | --- | --- |
| id | varchar(21), PK `pk_agent_task` | no | |
| created, updated | timestamptz | no | now() |
| platformId | varchar(21) | no | |
| projectId | varchar(21) | yes | |
| conversationId | varchar(21) | no | |
| title | varchar | no | |
| status | varchar | no | (`SubagentTaskStatus`: RUNNING, DONE, BLOCKED, FAILED) |
| messages | jsonb | no | '[]' |
| summary | varchar | yes | |
| artifacts | jsonb | no | '[]' |
| claimId | varchar(21) | yes | |

- FKs: `fk_agent_task_platform_id` to platform, CASCADE; `fk_agent_task_conversation_id` to agent_conversation, CASCADE. Index `idx_agent_task_platform_conversation_created` (platformId, conversationId, created).
- `claimId` is not in the shared `SubagentTask` type; it is storage-only.

**`user_memory`** (new entity, name `user_memory`; migrations 1817, 1822, 1880; shared type `UserMemory`)
- Columns: id varchar(21) PK (constraint `PK_user_memory`), created, updated, platformId varchar(21) not null, userId varchar(21) not null, instructions varchar null, memories jsonb not null default '[]', importNudgeShownAt timestamptz null.
- Unique index `idx_user_memory_platform_user` (platformId, userId). FKs `fk_user_memory_platform_id` and `fk_user_memory_user_id`, both ON DELETE CASCADE.

**`chat_personalization`** (new entity, name `chat_personalization`, not renamed; migration 1831; shared type `ChatPersonalization`)
- Columns: id varchar(21) PK `pk_chat_personalization`, created, updated, platformId varchar(21) not null, userId varchar(21) null, domain varchar null, companyText varchar null, role varchar null, status varchar not null default 'PENDING', researchToken varchar(21) null, profile jsonb null, useCases jsonb null.
- Indexes: `idx_chat_personalization_platform` (platformId); unique `idx_chat_personalization_platform_user` (platformId, userId) WHERE userId IS NOT NULL; unique `idx_chat_personalization_platform_company` (platformId) WHERE userId IS NULL.
- FKs `fk_chat_personalization_platform_id` and `fk_chat_personalization_user_id`, both ON DELETE CASCADE.
- One company row per platform (`userId` null) plus one row per user. Migration 1832 inserted a `DISMISSED_LEGACY` row for every pre-existing user.

Register all four new entities in `getEntities()` through `oss-ee-entities.ts` (the `agent` and `agent_task` entities from `agents.entities.ts`, `user_memory` and `chat_personalization` from `chat.entities.ts`).

### 4.2 Agent CRUD (`agent.controller`)
All routes: principal `USER` only (assumption A1). Plugin `preHandler`: `ossEeAuthorization.platformMustHaveFeatureEnabled((p) => p.plan.agentsEnabled)`. "Project permission" means the `READ_AGENT` / `WRITE_AGENT` permission in the agent's project. Roles: ADMIN has both, EDITOR has both, VIEWER has READ only (`rolePermissions`).

Define two helpers:
- `canSee(user, agent)`: `visibility === PROJECT` needs `READ_AGENT`. `visibility === RESTRICTED` additionally needs `user.id === ownerId`, or `user.id in sharedWithUserIds`, or "project admin".
- "Project admin" = holds `WRITE_PROJECT_MEMBER` in the agent's project, or is platform-privileged (`userService.isUserPrivileged`). Use the same in-service permission check as `oss-ee/chat/chat-tools.ts` (`resolvePermissionChecker`).
- A user who cannot see an agent gets 404 `ENTITY_NOT_FOUND` (not 403), on every route (assumption A2).

| Route | securityAccess | Request | Response | Behaviour |
| --- | --- | --- | --- | --- |
| `GET /v1/agents` | `publicPlatform([USER])` | query `ListAgentsRequest` | 200 `SeekPage<AgentSummary>` | See list rules below |
| `POST /v1/agents` | `project([USER], WRITE_AGENT, BODY projectId)` | body `CreateAgentRequest` | 201 `Agent` | See create rules below |
| `GET /v1/agents/:id` | `project([USER], READ_AGENT, TABLE agent)` | query `GetAgentRequest` | 200 `AgentWithUsage` | `canSee`, else 404. With `includeUsage` fill `publishedFlowsUsingAgent` |
| `POST /v1/agents/:id` | `project([USER], WRITE_AGENT, TABLE agent)` | body `UpdateAgentRequest` | 200 `Agent` | See update rules below |
| `DELETE /v1/agents/:id` | `project([USER], WRITE_AGENT, TABLE agent)` | none | 204 | See delete rules below |
| `GET /v1/agents/:id/move-preview` | `project([USER], WRITE_AGENT, TABLE agent)` | query `projectId` (target) | 200 `AgentMovePreview` | See move rules below |
| `POST /v1/agents/:id/move` | `project([USER], WRITE_AGENT, TABLE agent)` | body `MoveAgentRequest` | 200 `Agent` | See move rules below |

Method rule: mutations are `POST`, deletes are `DELETE`; never `PUT` or `PATCH` (project rule, matches the web client).

**List rules (`ListAgentsRequest`)**
- Scope: only agents in projects the caller can access (same project set as `projectService.getAllForUser`) where the caller has `READ_AGENT`, and that `canSee`. `projectId` narrows to one project (the caller must be allowed in it, else an empty page, not an error).
- `search`: case-insensitive substring on `displayName` and `description`.
- `sort`: `AgentListSort.UPDATED` (updated DESC), `CREATED` (created DESC), `NAME` (lower(displayName) ASC). Default when absent: `UPDATED`. Cursor pagination with `id` as tie-breaker; `limit` default 20, max 100 (`MAX_AGENT_PAGE_SIZE`).
- `connectionExternalIds`: keep agents whose published config, or draft when unpublished, pins at least one of these connections. A pin is `tool.pieceMetadata.predefinedInput.auth`, unwrapped with `connectionTemplate.unwrapExternalId` (it may be a plain externalId or `{{connections['x']}}`).
- `AgentSummary` fields: the `Agent` columns without `draft` and `published`, plus:
  - `isPublished = published != null`
  - `toolCount`, `toolPieceNames` (distinct `pieceName` of PIECE tools) and `toolTypes` (distinct `AgentToolType`), all computed from `published ?? draft`
  - `projectDisplayName`, and `projectIsPrivate = project.type === PERSONAL`
- The web builder's agent picker relies on `externalId`, `isPublished`, `visibility` and `toolPieceNames` being present.

**Create rules (`CreateAgentRequest`)**
- `ownerId` = caller; `externalId` = a new id (`apId()`); `visibility` default `PROJECT`; `sharedWithUserIds` default `[]`; `published = null`; `folderId` default null.
- `folderId`, when set, must be a folder of the same project (else 404 `ENTITY_NOT_FOUND`). Every user in `sharedWithUserIds` must be a member of the project (else 409 `VALIDATION`). Only the creator or a project admin may set `visibility`/`sharedWithUserIds` later (docs); on create the creator is the owner so no extra check.
- Draft is stored as sent after `AgentConfig` parsing (zod defaults apply: `maxSteps` 20, `tools` `[]`, `structuredOutput` `[]`). A blank agent (empty instructions, no model) is valid (`blank-agent.ts`).
- Emit `agent.created` (see 4.12).

**Update rules (`UpdateAgentRequest`: partial `CreateAgentRequest` minus `projectId`, plus `goLive`)**
- Row fields (`displayName`, `description`, `icon`, `color`, `visibility`, `sharedWithUserIds`, `folderId`) are not versioned and apply immediately. `draft` replaces the stored draft.
- Publishing: `goLive` defaults to `true` when omitted. The web Publish button sends no `goLive` and the UI toast says "Live: every flow using this agent just got the update". Rename, move-to-folder and drag operations send `goLive: false`, so they must NOT publish a pending draft.
- When `goLive !== false`: after applying the changes, set `published = draft` if `agentUtils.isPublishable(draft)` (instructions non-blank). If the draft is not publishable, reject with 409 `VALIDATION` and the message `Add instructions before publishing`, and apply nothing (the web shows `extractServerErrorMessage`). Publishing an agent with no model is allowed (the UI only warns "Needs a model to run"); the run falls back to the default model (4.3).
- Only the owner or a project admin may change `visibility` or `sharedWithUserIds`, otherwise 403 `PERMISSION_DENIED`. A restricted agent's shares must all be project members.
- `updated` is bumped on every successful update (the web orders by it).
- Emit `agent.updated`, and `agent.published` when `published` changed (4.12).

**Delete rules**
- Allowed to the owner or a project admin only (docs: "Only the person who created the agent, or a project admin, can move or delete it"), else 403 `PERMISSION_DENIED`.
- If `publishedFlowsUsingAgent({ projectId, agentExternalId, nameLimit })` has `total > 0`, refuse with 409 `VALIDATION` (docs: a published flow still running the agent blocks deletion). Draft flows do not block.
- Deleting cascades to its conversations and their tasks via the FKs. Emit `agent.deleted`. Respond 204.

**`includeUsage`**: `AgentUsage` = `publishedFlowsUsingAgent({ projectId, agentExternalId, nameLimit: 20 })`, which returns `{ total, names, flows: [{ id, displayName }] }`. When the caller lacks `READ_FLOW` in the project return `total` only (`names: []`, `flows: []`), because the docs say members who cannot read flows see a count. Note `GetAgentRequest.includeUsage` uses `z.coerce.boolean()`; keep the schema as is (the web only sends `true`).

**Move rules**
- Move needs: caller is owner or project admin of the source; caller has `WRITE_AGENT` in the target project (else `mayCreateAgentsThere: false` in the preview and 403 on the move); target is in the same platform.
- `AgentMovePreview`:
  - `blockedByPublishedFlows`: `publishedFlowsUsingAgent` for the source project (`AgentUsage`).
  - `mayCreateAgentsThere`: caller holds `WRITE_AGENT` in the target.
  - `membersLosingAccess`: count of `sharedWithUserIds` that are not members of the target project.
  - `toolsThatStopWorking`: list of `AgentMoveLoss { kind, label }` for each tool in `published ?? draft` that has no counterpart in the target project, matched by externalId:
    - a PIECE tool with a pinned connection whose externalId has no connection in the target, kind `CONNECTION`, label = the connection externalId;
    - a FLOW tool whose `externalFlowId` has no flow in the target, kind `FLOW`, label = `flowDisplayName ?? externalFlowId`;
    - a KNOWLEDGE_BASE tool whose `sourceId` does not exist in the target (file or table), kind `KNOWLEDGE`, label = `sourceName`.
- `POST /:id/move`: refuse with 409 `VALIDATION` when `blockedByPublishedFlows.total > 0` or when the caller cannot write agents in the target. Then, in one transaction: set `projectId`; set `folderId = null`; drop `sharedWithUserIds` that are not target members (docs: moving back does not restore them); if the target project already has an agent with the same `externalId`, give the moved agent a new `externalId`; set `projectId` on its `agent_conversation` rows (docs: conversations move with it). Tool configs are left untouched (a pin that does not resolve simply stops working). Return the updated `Agent`.

### 4.3 `POST /v1/agents/runs` (flow-step agent runs)
Only caller: `Run Agent` in `pieces/community/ai/.../run-agent.ts`, with the engine token (`Authorization: Bearer <engine token>`).

- Security: `securityAccess.engine()`. A `USER` token gets 401/403 (binding test 2). The principal carries `projectId` and `platform.id`; the request never names a project.
- Body (new schema `RunAgentRequest`; define it in the API, not in shared, unless the orchestrator decides otherwise, see A3):

| Field | Type | Notes |
| --- | --- | --- |
| instruction | string, min 1 | The step prompt |
| flowRunId | `ApId` | Not verified to exist (the test sends random ids) |
| waitpointId | `ApId` | Not verified to exist |
| agentId | string, optional | A saved agent's **externalId** (that is what the step stores), not its row id |
| provider | `AIProviderName`, optional | Inline runs only |
| providerConfigId | string, optional | Inline runs only |
| modelName | string, optional | Inline runs only |
| modelTierId | `ApId`, optional | Inline runs only |
| tools | `AgentTool[]`, optional, default `[]` | Inline runs only |
| structuredOutput | `AgentOutputField[]`, optional, default `[]` | Inline runs only |
| maxSteps | int 1..1000, optional | Inline runs only; default `DEFAULT_AGENT_MAX_STEPS` (20) |

- Response: `200 { conversationId: string }` (binding test 1 requires 200 and a string `conversationId`).
- When `agentId` is present the agent supplies tools, structured output, max steps and model; any inline model/tools/structuredOutput/maxSteps in the body are ignored (the piece sends one or the other).

Algorithm:
1. Resolve the owner user: `project.ownerId` of the principal's project (assumption A4). Missing owner: 404 `ENTITY_NOT_FOUND`.
2. Saved agent (`agentId` set):
   - plan must have `agentsEnabled`, else 402 `FEATURE_DISABLED`;
   - load the agent by `(projectId, externalId)`: missing gives 404 `ENTITY_NOT_FOUND` (docs: "Not in this project, so this step cannot run");
   - `published == null` gives 409 `VALIDATION` ("Not published yet");
   - `visibility === RESTRICTED` gives 409 `VALIDATION` (only `PROJECT` agents are runnable from flows, as the builder's picker enforces);
   - config = `agent.published` (flows never run the draft).
3. Inline run: config = body fields. Not gated by `agentsEnabled` (the CE test name: "the only way a community install can run one").
4. Model selection (shared by saved and inline): in order, `modelTierId` then explicit `provider` (+`modelName`, `providerConfigId`) then the platform default tier (`platformModelTierService.getDefaultForRun`) then the platform chat provider's default model (the `smart` tier mapping `resolveModelId` already in `chat-rpc-handlers.ts`). Fail fast at enqueue time so a flow step fails immediately instead of hanging:
   - an explicit provider that cannot be resolved through `aiProviderService.getConfigOrThrow` for the project scope fails (the error it throws);
   - no usable provider at all gives 404 `ENTITY_NOT_FOUND` with `entityType: 'ChatAiProvider'` (same as chat send);
   - reuse the chat credit check (`ACTIVEPIECES` provider out of credits gives `AI_CREDIT_LIMIT_EXCEEDED`, 402). Do not add other billing logic.
   - Explicit provider selection must not require `enabledForChat` (binding test 3 saves an OpenAI provider without it); only the fallback uses `getChatProvider`, which does.
5. Split tools: FLOW tools become `flowTools: ResolvedAgentFlowTool[]` (4.7); PIECE, MCP and KNOWLEDGE_BASE tools stay in `tools`. A FLOW tool whose flow cannot be resolved is dropped and logged at warn (assumption A5).
6. Idempotency (assumption A6): if an `agent_conversation` with the same `(source = FLOW_STEP, flowRunId, waitpointId)` already exists, return its id without enqueueing again.
7. Insert the conversation: `id = apId()`, `platformId`, `projectId`, `userId` (owner), `agentId` = agent row id or null, `flowRunId`, `waitpointId`, `source = FLOW_STEP`, `title` = first line of `instruction` cut to 80 chars, `modelName`/`modelTierId`/`providerConfigId` from the selection, `status = STREAMING`, `activeRunId = runId` (new id), `messages = []`, `uiMessages = null`, `aiCredits = null`.
8. Enqueue `ExecuteAgentRunJobData` (`WorkerJobType.EXECUTE_AGENT_RUN`, `JobType.ONE_TIME`, schemaVersion `LATEST_JOB_DATA_SCHEMA_VERSION`) with: `conversationId`, `runId`, `projectId`, `platformId`, `userId`, `userMessage = instruction`, `source = FLOW_STEP`, `agentId` (row id), `flowId` and `environment` (looked up from `flowRunId` when the run exists; `PRODUCTION`/unset otherwise; `TESTING` for test runs), `flowRunId`, `waitpointId`, `tools`, `flowTools`, `structuredOutput`, `maxSteps`, `provider`, `providerConfigId`, `modelName` (`null` when absent), `modelTierId`. The queue already forces `attempts: 1` for this job type.
9. Return `{ conversationId }`.

The worker later calls `resumeFlowStep` (4.6) with an `AgentResult` as `output`. The piece reads that as `context.resumePayload.body` and throws when `failure` is set.

### 4.4 Conversations: agent, flow-step and builder variants
Conversation routes stay in `chatController` (chat gate), plus two additions.

**`POST /v1/agents/conversations`** (`CreateAgentConversationRequest`)
- No `agentId`, no `builder`: existing behaviour (`source = CHAT`, `projectId` = body `projectId` if the caller can access it, else null).
- `agentId` set (no `builder`): `source = AGENT`. Load the agent: it must be visible to the caller and the caller needs `READ_AGENT` (else 404). `projectId` = the agent's project, `agentId` = the agent's id. Model fields from the body are ignored; the agent decides the model (the web sends only `agentId`). Reject `modelTierId`/provider fields that the caller sends only if they are invalid ids (zod already does).
- `builder: true`: `source = AGENT_BUILDER` and `agentId` is required (409 `VALIDATION` otherwise); the caller needs `WRITE_AGENT` and must be able to see the agent. Builder conversations are throwaway; the web deletes them on exit with `deleteConversationOnExit` (no web caller sets `builder` today, see A7).
- Response 201 `AgentConversation`.

**`GET /v1/agents/conversations`**: add `agentId` to the query (web `listConversations({ agentId })`).
- Without `agentId`: only `source = CHAT` conversations of the caller (`agentId IS NULL`), as today. Agent, builder and flow-step conversations never appear in the plain chat list.
- With `agentId`: the caller's own `source = AGENT` conversations for that agent (the caller must see the agent), newest first, same projection as today (no `messages`/`uiMessages`/`summary`).
- `AGENT_BUILDER` conversations are never listed.

**`GET /v1/agents/conversations/:id/connections`** (`reconnectOnly`, replaces the TODO in `chat.controller.ts`)
- Plain chat: unchanged (`reconnectOnly: false`).
- Conversation with `agentId`: look in the agent's draft config for a PIECE tool of the requested `pieceName` with a pinned connection. If one is pinned, return only that connection (when it is still visible to the user) and `reconnectOnly: true`; otherwise behave as plain chat.

**Sending messages to agent conversations** (`chatService.send`)
- `startTurn` must pass the agent's configuration into the job: `source` = the conversation's `source`, `agentId`, `projectId`, and for `AGENT`/`AGENT_BUILDER` the model fields from the agent's **draft** config (agent chats test the draft, docs: "Test: talk to the agent as it is now"). `tools`, `flowTools`, `structuredOutput` and `maxSteps` of the draft are passed too for `AGENT`, so its configured tools work in the test chat.
- `AGENT_BUILDER` runs with `environment = TESTING`.
- A new message cancels a still-running turn exactly as chat does (`requestCancel`, new `runId` fences the old one).
- `AGENT` / `AGENT_BUILDER` messages are not rate limited by the chat per-user message quota other than what chat already applies; do not add a new quota.

**Run history (new, `agent-runs.controller`, gate `agentsEnabled`)**

| Route | securityAccess | Request | Response |
| --- | --- | --- | --- |
| `GET /v1/agents/conversations/runs` | `project([USER], READ_AGENT, QUERY projectId)` | query `ListAgentRunsRequest` (`projectId`, `agentId`, `cursor`, `limit`) | 200 `SeekPage<AgentRunListItem>` |
| `GET /v1/agents/conversations/runs/:id` | `project([USER], READ_AGENT, QUERY projectId)` | query `projectId` | 200 `AgentRunListItem` |

- A run is an `agent_conversation` with `source = FLOW_STEP`, `projectId = :projectId` and `agentId` = the agent whose **id** is given. The agent must be in that project and `canSee` for the caller; otherwise 404.
- List: newest first by `(created, id)`, default `limit` 20, max 100. Omit `messages`, `uiMessages`, `summary` (return the schema defaults), exactly like the chat list. This is what the web polls every 5 s while a run is `STREAMING` and every 15 s otherwise. Apply the stale-streaming recovery used by chat (`recoverIfStale`) on read.
- Detail: also includes `uiMessages` (the run detail panel renders `uiMessages`). The conversation must be `source = FLOW_STEP` in `:projectId`, otherwise 404.
- `flow`: `AgentRunFlowReference { flowRunId, flowId, displayName }` or `null`. Resolve `flowRunId` to the flow run, then to its flow and flow-version `displayName`. When the run was already purged or the flow is gone, return `flow: null`.
- Runs refused before they started are not conversations and therefore not listed (docs).

### 4.5 `getAgentConfig` per source (completes the TODO in `chat-rpc-handlers.ts`)
Input `GetAgentConfigRequest`; output `AgentConfigResponse`.

Common steps:
1. Load the conversation by `conversationId` and `platformId`. For `CHAT` also require `userId` match (as today). For other sources the job's `userId` equals `conversation.userId`.
2. Run fencing: if `runId` is given and `conversation.activeRunId !== runId`, throw `ErrorCode.AGENT_RUN_SUPERSEDED` (the worker exits quietly on it). The same check, instead of the silent `fence()` no-op, applies to `saveAgentMessages`, `updateAgentProgress` and `heartbeatAgentConversation` (A8).
3. Model selection, in order of precedence: request fields (`provider`, `providerConfigId`, `modelName`, `modelTierId`, which the API itself put into the job), then conversation fields, then the platform default tier, then the chat provider default (same order as 4.3 step 4).
   - Platform tier (`modelTierId`): `aiModelCandidates(log).resolve({ platformId, tierId, scope })`. `credentials`, `providerConfigId`, `modelId` come from the first candidate; `candidates` lists them all, each with `thinkingBudget = tier.thinkingBudget ?? 0`; `platformTier = { id, name: tierName }`; `tier = { id, thinkingBudget, modelId }`. `fastModelId`/`fastCandidate` come from the platform's fast tier (`getFastForRun`), else the same candidate.
   - Explicit provider: `aiProviderService.getConfigOrThrow` (the `GetProviderConfigResponse` is the `credentials`), `modelId = modelName`.
   - Legacy chat tier names (`fast`, `smart`, `premium` in `conversation.modelName`) keep their present behaviour.
4. User message handling (file attachments, `attachmentNote`, appending to `messages` and `uiMessages`, compaction) is unchanged from today.
5. `projects`: `CHAT` keeps the user's accessible projects. All other sources return only the conversation's project (a single entry), and `selectedProject` is that project (never switched).
6. `aiTools` and `emailEnabled` are unchanged. `userEmail` is the conversation user's email.
7. `agentsAvailable`: `plan.agentsEnabled` for `CHAT`, `AGENT` and `AGENT_BUILDER`; `false` for `FLOW_STEP`. (The worker hands the model the agent-surface tools only when true.)
8. `taskSystemPrompt`: for `CHAT`, the `task-subagent-prompt.md` filled with `PROJECT_LIST` and `PROJECT_CONTEXT`; also append `chat-subagents-note.md` to the system prompt (A9). Other sources: omit.
9. `mcpCredentials` (internal MCP token from `mcpOAuthTokenService.issueInternalAccessToken`): `CHAT` unchanged (platform-wide, `projectId: null`). `AGENT` and `AGENT_BUILDER`: scoped to the agent's project. `FLOW_STEP`: `null` (a flow step may only use its configured tools and external MCP tools it carries in the job).
10. `agentId` in the response: the agent row id when `agentId` is set.

System prompt by source:
- `CHAT`: today's `chatPrompt.build`, plus user memory (4.9) and personalization context (4.10) when present.
- `AGENT`: the agent's draft `instructions`, followed by the generic tool and approval rules the chat prompt already carries for the AGENT surface (`agentToolSkills.surfaceFor` returns `'AGENT'`; the skills note is built by the worker via `guides`). Pass the guides from `chatPrompt` so the skill loader works.
- `AGENT_BUILDER`: `agent-builder-prompt.md` with `{{AGENT_STATE}}` replaced by a plain-text rendering of the agent's current draft (name, description, instructions, each tool as `pieceName / actionName` plus its pinned connection, structured output fields, model). Builder edits are drafts only (see 4.8).
- `FLOW_STEP`: the agent's published `instructions` (or, for an inline run, a short generic brief that the task is `instruction`). No project switching. `messages` starts empty, the user message is `instruction`.

Credits: `agentCreditsLeft` keeps its present implementation for every source. Do not add enforcement.

### 4.6 Flow-step RPCs

**`updateFlowStepProgress({ conversationId, flowRunId, output, sequence })`**
- Load the conversation (by id). If missing, or `source !== FLOW_STEP`, or its `flowRunId !== flowRunId`, return silently (the worker treats failures as non-fatal).
- Ordering: keep the last `sequence` per `flowRunId` in the shared store (the same Redis store `chatStore` uses, TTL 1 h); drop the call when `sequence` is not greater than the stored one.
- Emit `WebsocketClientEvent.TEST_STEP_PROGRESS` to the project room (`websocketService.to(conversation.projectId)`) with `{ projectId, runId: flowRunId, output }`. The builder listener (`run-state.ts`) shows `output` as sample data when `response.runId` equals the test run id. `output` is an `AgentResult` (`prompt`, `steps`, `status`, `structuredOutput?`, `failure?`).
- Do not persist `output`.

**`resumeFlowStep({ conversationId, flowRunId, waitpointId, output })`**
- Copy `aiRpcHandlers.resumeAiStep` with one difference: `projectId` comes from the conversation (`conversationId` must exist and its `flowRunId`/`waitpointId` must match, else throw 404 `ENTITY_NOT_FOUND`).
- Steps: `flowRunService.getOne({ id, projectId })` (missing: log and return); `resumeService(log).resumeFromWaitpoint({ flowRunId, waitpointId, resumePayload: { body: sanitizeObjectForPostgresql(output), headers: {}, queryParams: {} } })`; swallow "flow run gone" (`ENTITY_NOT_FOUND` with `entityType` `flow_run`) with a warn; a `stale` or empty result is logged and returns.
- Any other error is rethrown, so the worker's 5-attempt retry (`DELIVERY_MAX_ATTEMPTS`) applies.
- Idempotent: calling it twice for the same waitpoint is safe because `resumeFromWaitpoint` reports `stale` the second time.
- If the conversation was a `FLOW_STEP` run and `status` is still `STREAMING`, leave status handling to `saveAgentMessages` (the worker always calls it before releasing the flow).

**Stale flow-step recovery (extends `CHAT_STALE_SWEEP`, A10).** The sweep currently sets stale `STREAMING` rows to `IDLE`. For `source = FLOW_STEP` rows it must instead set `status = ERROR` and `activeRunId = null`, and resume the waitpoint with `{ prompt: <title>, steps: [], status: 'FAILED', failure: 'The agent run stopped unexpectedly' }` through the same code path as `resumeFlowStep`, so a dead worker does not leave the flow paused until the 3-hour waitpoint timeout. A conversation is stale after 90 s without a heartbeat (the existing `STALE_STREAMING_SECONDS`; the worker heartbeats every 15 s). Keep the read-time recovery for chat and agent conversations as is.

### 4.7 Tools and pinning

**Agent tool configuration** (`AgentConfig.tools`, schema `AgentTool` in `core-piece-types`): PIECE, FLOW, MCP, KNOWLEDGE_BASE. `toolName` must be non-empty; the worker already normalises names (`agentToolPolicy.withValidNames`). Do not re-validate beyond zod, except where stated below.

**Pinning.** A PIECE tool pins a connection through `pieceMetadata.predefinedInput.auth`, the connection's **externalId** (the web writes `{{connections['id']}}`, flows store the plain id; always read it with `connectionTemplate.unwrapExternalId`). `predefinedInput.fields` maps an action input to `{ mode, value }` with `FieldControlMode`:
- `agent-decide`: the model supplies the value;
- `choose-yourself`: use `value` as given;
- `leave-empty`: send nothing.

A pinned connection is resolved in the conversation's project by externalId. If it is missing or not usable by the run's user, the tool returns a failure result (4.7 `executePieceTool`), never a thrown error.

**`executePieceTool({ conversationId, runId?, flowRunId?, toolName, instruction, provider?, providerConfigId?, modelId, piece })` -> `ExecutePieceToolResponse { result, resolvedInput, actionDisplayName, connectionLabel? }`**
1. Load the conversation; derive `platformId`, `projectId` (must be non-null) and `userId`. Verify `runId` fencing as in 4.5 step 2 (skip when the conversation is a `FLOW_STEP` run and no `runId` is given).
2. Resolve the action from piece metadata (`pieceMetadataService`) at `piece.pieceVersion`; unknown piece or action returns a failure result.
3. Work out the inputs: for each action property, `choose-yourself` fields take `value`, `leave-empty` fields are omitted, the rest (`agent-decide`, and any field not listed) are asked of the model. Use the resolved provider (`provider`, `providerConfigId`, `modelId` from the request, via `createLanguageModel` as `chat-compaction.ts` does) with `generateText` and a structured output limited to the agent-decided properties, prompted with `instruction`. A model failure returns a failure result.
4. Run the action through `executePieceActionRun({ projectId, pieceName, pieceVersion, actionName, input, connectionExternalId, log })`, where `connectionExternalId` is the unwrapped pin (none for an action that needs no auth). If the action needs auth and nothing is pinned, return the failure result `{ content: [{ type: 'text', text: <MISSING_AUTH_INPUT_TEXT-style message> }], isError: true }`.
5. Return `result` = the `McpToolResult` (`content[0].text` starting with a failure glyph or `isError` means failed, per the worker's `isSuccessResult`), `resolvedInput` = the input actually sent without the auth value, `actionDisplayName` = the action's display name, `connectionLabel` = the connection's `displayName`.
6. Bounded by `FLOW_TIMEOUT_SECONDS` (this RPC is in `LONG_RUNNING_RPC_METHODS`).
7. Emit `agent.action.executed` for non-read actions (4.12), never storing input values.

**`executeFlowTool({ conversationId, runId?, flowRunId?, toolName, flowId, flowVersionId?, toolInput, returnsResponse })` -> `{ result }`**
1. Load the conversation; `flowId` must belong to the conversation's project and have `status = ENABLED` and a published version, else a failure result `{ content: [{ type: 'text', text: '❌ ...' }], isError: true }` (no throw).
2. Use `resolveRunnableFlow` (or the pinned `flowVersionId`), `extractMcpTriggerInput` and `runFlowAsTool({ flow, properties: mcpInputs, payload: toolInput, returnsResponse, log })`. Return its `McpToolResult` as `result`.
3. Emit `agent.action.executed` with kind `FLOW`.

**Resolving flow tools at run start** (4.3 step 5 and `startTurn` for `AGENT`): for each `AgentFlowTool`, find the flow in the project by `externalFlowId` (`flowService.list({ externalIds })`), require `ENABLED` and a published version and an MCP trigger (`MCP_TRIGGER_PIECE_NAME`). Produce `ResolvedAgentFlowTool { toolName, flowId, flowVersionId?, description = mcpTrigger toolDescription, inputSchema = JSON Schema of the MCP trigger inputs (via mcpToolInput.modelInputShape then z.toJSONSchema), returnsResponse }`. Skip tools that do not qualify (A5). This matches the web dialog, which only offers published, enabled flows.

**`executeKnowledgeBaseTool({ conversationId, runId?, toolName, provider?, providerConfigId?, knowledgeBaseFileId, query })` -> `{ result }`**
1. Load the conversation; `projectId` non-null. `knowledgeBaseService.getFileOrThrow({ projectId, id: knowledgeBaseFileId })` (a file of another project is 404).
2. `embedderFor({ projectId, platformId })` to embed `query`, then `search({ projectId, knowledgeBaseFileIds: [id], queryEmbedding, limit: 5 })`.
3. `result` = `{ content: [{ type: 'text', text }] }` where `text` lists the passages in score order, each as `[n] <content>`; an empty result says no relevant passage was found. If the knowledge base is unavailable (no embeddings configured, no `pgvector`) return a failure result, never throw.

**MCP tools** configured on an agent are connected by the worker (`agent-mcp-client.ts`); the API only validates them through the existing `/v1/projects/:projectId/agent-tools/mcp/validate`. Nothing to add.

### 4.8 `executeAgentTool` additions (server side of the agent-surface tools)
`oss-ee/chat/chat-tools.ts` already handles `__cancel_check`, `__approval_wait`, `__store_pending_gate`, `__store_selected_connection`, `__flow_write_check`, `ap_discover_action_auth`, `ap_execute_action`, `ap_explore_data`, `ap_run_code`, `ap_list_across_projects`, `ap_revalidate_connection`. Add:

- `__get_selected_connection` `{ pieceName }` -> `{ externalId, label } | null` (read what `__store_selected_connection` stored).
- `__get_available_connections` `{ pieceName }` -> list in the shape `displayToolUtils.preselectedConnection` expects (the `ConnectionOption[]` the picker uses).
- `__action_read_only` `{ pieceName, actionName }` -> boolean (from the action's declared read-only metadata, else `undefined`), and `__action_requires_auth` -> boolean. Return `undefined` (null) when the action cannot be resolved; the worker accepts it.
- `ap_remember` `{ memory }` -> `{ saved: true }` (4.9).
- The five agent tools below. Dispatch rules:
  - `CHAT` and `AGENT_BUILDER` may call all of `AGENT_SURFACE_TOOLS`; `AGENT` may call only `AGENT_SELF_EDIT_TOOLS` and `agentId`, when given, must equal `conversation.agentId`; `FLOW_STEP` may call none (return `{ error }`).
  - The target is `input.agentId ?? conversation.agentId`. In `CHAT`, with no `agentId` the result is `{ error: 'agentId is required' }`. The caller must `canSee` the agent and hold `WRITE_AGENT` in its project (checked with the same in-service permission checker as the other tools).
  - If `approvedGateId` is present, the gate must be recorded as approved by this user (`chatStore.getGateDecision`), otherwise return `{ error: 'This change was not approved.' }`. When absent, no check (the worker only adds it after a tainted turn).
  - Errors are returned as `{ error: string }` results, never thrown, so the model can react.
  - Result shape for the four mutating tools and `ap_list_agents` entries: `{ id, displayName, description, isPublished, hasUnpublishedChanges, url }` where `url` = `{FRONTEND_URL}/projects/{projectId}/agents/{id}` (the system prompt tells the model to use it) and `hasUnpublishedChanges` = `!sameConfig(draft, published)`.

| Tool | Input | Behaviour |
| --- | --- | --- |
| `ap_list_agents` | `{}` | `{ agents: [...] }`: agents visible to the user in the conversation's project (all `CHAT` projects the user can read when the conversation has no project, capped at 50 per project) |
| `ap_create_agent` | `{ displayName, instructions, description? }` | Needs a project (conversation project, else `{ error: 'No project selected' }`) and `WRITE_AGENT`. Creates an agent: owner = user, `icon = bot`, `color = purple`, `visibility = PROJECT`, draft = `{ instructions, maxSteps: 20, tools: [], structuredOutput: [], provider/modelName/modelTierId/providerConfigId: null }`, `published = null`. Draft only |
| `ap_update_agent` | `{ agentId?, displayName?, description?, instructions?, publish? }` | Updates the row fields and the draft `instructions` (full replacement). `publish: true` publishes the draft (`isPublishable` must hold, else `{ error: 'Add instructions before publishing' }`). In `AGENT_BUILDER` conversations `publish` is ignored (builder edits are pending changes, see the builder prompt) |
| `ap_add_agent_tool` | `{ agentId?, pieceName, actionNames[], connectionExternalId?, publish? }` | For each action: `toolName = mcpToolNameUtils.createPieceToolName(pieceName, actionName)`, `pieceMetadata = { pieceName, pieceVersion = latest registry version, actionName, predefinedInput: { auth: connectionExternalId, fields: {} } when a connection was given }`. If the piece has auth and no `connectionExternalId` is given, add the tool unpinned and include `needsConnection: true` in the result. A given `connectionExternalId` must exist in the agent's project (`{ error }` otherwise). An existing tool for the same `(pieceName, actionName)` is updated (pin replaced), not duplicated. Reject when it would exceed `MAX_AGENT_TOOLS` (100) |
| `ap_remove_agent_tool` | `{ agentId?, actionNames[], pieceName?, publish? }` | Removes PIECE tools whose `actionName` is listed (and `pieceName` matches when given). If a listed action name matches tools of two different pieces and no `pieceName` was given, return `{ error }` asking for it and change nothing |

All four mutators write the draft, bump `updated`, and emit `agent.updated` (plus `agent.published` when `publish` published). In a chat the web editor shows "Changed in chat: reload" because it sees the changed `updated`/draft.

### 4.9 Memory (`/v1/agents/memory*`, in `chatController`, replaces the stubs)
Security: `publicPlatform([USER])` (existing); chat gate applies. Storage: `user_memory`, one row per `(platformId, userId)`, created lazily on first write.

| Route | Request | Response | Behaviour |
| --- | --- | --- | --- |
| `GET /memory` | none | `GetAgentMemoryResponse { instructions, memories }` | Empty `{ instructions: null, memories: [] }` when no row |
| `POST /memory` | `UpdateAgentMemoryRequest` | `GetAgentMemoryResponse` | `instructions` replaces the stored value (`null` clears). `memories.next` is the list the client wants, `memories.base` is the list the client started from; apply the three-way edit: removed = base minus next, added = next minus base, result = (stored minus removed) then added, de-duplicated, order preserved (A11). Omitted `memories` leaves memories untouched. Limits (A12): at most 200 memories, each at most 1000 characters after trim, empty strings dropped; violations give 409 `VALIDATION` |
| `POST /memory/import` | `ImportAgentMemoryRequest { text }` | `GetAgentMemoryResponse` | Model call with `chat-memory-extraction-prompt.md` over `text` using the platform chat provider and its fast model; parse `{ instructions: string, memories: string[] }`. Merge into the stored row: set `instructions` when the stored one is empty, otherwise keep the stored one and append the new paragraph on a new line; add new memories, de-duplicated case-insensitively. A model or parse failure gives 409 `VALIDATION` and leaves the row unchanged; no provider gives 404 `ENTITY_NOT_FOUND` (`ChatAiProvider`) |
| `POST /memory/instruct` | `InstructAgentMemoryRequest { instruction }` | `GetAgentMemoryResponse` | Model call with `chat-memory-instruction-prompt.md` given the current `memories` and `instruction`; expect `{ memories: string[] }` and replace the list (same limits). Same failure handling as import |
| `GET /memory/import-nudge` | none | `MemoryImportNudgeResponse { eligible }` | `eligible = true` when `importNudgeShownAt` is null and the user has no instructions and no memories (A13) |
| `POST /memory/import-nudge/claim` | none | `MemoryImportNudgeClaimResponse { claimed }` | Atomically set `importNudgeShownAt = now()` where it is null (upsert the row if needed); `claimed = true` for the caller that set it, `false` otherwise |

- Use of memory: for `CHAT` conversations, `getAgentConfig` appends a section to the system prompt headed `## What you know about this user`, with the `instructions` paragraph and one bullet per memory. Omit it when both are empty (A14). Saved-agent and flow-step runs never receive user memory.
- `ap_remember { memory }` (executeAgentTool): add one fact. Reconcile with the same model call as `instruct` (so a conflicting fact replaces the old one), falling back to a plain de-duplicated append when no model is available. Return `{ saved: true }`. Honour the same limits.

### 4.10 Personalization (`/v1/agents/personalization`, replaces the stubs, plus the five RPCs)
Shared types: `ChatPersonalizationView`, `UpsertChatPersonalizationRequest`, `ChatPersonalizationStatus`, `ChatPersonalizationScope`, `PersonalizationProfile`, `PersonalizationUseCase`, `ChatPersonalizationProgressEvent`, `chatPersonalizationUtils`. Job: `ExecutePersonalizationResearchJobData` (worker job `execute-personalization-research.ts`, already MIT and registered). Websocket event: `WebsocketClientEvent.CHAT_PERSONALIZATION_PROGRESS`.

**View.** `GET /v1/agents/personalization` builds a `ChatPersonalizationView` from the company row (`userId IS NULL`) and the caller's row:
- No rows at all: `status = UNSET`, `personalStatus = UNSET`, `scope = company`, `useCases = []`, nulls elsewhere (the onboarding card asks when `shouldAskOnboarding`).
- Caller row `SKIPPED` or `DISMISSED_LEGACY`: `status = personalStatus` = that value, `useCases = []`, `profile = null` (the user opted out).
- Caller row `READY` (user-scope research done): `scope = user`, `status = READY`, `profile`/`useCases` from the caller row.
- Otherwise: `scope = company`; `status`, `profile`, `useCases` from the company row (when it is `READY` its cards show even while the caller's own research is `PENDING`/`RESEARCHING`); `personalStatus` = the caller row status (`UNSET` if none).
- `companyInput = company.domain ?? company.companyText`; `roleInput = caller.role`; `prefill = null` always (A15).
- A `PENDING`/`RESEARCHING` row whose `updated` is older than 10 minutes is reported (and saved) as `FAILED`, so a dead worker cannot keep the web polling forever (A16).

**`POST /v1/agents/personalization`** (`UpsertChatPersonalizationRequest { website?, role?, personalize }`) -> the view after the change.
- `personalize: false`: caller row = `SKIPPED` (create if needed); no job.
- `personalize: true` with `website` and/or `role`: normalise `website` (trim, strip scheme/path, lower-case; a value without a dot is stored in `companyText` instead of `domain`). Save `role` on the caller row. Upsert the company row: if it is not `READY`/`RESEARCHING`, or its `domain`/`companyText` changed, set it `PENDING` with a new `researchToken` and clear its `profile`/`useCases`, then enqueue a `scope: 'company'` job with `{ platformId, projectId: null, userId, website, companyText, role, prefillOnly: false, researchToken }`. Set the caller row `PENDING`.
- `personalize: true` with no `website`/`role` (the web's lazy upgrade, when the company is `READY`): if the caller row is not already `PENDING`/`RESEARCHING`/`READY`, set it `PENDING` with a new `researchToken` and enqueue a `scope: 'user'` job (`website`/`companyText` from the company row). If the company row is not `READY`, only record the intent (`PENDING`) and do nothing else.
- A platform whose name is not a personal default (`chatPersonalizationUtils.companyFromPlatformName`) may seed `companyText` for the company row on the first `personalize: true`.
- The job is queued like other agent jobs (`ONE_TIME`, `attempts: 1`).

**RPCs** (all fenced by `researchToken`: a call whose token differs from the stored row token is ignored):
- `getPersonalizationConfig({ platformId, userId, scope, researchToken })`: atomically claim the row for `scope` (company row or caller row) by `UPDATE ... SET status = 'RESEARCHING' WHERE status = 'PENDING' AND researchToken = :token`. On a lost claim return `{ claimed: false }`. On success return `{ claimed: true, credentials, modelId, fastModelId, user, platformName, website, companyText, role, companyProfile, webSearch }`:
  - `credentials`/`fastModelId`: the platform chat provider (`getChatProvider`, platform scope), `modelId` the `smart` model and `fastModelId` the `fast` model (`resolveModelId` in `chat-rpc-handlers.ts`); if no provider exists, mark the row `FAILED`, emit a done event and return `{ claimed: false }`;
  - `user`: `{ firstName, lastName, email }`; `platformName`: the platform name;
  - `website`/`companyText`/`role`: from the company and caller rows;
  - `companyProfile`: the company row's `profile` for `scope: 'user'`, else null;
  - `webSearch`: `aiToolConfigService.getEnabledTools().webSearch` (null when not configured).
- `sendPersonalizationProgress({ platformId, userId, scope, researchToken, phase, message })`: emit `CHAT_PERSONALIZATION_PROGRESS` `{ platformId, scope, phase, message, done: false }` to `websocketService.to(userId)`.
- `savePersonalizationResult({ platformId, userId, scope, researchToken, status, profile, useCases })`: validate `profile` with `PersonalizationProfile` and `useCases` with `z.array(PersonalizationUseCase)`; an invalid value forces `status = 'FAILED'`. Save status/profile/useCases and clear `researchToken`. Emit `CHAT_PERSONALIZATION_PROGRESS` `{ platformId, scope, phase: 'done', message, done: true, result: <the caller's view> }` to `userId`.
- `getPersonalizationPrefillConfig`: keep `{ email: null, apolloApiKey: null }`. `savePersonalizationPrefill`: emit a progress event carrying only `prefill` (no persistence). The prefill job (`prefillOnly: true`) is never enqueued in this fork (out of scope).
- No credits or billing are recorded for personalization.

### 4.11 Agent-run retention
- Add `SystemJobName.AGENT_RUN_RETENTION = 'agent-run-retention'` (with an empty data type in `common.ts`'s job-data map) and an hourly repeated job registered from `agents.feature.ts`, the same way `chat.feature.ts` registers `CHAT_STALE_SWEEP`.
- Handler: `executionDataRetention.sweep({ repo: () => conversationRepo(), alias: 'agent_conversation', scopeCondition: { condition: 'agent_conversation.source = :source', parameters: { source: AgentRunSource.FLOW_STEP } }, logLabel: 'agentRunRetention', log })`. The helper already applies the platform-wide `AP_EXECUTION_DATA_RETENTION_DAYS` and shorter per-project `executionDataRetentionDays`, 10 000 rows per pass. It has no caller today.
- Only `FLOW_STEP` rows are swept. Chat, agent test and builder conversations are user content and are never auto-deleted. Deleting a conversation cascades to its `agent_task` rows.
- The `idx_agent_conversation_flow_step_created` index exists for this query.

### 4.12 Audit events and side effects
- If the audit-logs feature is active, emit through `applicationEvents(log).sendUserEvent({ platformId, projectId, userId }, ...)`:
  - `agent.created`, `agent.updated`, `agent.deleted`, `agent.published` with `data: { agent: { id, displayName } }` (`AgentEventData`; the optional `publishedDigest` and `publishedToolNames` may be omitted). `agent.unpublished` is never emitted (there is no unpublish operation, A17).
  - `agent.action.executed` (`AgentActionEventData`) from `executePieceTool` and `executeFlowTool` for non-read actions (use `agentToolClassification.isReadOnlyActionCall`): `source` = the conversation's `AgentRunSource`, `conversation { id, source }`, `agent { id, displayName }` when set, `flow { id, runId }` for `FLOW_STEP`, `action` (`kind PIECE` with `pieceName`, `pieceDisplayName`, `actionName`, `displayName`; `kind FLOW` with `flowId`, `displayName`), `outcome` (`AgentActionOutcome`), `connection { externalId, label }` when a connection was used. Values passed to the action are never stored.
- Websocket: `CHAT_MESSAGE_CHUNK` (already done by `sendAgentEvent`), `TEST_STEP_PROGRESS` (4.6), `CHAT_PERSONALIZATION_PROGRESS` (4.10).
- `flowPublishHooks.set(...)` in `agents.feature.ts`: implement `assertReferencesResolve({ projectId, agentExternalIds, entityManager })`. For each distinct non-empty externalId, the agent must exist in the project, have `published != null` and `visibility = PROJECT`; otherwise throw 409 `VALIDATION` with `Agent <externalId> is not published in this project`. Leave `findMissingRequiredActions` as the default (the hook object must keep returning `null`, so wrap the existing default rather than replacing it, or set only the first function if the factory allows partial overrides; check `hooksFactory`). Publishing a flow that references a missing or unpublished agent is therefore refused.
- Platform-user deletion: `agent.ownerId` has no ON DELETE action, so hard-deleting a user who owns agents would fail with an FK error. The hard-delete job of the platform-projects-users feature must first reassign the user's agents to the project's owner (A18).

### 4.13 Permissions summary
| Action | Needs |
| --- | --- |
| list / read an agent | `READ_AGENT` in its project and `canSee` |
| create / update / publish / use `ap_*_agent` mutators | `WRITE_AGENT` in the project; `visibility` and shares: owner or project admin |
| move / delete | owner or project admin, plus `WRITE_AGENT` (and, for move, `WRITE_AGENT` in the target) |
| agent run history | `READ_AGENT` in the project |
| chat with an agent (`AGENT` conversation) | chat enabled, `READ_AGENT`, `canSee` |
| builder conversation | chat enabled, `WRITE_AGENT`, `canSee` |
| memory and personalization | any signed-in non-embedded user with chat enabled; own data only |
| `POST /v1/agents/runs` | engine token of the flow's project |

Roles map from `rolePermissions`: ADMIN and EDITOR can write agents, VIEWER can only read.

### 4.14 Error codes
| Situation | Code (HTTP) |
| --- | --- |
| Plan lacks agents, or chat gate | `FEATURE_DISABLED` (402) |
| Agent, run, conversation, folder, file not found or not visible | `ENTITY_NOT_FOUND` (404) |
| Not owner/admin for move, delete, visibility | `PERMISSION_DENIED` (403) |
| Business rule: unpublishable draft, flows still use the agent, shares not members, unpublished or restricted agent run from a flow, invalid memory edit, builder without `agentId` | `VALIDATION` (409) |
| No usable chat provider | `ENTITY_NOT_FOUND` with `entityType: 'ChatAiProvider'` (404) |
| ACTIVEPIECES provider out of credits | `AI_CREDIT_LIMIT_EXCEEDED` (402) |
| Stale run on an RPC | `AGENT_RUN_SUPERSEDED` (not mapped in `error-handler.ts`; the worker reads the code from the RPC error, no HTTP status is involved) |
| Engine route called by a user | 401/403 (existing principal check) |

## 5. Tests used as spec
- Integration tests (must pass):
  - `test/integration/ce/agent/agent-run-endpoint.test.ts`: all three cases (inline tools run returns 200 and `conversationId`; a USER principal is refused; explicit provider and model).
  - `test/integration/cloud/agent/chat-follows-plan.test.ts`: copy to `test/integration/ce/oss-ee/agent/` per the orchestrator decision, keeping assertions. The third case needs `POST /v1/agents` with the exact body in the test, `GET /v1/agents/conversations/runs?projectId&agentId` returning 200 with `chatEnabled: false`, and `GET /v1/agents/conversations` returning 402.
  - `test/integration/cloud/mcp/mcp-in-app-chat-access.test.ts` and `mcp-analytics.test.ts`: must keep working (`POST /v1/agents/conversations {}` and the `agent_conversation` table).
- Unit tests used only as behaviour hints: `test/unit/app/agents/mcp-tool-validator.test.ts` (MIT code, unchanged), `test/unit/app/flows/flow-version/migrate-v22-agent-step-to-thin-client.test.ts` (pinned connection format).
- New tests the implementer must add (no existing coverage), under `test/integration/ce/oss-ee/agent/`:
  - CRUD: create blank agent, list (search, sort, project filter, restricted agent hidden from a non-shared member), get with and without `includeUsage`, update with and without `goLive`, unpublishable draft gives 409, delete refused while a published flow references the agent, move preview and move.
  - `POST /v1/agents/runs` with `agentId` (unpublished: 409; restricted: 409; missing: 404; published: 200 and a job is enqueued with the agent's published tools) and idempotency on the same `(flowRunId, waitpointId)`.
  - `resumeFlowStep`: resumes the waitpoint with the output as body; second call is a no-op; a missing flow run does not throw.
  - `updateFlowStepProgress` ordering by `sequence`.
  - `beginAgentTask` / `finishAgentTask` (4.15): claim and fencing.
  - Memory: round trip, three-way edit merge, import-nudge claim is single-winner.
  - Personalization: view states, upsert enqueues one job, token-fenced result save.
  - Retention: a `FLOW_STEP` row older than the window is deleted, a `CHAT` row of the same age is not.
  - Stale sweep: a stale `FLOW_STEP` conversation becomes `ERROR` and resumes its waitpoint with a `FAILED` result.

### 4.15 Agent tasks RPCs (`beginAgentTask`, `finishAgentTask`)
Used by `ap_run_task` / `ap_deep_research` sub-agents in the worker (`task-subagent-tools.ts`).

**`beginAgentTask({ platformId, conversationId, title, taskId? })` -> `{ taskId, claimId, messages }`**
- The conversation must exist in `platformId` (else 404). The conversation's project is copied to the task.
- `taskId` absent: insert an `agent_task` (`status = RUNNING`, `messages = []`, `artifacts = []`, new `claimId`) and return `messages: []`.
- `taskId` given (continue a task from earlier in the same conversation): load the task by `(id, platformId, conversationId)`; not found gives 404. A task already `RUNNING` with a live claim gives 409 `VALIDATION` (A19). Otherwise set `status = RUNNING`, issue a new `claimId`, keep the stored `messages` and return them (the worker appends the new brief to them). `title` of a continued task is not changed.
- `claimId` is a fresh `apId()` stored on the row; it is the fencing token.

**`finishAgentTask({ platformId, conversationId, taskId, claimId, status, messages, summary, artifacts })`**
- `status` is `DONE`, `BLOCKED` or `FAILED` (maps onto `SubagentTaskStatus`).
- Update `WHERE id = :taskId AND platformId AND conversationId AND claimId = :claimId`. When no row matches (a newer claim took over, or the task is gone) do nothing and return (the worker's retry then also no-ops). Store `status`, `messages` (validated as an array of records), `summary`, `artifacts` (`SubagentTaskArtifact[]`), and clear `claimId`.
- `messages` are model messages and can be large; store as sent.

The `SUBAGENT_PROGRESS` events already flow through `sendAgentEvent`.

## 6. Open questions and assumptions
Where the MIT sources were silent, and what was chosen:

- **A1 Principals.** Agent CRUD accepts `USER` only (no API keys or service principals), since an agent needs an owner user. The shared schemas do not say.
- **A2 404 vs 403 for invisible agents.** A restricted agent the caller cannot see answers 404 to avoid revealing it exists. The docs only say restricted agents show a lock for those who can see them.
- **A3 `RunAgentRequest` location.** No shared schema exists for `POST /v1/agents/runs`. The body is derived from the piece (`run-agent.ts`) and the test. It lives in the API unless the orchestrator wants it in `packages/core/shared` (that needs a shared version bump).
- **A4 Owner of a flow-step conversation.** `conversation.userId` is NOT NULL, but the engine has no user. Chosen: the project owner. Effect: tools run with that user's permissions through the internal MCP token (flow steps get `mcpCredentials: null`, so only the configured tools apply).
- **A5 Dropped flow tools.** A configured FLOW tool whose flow is missing, disabled, unpublished or has no MCP trigger is dropped with a warning instead of failing the run. The worker cannot represent an unresolved flow tool.
- **A6 Idempotent `POST /runs`.** Not required by the contract. Chosen to avoid two runs for one waitpoint on a retried HTTP call. Drop it if it conflicts with a retry-on-failure policy in the engine.
- **A7 Builder conversations.** No web caller passes `builder: true` in this tree and `AGENT_BUILDER` has no skills surface. Chosen: it edits the agent through the agent tools, draft only (the builder prompt tells the model the person publishes), runs in `TESTING`, and is not listed.
- **A8 Run fencing.** Today `fence()` silently ignores a stale `runId`. The worker documents `AGENT_RUN_SUPERSEDED` as the signal to exit quietly, so the RPCs `getAgentConfig`, `saveAgentMessages`, `updateAgentProgress` and `heartbeatAgentConversation` should throw it for a stale `runId`. Existing chat tests that rely on the silent behaviour (`test/integration/ce/oss-ee/chat/chat.test.ts`) must be checked and adapted if they assert it.
- **A9 Task prompt for chat.** `chat-subagents-note.md` and `task-subagent-prompt.md` ship in `assets/prompts` but no MIT code loads them. Chosen: load both for `CHAT` only. The task prompt is filled with `PROJECT_LIST` and `PROJECT_CONTEXT`.
- **A10 Stale flow-step recovery.** The worker's comment says a lost config response is left to "the redelivered copy or the stale sweep". The sweep behaviour for `FLOW_STEP` (ERROR plus resume with a failed result) is inferred from that.
- **A11 Memory three-way edit.** The meaning of `memories.next` and `memories.base` is inferred from the names (client-side optimistic concurrency).
- **A12 Memory limits.** 200 items, 1000 characters each: chosen by the spec author, not from a source.
- **A13 Import-nudge eligibility.** The column `importNudgeShownAt` and the two routes exist; the eligibility rule is a guess (never shown and nothing saved).
- **A14 Memory in prompts.** Where memory is injected is not documented. Chosen: append a section to the `CHAT` system prompt only.
- **A15 Prefill.** `PersonalizationPrefill` needs a third-party key (`apolloApiKey`); not provided in a self-hosted install, so it stays null and the prefill job is never enqueued.
- **A16 Personalization staleness window.** 10 minutes, chosen by the spec author.
- **A17 No unpublish.** `UpdateAgentRequest` has no way to unpublish and no route does. `agent.unpublished` is defined in shared but not emitted.
- **A18 User deletion and `agent.ownerId`.** The FK has no cascade. The platform-projects-users hard-delete flow was not re-read for this spec; the implementer must verify with an integration test that deleting a user who owns agents works, and reassign the agents to the project owner if needed.
- **A19 Task continue while running.** Refusing a continue of a still-`RUNNING` task is a guess; the worker only continues finished tasks.
- **A20 Move conflicts.** Re-issuing a new `externalId` when the target has the same one is chosen so the unique index `idx_agent_project_external_id` is never violated.
- **A21 List defaults.** Default `limit` 20 and default sort `UPDATED` are chosen; the web always sends both.
- **A22 `executePieceTool` input inference.** The old engine operation `EXECUTE_TOOL` (`ExecuteToolOperation` in `core-execution`) has no handler in `packages/server/engine` today, so the inference of inputs from `instruction` is specified here at behaviour level only (4.7). The implementer may reuse `ap_get_piece_props` / `property-chain-resolver` helpers to build the property schema.
- **A23 `.agents/features/agents.md`.** Not present in this tree, so no maintainer feature note was available; docs and the web were used instead.
- **Out of scope (no-ops):** billing and credit enforcement beyond the existing chat check, `aiCredits` accounting, the cloud rollout funnel, console analytics sync, templates and project-release serialization of agents (no agent state exists in `ProjectState`).

## 7. Implementation notes (added after implementation)
Files created, where the implementation diverged from the spec, and why.

### Part A (entities, CRUD, runs, history, retention)
- Files: `oss-ee/agents/{agents.entities, agent-access, agent.service, agent.controller, agent-flow-tools, agent-run.service, agent-runs.controller, agent-retention, agents.module, agents.feature}.ts`. `user_memory` and `chat_personalization` entities live in `chat/chat.entities.ts` (with the `agent_conversation` FK to `agent` and the three partial indexes).
- `agentService(log).getVisibleOrThrow` (404 when not visible, per A2) and `agentFlowTools.resolveFlowTools` are the reusable APIs for the chat side (`ap_*_agent` tools, `startTurn` for `AGENT`).
- Mounting: `ossEeAgentsModule` registers the CRUD + run-history plugin (gated by `agentsEnabled`, USER principals only) and the `POST /v1/agents/runs` plugin (ungated, engine only) as siblings of the chat plugin under `/v1/agents`. `agentRunController` is not added to `app/agents/agents-module.ts`; it is mounted from oss-ee.
- Retention: no separate `AGENT_RUN_RETENTION` system job. `agentRunRetention.sweep` is called from the hourly `FILE_CLEANUP_TRIGGER` handler in `file/file.module.ts` (the task asked for that wiring).
- `NAME` sort orders by `displayName` (case-sensitive column order), not `lower(displayName)`, because the paginator can only cursor on real columns.
- List resolves the caller's role per accessible project (one lookup each), not in a single query.
- Restricted agents are visible to owner, shared users and project admins (privileged platform users or holders of `WRITE_PROJECT_MEMBER`); platform-privileged users are treated as project admins everywhere.
- `goLive` defaults to publishing the draft even when only row fields change, as specced; a blank-instructions agent therefore needs `goLive: false` for any update.
- Not done in Part A: 4.4 conversation variants (`agentId`/`builder`, list filter, `reconnectOnly`), stale `FLOW_STEP` recovery in the sweep, A18 user-deletion reassignment of agents.
- Tests: `test/integration/ce/oss-ee/agents/{agents, agent-runs}.test.ts`, and `test/integration/ce/agent/agent-run-endpoint.test.ts` is un-skipped. In tests the plan must set `agentsEnabled: true` (default mock plan has it off).

### Part B (chat side: RPCs, memory, personalization, fencing, sweep, agent tools)
- Files (all `oss-ee/chat/`): `chat-agent-config.ts` (getAgentConfig for all four `AgentRunSource`s), `chat-agent-actions.ts` (executePieceTool, executeFlowTool, executeKnowledgeBaseTool), `chat-agent-tasks.ts` (begin/finishAgentTask), `chat-agent-surface-tools.ts` (`ap_*_agent`, `ap_remember`), `chat-flow-step.ts` (progress, resume, stale release), `chat-memory.ts`, `chat-personalization.ts`, `chat-models.ts` (tier mapping moved out of the handlers), `chat-db.ts`. Entities `user_memory` and `chat_personalization` live in `chat.entities.ts`. 4.4 (agent/builder conversations, `agentId` list filter, `reconnectOnly`, `startTurn` agent fields) was done here too because Part A left it.
- Row ids in the conversation: `conversation.source` is authoritative over the job's `source`, including for `executeAgentTool` dispatch.
- Fencing (A8): `getAgentConfig`, `updateAgentProgress`, `heartbeatAgentConversation`, `updateProjectContext`, the piece/flow/KB tool RPCs throw `AGENT_RUN_SUPERSEDED` when `runId` differs from `activeRunId`. `saveAgentMessages` also throws on a different non-null `activeRunId`, but treats a `null` `activeRunId` as an already-finished run and no-ops (a retried save after a lost response must not look superseded; the worker would exit without releasing a flow step). Existing chat tests did not assert the old silent behaviour and still pass.
- `saveAgentMessages`: `failure.userMessage` (sent only when the config never loaded) is appended to the stored transcript if the last stored message is not already a user message, so the failed turn keeps the user's text. `failure.message` and `answeredBy` are accepted and not persisted.
- Model selection (4.5 step 3): request tier, conversation tier, agent tier; then explicit provider (request, agent config) with `providerConfigId` from request, conversation or agent; a conversation `providerConfigId` without a provider resolves through `findKeyConfig`; then, unless `conversation.modelName` is a legacy tier name, the platform default tier (only if it has readable candidates); finally the chat provider. `AGENT`/`AGENT_BUILDER` also read model fields from the agent draft as a fallback, `FLOW_STEP` from the published config. A `FLOW_STEP` agent that is no longer published fails with `VALIDATION`.
- Explicit-provider runs report tier id `custom` with `thinkingBudget` 0. Without `modelName` the `smart` mapping is used.
- System prompts: `CHAT` = chat prompt + `chat-subagents-note.md` + memory section + a company section from a READY personalization profile (A14). `AGENT` = draft instructions + the session note. `AGENT_BUILDER` = builder prompt with a plain-text agent state. `FLOW_STEP` = published instructions, or for inline runs a one-line brief carrying the instruction. No extra tool/approval text is added for `AGENT`: the worker supplies its own tool rules (A9 note loaded for `CHAT` only).
- `mcpCredentials`: `AGENT`/`AGENT_BUILDER` use the platform MCP URL with a token scoped to the agent's project; `FLOW_STEP` null.
- Stale sweep (A10): `FLOW_STEP` rows are excluded from the generic `IDLE` update; they are claimed one by one (`status` back to `ERROR`, `activeRunId` null) and the waitpoint is released with `{ prompt: <title>, steps: [], status: 'FAILED', failure: 'The agent run stopped unexpectedly' }`. Read-time recovery (`recoverIfStale`) leaves `FLOW_STEP` rows alone and relies on the one-minute sweep.
- PGlite reports no `affected` count for a plain `update`, so every claim (nudge, personalization, tasks, sweep) counts rows through `UPDATE ... RETURNING id` (`chatDb.updateAndCount`).
- `executePieceTool`: input inference is one `generateText` call that returns a JSON object limited to the agent-decided properties; the action then goes through `executePieceActionRun`, which does the schema validation. A model failure, an unresolvable pinned connection, or a missing pin on an action that needs auth give a failure result, never a throw. `agent.action.executed` is emitted for non-read actions only, with `connection` when one was used; `flow.id` comes from the flow run row.
- `__action_read_only` always answers `null` (pieces declare no read-only metadata; the worker then falls back to name classification). `__action_requires_auth` is `piece has auth && action.requireAuth`.
- `ap_*_agent`: reuse `agentService.getVisibleOrThrow/create/update`, so permissions, sharing checks and audit events match the REST routes. `ap_list_agents` calls the list once per accessible project (50 each) and reads draft/published for `hasUnpublishedChanges`. `ap_add_agent_tool` stores the exact latest registry version (no `~`). `ap_remember` is only for `CHAT` conversations. `AGENT_BUILDER` ignores `publish`.
- Memory: the model call uses the platform chat provider's `fast` model. `import` replaces nothing: instructions are appended on a new line when some already exist, memories are merged case-insensitively. `remember` falls back to a plain append when the model call fails for any reason.
- Personalization: a first `personalize: true` with input queues only the company job and leaves the caller row `PENDING` with no token ("waiting for the company"); the lazy upgrade (no input) then queues the user job once the company is `READY`. A `FAILED` company result also fails a waiting caller row. Rows `PENDING`/`RESEARCHING` for over 10 minutes read as `FAILED`. `sendPersonalizationProgress` and `savePersonalizationResult` ignore a token that does not match the stored row.
- `beginAgentTask` continuing a task: refused only when the task is `RUNNING` with a live claim; the claim swap is atomic.
- Job queue: `EXECUTE_PERSONALIZATION_RESEARCH` joins the `attempts: 1` job types.
- Not done: A18 (user-deletion reassignment of agents).
- Tests: `test/integration/ce/oss-ee/chat/{chat-memory, chat-personalization, chat-agent-rpc, chat-agent-tools}.test.ts`.
