# Spec: gaps-agents-ai (tag integration-test gaps for agents, chat and AI plan gates)

## 1. Feature
- Feature: closes the 36 failing tests of the tag's own MIT integration tests under `test/integration/ee/agent` and `test/integration/ee/ai-*` against the `oss-ee` implementation. Builds on `specs/agents.md` (saved agents) and `specs/chat.md`; where this spec contradicts `agents.md` this spec wins (section 6, items G1 to G3).
- Author (agent / feature name): spec agent: gaps-agents-ai
- Date: 2026-12-08
- Base commit SHA: `831fd7ff166e5eeead26a8d455b04c3ac139642b` (branch `feat/oss-ee-clean-room`, clean tree). Failing list: `packages/server/api/tmp/tip-failures.txt`.
- Scope verdict: 36 failing tests, 36 IN-SCOPE, 0 OUT-OF-SCOPE. The four plan-gate files look like billing but are not (4.6).
- No migrations, no new entities, no new env vars (zero-setup rule).

## 2. Sources consulted
All reads at `831fd7ff166e`. "(run)" means I also ran the file with `AP_EDITION=ee` against my own Redis to see the current failure.

| Path | Commit SHA | Contribution |
| --- | --- | --- |
| packages/server/api/tmp/tip-failures.txt (grep for `ee/agent`, `ee/ai-`) | 831fd7ff166 | The 36 failing test names |
| packages/server/api/src/app/oss-ee/{SPEC_TEMPLATE.md, specs/agents.md, specs/platform-lifecycle.md (head)} | 831fd7ff166 | Template, style, existing decisions (A17 "no unpublish", missing agent 404) |
| packages/server/api/test/integration/ee/agent/{agent-connection-repair, agent-credit-gate, agent-run-link, memory-import-nudge}.test.ts (run) | 831fd7ff166 | The binding assertions |
| packages/server/api/test/integration/ee/ai-provider/{ai-center-public-api, ai-provider-plan, platform-model-tier-plan}.test.ts (run), test/integration/ee/ai-usage/ai-usage-plan.test.ts (run) | 831fd7ff166 | The binding assertions |
| packages/server/api/test/helpers/test-context.ts (lines 85-175) | 831fd7ff166 | `ctx.post(url)` with no body sends no body and no content-type; `/api` prefix; plan overrides are written to the plan row |
| packages/server/api/src/app/oss-ee/agents/{agent.controller, agent.service, agent-run.service, agent-runs.controller, agent-access, agent-flow-tools (name), agents.module (name)}.ts | 831fd7ff166 | Current CRUD, `update` with `goLive`, `delete`/`move` guards, `agentRunService.start`, `RunAgentRequest`, error messages |
| packages/server/api/src/app/oss-ee/chat/{chat.controller, chat.service (lines 225-365), chat-tools (lines 98-160, 330-392), chat-memory, chat-db, chat.entities (user_memory)}.ts | 831fd7ff166 | Connection picker route, `pinnedConnectionExternalId`, `send`, `assertChatProviderUsable`, `resolveTargetProject`, nudge eligibility and claim |
| packages/server/api/src/app/oss-ee/authorization/*.ts, oss-ee/platform/platform-plan.service.ts | 831fd7ff166 | `platformMustHaveFeatureEnabled` shape, Community default plan (`aiProvidersEnabled: true`), plan row is the source of truth |
| packages/server/api/src/app/ai/{ai-provider.module, ai-provider-controller, ai-provider-service (lines 190-215, 255-300, 405-425), platform-model-tier.module, platform-model-tier-controller, ai-tool-config.module, ai-key-scope}.ts, ai/usage/{ai-usage.module, ai-usage.controller}.ts | 831fd7ff166 | MIT code already calls `assertAiProvidersPlan` on the gated routes; the method is a stub; the managed-key update early return |
| packages/server/api/src/app/flows/flow-version/flow-version.service.ts (lines 1-40), flows/flow-run/flow-run-service (names), waitpoints/{waitpoint-types, waitpoint-service (names)}.ts, helper/error-handler.ts (grep) | 831fd7ff166 | `publishedFlowsUsingAgent`, `WaitpointStatus`, `findByIdAndFlowRunId`, status map (`VALIDATION` 409, `FEATURE_DISABLED` 402) |
| packages/server/api/src/app/database/redis-connections.ts (grep) | 831fd7ff166 | `redisConnections.useExisting`, `distributedStore` |
| packages/core/utils/src/lib/permission.ts (grep), core/shared/src/lib/ee/authn/access-control-list.ts (grep), core/shared/src/lib/ee/agent/index.ts (grep `builder`), core/shared/src/lib/ee/audit-events/index.ts (grep `AGENT_`), core/shared/src/lib/management/project/project.ts (grep `sensitive`) | 831fd7ff166 | `PUBLISH_SENSITIVE_FLOW_ACCESS` (Admin only among default roles), `CreateAgentConversationRequest.builder`, `AGENT_UNPUBLISHED` exists, `Project.sensitive` |
| packages/core/execution/src/lib/workers/{job-data, worker-contract}.ts (grep), core/execution/src/lib/flows/util/flow-structure-util.ts (lines 150-290) | 831fd7ff166 | `AgentRunSource`, `AgentPromptOverride = { system?, ... }`, `flowStructureUtil.getAllSteps`, `isAgentPiece`, `extractAgentIds` |
| packages/core/piece-types/src/lib/agents.ts (grep) | 831fd7ff166 | `AGENT_STEP_TIMEOUT_MS = 3 * 60 * 60 * 1000` |
| packages/pieces/community/ai/src/lib/actions/agents/run-agent.ts (lines 95-150) | 831fd7ff166 | The only caller of `POST /v1/agents/runs`: sends `agentId` alone for a linked step, never tools |
| packages/web/src/features/agents/api/agents.ts (grep) | 831fd7ff166 | Web only uses `POST /v1/agents/:id` for publish; no caller of `/publish` or `/unpublish` |
| packages/web/src/features/flow-approvals/hooks/flow-approvals-hooks.ts (lines 55-100) | 831fd7ff166 | `PUBLISH_SENSITIVE_FLOW_ACCESS` and `project.sensitive` are the approval concept in the UI |
| docs/agents/in-flows.mdx | 831fd7ff166 | Statements: flows run the published agent; a published flow blocks delete and move |

## 3. Excluded sources
No file under `packages/server/api/src/app/ee/**` or `packages/ee/**` was opened, listed, or viewed through git history.

Accidental exposure (none displayed): three recursive `grep -rn/-rln` commands (searching for `assertAiProvidersPlan|aiProvidersEnabled`, and for `PUBLISH_SENSITIVE_FLOW_ACCESS` across `core server/api/src server/api/test web/src docs`) were run over directories that contain `src/app/ee`. Each was piped through `grep -v "src/app/ee/"`, so no line from the licensed tree reached my output, and no EE path or symbol was seen. Per the strict rule this is a content scan of the EE tree by the tool, so it is recorded here; no result was used.

EE symbols seen only in import lines of MIT files: none new.

Method: contract reconstructed from the tests, the MIT code, shared schemas, the web client, the piece and the docs. Where those were silent the choice is in section 6.

## 4. Behavioural spec

### 4.0 Verdict table (all 36 failing tests)

| # | File | Test | Verdict | Section |
| --- | --- | --- | --- | --- |
| 1 | agent-connection-repair | narrows the account the agent actually runs on, which is the draft one | IN | 4.1 (needs `/publish`, 4.2) |
| 2 | agent-connection-repair | never offers a lookalike account from another project, since externalId is not unique | IN | 4.1 |
| 3 | agent-connection-repair | leaves the builder the full picker, because pinning an account is what it is for | IN | 4.1 |
| 4 | agent-credit-gate | rejects a projectless conversation whose adopted project is excluded, rather than resolving platform-wide | IN | 4.4 |
| 5 to 30 | agent-run-link | 26 tests | IN | 4.2, 4.3 (table in 4.3.5) |
| 31 | memory-import-nudge | is not offered before the first chat or once there is a second one | IN | 4.5 |
| 32 | memory-import-nudge | is not offered or claimable when the user already has memory | IN | 4.5 |
| 33 | ai-center-public-api | keeps the ai providers plan gate for api keys | IN | 4.6 |
| 34 | ai-provider-plan | refuses creating and updating keys but still deletes them when the plan has no AI providers | IN | 4.6 |
| 35 | platform-model-tier-plan | blocks writes but keeps reads when the plan has no AI providers | IN | 4.6 |
| 36 | ai-usage-plan | refuses every usage view when the plan has no AI providers | IN | 4.6 |

Verdict: 36 IN-SCOPE, 0 OUT-OF-SCOPE. Reasoning for the AI plan gates in 4.6; none of the 36 depends on credits, Stripe or a managed key being present.

### 4.1 Connection picker: `GET /v1/agents/conversations/:id/connections?pieceName=`
Already exists in `oss-ee/chat/chat.controller.ts`. Response `{ connections: ConnectionOption[], reconnectOnly: boolean }`, `ConnectionOption = { label, project, externalId, projectId, status }`. Security unchanged (`publicPlatform([USER])`, owner of the conversation only). Three changes, in `pinnedConnectionExternalId` and the handler:

1. **Builder conversations get the full picker** (test 3). If `conversation.source === AgentRunSource.AGENT_BUILDER` (created with `{ agentId, builder: true }`), there is no pin: return `{ connections: <full list>, reconnectOnly: false }` even though `agentId` is set. Assertion: `reconnectOnly` is false and `connections.length > 1` (agent pinned one gmail account, a second exists in the project).
2. **A pin is scoped to the agent's own project** (test 2). `externalId` is unique only per project. When the conversation is a saved-agent conversation (`source === AGENT`, `agentId` set) and the agent's draft pins an account for `pieceName`, `connections` must contain only the connection whose `externalId` equals the pin AND that belongs to the agent's project (`connection.projectIds` contains `agent.projectId`); the returned `projectId` is `agent.projectId`. Implement by listing `appConnectionService.list({ projectId: agent.projectId, platformId, pieceNames: [piece], externalIds: [pin], ... })` instead of filtering the cross-project cached list. Assertion: `connections` has length 1 and `connections[0].projectId === ctx.project.id`, while a same-`externalId` connection exists in a second project the user is also a member of. A chat conversation (no agent) still sees both (`length > 1`, currently passing).
3. **Deleted pin stays "gone"**: a pin whose connection does not exist yields `{ connections: [], reconnectOnly: true }` (already passing; keep).

Unchanged and passing, keep: pin read from the agent **draft** (the config the conversation runs on), template pins `{{connections['x']}}` unwrapped with `connectionTemplate.unwrapExternalId`, only the asked piece is narrowed (other pieces `reconnectOnly: false`), no pin on the tool gives `reconnectOnly: false`, second read equals the first.

Test 1 ("narrows ... the draft one") fails only because it calls `POST /v1/agents/:id/publish` (404 today). The picker itself already reads the draft. It needs 4.2 only.

### 4.2 Publish and unpublish endpoints (new)

| Method, path | securityAccess | Request | Response | Notes |
| --- | --- | --- | --- | --- |
| `POST /v1/agents/:id/publish` | `project([USER], WRITE_AGENT, TABLE agent)` (same as update) | none (`ctx.post(url)` sends no body, so declare no body schema) | 200 `Agent` | Publishes the stored draft: `published = draft` |
| `POST /v1/agents/:id/unpublish` | same | none | 200 `Agent` | `published = null`. Idempotent when already unpublished |

Mount them in `agent.controller.ts` (the `/v1/agents` plugin, plan gate `agentsEnabled` as the sibling routes). They are API-only: no web call site (the web Publish button keeps using `POST /v1/agents/:id` with no `goLive`). Static suffix, so no clash with `/:id/move`.

**One publish guard, shared by `/publish` and by `POST /v1/agents/:id` whenever it publishes** (`goLive !== false`, including an explicit `goLive: true`). It runs after the visibility check and before any write, on the config that would be published (`request.draft ?? agent.draft`). Failures are `ErrorCode.VALIDATION` (409) with these message substrings (tests do `JSON.stringify(body).toContain(...)`):

| Order | Condition | Message must contain |
| --- | --- | --- |
| 1 | `!agentUtils.isPublishable(draft)` | `Add instructions before publishing` (existing) |
| 2 | `draft.providerConfigId` non-null and `draft.provider` null | `without naming its provider` (for example "This agent pins an AI key without naming its provider, so no run could resolve it") |
| 3 | `project.sensitive` AND the agent is run by a published flow (`publishedFlowsUsingAgent({ projectId, agentExternalId, nameLimit }).total > 0`) AND the caller's project role lacks `Permission.PUBLISH_SENSITIVE_FLOW_ACCESS` | `needs approval` (for example "A published flow runs this agent in a sensitive project, so publishing it needs approval from someone who can publish sensitive flows") |

Evidence: `will not publish an agent that pins a key without naming its provider` (agent created with `provider: null, providerConfigId: <id>`, create must still 201, only publish refuses). `cannot be republished by someone who cannot publish sensitive flows`: project `sensitive: true`, a published flow (`flow.publishedVersionId` set, version `agentIds: [agent.externalId]`) runs the agent; an EDITOR calling `/publish` AND `POST /v1/agents/:id { draft, goLive: true }` both get 409; the second assertion does not check the text. `is still publishable by someone who can publish sensitive flows`: the project owner (Admin, holds the permission) gets 200. `is publishable by an editor while no published flow runs it`: editor 200 on a sensitive project when nothing publishes the flow. The rule applies to every publishing call, even when the draft equals the published copy (the test republishes an unchanged draft). Permission is taken from the caller's project role (`access.permissions`, already resolved by `agentAccess.resolve`); `PUBLISH_SENSITIVE_FLOW_ACCESS` is in the Admin default role only. The plan flag `environmentsEnabled` is not checked (always true on Community, see 6, G5).

`unpublish` refuses with 409 `VALIDATION` when `publishedFlowsUsingAgent.total > 0`, message from 4.3.4. On success emit `ApplicationEventName.AGENT_UNPUBLISHED` (`AgentEventData`, same call as `agent.published`) and `agent.updated` is NOT emitted. `publish` emits `agent.updated` + `agent.published` exactly as `update` does today.

### 4.3 `POST /v1/agents/runs` for a linked flow step (changes to `agent-run.service.ts` and `RunAgentRequest`)
Caller: the Run Agent piece, engine token (`securityAccess.engine()`, unchanged). Linked step body: `{ instruction, flowRunId, waitpointId, agentId }` (the piece sends no tools with an `agentId`). Inline body unchanged and still works (tests that must keep passing: still runs a step with its own tools, MCP tool sent to worker, unlinked step keeps its own config, `promptOverride` undefined).

#### 4.3.1 Schema
`agentId` becomes `ApId` optional (`z.optional(ApId)`), so a 5000-character string is a schema error: 400 (test `rejects an agent id that is not an id at all`, today 404). Keep every other field.

#### 4.3.2 Validation order for a request with `agentId` (each failure is `VALIDATION`, 409, unless noted; nothing is written or claimed before step 7)
1. `request.tools.length > 0`: message contains `ambiguous` (e.g. "This step links an agent and carries its own tools, so it is ambiguous which to run"). Evidence: `refuses a step that both links an agent and carries its own tools`. Provider, model and `maxSteps` on the request are ignored, not refused (`runs the agent's own model, not the one left on the step`: linked 200 with `provider: ANTHROPIC` on the step while the agent's published config is OPENAI/gpt-5).
2. Plan gate `agentsEnabled` (existing `FEATURE_DISABLED` 402).
3. Load the waitpoint with `waitpointService(log).findByIdAndFlowRunId({ waitpointId, flowRunId, projectId })`, the flow run (`flowRunService.getOne({ id: flowRunId, projectId })`) and its version (`flowRun.flowVersionId`). Any missing: 404 `ENTITY_NOT_FOUND` (entityType `waitpoint` / `flow_run` / `flow_version`). Project always comes from the engine principal, never the body.
4. Resolve the step from the waitpoint, never from the request (`takes the step from the waitpoint, so naming another step in the request changes nothing`; the extra `stepName` body key is ignored, so `RunAgentRequest` stays non-strict). `steps = flowStructureUtil.getAllSteps(version.trigger).filter((step) => step.name === waitpoint.stepName)`. `agentIds = unique(steps.filter(flowStructureUtil.isAgentPiece).map((step) => step.settings.input[AgentPieceProps.AGENT_ID]).filter(non-empty))`.
   - `agentIds.length > 1`: message contains `ambiguous` (two steps share the paused name and name different agents).
   - `!agentIds.includes(request.agentId)`: message contains `did not name that agent` (e.g. "The flow version running this step did not name that agent"). Covers: version names no agent (`agentIds: []`, step input has no `agentId`), the agent belongs to a sibling step (`step_2`) while the waitpoint names `step_1`, and the id sits on a step that is not the AI piece agent action (a CODE step with `input.agentId`). Same-name steps naming the same agent give `agentIds.length === 1`: allowed (`runs when two steps share the paused name but name the same agent`).
   - The check mirrors `flowStructureUtil.extractAgentIds`, which the delete guard uses, so run and delete agree. `flow_version.agentIds` is not consulted.
5. `waitpoint.status !== WaitpointStatus.PENDING`: message contains `already had its agent run`. Evidence: first start 200, test sets the waitpoint `COMPLETED`, replay 409. This runs BEFORE the claim in step 7.
6. Load the agent by `(projectId, externalId)`:
   - not found in this project, or `visibility === RESTRICTED`: message contains `not available to this project` (e.g. "This agent is not available to this project"). A real external id from another project and a restricted agent both land here, as 409 (not 404). Evidence: `refuses an agent from another project, even with a real external id`, `refuses an agent the project cannot all see`.
   - `published == null`: message contains `Publish` (e.g. "This agent has not been published yet. Publish it first."). Evidence: `says to publish it first`.
   - The run config is `agent.published`, never `draft` (`runs the published agent, not the draft`: the draft row is rewritten to an unknown provider and the run still starts).
7. **Claim**: `SET agent-run-claim:<waitpointId> 1 NX EX <ttl>` on the shared Redis (`redisConnections.useExisting()`, the raw key, because the test reads `redis.ttl('agent-run-claim:' + waitpointId)`). `ttl = AGENT_STEP_TIMEOUT_MS / 1000 + 3600` seconds (must be strictly greater than `AGENT_STEP_TIMEOUT_MS / 1000`; the waitpoint gives up at that mark, a late retry must still be refused). If the key already exists: 409 `VALIDATION`, message contains `already starting` (e.g. "An agent run for this step is already starting"), and no second job is enqueued. If anything after the claim throws (model selection, job enqueue), `DEL` the key and rethrow, so the corrected retry runs. A refusal in steps 1 to 6 never claims (`holds nothing back when the start was refused`: refused with 409 because unpublished, then published, then the same waitpoint starts with 200).
8. Select the model and tools from `agent.published` exactly as today (`selectModel`, `resolveFlowTools`), save the conversation, enqueue the job.

The existing "return the conversation that already exists for `(flowRunId, waitpointId)`" shortcut is kept for inline runs only (no `agentId`). For a linked run it is replaced by steps 5 and 7: a repeated start never returns the old conversation, it is refused. Inline runs are not validated against the waitpoint (tests send ids that do not exist) and take no claim.

#### 4.3.3 Job data for a linked run (`jobQueue(log).add(...)`)
- `id: apId()`, fresh per start (`gives each start its own job id`, two starts on two waitpoints give two distinct ids; never derive the id from the waitpoint or run id, a step retry must not be swallowed by queue dedupe).
- `data.promptOverride = { system: agent.published.instructions }` (new; only for a linked run; an inline run must leave `promptOverride` undefined). Evidence: `expect(job.data.promptOverride).toEqual({ system: 'Sort the inbox.' })`.
- `data.provider`, `data.modelName`, `data.maxSteps`, `data.tools` come from the published agent config, not the request (`provider` OPENAI, `modelName` `gpt-5`, `maxSteps` 7, tools `['read_inbox']` while the request carried ANTHROPIC / `claude-x` / 99).
- `data.source = AgentRunSource.FLOW_STEP`, `agentId` = the agent row id, the rest unchanged (see `agents.md` 4.3). The test finds the job as the add call whose `data.jobType === WorkerJobType.EXECUTE_AGENT_RUN`.
- A linked run whose published provider has no key still fails in `selectModel` as before (inline ANTHROPIC with no key returns 404 `ENTITY_NOT_FOUND`, asserted by `runs the agent's own model`).

#### 4.3.4 Delete, move and unpublish refusal messages
`agentService.delete`, `agentService.move` and `unpublish` call `publishedFlowsUsingAgent({ projectId, agentExternalId, nameLimit: 20 })`. When `total > 0` throw `VALIDATION` (409) with a message that contains every returned flow name: `A published flow still uses this agent: Nightly inbox sweep` (names joined with `, `; when `total > names.length` append ` and N more`). Today the message omits the names and fails `is refused when a published flow runs it, and names the flow`, `is refused for a published version even when a newer draft dropped the step` (the helper already counts the published version, not the newest draft: keep) and `refuses unpublishing it too`. When the caller lacks `READ_FLOW`, show the count only (`... still uses this agent (N flows)`), as `includeUsage` does. Draft-only use, a superseded version, and a flow in another project must not block (those tests already pass).

#### 4.3.5 Test to rule map (agent-run-link, 26 failing)
Most of these 26 fail today only because `/publish` is a 404. After 4.2 the remaining behavioural work is this table.

| Test (short) | Needs |
| --- | --- |
| runs the published agent / runs the agent's own model / sends the agent's instructions... / holds nothing back / starts one agent run per waitpoint / holds the claim past... / gives each start its own job id | 4.2 + 4.3.2 steps 7 and 8, 4.3.3 |
| says to publish it first | 4.3.2 step 6 (`Publish`) |
| refuses an agent from another project / project cannot all see | step 6 (`not available to this project`, 409) |
| refuses a step that both links and carries tools; refuses a flow where two steps share the paused name | step 1, step 4 (`ambiguous`) |
| rejects an agent id that is not an id at all | 4.3.1 (400) |
| refuses an agent the running flow version never named / takes the step from the waitpoint / sibling step / not the agent action | step 4 (`did not name that agent`) |
| refuses a waitpoint whose agent run already happened | step 5 |
| runs when two steps share the paused name but name the same agent | step 4 |
| will not publish an agent that pins a key without naming its provider; cannot be republished...; is still publishable...; is publishable by an editor... | 4.2 |
| is refused when a published flow runs it, names the flow; ...newer draft dropped the step; refuses unpublishing it too | 4.3.4 + 4.2 (`/unpublish`) |

### 4.4 Chat credit gate: projectless conversation (`chat.service.ts` `send`)
Test: platform has one OPENAI key `enabledForChat: true`, `projectScope: 'except'`, `projectIds: [ctx.project.id]`; user creates `POST /v1/agents/conversations {}` (no project), then `POST /:id/messages { content }`. Expected 404, `params.entityType === 'ChatAiProvider'` (today 200).

Rule: in `send`, the provider scope used by `assertChatProviderUsable` for a conversation with `projectId == null` is the project the conversation would adopt, which is the one the chat tools pick: the first project of `chatService.listAccessibleProjects({ platformId, userId, log })` (the same selection as `resolveTargetProject` with no preferred project). If the user has no accessible project, keep `{ type: 'platform' }`. A conversation with a `projectId` keeps `{ type: 'project', projectId }`. Do not store the adopted project on the conversation. The 404 `ENTITY_NOT_FOUND` with `entityType: 'ChatAiProvider'` is the existing error from `assertChatProviderUsable`.

Keep passing (do not regress): ACTIVEPIECES-only provider gives 404; a project excluded or outside `selected` gives 404; a conversation project inside the scope gives 200; no provider gives 404; the activepieces provider is hidden from `GET /v1/ai-providers`; a stale ACTIVEPIECES row plus a BYOK row flagged for chat resolves BYOK (200 with `runId`).

### 4.5 Memory import nudge (`chat-memory.ts`, routes already exist)
`GET /v1/agents/memory/import-nudge` returns `{ eligible: boolean }`; `POST /v1/agents/memory/import-nudge/claim` returns `{ claimed: boolean }` (both 200, `publicPlatform([USER])`, gated by the chat gate; unchanged). Table `user_memory` is unchanged (`importNudgeShownAt`, `instructions`, `memories`).

New rules (`isImportNudgeEligible` and `claimImportNudge`):
- `eligible = chatCount === 1 && importNudgeShownAt is null (or no row) && instructions blank && memories empty`.
- `chatCount` = rows in `agent_conversation` with `platformId`, `userId` and `source = AgentRunSource.CHAT`. Zero chats: not eligible (test: eligible `false` before any chat). Two or more: not eligible (the nudge belongs to the first chat only). Flow-step, agent and builder conversations do not count.
- Memory present (`POST /v1/agents/memory { memories: { next: ['Works in sales'], base: [] } }` then one chat): `eligible` false AND `claim` returns `claimed: false`. Today `claim` stamps `importNudgeShownAt` without checking memory and returns true.
- `claim`: first evaluate the same predicate; if false return `false` and write nothing. If true, keep the existing atomic part (insert the row `orIgnore`, then `UPDATE ... WHERE platformId, userId, importNudgeShownAt IS NULL RETURNING id` via `chatDb.updateAndCount`) so that two concurrent claims on an eligible user yield exactly one `true` (test `lets only one page claim it`, currently passing).
- After a successful claim `eligible` is false (`importNudgeShownAt` set), as today.

### 4.6 AI plan gates (`aiProvidersEnabled`) on Community
The gate already exists in MIT code: `CreateAIProvider` and the update path call `aiProviderService(log).assertAiProvidersPlan(platformId)`, three tier routes (`/v1/platform-model-tiers` create, reorder, update, via `preHandler`) and all three `/v1/ai-usage/*` routes call it, and the method is a stub (`ai/ai-provider-service.ts`, "CE has no plans", returns undefined). The only work is to implement the stub:

```
assertAiProvidersPlan({ platformId }): load the platform plan (platformService(log).getOneWithPlanAndUsageOrThrow(platformId));
if (!plan.aiProvidersEnabled) throw new ActivepiecesError({ code: ErrorCode.FEATURE_DISABLED, params: { message: 'AI providers are not enabled for this platform' } })   // 402
```

No other file changes. The Community default plan has `aiProvidersEnabled: true` and the plan row is the source of truth (`ossEePlanService`), so on a stock Community install the gate never fires; it only honours a row that was switched off. It is the same mechanism the chat and agents gates use (`FEATURE_DISABLED` 402). It is not billing: no credits, no Stripe, no managed key. Hence IN-SCOPE.

Per-route evidence (all `aiProvidersEnabled: false` unless stated):
- `POST /v1/ai-providers` (create): 402. `POST /v1/ai-providers/:id` for a CUSTOM key: 402. `DELETE /v1/ai-providers/:id`: 204 (delete does not call the gate; keep it that way so a downgraded platform can remove keys, and so a key used by a tier is deleted with the tier, test `lets a downgraded platform delete a key a tier uses`, currently passing).
- Managed-key exception, keep: `POST /v1/ai-providers/:managedId { displayName, enabledForChat: true }` on the ACTIVEPIECES row returns 200 and flips chat to the managed key even when the flag is false. The existing early return before the `assertAiProvidersPlan` call in `update` does this; do not move the call above it.
- `POST /v1/platform-model-tiers` (create) 402; `GET /v1/platform-model-tiers?projectId=` 200 (reads are never gated). `delete` stays ungated.
- `GET /v1/ai-usage/overview`, `GET /v1/ai-usage/items?dimension=flow`, `GET /v1/ai-usage/items/project/no-project` (query `period=30d&scope=production`): all 402. With the flag true: 200.
- `ai-center-public-api`: a platform API key (service principal, `createServiceContext`) with `aiProvidersEnabled: false`: `POST /v1/platform-model-tiers` 402, `GET /v1/ai-providers/configs` 200. With true, every route in the first test is 200/204 (already passing). The gate reads `request.principal.platform.id`, which exists for SERVICE principals.

Order: security (`onRequest`) runs first, so a non-admin gets 403/401 before the plan check; the preHandler runs before the handler, so a refused write changes nothing.

### 4.7 Out of scope
None of the 36. Notes for completeness: the other tests in these files (including `agent-credit-gate` first two cases, ACTIVEPIECES-provider behaviours) already pass on Community and must keep passing. If the team prefers that Community has no plan gates at all, tests 33 to 36 could be deleted instead, but they cost five lines and match the existing flag mechanism, so this spec implements them.

### 4.8 Counts
IN-SCOPE: 36 (connection-repair 3, credit-gate 1, run-link 26, nudge 2, ai-provider 3 files 3 tests, ai-usage 1). OUT-OF-SCOPE: 0.

## 5. Tests used as spec
- Integration tests (must pass): all eight files listed in section 2, whole files, not only the 36 (the passing cases pin existing behaviour).
- Unit tests: none used.
- Suggested extra unit tests (not required): the step resolver in 4.3.2 step 4 (same name same agent, same name different agents, non-agent step) is pure and easy to test.

## 6. Open questions and assumptions
- **G1 (supersedes agents.md A17).** Agents now have `POST /v1/agents/:id/unpublish` and `/publish`. `agent.unpublished` is emitted by unpublish only.
- **G2 (supersedes agents.md 4.3 "missing: 404, unpublished: 409 Not published yet").** For a linked run, a missing agent, an agent of another project and a restricted agent all return 409 `not available to this project`; unpublished returns 409 with the word `Publish`.
- **G3.** `POST /v1/agents/runs` with `agentId` no longer returns the existing conversation on a repeated start (agents.md idempotency); it refuses with `already starting` or `already had its agent run`. The Run Agent piece does not retry a start on the same waitpoint, so no known caller depends on the old reply.
- **G4.** Missing waitpoint, flow run or flow version on a linked run returns 404 (tests do not cover it). Inline runs are not validated against them.
- **G5.** The sensitive-project rule checks `project.sensitive` and the caller's `PUBLISH_SENSITIVE_FLOW_ACCESS`, not `plan.environmentsEnabled` (always true on Community; tests set it true). Platform admins and operators resolve their project permissions through `agentAccess` as elsewhere; I did not special-case them beyond that.
- **G6.** `agentId` plus non-empty `structuredOutput` is not refused (the piece never sends it, tests do not cover it); only `tools` makes a linked step ambiguous.
- **G7.** A linked run's job always sets `promptOverride.system` even when `instructions` is blank (`isPublishable` forbids blank published instructions, so it cannot happen).
- **G8.** The nudge counts only `CHAT` conversations the user owns on the platform, including archived ones (no archive concept exists in the entity). `claim` also requires `chatCount === 1`; the test only claims after one chat, so this is my choice.
- **G9.** The projectless provider check picks `listAccessibleProjects()[0]` as the "adopted" project. The worker still resolves the provider with the conversation's own `projectId` (null); I did not change the job payload. If the first project allows a key but a later one does not, tools that adopt the first project work.
- **G10.** `unpublish` needs only `WRITE_AGENT` (like `update`), not owner or admin (delete and move need that). The tests use the owner and admin only.
- **G11.** Error message wording beyond the asserted substrings is free.

## 7. Implementation notes
Files changed: `agents/agent.controller.ts` (`/:id/publish`, `/:id/unpublish`), `agents/agent.service.ts` (`publish`, `unpublish`, shared `assertPublishable`, `assertNotUsedByPublishedFlow` naming flows), `agents/agent-run.service.ts` (linked-run validation order, Redis claim, `promptOverride`, `agentId` as `ApId`), `chat/chat.controller.ts` + `chat/chat-tools.ts` (`listPinnedConnection`, builder gets the full picker), `chat/chat.service.ts` (projectless `send` checks the first accessible project), `chat/chat-memory.ts` (nudge needs exactly one CHAT conversation; `claim` re-checks eligibility), `ai/ai-provider-service.ts` (`assertAiProvidersPlan` reads the plan row via `getOneWithPlanOrThrow`). `agents.feature.ts` already delegated `findMissingRequiredActions` to the pieces service (other spec), so no edit there.

Assumptions and divergences:
- Claim ordering: `prepareLinkedRun` claims last, after all validation; the claim is released on any failure in model selection, save or enqueue.
- `unpublish` resolves access once via `getVisibleOrThrow`; READ_FLOW decides whether flow names or only a count appear in refusals.
- The existing "already has a conversation" shortcut stays for inline runs only.
- The plan gate reads the plan row only. CE integration tests under `test/integration/ce/ai-provider` build platforms with the mock default (`aiProvidersEnabled: false`), so they now pass `plan: { aiProvidersEnabled: true }` to `createTestContext`; the gate itself is unchanged.
- Tests changed: `ce/oss-ee/agents/agent-runs.test.ts` (real flow run and waitpoint for linked runs; missing agent 404 to 409; repeat start 409; history `flow` now populated), `ce/oss-ee/chat/chat-memory.test.ts` (a chat is created before the nudge is eligible), `ce/ai-provider/*.test.ts` (plan flag).
