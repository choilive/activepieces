import { FastifyInstance } from 'fastify'
import { agentsFeature } from './agents/agents.feature'
import { alertsFeature } from './alerts/alerts.feature'
import { apiKeysFeature } from './api-keys/api-keys.feature'
import { auditLogsFeature } from './audit-logs/audit-logs.feature'
import { chatFeature } from './chat/chat.feature'
import { concurrencyPoolsFeature } from './concurrency-pools/concurrency-pools.feature'
import { embedSubdomainFeature } from './embed-subdomain/embed-subdomain.feature'
import { embeddingFeature } from './embedding/embedding.feature'
import { globalConnectionsFeature } from './global-connections/global-connections.feature'
import { localAuthnOtpFeature } from './local-authn-otp/local-authn-otp.feature'
import { oauthAppsFeature } from './oauth-apps/oauth-apps.feature'
import { ossEeCore } from './oss-ee-core'
import { OssEeFeature } from './oss-ee-feature'
import { piecesFeature } from './pieces/pieces.feature'
import { platformLifecycleFeature } from './platform/platform-lifecycle.feature'
import { platformProjectsUsersFeature } from './platform-projects-users/platform-projects-users.feature'
import { platformWebhooksFeature } from './platform-webhooks/platform-webhooks.feature'
import { projectMembersFeature } from './project-members/project-members.feature'
import { projectReleasesFeature } from './project-releases/project-releases.feature'
import { projectRolesRbacFeature } from './project-roles-rbac/project-roles-rbac.feature'
import { scimFeature } from './scim/scim.feature'
import { secretManagersFeature } from './secret-managers/secret-managers.feature'
import { ssoFeature } from './sso/sso.feature'
import { templatesFeature } from './templates/templates.feature'

// One slot per feature: a feature agent only edits <feature>/<feature>.feature.ts.
const ossEeFeatures: OssEeFeature[] = [
    ssoFeature,
    localAuthnOtpFeature,
    projectRolesRbacFeature,
    projectMembersFeature,
    apiKeysFeature,
    auditLogsFeature,
    embeddingFeature,
    projectReleasesFeature,
    globalConnectionsFeature,
    secretManagersFeature,
    scimFeature,
    alertsFeature,
    oauthAppsFeature,
    piecesFeature,
    platformWebhooksFeature,
    chatFeature,
    agentsFeature,
    embedSubdomainFeature,
    concurrencyPoolsFeature,
    templatesFeature,
    platformProjectsUsersFeature,
    platformLifecycleFeature,
]

async function registerOssEe({ app }: { app: FastifyInstance }): Promise<void> {
    await ossEeCore.register({ app })
    for (const feature of ossEeFeatures) {
        await feature.register({ app })
    }
}

export const ossEe = { register: registerOssEe, features: ossEeFeatures }
