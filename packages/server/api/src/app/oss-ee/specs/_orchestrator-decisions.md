# Orchestrator decisions

These were recorded by the orchestrator between the spec phase and the implementation phase. Implementers must follow them. Where a decision changes a spec's assumption, the decision wins.


- Plan flags in CE come from the platform_plan row: all in-scope features are on by default, and tests may override them in the DB. Gates must read the row. (Confirm against the foundation design.)
- Binding tests under test/integration/cloud/** or ee/**: copy or adapt them to run with AP_EDITION=ce under test/integration/ce/oss-ee/<feature>/, keeping the assertions. Repoint test-helper imports from ee/ to oss-ee exports with the same shapes.
- CE call sites that import ee/: replace them with a CE-side hooksFactory hook whose default is a no-op/null. The CE case sets the oss-ee impl and the EE loader sets the EE impl. Exception: where the foundation has defined a different pattern, follow the foundation.
- Web gating: each implementer may edit the packages/web edition/flag checks that hide its own feature in CE, gated on the same flags. Record every web change in the Implementation notes section.
- Ownership of shared bits:
  - alerts owns the auto-subscribe-on-project-create hook and the no-op flow-run-tracking handler.
  - concurrency-pools owns the CE workerGroupService stub (disabled, no group, not canary).
  - embed-subdomain owns POST /v1/embed-subdomain/allowed-embed-origins and the getByHostname hook.
  - embedding owns the ALLOWED_EMBED_ORIGINS flag value (via the foundation's flags hook).
  - oauth-apps exposes a decrypted-secret read for global-connections (platform OAuth2).
  - secret-managers exports resolveObject/resolveString/containsSecretManagerReference.
  - project-members exports list/upsert.
  - platform-projects-users owns the hard-delete job (including deleting alerts, signing keys and other non-FK rows).
- Don't bump the @activepieces/shared version.
- Spec conflicts with repo rules (e.g. PATCH vs POST): the binding test and the web client win. Note the conflict in the Implementation notes.

## User decisions (2026-12-07)
- SSO: ENFORCE allowed-email-domains and the email-login toggle in CE (remove the CE skip in authentication-utils.ts; make the mock-platform-based tests deterministic where needed).
- SAML: DNS TXT domain verification stays ALWAYS REQUIRED.
- RBAC: enforce in the web UI too (remove the COMMUNITY bypass in web useAuthorization). Also enforce in mcp-permissions for CE.
- Git sync: new layout <slug>/flows|tables|connections|folders/<externalId>.json. No EE repo compatibility.
- project-members A9: remove the CE short-circuits in appConnectionService.getOwners and userService.getUsersForProject so members appear (consistent with enforcing roles).
- chat: CE visibility = plan.chatEnabled && !isEmbedded.

## History note (recorded after the EE code was removed)

- **During the work:** the licensed EE code (`packages/ee/`, `packages/server/api/src/app/ee/`) was present in the working tree but off-limits for the whole spec and implementation phase. The specs' disclosure sections describe the incidental contact that happened (filtered searches, stack traces, executing migrations as black boxes).
- **The deletion:** it was deleted only after the clean-room replacements for the EE migrations were built and verified (`migrations.md`).
- **Reordered history:** at the user's request, the deletion commit was then moved to the front of this branch's git history, directly after the upstream base commit. It keeps its real author and commit date. The temporary `ee-loader.ts` bridge was removed from every commit.
- **Pre-rewrite copy:** the pre-rewrite history is kept in the `backup/pre-history-rewrite` branch.
- **Specs unchanged:** none of the specs, disclosures or decisions above were edited to suggest that the EE code was absent while the work was done.
