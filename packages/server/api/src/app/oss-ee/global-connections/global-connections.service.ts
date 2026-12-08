import { isNil } from '@activepieces/core-utils'
import { AppConnectionScope } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { appConnectionsRepo } from '../../app-connection/app-connection-service/app-connection-service'
import { platformService } from '../../platform/platform.service'

// Makes the project's membership in the platform's global connections match `externalIds`.
// Undefined means "leave as is", so project create/update can pass the request field straight through.
async function assignToProject({ log, projectId, platformId, externalIds }: AssignToProjectParams): Promise<void> {
    if (isNil(externalIds)) {
        return
    }
    const platform = await platformService(log).getOneWithPlanAndUsageOrThrow(platformId)
    if (!platform.plan.globalConnectionsEnabled) {
        return
    }
    const connections = await appConnectionsRepo().find({
        where: { platformId, scope: AppConnectionScope.PLATFORM },
        select: ['id', 'externalId', 'projectIds'],
    })
    const listed = new Set(externalIds)
    const updates = connections.flatMap((connection) => {
        const assigned = connection.projectIds.includes(projectId)
        if (listed.has(connection.externalId) && !assigned) {
            return [{ id: connection.id, projectIds: [...connection.projectIds, projectId] }]
        }
        if (!listed.has(connection.externalId) && assigned) {
            return [{ id: connection.id, projectIds: connection.projectIds.filter((id) => id !== projectId) }]
        }
        return []
    })
    await Promise.all(updates.map(({ id, projectIds }) =>
        appConnectionsRepo().update({ id, platformId, scope: AppConnectionScope.PLATFORM }, { projectIds }),
    ))
}

export const globalConnectionsService = { assignToProject }

type AssignToProjectParams = {
    log: FastifyBaseLogger
    projectId: string
    platformId: string
    externalIds: string[] | undefined
}
