import { flowRunAlertHooks } from '../../flows/flow-run/flow-run-alert-hooks'
import { OssEeFeature } from '../oss-ee-feature'
import { ossEeAlertsModule } from './alerts.module'
import { ossEeAlertsService } from './alerts.service'

export const alertsFeature: OssEeFeature = {
    name: 'alerts',
    register: async ({ app }) => {
        await app.register(ossEeAlertsModule)
        flowRunAlertHooks.set((log) => ({
            sendAlertOnRunFinish: (params) => ossEeAlertsService(log).sendAlertOnRunFinish(params),
        }))
    },
}
