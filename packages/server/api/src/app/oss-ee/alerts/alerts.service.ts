import { FailedStep, flowStructureUtil } from '@activepieces/core-execution'
import { ActivepiecesError, apId, ErrorCode, isNil, ProjectId, SeekPage, tryCatch } from '@activepieces/core-utils'
import { Alert, AlertChannel, Project, ProjectType } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { Equal, ILike } from 'typeorm'
import { userIdentityService } from '../../authentication/user-identity/user-identity-service'
import { repoFactory } from '../../core/db/repo-factory'
import { redisConnections } from '../../database/redis-connections'
import { flowService } from '../../flows/flow/flow.service'
import { flowVersionService } from '../../flows/flow-version/flow-version.service'
import { domainHelper } from '../../helper/domain-helper'
import { buildPaginator } from '../../helper/pagination/build-paginator'
import { paginationHelper } from '../../helper/pagination/pagination-utils'
import { projectService } from '../../project/project-service'
import { userService } from '../../user/user-service'
import { ossEeEmailService } from '../helper/email/email-service'
import { alertEntity } from './alerts.entities'

const alertRepo = repoFactory(alertEntity)

const FAILURE_DEDUPE_WINDOW_SECONDS = 24 * 60 * 60

export const ossEeAlertsService = (log: FastifyBaseLogger) => ({
    async add({ projectId, channel, receiver }: AddParams): Promise<Alert> {
        const normalizedReceiver = receiver.toLowerCase()
        const project = await projectService(log).getOneOrThrow(projectId)
        if (project.type === ProjectType.PERSONAL) {
            const ownerEmail = await getUserEmail({ log, userId: project.ownerId })
            if (ownerEmail !== normalizedReceiver) {
                throw new ActivepiecesError({
                    code: ErrorCode.VALIDATION,
                    params: { message: 'Personal projects can only alert the project owner' },
                })
            }
        }
        const existing = await alertRepo().findOneBy({ projectId, receiver: ILike(escapeLike(normalizedReceiver)) })
        if (!isNil(existing)) {
            throw new ActivepiecesError({
                code: ErrorCode.EXISTING_ALERT_CHANNEL,
                params: { email: receiver },
            })
        }
        return alertRepo().save({
            id: apId(),
            projectId,
            channel,
            receiver: normalizedReceiver,
        })
    },

    async list({ projectId, cursor, limit }: ListParams): Promise<SeekPage<Alert>> {
        const decodedCursor = paginationHelper.decodeCursor(cursor ?? null)
        const paginator = buildPaginator({
            entity: alertEntity,
            query: {
                limit: limit ?? 10,
                order: 'DESC',
                afterCursor: decodedCursor.nextCursor,
                beforeCursor: decodedCursor.previousCursor,
            },
        })
        const queryBuilder = alertRepo()
            .createQueryBuilder('alert')
            .where({ projectId: Equal(projectId) })
        const { data, cursor: nextCursor } = await paginator.paginate(queryBuilder)
        return paginationHelper.createPage<Alert>(data, nextCursor)
    },

    async delete({ id, projectId }: DeleteParams): Promise<void> {
        await alertRepo().delete({ id, projectId })
    },

    async subscribeOnProjectCreate({ project, alertReceiverEmail }: SubscribeOnProjectCreateParams): Promise<void> {
        const receiver = project.type === ProjectType.TEAM
            ? alertReceiverEmail ?? null
            : await getUserEmail({ log, userId: project.ownerId })
        if (isNil(receiver)) {
            return
        }
        const { error } = await tryCatch(() => this.add({ projectId: project.id, channel: AlertChannel.EMAIL, receiver }))
        if (isNil(error)) {
            return
        }
        if (error instanceof ActivepiecesError && error.error.code === ErrorCode.EXISTING_ALERT_CHANNEL) {
            return
        }
        throw error
    },

    // Never throws: a failed alert must not break run processing.
    async sendAlertOnRunFinish(params: SendAlertParams): Promise<void> {
        const { error } = await tryCatch(() => dispatchFailureAlert({ log, ...params }))
        if (error) {
            log.warn({ error, flowRunId: params.flowRunId }, '[ossEeAlertsService#sendAlertOnRunFinish] failed to send alert')
        }
    },
})

async function dispatchFailureAlert({ log, issueToAlert, flowRunId, failedStep }: SendAlertParams & { log: FastifyBaseLogger }): Promise<void> {
    const isFirstFailure = await markFirstFailureOfWindow({ flowVersionId: issueToAlert.flowVersionId })
    if (!isFirstFailure) {
        return
    }
    const { projectId, flowVersionId, flowId, created } = issueToAlert
    const [flowVersion, project, alerts] = await Promise.all([
        flowVersionService(log).getOne(flowVersionId),
        projectService(log).getOneOrThrow(projectId),
        alertRepo().findBy({ projectId, channel: AlertChannel.EMAIL }),
    ])
    if (isNil(flowVersion)) {
        return
    }
    const receivers = alerts.map((alert) => alert.receiver)
    const ownerEmail = project.notifyFlowOwnerOnFailure
        ? await findFlowOwnerEmail({ log, flowId, projectId })
        : null
    const ownerAlreadyReceives = !isNil(ownerEmail) && receivers.some((receiver) => receiver.toLowerCase() === ownerEmail)
    const recipients = isNil(ownerEmail) || ownerAlreadyReceives ? receivers : [...receivers, ownerEmail]
    if (recipients.length === 0) {
        return
    }
    const runUrl = await domainHelper.getPublicUrl({ path: `projects/${projectId}/runs/${flowRunId}` })
    const variables = {
        projectName: project.displayName,
        flowName: flowVersion.displayName,
        createdAt: new Date(created).toUTCString(),
        failedStepNumber: String(flowStructureUtil.getStepNumber(flowVersion.trigger, failedStep.name)),
        failedStepDisplayName: failedStep.displayName,
        failedStepMessage: failedStep.message,
        runUrl,
    }
    for (const to of recipients) {
        await ossEeEmailService(log).send({ platformId: project.platformId, to, template: 'issue-created', variables })
    }
}

// Fixed window starting at the first failure: one alert per flow version per 24h.
async function markFirstFailureOfWindow({ flowVersionId }: { flowVersionId: string }): Promise<boolean> {
    const redis = await redisConnections.useExisting()
    const key = `flow_fail_count:${flowVersionId}`
    const count = await redis.incr(key)
    if (count === 1) {
        await redis.expire(key, FAILURE_DEDUPE_WINDOW_SECONDS)
    }
    return count === 1
}

async function findFlowOwnerEmail({ log, flowId, projectId }: { log: FastifyBaseLogger, flowId: string, projectId: ProjectId }): Promise<string | null> {
    const { data, error } = await tryCatch(async () => {
        const flow = await flowService(log).getOne({ id: flowId, projectId })
        if (isNil(flow) || isNil(flow.ownerId)) {
            return null
        }
        return getUserEmail({ log, userId: flow.ownerId })
    })
    if (error) {
        log.warn({ error, flowId }, '[ossEeAlertsService] failed to resolve flow owner email')
        return null
    }
    return data
}

async function getUserEmail({ log, userId }: { log: FastifyBaseLogger, userId: string }): Promise<string> {
    const user = await userService(log).getOrThrow({ id: userId })
    const identity = await userIdentityService(log).getOneOrFail({ id: user.identityId })
    return identity.email.toLowerCase()
}

function escapeLike(value: string): string {
    return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}

type AddParams = {
    projectId: ProjectId
    channel: AlertChannel
    receiver: string
}

type ListParams = {
    projectId: ProjectId
    cursor?: string
    limit?: number
}

type DeleteParams = {
    id: string
    projectId: ProjectId
}

type SubscribeOnProjectCreateParams = {
    project: Project
    alertReceiverEmail?: string | null
}

type SendAlertParams = {
    issueToAlert: {
        projectId: string
        flowVersionId: string
        flowId: string
        created: string
    }
    flowRunId: string
    failedStep: FailedStep
}
