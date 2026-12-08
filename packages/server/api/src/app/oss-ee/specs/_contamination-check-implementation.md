# Implementation contamination check (2026-12-07)

Same method as `_contamination-check.md`, applied to every `oss-ee/**/*.ts` file after all features were merged. Shared 8-token shingles are expected to be higher for code than for prose. Both codebases are TypeScript in the same repo style, call the same MIT APIs, and define entities for the same existing tables.

Per-file counts and the longest contiguous run of EE-only tokens:

```
   84  packages/server/api/src/app/oss-ee/alerts/alerts.controller.ts  (of 428 shingles)
   17  packages/server/api/src/app/oss-ee/alerts/alerts.entities.ts  (of 113 shingles)
    6  packages/server/api/src/app/oss-ee/alerts/alerts.feature.ts  (of 190 shingles)
   14  packages/server/api/src/app/oss-ee/alerts/alerts.module.ts  (of 51 shingles)
  155  packages/server/api/src/app/oss-ee/alerts/alerts.service.ts  (of 1611 shingles)
   39  packages/server/api/src/app/oss-ee/api-keys/api-keys.controller.ts  (of 408 shingles)
   46  packages/server/api/src/app/oss-ee/api-keys/api-keys.entities.ts  (of 204 shingles)
    6  packages/server/api/src/app/oss-ee/api-keys/api-keys.feature.ts  (of 71 shingles)
   36  packages/server/api/src/app/oss-ee/api-keys/api-keys.service.ts  (of 610 shingles)
   12  packages/server/api/src/app/oss-ee/audit-logs/audit-logs.controller.ts  (of 245 shingles)
   82  packages/server/api/src/app/oss-ee/audit-logs/audit-logs.entities.ts  (of 287 shingles)
    6  packages/server/api/src/app/oss-ee/audit-logs/audit-logs.feature.ts  (of 129 shingles)
   47  packages/server/api/src/app/oss-ee/audit-logs/audit-logs.service.ts  (of 586 shingles)
   71  packages/server/api/src/app/oss-ee/authorization/oss-ee-authorization.ts  (of 637 shingles)
   59  packages/server/api/src/app/oss-ee/chat/chat-compaction.ts  (of 1064 shingles)
  113  packages/server/api/src/app/oss-ee/chat/chat-eval.controller.ts  (of 1386 shingles)
   21  packages/server/api/src/app/oss-ee/chat/chat-files.ts  (of 403 shingles)
   53  packages/server/api/src/app/oss-ee/chat/chat-history.ts  (of 661 shingles)
   26  packages/server/api/src/app/oss-ee/chat/chat-prompt.ts  (of 920 shingles)
  216  packages/server/api/src/app/oss-ee/chat/chat-rpc-handlers.ts  (of 2482 shingles)
  118  packages/server/api/src/app/oss-ee/chat/chat-store.ts  (of 1068 shingles)
  287  packages/server/api/src/app/oss-ee/chat/chat-tools.ts  (of 4278 shingles)
    0  packages/server/api/src/app/oss-ee/chat/chat-visibility.ts  (of 70 shingles)
  136  packages/server/api/src/app/oss-ee/chat/chat.controller.ts  (of 1226 shingles)
  236  packages/server/api/src/app/oss-ee/chat/chat.entities.ts  (of 737 shingles)
    3  packages/server/api/src/app/oss-ee/chat/chat.feature.ts  (of 286 shingles)
   42  packages/server/api/src/app/oss-ee/chat/chat.module.ts  (of 293 shingles)
  281  packages/server/api/src/app/oss-ee/chat/chat.service.ts  (of 2421 shingles)
   24  packages/server/api/src/app/oss-ee/concurrency-pools/concurrency-pools.entities.ts  (of 142 shingles)
    0  packages/server/api/src/app/oss-ee/concurrency-pools/concurrency-pools.feature.ts  (of 55 shingles)
  115  packages/server/api/src/app/oss-ee/concurrency-pools/concurrency-pools.service.ts  (of 951 shingles)
    0  packages/server/api/src/app/oss-ee/concurrency-pools/worker-group.service.ts  (of 135 shingles)
   41  packages/server/api/src/app/oss-ee/connection-keys/app-credentials.controller.ts  (of 363 shingles)
   51  packages/server/api/src/app/oss-ee/connection-keys/app-credentials.service.ts  (of 722 shingles)
   30  packages/server/api/src/app/oss-ee/connection-keys/connection-keys.entities.ts  (of 247 shingles)
    2  packages/server/api/src/app/oss-ee/connection-keys/connection-keys.feature.ts  (of 99 shingles)
   64  packages/server/api/src/app/oss-ee/embed-subdomain/embed-subdomain.cloudflare.ts  (of 1205 shingles)
  151  packages/server/api/src/app/oss-ee/embed-subdomain/embed-subdomain.controller.ts  (of 464 shingles)
   59  packages/server/api/src/app/oss-ee/embed-subdomain/embed-subdomain.entities.ts  (of 258 shingles)
   10  packages/server/api/src/app/oss-ee/embed-subdomain/embed-subdomain.feature.ts  (of 93 shingles)
    0  packages/server/api/src/app/oss-ee/embed-subdomain/embed-subdomain.hooks.ts  (of 84 shingles)
   73  packages/server/api/src/app/oss-ee/embed-subdomain/embed-subdomain.service.ts  (of 1190 shingles)
   39  packages/server/api/src/app/oss-ee/embedding/embedding.entities.ts  (of 186 shingles)
    1  packages/server/api/src/app/oss-ee/embedding/embedding.feature.ts  (of 77 shingles)
  137  packages/server/api/src/app/oss-ee/embedding/external-token-extractor.ts  (of 986 shingles)
   34  packages/server/api/src/app/oss-ee/embedding/managed-authn.controller.ts  (of 204 shingles)
  110  packages/server/api/src/app/oss-ee/embedding/managed-authn.service.ts  (of 1479 shingles)
   50  packages/server/api/src/app/oss-ee/embedding/signing-key.controller.ts  (of 568 shingles)
   69  packages/server/api/src/app/oss-ee/embedding/signing-key.service.ts  (of 509 shingles)
   20  packages/server/api/src/app/oss-ee/flags/oss-ee-flags.hooks.ts  (of 322 shingles)
    0  packages/server/api/src/app/oss-ee/global-connections/global-connections.entities.ts  (of 14 shingles)
    0  packages/server/api/src/app/oss-ee/global-connections/global-connections.feature.ts  (of 80 shingles)
  133  packages/server/api/src/app/oss-ee/global-connections/global-connections.module.ts  (of 1052 shingles)
   13  packages/server/api/src/app/oss-ee/global-connections/global-connections.service.ts  (of 394 shingles)
   37  packages/server/api/src/app/oss-ee/helper/appearance/appearance-helper.ts  (of 319 shingles)
   10  packages/server/api/src/app/oss-ee/helper/email/email-service.ts  (of 446 shingles)
   18  packages/server/api/src/app/oss-ee/helper/email/smtp-email-sender.ts  (of 343 shingles)
   72  packages/server/api/src/app/oss-ee/local-authn-otp/local-authn-otp.controller.ts  (of 691 shingles)
   13  packages/server/api/src/app/oss-ee/local-authn-otp/local-authn-otp.email.ts  (of 221 shingles)
   53  packages/server/api/src/app/oss-ee/local-authn-otp/local-authn-otp.entities.ts  (of 210 shingles)
    8  packages/server/api/src/app/oss-ee/local-authn-otp/local-authn-otp.feature.ts  (of 155 shingles)
   69  packages/server/api/src/app/oss-ee/local-authn-otp/local-authn-otp.service.ts  (of 635 shingles)
   39  packages/server/api/src/app/oss-ee/oauth-apps/oauth-apps.controller.ts  (of 369 shingles)
   52  packages/server/api/src/app/oss-ee/oauth-apps/oauth-apps.entities.ts  (of 251 shingles)
    0  packages/server/api/src/app/oss-ee/oauth-apps/oauth-apps.feature.ts  (of 105 shingles)
    6  packages/server/api/src/app/oss-ee/oauth-apps/oauth-apps.module.ts  (of 55 shingles)
   70  packages/server/api/src/app/oss-ee/oauth-apps/oauth-apps.service.ts  (of 629 shingles)
   15  packages/server/api/src/app/oss-ee/oauth-apps/platform-oauth2.service.ts  (of 1076 shingles)
    1  packages/server/api/src/app/oss-ee/oss-ee-core.ts  (of 180 shingles)
    9  packages/server/api/src/app/oss-ee/oss-ee-entities.ts  (of 526 shingles)
    0  packages/server/api/src/app/oss-ee/oss-ee-feature.ts  (of 27 shingles)
    0  packages/server/api/src/app/oss-ee/oss-ee-legacy.ts  (of 348 shingles)
    9  packages/server/api/src/app/oss-ee/oss-ee.module.ts  (of 525 shingles)
   73  packages/server/api/src/app/oss-ee/pieces/piece-set-config.ts  (of 298 shingles)
   75  packages/server/api/src/app/oss-ee/pieces/piece-set.controller.ts  (of 710 shingles)
  158  packages/server/api/src/app/oss-ee/pieces/piece-set.service.ts  (of 1750 shingles)
  116  packages/server/api/src/app/oss-ee/pieces/piece-visibility.ts  (of 568 shingles)
   81  packages/server/api/src/app/oss-ee/pieces/pieces.entities.ts  (of 366 shingles)
   21  packages/server/api/src/app/oss-ee/pieces/pieces.feature.ts  (of 177 shingles)
   64  packages/server/api/src/app/oss-ee/platform-projects-users/platform-projects-users.entities.ts  (of 246 shingles)
   18  packages/server/api/src/app/oss-ee/platform-projects-users/platform-projects-users.feature.ts  (of 569 shingles)
   51  packages/server/api/src/app/oss-ee/platform-projects-users/platform-projects-users.jobs.ts  (of 552 shingles)
   29  packages/server/api/src/app/oss-ee/platform-projects-users/platform-projects-users.limits.ts  (of 371 shingles)
  309  packages/server/api/src/app/oss-ee/platform-projects-users/platform-projects-users.module.ts  (of 1665 shingles)
  272  packages/server/api/src/app/oss-ee/platform-projects-users/platform-projects-users.service.ts  (of 3687 shingles)
   39  packages/server/api/src/app/oss-ee/platform-projects-users/project-plan.service.ts  (of 442 shingles)
   47  packages/server/api/src/app/oss-ee/platform-webhooks/platform-webhooks.controller.ts  (of 462 shingles)
    0  packages/server/api/src/app/oss-ee/platform-webhooks/platform-webhooks.entities.ts  (of 14 shingles)
    7  packages/server/api/src/app/oss-ee/platform-webhooks/platform-webhooks.feature.ts  (of 111 shingles)
   33  packages/server/api/src/app/oss-ee/platform-webhooks/platform-webhooks.module.ts  (of 96 shingles)
  133  packages/server/api/src/app/oss-ee/platform/platform-plan.entity.ts  (of 577 shingles)
   15  packages/server/api/src/app/oss-ee/platform/platform-plan.service.ts  (of 473 shingles)
   86  packages/server/api/src/app/oss-ee/project-members/project-members.entities.ts  (of 292 shingles)
    1  packages/server/api/src/app/oss-ee/project-members/project-members.feature.ts  (of 58 shingles)
  106  packages/server/api/src/app/oss-ee/project-members/project-members.module.ts  (of 731 shingles)
  210  packages/server/api/src/app/oss-ee/project-members/project-members.service.ts  (of 1757 shingles)
   19  packages/server/api/src/app/oss-ee/project-releases/git-sync/git-cli.ts  (of 649 shingles)
  110  packages/server/api/src/app/oss-ee/project-releases/git-sync/git-sync.module.ts  (of 713 shingles)
  155  packages/server/api/src/app/oss-ee/project-releases/git-sync/git-sync.service.ts  (of 2893 shingles)
   84  packages/server/api/src/app/oss-ee/project-releases/project-release/project-release.module.ts  (of 690 shingles)
  199  packages/server/api/src/app/oss-ee/project-releases/project-release/project-release.service.ts  (of 1927 shingles)
  108  packages/server/api/src/app/oss-ee/project-releases/project-releases.entities.ts  (of 443 shingles)
    7  packages/server/api/src/app/oss-ee/project-releases/project-releases.feature.ts  (of 178 shingles)
   71  packages/server/api/src/app/oss-ee/project-releases/project-replace/project-replace.module.ts  (of 440 shingles)
  283  packages/server/api/src/app/oss-ee/project-releases/project-replace/project-replace.service.ts  (of 2795 shingles)
   62  packages/server/api/src/app/oss-ee/project-releases/project-state/project-diff.service.ts  (of 1176 shingles)
   56  packages/server/api/src/app/oss-ee/project-releases/project-state/project-state-helper.ts  (of 814 shingles)
  217  packages/server/api/src/app/oss-ee/project-releases/project-state/project-state.service.ts  (of 1823 shingles)
   28  packages/server/api/src/app/oss-ee/project-releases/project-state/table-state.ts  (of 152 shingles)
   10  packages/server/api/src/app/oss-ee/project-roles-rbac/project-roles-rbac.entities.ts  (of 119 shingles)
    0  packages/server/api/src/app/oss-ee/project-roles-rbac/project-roles-rbac.feature.ts  (of 62 shingles)
  161  packages/server/api/src/app/oss-ee/project-roles-rbac/project-roles-rbac.module.ts  (of 793 shingles)
  103  packages/server/api/src/app/oss-ee/project-roles-rbac/project-roles-rbac.service.ts  (of 1049 shingles)
   68  packages/server/api/src/app/oss-ee/project-roles-rbac/rbac.service.ts  (of 688 shingles)
    0  packages/server/api/src/app/oss-ee/scim/scim.entities.ts  (of 14 shingles)
    0  packages/server/api/src/app/oss-ee/scim/scim.feature.ts  (of 51 shingles)
   71  packages/server/api/src/app/oss-ee/secret-managers/providers/aws-provider.ts  (of 352 shingles)
   12  packages/server/api/src/app/oss-ee/secret-managers/providers/cyberark-provider.ts  (of 411 shingles)
   31  packages/server/api/src/app/oss-ee/secret-managers/providers/hashicorp-provider.ts  (of 574 shingles)
   21  packages/server/api/src/app/oss-ee/secret-managers/providers/onepassword-provider.ts  (of 204 shingles)
    7  packages/server/api/src/app/oss-ee/secret-managers/providers/provider.ts  (of 44 shingles)
   45  packages/server/api/src/app/oss-ee/secret-managers/secret-manager-cache.ts  (of 522 shingles)
   85  packages/server/api/src/app/oss-ee/secret-managers/secret-managers.controller.ts  (of 529 shingles)
   34  packages/server/api/src/app/oss-ee/secret-managers/secret-managers.entities.ts  (of 289 shingles)
    2  packages/server/api/src/app/oss-ee/secret-managers/secret-managers.feature.ts  (of 58 shingles)
   35  packages/server/api/src/app/oss-ee/secret-managers/secret-managers.module.ts  (of 96 shingles)
  263  packages/server/api/src/app/oss-ee/secret-managers/secret-managers.service.ts  (of 2336 shingles)
   51  packages/server/api/src/app/oss-ee/sso/federated.controller.ts  (of 739 shingles)
   80  packages/server/api/src/app/oss-ee/sso/google-provider.ts  (of 907 shingles)
   61  packages/server/api/src/app/oss-ee/sso/saml-attributes.ts  (of 741 shingles)
   45  packages/server/api/src/app/oss-ee/sso/saml-client.ts  (of 829 shingles)
   85  packages/server/api/src/app/oss-ee/sso/saml.controller.ts  (of 814 shingles)
    0  packages/server/api/src/app/oss-ee/sso/sso.entities.ts  (of 14 shingles)
    8  packages/server/api/src/app/oss-ee/sso/sso.feature.ts  (of 165 shingles)
  238  packages/server/api/src/app/oss-ee/sso/sso.service.ts  (of 1392 shingles)
    0  packages/server/api/src/app/oss-ee/templates/templates.entities.ts  (of 14 shingles)
    0  packages/server/api/src/app/oss-ee/templates/templates.feature.ts  (of 51 shingles)
   34  packages/server/api/src/app/oss-ee/templates/templates.service.ts  (of 443 shingles)

--- longest contiguous run of EE-only tokens (copied passages show as long runs) ---
   21 tokens  packages/server/api/src/app/oss-ee/alerts/alerts.controller.ts
   14 tokens  packages/server/api/src/app/oss-ee/alerts/alerts.entities.ts
   13 tokens  packages/server/api/src/app/oss-ee/alerts/alerts.feature.ts
   13 tokens  packages/server/api/src/app/oss-ee/alerts/alerts.module.ts
   20 tokens  packages/server/api/src/app/oss-ee/alerts/alerts.service.ts
   15 tokens  packages/server/api/src/app/oss-ee/api-keys/api-keys.controller.ts
   19 tokens  packages/server/api/src/app/oss-ee/api-keys/api-keys.entities.ts
   10 tokens  packages/server/api/src/app/oss-ee/api-keys/api-keys.feature.ts
   12 tokens  packages/server/api/src/app/oss-ee/api-keys/api-keys.service.ts
   11 tokens  packages/server/api/src/app/oss-ee/audit-logs/audit-logs.controller.ts
   23 tokens  packages/server/api/src/app/oss-ee/audit-logs/audit-logs.entities.ts
   10 tokens  packages/server/api/src/app/oss-ee/audit-logs/audit-logs.feature.ts
   15 tokens  packages/server/api/src/app/oss-ee/audit-logs/audit-logs.service.ts
   15 tokens  packages/server/api/src/app/oss-ee/authorization/oss-ee-authorization.ts
   17 tokens  packages/server/api/src/app/oss-ee/chat/chat-compaction.ts
   20 tokens  packages/server/api/src/app/oss-ee/chat/chat-eval.controller.ts
   13 tokens  packages/server/api/src/app/oss-ee/chat/chat-files.ts
   20 tokens  packages/server/api/src/app/oss-ee/chat/chat-history.ts
   14 tokens  packages/server/api/src/app/oss-ee/chat/chat-prompt.ts
   19 tokens  packages/server/api/src/app/oss-ee/chat/chat-rpc-handlers.ts
   22 tokens  packages/server/api/src/app/oss-ee/chat/chat-store.ts
   20 tokens  packages/server/api/src/app/oss-ee/chat/chat-tools.ts
    0 tokens  packages/server/api/src/app/oss-ee/chat/chat-visibility.ts
   23 tokens  packages/server/api/src/app/oss-ee/chat/chat.controller.ts
   30 tokens  packages/server/api/src/app/oss-ee/chat/chat.entities.ts
   10 tokens  packages/server/api/src/app/oss-ee/chat/chat.feature.ts
   24 tokens  packages/server/api/src/app/oss-ee/chat/chat.module.ts
   24 tokens  packages/server/api/src/app/oss-ee/chat/chat.service.ts
   15 tokens  packages/server/api/src/app/oss-ee/concurrency-pools/concurrency-pools.entities.ts
    0 tokens  packages/server/api/src/app/oss-ee/concurrency-pools/concurrency-pools.feature.ts
   29 tokens  packages/server/api/src/app/oss-ee/concurrency-pools/concurrency-pools.service.ts
    0 tokens  packages/server/api/src/app/oss-ee/concurrency-pools/worker-group.service.ts
   15 tokens  packages/server/api/src/app/oss-ee/connection-keys/app-credentials.controller.ts
   17 tokens  packages/server/api/src/app/oss-ee/connection-keys/app-credentials.service.ts
   15 tokens  packages/server/api/src/app/oss-ee/connection-keys/connection-keys.entities.ts
    8 tokens  packages/server/api/src/app/oss-ee/connection-keys/connection-keys.feature.ts
   26 tokens  packages/server/api/src/app/oss-ee/embed-subdomain/embed-subdomain.cloudflare.ts
   30 tokens  packages/server/api/src/app/oss-ee/embed-subdomain/embed-subdomain.controller.ts
   22 tokens  packages/server/api/src/app/oss-ee/embed-subdomain/embed-subdomain.entities.ts
   15 tokens  packages/server/api/src/app/oss-ee/embed-subdomain/embed-subdomain.feature.ts
    0 tokens  packages/server/api/src/app/oss-ee/embed-subdomain/embed-subdomain.hooks.ts
   14 tokens  packages/server/api/src/app/oss-ee/embed-subdomain/embed-subdomain.service.ts
   19 tokens  packages/server/api/src/app/oss-ee/embedding/embedding.entities.ts
    8 tokens  packages/server/api/src/app/oss-ee/embedding/embedding.feature.ts
   34 tokens  packages/server/api/src/app/oss-ee/embedding/external-token-extractor.ts
   15 tokens  packages/server/api/src/app/oss-ee/embedding/managed-authn.controller.ts
   15 tokens  packages/server/api/src/app/oss-ee/embedding/managed-authn.service.ts
   21 tokens  packages/server/api/src/app/oss-ee/embedding/signing-key.controller.ts
   19 tokens  packages/server/api/src/app/oss-ee/embedding/signing-key.service.ts
   15 tokens  packages/server/api/src/app/oss-ee/flags/oss-ee-flags.hooks.ts
    0 tokens  packages/server/api/src/app/oss-ee/global-connections/global-connections.entities.ts
    0 tokens  packages/server/api/src/app/oss-ee/global-connections/global-connections.feature.ts
   23 tokens  packages/server/api/src/app/oss-ee/global-connections/global-connections.module.ts
   14 tokens  packages/server/api/src/app/oss-ee/global-connections/global-connections.service.ts
   19 tokens  packages/server/api/src/app/oss-ee/helper/appearance/appearance-helper.ts
   12 tokens  packages/server/api/src/app/oss-ee/helper/email/email-service.ts
   13 tokens  packages/server/api/src/app/oss-ee/helper/email/smtp-email-sender.ts
   14 tokens  packages/server/api/src/app/oss-ee/local-authn-otp/local-authn-otp.controller.ts
   13 tokens  packages/server/api/src/app/oss-ee/local-authn-otp/local-authn-otp.email.ts
   19 tokens  packages/server/api/src/app/oss-ee/local-authn-otp/local-authn-otp.entities.ts
   11 tokens  packages/server/api/src/app/oss-ee/local-authn-otp/local-authn-otp.feature.ts
   23 tokens  packages/server/api/src/app/oss-ee/local-authn-otp/local-authn-otp.service.ts
   17 tokens  packages/server/api/src/app/oss-ee/oauth-apps/oauth-apps.controller.ts
   19 tokens  packages/server/api/src/app/oss-ee/oauth-apps/oauth-apps.entities.ts
    0 tokens  packages/server/api/src/app/oss-ee/oauth-apps/oauth-apps.feature.ts
   10 tokens  packages/server/api/src/app/oss-ee/oauth-apps/oauth-apps.module.ts
   14 tokens  packages/server/api/src/app/oss-ee/oauth-apps/oauth-apps.service.ts
   12 tokens  packages/server/api/src/app/oss-ee/oauth-apps/platform-oauth2.service.ts
    8 tokens  packages/server/api/src/app/oss-ee/oss-ee-core.ts
   11 tokens  packages/server/api/src/app/oss-ee/oss-ee-entities.ts
    0 tokens  packages/server/api/src/app/oss-ee/oss-ee-feature.ts
    0 tokens  packages/server/api/src/app/oss-ee/oss-ee-legacy.ts
   11 tokens  packages/server/api/src/app/oss-ee/oss-ee.module.ts
   18 tokens  packages/server/api/src/app/oss-ee/pieces/piece-set-config.ts
   12 tokens  packages/server/api/src/app/oss-ee/pieces/piece-set.controller.ts
   21 tokens  packages/server/api/src/app/oss-ee/pieces/piece-set.service.ts
   29 tokens  packages/server/api/src/app/oss-ee/pieces/piece-visibility.ts
   19 tokens  packages/server/api/src/app/oss-ee/pieces/pieces.entities.ts
   15 tokens  packages/server/api/src/app/oss-ee/pieces/pieces.feature.ts
   21 tokens  packages/server/api/src/app/oss-ee/platform-projects-users/platform-projects-users.entities.ts
   11 tokens  packages/server/api/src/app/oss-ee/platform-projects-users/platform-projects-users.feature.ts
   14 tokens  packages/server/api/src/app/oss-ee/platform-projects-users/platform-projects-users.jobs.ts
   17 tokens  packages/server/api/src/app/oss-ee/platform-projects-users/platform-projects-users.limits.ts
   23 tokens  packages/server/api/src/app/oss-ee/platform-projects-users/platform-projects-users.module.ts
   36 tokens  packages/server/api/src/app/oss-ee/platform-projects-users/platform-projects-users.service.ts
   16 tokens  packages/server/api/src/app/oss-ee/platform-projects-users/project-plan.service.ts
   15 tokens  packages/server/api/src/app/oss-ee/platform-webhooks/platform-webhooks.controller.ts
    0 tokens  packages/server/api/src/app/oss-ee/platform-webhooks/platform-webhooks.entities.ts
   11 tokens  packages/server/api/src/app/oss-ee/platform-webhooks/platform-webhooks.feature.ts
   19 tokens  packages/server/api/src/app/oss-ee/platform-webhooks/platform-webhooks.module.ts
   19 tokens  packages/server/api/src/app/oss-ee/platform/platform-plan.entity.ts
   11 tokens  packages/server/api/src/app/oss-ee/platform/platform-plan.service.ts
   25 tokens  packages/server/api/src/app/oss-ee/project-members/project-members.entities.ts
    8 tokens  packages/server/api/src/app/oss-ee/project-members/project-members.feature.ts
   17 tokens  packages/server/api/src/app/oss-ee/project-members/project-members.module.ts
   23 tokens  packages/server/api/src/app/oss-ee/project-members/project-members.service.ts
   14 tokens  packages/server/api/src/app/oss-ee/project-releases/git-sync/git-cli.ts
   15 tokens  packages/server/api/src/app/oss-ee/project-releases/git-sync/git-sync.module.ts
   20 tokens  packages/server/api/src/app/oss-ee/project-releases/git-sync/git-sync.service.ts
   15 tokens  packages/server/api/src/app/oss-ee/project-releases/project-release/project-release.module.ts
   34 tokens  packages/server/api/src/app/oss-ee/project-releases/project-release/project-release.service.ts
   21 tokens  packages/server/api/src/app/oss-ee/project-releases/project-releases.entities.ts
   13 tokens  packages/server/api/src/app/oss-ee/project-releases/project-releases.feature.ts
   17 tokens  packages/server/api/src/app/oss-ee/project-releases/project-replace/project-replace.module.ts
   29 tokens  packages/server/api/src/app/oss-ee/project-releases/project-replace/project-replace.service.ts
   18 tokens  packages/server/api/src/app/oss-ee/project-releases/project-state/project-diff.service.ts
   17 tokens  packages/server/api/src/app/oss-ee/project-releases/project-state/project-state-helper.ts
   20 tokens  packages/server/api/src/app/oss-ee/project-releases/project-state/project-state.service.ts
   22 tokens  packages/server/api/src/app/oss-ee/project-releases/project-state/table-state.ts
   14 tokens  packages/server/api/src/app/oss-ee/project-roles-rbac/project-roles-rbac.entities.ts
    0 tokens  packages/server/api/src/app/oss-ee/project-roles-rbac/project-roles-rbac.feature.ts
   18 tokens  packages/server/api/src/app/oss-ee/project-roles-rbac/project-roles-rbac.module.ts
   19 tokens  packages/server/api/src/app/oss-ee/project-roles-rbac/project-roles-rbac.service.ts
   16 tokens  packages/server/api/src/app/oss-ee/project-roles-rbac/rbac.service.ts
    0 tokens  packages/server/api/src/app/oss-ee/scim/scim.entities.ts
    0 tokens  packages/server/api/src/app/oss-ee/scim/scim.feature.ts
   22 tokens  packages/server/api/src/app/oss-ee/secret-managers/providers/aws-provider.ts
   13 tokens  packages/server/api/src/app/oss-ee/secret-managers/providers/cyberark-provider.ts
   13 tokens  packages/server/api/src/app/oss-ee/secret-managers/providers/hashicorp-provider.ts
   20 tokens  packages/server/api/src/app/oss-ee/secret-managers/providers/onepassword-provider.ts
   13 tokens  packages/server/api/src/app/oss-ee/secret-managers/providers/provider.ts
   25 tokens  packages/server/api/src/app/oss-ee/secret-managers/secret-manager-cache.ts
   24 tokens  packages/server/api/src/app/oss-ee/secret-managers/secret-managers.controller.ts
   15 tokens  packages/server/api/src/app/oss-ee/secret-managers/secret-managers.entities.ts
    9 tokens  packages/server/api/src/app/oss-ee/secret-managers/secret-managers.feature.ts
   23 tokens  packages/server/api/src/app/oss-ee/secret-managers/secret-managers.module.ts
   36 tokens  packages/server/api/src/app/oss-ee/secret-managers/secret-managers.service.ts
   14 tokens  packages/server/api/src/app/oss-ee/sso/federated.controller.ts
   19 tokens  packages/server/api/src/app/oss-ee/sso/google-provider.ts
   23 tokens  packages/server/api/src/app/oss-ee/sso/saml-attributes.ts
   17 tokens  packages/server/api/src/app/oss-ee/sso/saml-client.ts
   14 tokens  packages/server/api/src/app/oss-ee/sso/saml.controller.ts
    0 tokens  packages/server/api/src/app/oss-ee/sso/sso.entities.ts
   13 tokens  packages/server/api/src/app/oss-ee/sso/sso.feature.ts
   23 tokens  packages/server/api/src/app/oss-ee/sso/sso.service.ts
    0 tokens  packages/server/api/src/app/oss-ee/templates/templates.entities.ts
    0 tokens  packages/server/api/src/app/oss-ee/templates/templates.feature.ts
   15 tokens  packages/server/api/src/app/oss-ee/templates/templates.service.ts
```

Runs of 25 tokens or more were printed from the implementation side and reviewed. Every one is dictated by a fixed external contract:
- Index definitions (names, columns, partial-index predicates) of the existing tables, taken from the CE migrations and introspection.
- Function signatures fixed by binding tests and CE call sites.
- Field-by-field mappings onto shared request/response types, where the field names are fixed by `@activepieces/shared`.
- Import lists of shared types.
- An OpenAPI description sentence that came through the spec from MIT `docs/openapi.json`.

The longest run is 36 tokens (about one statement). No copied control flow, algorithms or non-trivial logic were found. Conclusion: no evidence of copying beyond merger-doctrine functional elements.
