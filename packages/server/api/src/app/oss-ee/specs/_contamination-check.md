# Spec contamination check (2026-12-07)

Method: `tmp/contamination_check.py`. Each spec is tokenized into 8-token shingles and compared with the shingles that appear in licensed `ee/` sources but nowhere in MIT code (shared, web, CE server, tests, docs). The script prints only counts, so the orchestrator never saw licensed content through it. For runs of 14 tokens or more, the matching passage was printed from the spec side and reviewed.

```
    0  packages/server/api/src/app/oss-ee/specs/alerts.md  (of 6725 shingles)
    3  packages/server/api/src/app/oss-ee/specs/api-keys.md  (of 4459 shingles)
    9  packages/server/api/src/app/oss-ee/specs/audit-logs.md  (of 6621 shingles)
   42  packages/server/api/src/app/oss-ee/specs/chat.md  (of 13555 shingles)
    5  packages/server/api/src/app/oss-ee/specs/concurrency-pools.md  (of 5996 shingles)
    1  packages/server/api/src/app/oss-ee/specs/connection-keys-app-credentials.md  (of 4786 shingles)
   27  packages/server/api/src/app/oss-ee/specs/embed-subdomain.md  (of 6034 shingles)
    7  packages/server/api/src/app/oss-ee/specs/embedding.md  (of 9427 shingles)
    0  packages/server/api/src/app/oss-ee/specs/foundation.md  (of 2412 shingles)
   20  packages/server/api/src/app/oss-ee/specs/global-connections.md  (of 7276 shingles)
    4  packages/server/api/src/app/oss-ee/specs/local-authn-otp.md  (of 6174 shingles)
   10  packages/server/api/src/app/oss-ee/specs/oauth-apps.md  (of 5345 shingles)
   28  packages/server/api/src/app/oss-ee/specs/pieces.md  (of 9137 shingles)
   17  packages/server/api/src/app/oss-ee/specs/platform-projects-users.md  (of 10715 shingles)
    3  packages/server/api/src/app/oss-ee/specs/platform-webhooks.md  (of 5958 shingles)
    4  packages/server/api/src/app/oss-ee/specs/project-members.md  (of 7914 shingles)
   17  packages/server/api/src/app/oss-ee/specs/project-releases.md  (of 11169 shingles)
    6  packages/server/api/src/app/oss-ee/specs/project-roles-rbac.md  (of 8147 shingles)
   86  packages/server/api/src/app/oss-ee/specs/scim.md  (of 8881 shingles)
   45  packages/server/api/src/app/oss-ee/specs/secret-managers.md  (of 7523 shingles)
   36  packages/server/api/src/app/oss-ee/specs/sso.md  (of 7879 shingles)
    9  packages/server/api/src/app/oss-ee/specs/templates.md  (of 5171 shingles)

--- longest contiguous run of EE-only tokens (copied passages show as long runs) ---
    0 tokens  packages/server/api/src/app/oss-ee/specs/alerts.md
   10 tokens  packages/server/api/src/app/oss-ee/specs/api-keys.md
   11 tokens  packages/server/api/src/app/oss-ee/specs/audit-logs.md
   12 tokens  packages/server/api/src/app/oss-ee/specs/chat.md
   10 tokens  packages/server/api/src/app/oss-ee/specs/concurrency-pools.md
    8 tokens  packages/server/api/src/app/oss-ee/specs/connection-keys-app-credentials.md
   23 tokens  packages/server/api/src/app/oss-ee/specs/embed-subdomain.md
    9 tokens  packages/server/api/src/app/oss-ee/specs/embedding.md
    0 tokens  packages/server/api/src/app/oss-ee/specs/foundation.md
   14 tokens  packages/server/api/src/app/oss-ee/specs/global-connections.md
    9 tokens  packages/server/api/src/app/oss-ee/specs/local-authn-otp.md
   13 tokens  packages/server/api/src/app/oss-ee/specs/oauth-apps.md
   16 tokens  packages/server/api/src/app/oss-ee/specs/pieces.md
   16 tokens  packages/server/api/src/app/oss-ee/specs/platform-projects-users.md
    8 tokens  packages/server/api/src/app/oss-ee/specs/platform-webhooks.md
    9 tokens  packages/server/api/src/app/oss-ee/specs/project-members.md
   12 tokens  packages/server/api/src/app/oss-ee/specs/project-releases.md
    9 tokens  packages/server/api/src/app/oss-ee/specs/project-roles-rbac.md
   24 tokens  packages/server/api/src/app/oss-ee/specs/scim.md
   24 tokens  packages/server/api/src/app/oss-ee/specs/secret-managers.md
   17 tokens  packages/server/api/src/app/oss-ee/specs/sso.md
   12 tokens  packages/server/api/src/app/oss-ee/specs/templates.md
```

Review of runs of 14 tokens or more: every one is functional or standards-defined. They are RFC 7643 ServiceProviderConfig fields, a public Google OAuth endpoint URL, call signatures used by MIT call sites, an MIT audit-helper call, and an OpenAPI description sentence. No copied implementation expression was found. Conclusion: the specs are cleared for handoff to the implementers.
