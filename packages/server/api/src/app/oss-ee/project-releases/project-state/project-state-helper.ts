import { ActivepiecesError, isNil } from '@activepieces/core-utils'
import { FlowOperationType, FlowState, FlowStatus, FlowSyncError, FlowVersion, PopulatedFlow } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { flowService } from '../../../flows/flow/flow.service'
import { migrateFlowVersionTemplate } from '../../../flows/flow-version/migrations'
import { folderRepo } from '../../../flows/folder/folder.service'
import { projectService } from '../../../project/project-service'

// Positional signatures are pinned by the apply unit tests.
const projectStateHelper = (log: FastifyBaseLogger) => ({
    async createFlowInProject(flowState: FlowState, projectId: string): Promise<PopulatedFlow> {
        const platformId = await getPlatformId({ projectId, log })
        const folderId = await resolveFolderId({ flowState, projectId })
        const created = await flowService(log).create({
            projectId,
            externalId: flowState.externalId,
            request: {
                displayName: flowState.version.displayName,
                projectId,
                ...(isNil(folderId) ? {} : { folderId }),
                metadata: flowState.metadata ?? undefined,
            },
        })
        return importVersion({ flowId: created.id, version: flowState.version, projectId, platformId, log })
    },

    async updateFlowInProject(originalFlow: FlowState, newFlow: FlowState, projectId: string): Promise<PopulatedFlow> {
        const platformId = await getPlatformId({ projectId, log })
        const updated = await importVersion({ flowId: originalFlow.id, version: newFlow.version, projectId, platformId, log })
        const folderId = await resolveFolderId({ flowState: newFlow, projectId })
        if (!isNil(folderId) && folderId !== updated.folderId) {
            return flowService(log).update({
                id: updated.id,
                userId: null,
                projectId,
                platformId,
                operation: { type: FlowOperationType.CHANGE_FOLDER, request: { folderId } },
            })
        }
        return updated
    },

    async deleteFlowFromProject(flowId: string, projectId: string): Promise<void> {
        await flowService(log).delete({ id: flowId, projectId })
    },

    async republishFlow({ flow, projectId, status }: RepublishParams): Promise<FlowSyncError | null> {
        try {
            const platformId = await getPlatformId({ projectId, log })
            await flowService(log).update({
                id: flow.id,
                userId: null,
                projectId,
                platformId,
                operation: { type: FlowOperationType.LOCK_AND_PUBLISH, request: { status } },
            })
            return null
        }
        catch (error) {
            log.warn({ flow: { id: flow.id }, project: { id: projectId }, error }, 'Failed to republish flow after project state apply')
            return { flowId: flow.id, message: describeError({ error }) }
        }
    },
})

function describeError({ error }: { error: unknown }): string {
    if (error instanceof ActivepiecesError) {
        const detail = error.error.params
        const message = typeof detail === 'object' && detail !== null && 'message' in detail && typeof detail.message === 'string' ? detail.message : undefined
        return isNil(message) ? error.message : `${message} (${error.error.code})`
    }
    return error instanceof Error ? error.message : String(error)
}

async function importVersion({ flowId, version, projectId, platformId, log }: ImportVersionParams): Promise<PopulatedFlow> {
    const migrated = await migrateFlowVersionTemplate({
        displayName: version.displayName,
        trigger: version.trigger,
        schemaVersion: version.schemaVersion ?? undefined,
        notes: version.notes ?? [],
        valid: false,
    })
    return flowService(log).update({
        id: flowId,
        userId: null,
        projectId,
        platformId,
        operation: {
            type: FlowOperationType.IMPORT_FLOW,
            request: {
                displayName: migrated.displayName,
                trigger: migrated.trigger,
                schemaVersion: migrated.schemaVersion,
                notes: migrated.notes,
            },
        },
    })
}

// Folders are matched across projects by externalId; unmatched flows stay unfiled.
async function resolveFolderId({ flowState, projectId }: { flowState: FlowState, projectId: string }): Promise<string | null> {
    if (isNil(flowState.folderId)) {
        return null
    }
    const folder = await folderRepo().findOneBy({ projectId, externalId: flowState.folderId })
    return folder?.id ?? null
}

async function getPlatformId({ projectId, log }: { projectId: string, log: FastifyBaseLogger }): Promise<string> {
    const project = await projectService(log).getOneOrThrow(projectId)
    return project.platformId
}

export { projectStateHelper }

type RepublishParams = {
    flow: PopulatedFlow
    projectId: string
    status: FlowStatus
}

type ImportVersionParams = {
    flowId: string
    version: FlowVersion
    projectId: string
    platformId: string
    log: FastifyBaseLogger
}
