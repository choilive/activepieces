import { apId, isNil } from '@activepieces/core-utils'
import { ApEdition, OPEN_SOURCE_PLAN, PlatformPlan, PlatformPlanLimits } from '@activepieces/shared'
import { In } from 'typeorm'
import { repoFactory } from '../../core/db/repo-factory'
import { system } from '../../helper/system/system'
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
    customDomainsEnabled: true,
    workerGroupId: null,
}

// The row is the source of truth (so a flag switched off in platform_plan is respected). Platforms that predate the row,
// or were created without one, get it on first read.
export const ossEePlanService = {
    async findPlatformIdsWithEventStreaming({ platformIds }: { platformIds: string[] }): Promise<string[]> {
        if (platformIds.length === 0) {
            return []
        }
        const disabled = await platformPlanRepo().find({ where: { platformId: In(platformIds), eventStreamingEnabled: false }, select: { platformId: true } })
        const disabledIds = new Set(disabled.map((plan) => plan.platformId))
        return platformIds.filter((id) => !disabledIds.has(id))
    },

    async getOrCreateForPlatform({ platformId }: { platformId: string }): Promise<PlatformPlanLimits> {
        const existing = await platformPlanRepo().findOneBy({ platformId })
        if (!isNil(existing)) {
            return withEditionPolicy(toLimits(existing))
        }
        await platformPlanRepo()
            .createQueryBuilder()
            .insert()
            .values({ ...OSS_EE_DEFAULT_PLAN, id: apId(), platformId })
            .orIgnore()
            .execute()
        return withEditionPolicy(toLimits(await platformPlanRepo().findOneByOrFail({ platformId })))
    },
}

function toLimits(plan: PlatformPlan): PlatformPlanLimits {
    const { id: _id, platformId: _platformId, created: _created, updated: _updated, ...limits } = plan
    return limits
}

// Upstream Community never gates AI providers; the other capabilities follow the row.
function withEditionPolicy(limits: PlatformPlanLimits): PlatformPlanLimits {
    return system.getEdition() === ApEdition.COMMUNITY ? { ...limits, aiProvidersEnabled: OPEN_SOURCE_PLAN.aiProvidersEnabled } : limits
}
