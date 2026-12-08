import { chatHooks } from '../../chat/chat-hooks'
import { SystemJobName } from '../../helper/system-jobs/common'
import { systemJobHandlers } from '../../helper/system-jobs/job-handlers'
import { systemJobsSchedule } from '../../helper/system-jobs/system-job'
import { OssEeFeature } from '../oss-ee-feature'
import { ossEeChatRpcHandlers } from './chat-rpc-handlers'
import { ossEeChatVisibility } from './chat-visibility'
import { chatModule } from './chat.module'
import { chatService } from './chat.service'

export const chatFeature: OssEeFeature = {
    name: 'chat',
    register: async ({ app }) => {
        chatHooks.set(() => ({
            rpcHandlers: ossEeChatRpcHandlers,
            resolveChatEnabledForUser: async ({ platform, isEmbedded }): Promise<boolean> => ossEeChatVisibility.isChatEnabled({ platform, isEmbedded }),
        }))
        await app.register(chatModule)
        systemJobHandlers.registerJobHandler(SystemJobName.CHAT_STALE_SWEEP, async () => {
            await chatService.recoverAllStaleStreamingConversations({ log: app.log })
        })
        await systemJobsSchedule(app.log).upsertJob({
            job: {
                name: SystemJobName.CHAT_STALE_SWEEP,
                data: {},
                jobId: SystemJobName.CHAT_STALE_SWEEP,
            },
            schedule: {
                type: 'repeated',
                cron: '* * * * *',
            },
        })
    },
}
