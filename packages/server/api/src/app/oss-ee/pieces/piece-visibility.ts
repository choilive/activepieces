import { isNil } from '@activepieces/core-utils'
import { PieceMetadataModel, PieceMetadataModelSummary } from '@activepieces/pieces-framework'
import { isComponentVisible, isPieceVisible, PieceSetConfig } from '@activepieces/shared'
import { repoFactory } from '../../core/db/repo-factory'
import { PieceVisibilityPolicy, ResolveVisibilityParams } from '../../pieces/metadata/piece-visibility-hooks'
import { ProjectEntity } from '../../project/project-entity'
import { pieceSetService } from './piece-set.service'

async function resolveVisibility({ platformId, projectId, log }: ResolveVisibilityParams): Promise<PieceVisibilityPolicy | null> {
    if (isNil(platformId) || isNil(projectId)) {
        return null
    }
    const service = pieceSetService(log)
    const project = await repoFactory(ProjectEntity)().findOneBy({ id: projectId, platformId })
    const assigned = isNil(project?.pieceSetId) ? null : await service.findById({ id: project.pieceSetId, platformId })
    const pieceSet = assigned ?? await service.getOrCreateDefault({ platformId })
    return buildPolicy(pieceSet.config)
}

function buildPolicy(config: PieceSetConfig): PieceVisibilityPolicy {
    const visible = (name: string): boolean => isPieceVisible({ pieces: config.pieces, name })
    return {
        isPieceVisible: visible,
        filterPieces: (pieces) => pieces.filter((piece) => visible(piece.name)),
        filterComponents: (summaries: PieceMetadataModelSummary[]) => summaries.map((summary) => ({
            ...summary,
            ...(isNil(summary.suggestedActions) ? {} : {
                suggestedActions: summary.suggestedActions.filter((action) => isComponentVisible({ selected: config.selectedActions[summary.name], name: action.name })),
            }),
            ...(isNil(summary.suggestedTriggers) ? {} : {
                suggestedTriggers: summary.suggestedTriggers.filter((trigger) => isComponentVisible({ selected: config.selectedTriggers[summary.name], name: trigger.name })),
            }),
        })),
        filterPieceComponents: (piece: PieceMetadataModel): PieceMetadataModel => ({
            ...piece,
            actions: pickVisible({ record: piece.actions, selected: config.selectedActions[piece.name] }),
            triggers: pickVisible({ record: piece.triggers, selected: config.selectedTriggers[piece.name] }),
        }),
    }
}

function pickVisible<V>({ record, selected }: { record: Record<string, V>, selected: string[] | undefined }): Record<string, V> {
    return Object.fromEntries(Object.entries(record).filter(([name]) => isComponentVisible({ selected, name })))
}

export const pieceVisibility = { resolveVisibility }
