import { applicationEvents } from '../../helper/application-events'
import { OssEeFeature } from '../oss-ee-feature'
import { auditLogsController } from './audit-logs.controller'
import { auditLogsService } from './audit-logs.service'

export const auditLogsFeature: OssEeFeature = {
    name: 'audit-logs',
    register: async ({ app }) => {
        applicationEvents(app.log).registerListeners(app.log, {
            userEvent: auditLogsService.userEventListener,
            workerEvent: auditLogsService.workerEventListener,
        })
        await app.register(auditLogsController, { prefix: '/v1/audit-events' })
    },
}
