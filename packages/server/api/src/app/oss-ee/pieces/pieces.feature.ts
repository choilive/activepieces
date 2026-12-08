import { pieceVisibilityHooks } from '../../pieces/metadata/piece-visibility-hooks'
import { OssEeFeature } from '../oss-ee-feature'
import { pieceSetController } from './piece-set.controller'
import { pieceVisibility } from './piece-visibility'

// Project post-create assignment of the Default set is exposed as
// pieceSetService(log).assignDefaultOnProjectCreated and must be called from
// platform-projects-users' projectHooks.postCreate.
export const piecesFeature: OssEeFeature = {
    name: 'pieces',
    register: async ({ app }) => {
        pieceVisibilityHooks.set((log) => ({
            resolveVisibility: (params) => pieceVisibility.resolveVisibility({ ...params, log }),
        }))
        await app.register(pieceSetController, { prefix: '/v1/piece-sets' })
    },
}
