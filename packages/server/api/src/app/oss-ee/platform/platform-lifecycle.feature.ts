import { userHooks } from '../../user/user-hooks'
import { OssEeFeature } from '../oss-ee-feature'
import { platformSeats } from './platform-seats'

export const platformLifecycleFeature: OssEeFeature = {
    name: 'platform-lifecycle',
    register: async () => {
        userHooks.set((log) => ({
            postCreate: async () => undefined,
            assertUsersWithinLimit: (params) => platformSeats.assertUsersWithinLimit({ ...params, log }),
        }))
    },
}
