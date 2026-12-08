import { apId, isNil } from '@activepieces/core-utils'
import { PlatformPlan, PlatformPlanLimits } from '@activepieces/shared'
import { repoFactory } from '../../core/db/repo-factory'
import { platformPlanEntity } from './platform-plan.entity'

const platformPlanRepo = repoFactory<PlatformPlan>(platformPlanEntity)


// Defaults for a newly created row. Billing, license keys and AI credits are out of scope: every other capability
// is on and nothing is capped.
const OSS_EE_DEFAULT_PLAN: PlatformPlanLimits = {
    plan: null,
    includedCredits: 0,
    tablesEnabled: true,
    eventStreamingEnabled: true,
    environmentsEnabled: true,
    analyticsEnabled: true,
    showPoweredBy: false,
    auditLogEnabled: true,
    embeddingEnabled: true,
    agentsEnabled: true,
    aiProvidersEnabled: true,
    chatEnabled: true,
    workerGroupsEnabled: false,
    managePiecesEnabled: true,
    manageTemplatesEnabled: true,
    customAppearanceEnabled: true,
    projectRolesEnabled: true,
    globalConnectionsEnabled: true,
    customRolesEnabled: true,
    apiKeysEnabled: true,
    ssoEnabled: true,
    secretManagersEnabled: true,
    scimEnabled: true,
    licenseKey: null,
    licenseExpiresAt: null,
    projectsLimit: null,
    activeFlowsLimit: null,
    dedicatedWorkers: null,
    canary: false,
    customPiecesEnabled: true,
    billedTeamProjectsLimit: null,
    usersLimit: null,
    scheduledUsersLimit: null,
    customDomainsEnabled: false,
    workerGroupId: null,
}

// The row is the source of truth (so a flag switched off in platform_plan is respected). Platforms that predate the row,
// or were created without one, get it on first read.
export const ossEePlanService = {
    async getOrCreateForPlatform({ platformId }: { platformId: string }): Promise<PlatformPlanLimits> {
        const existing = await platformPlanRepo().findOneBy({ platformId })
        if (!isNil(existing)) {
            return toLimits(existing)
        }
        await platformPlanRepo()
            .createQueryBuilder()
            .insert()
            .values({ ...OSS_EE_DEFAULT_PLAN, id: apId(), platformId })
            .orIgnore()
            .execute()
        return toLimits(await platformPlanRepo().findOneByOrFail({ platformId }))
    },
}

function toLimits(plan: PlatformPlan): PlatformPlanLimits {
    const { id: _id, platformId: _platformId, created: _created, updated: _updated, ...limits } = plan
    return limits
}
