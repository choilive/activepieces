import { EntitySchema } from 'typeorm'
import { agentsEntities } from './agents/agents.entities'
import { alertsEntities } from './alerts/alerts.entities'
import { apiKeysEntities } from './api-keys/api-keys.entities'
import { auditLogsEntities } from './audit-logs/audit-logs.entities'
import { chatEntities } from './chat/chat.entities'
import { concurrencyPoolsEntities } from './concurrency-pools/concurrency-pools.entities'
import { embedSubdomainEntities } from './embed-subdomain/embed-subdomain.entities'
import { embeddingEntities } from './embedding/embedding.entities'
import { globalConnectionsEntities } from './global-connections/global-connections.entities'
import { oauthAppsEntities } from './oauth-apps/oauth-apps.entities'
import { piecesEntities } from './pieces/pieces.entities'
import { platformPlanEntity } from './platform/platform-plan.entity'
import { platformProjectsUsersEntities } from './platform-projects-users/platform-projects-users.entities'
import { platformWebhooksEntities } from './platform-webhooks/platform-webhooks.entities'
import { projectMembersEntities } from './project-members/project-members.entities'
import { projectReleasesEntities } from './project-releases/project-releases.entities'
import { projectRolesRbacEntities } from './project-roles-rbac/project-roles-rbac.entities'
import { scimEntities } from './scim/scim.entities'
import { secretManagersEntities } from './secret-managers/secret-managers.entities'
import { ssoEntities } from './sso/sso.entities'
import { templatesEntities } from './templates/templates.entities'

// One slot per feature: a feature agent only edits <feature>/<feature>.entities.ts.
const ossEeEntities: EntitySchema<unknown>[] = [
    platformPlanEntity,
    ...ssoEntities,
    ...projectRolesRbacEntities,
    ...projectMembersEntities,
    ...apiKeysEntities,
    ...auditLogsEntities,
    ...embeddingEntities,
    ...projectReleasesEntities,
    ...globalConnectionsEntities,
    ...secretManagersEntities,
    ...scimEntities,
    ...alertsEntities,
    ...oauthAppsEntities,
    ...piecesEntities,
    ...platformWebhooksEntities,
    ...agentsEntities,
    ...chatEntities,
    ...embedSubdomainEntities,
    ...concurrencyPoolsEntities,
    ...templatesEntities,
    ...platformProjectsUsersEntities,
]

export { ossEeEntities }
