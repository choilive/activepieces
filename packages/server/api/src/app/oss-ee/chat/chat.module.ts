import { ActivepiecesError, ErrorCode } from '@activepieces/core-utils'
import { PrincipalType } from '@activepieces/shared'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { userIdentityHelper } from '../../helper/user-identity-helper'
import { platformService } from '../../platform/platform.service'
import { chatEvalController } from './chat-eval.controller'
import { ossEeChatVisibility } from './chat-visibility'
import { chatController } from './chat.controller'

export const chatModule: FastifyPluginAsyncZod = async (app) => {
    await app.register(chatUserModule, { prefix: '/v1/agents' })
    await app.register(chatEvalController, { prefix: '/v1/agents/eval' })
    await app.register(chatUserModule, { prefix: '/v1/chat' })
    await app.register(chatEvalController, { prefix: '/v1/chat/eval' })
}

const chatUserModule: FastifyPluginAsyncZod = async (app) => {
    app.addHook('preHandler', async (request) => {
        const { principal } = request
        if (principal.type !== PrincipalType.USER) {
            return
        }
        const platform = await platformService(request.log).getOneWithPlanAndUsageOrThrow(principal.platform.id)
        const isEmbedded = await userIdentityHelper(request.log).isUserEmbedded(principal.id)
        if (!ossEeChatVisibility.isChatEnabled({ platform, isEmbedded })) {
            throw new ActivepiecesError({
                code: ErrorCode.FEATURE_DISABLED,
                params: { message: 'Chat is not enabled for this user' },
            })
        }
    })
    await app.register(chatController)
}
