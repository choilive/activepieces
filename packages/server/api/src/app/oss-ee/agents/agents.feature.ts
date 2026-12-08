import { ActivepiecesError, ErrorCode } from '@activepieces/core-utils'
import { AgentVisibility } from '@activepieces/shared'
import { In } from 'typeorm'
import { flowPublishHooks } from '../../flows/flow/flow-publish-hooks'
import { OssEeFeature } from '../oss-ee-feature'
import { pieceSetService } from '../pieces/piece-set.service'
import { agentEntity } from './agents.entities'
import { ossEeAgentsModule } from './agents.module'

export const agentsFeature: OssEeFeature = {
    name: 'agents',
    register: async ({ app }) => {
        flowPublishHooks.set((log) => ({
            async assertReferencesResolve({ projectId, agentExternalIds, entityManager }): Promise<void> {
                const wanted = [...new Set(agentExternalIds.filter((externalId) => externalId.length > 0))]
                if (wanted.length === 0) {
                    return
                }
                const found = await entityManager.getRepository(agentEntity).find({ where: { projectId, externalId: In(wanted) } })
                const missing = wanted.find((externalId) => !found.some((agent) => agent.externalId === externalId && agent.published !== null && agent.visibility === AgentVisibility.PROJECT))
                if (missing !== undefined) {
                    throw new ActivepiecesError({ code: ErrorCode.VALIDATION, params: { message: `Agent ${missing} is not published in this project` } })
                }
            },
            findMissingRequiredActions(params) {
                return pieceSetService(log).findMissingRequiredActions(params)
            },
        }))
        await app.register(ossEeAgentsModule)
    },
}
