import { PieceMetadataModel, PieceMetadataModelSummary } from '@activepieces/pieces-framework'
import { FastifyBaseLogger } from 'fastify'
import { hooksFactory } from '../../helper/hooks-factory'
import { PieceMetadataSchema } from './piece-metadata-entity'

export const pieceVisibilityHooks = hooksFactory.create<PieceVisibilityHooks>(() => ({
    resolveVisibility: async () => null,
}))

export type PieceVisibilityPolicy = {
    isPieceVisible(name: string): boolean
    filterPieces(pieces: PieceMetadataSchema[]): PieceMetadataSchema[]
    filterComponents(summaries: PieceMetadataModelSummary[]): PieceMetadataModelSummary[]
    filterPieceComponents(piece: PieceMetadataModel): PieceMetadataModel
}

export type ResolveVisibilityParams = {
    platformId?: string
    projectId?: string
    log: FastifyBaseLogger
}

export type PieceVisibilityHooks = {
    resolveVisibility(params: ResolveVisibilityParams): Promise<PieceVisibilityPolicy | null>
}
