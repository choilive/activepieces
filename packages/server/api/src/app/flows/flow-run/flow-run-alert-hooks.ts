import { FailedStep } from '@activepieces/core-execution'
import { hooksFactory } from '../../helper/hooks-factory'

export const flowRunAlertHooks = hooksFactory.create<FlowRunAlertHooks>(() => ({
    sendAlertOnRunFinish: async () => undefined,
}))

export type FlowRunAlertHooks = {
    sendAlertOnRunFinish(params: {
        issueToAlert: { projectId: string, flowVersionId: string, flowId: string, created: string }
        flowRunId: string
        failedStep: FailedStep
    }): Promise<void>
}
