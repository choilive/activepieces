import { ActivepiecesError, ApId, assertNotNullOrUndefined, ErrorCode, isNil, tryCatch } from '@activepieces/core-utils'
import { apDayjs } from '@activepieces/server-utils'
import { ApEdition, AuthenticationResponse, CreatePlatformRequest, FileType, hasActiveSubscription, PLATFORM_PURGE_DELAY_DAYS, PlatformResponse, PlatformWithoutSensitiveData, PrincipalType, SelfServeTrialState, SERVICE_KEY_SECURITY_OPENAPI, StartedSelfServeTrial, UpdatePlatformRequestBody, UserStatus } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { StatusCodes } from 'http-status-codes'
import { z } from 'zod'
import { userIdentityService } from '../authentication/user-identity/user-identity-service'
import { chatHooks } from '../chat/chat-hooks'
import { securityAccess } from '../core/security/authorization/fastify-security'
import { fileService } from '../file/file.service'
import { attachMultipartFieldsToBody } from '../helper/multipart-body'
import { networkUtils } from '../helper/network-utils'
import { system } from '../helper/system/system'
import { SystemJobName } from '../helper/system-jobs/common'
import { systemJobsSchedule } from '../helper/system-jobs/system-job'
import { userIdentityHelper } from '../helper/user-identity-helper'
import { ossEeAuthorization } from '../oss-ee/authorization/oss-ee-authorization'
import { platformTeardown } from '../oss-ee/platform/platform-teardown.service'
import { platformProjectHooks } from '../project/platform-project-hooks'
import { projectService } from '../project/project-service'
import { userRepo, userService } from '../user/user-service'
import { billingProvider } from './billing-provider'
import { platformPlanHooks } from './platform-plan-hooks'
import { platformService } from './platform.service'

const edition = system.getEdition()
export const platformController: FastifyPluginAsyncZod = async (app) => {
    app.post('/', CreatePlatformEndpoint, async (req) => {
        const isOnboarding = req.principal.type === PrincipalType.ONBOARDING
        if (!isOnboarding && edition !== ApEdition.CLOUD) {
            // only first ee/ce user will be able to have onboarding token. which means any other principal type should not be able to create platform
            throw new ActivepiecesError({
                code: ErrorCode.AUTHORIZATION,
                params: {
                    message: 'This action is unauthorized in non cloud editions',
                },
            })
        }
        const identityId = isOnboarding
            ? req.principal.id
            : (await userService(req.log).getOneOrFail({ id: req.principal.id })).identityId
        const { response } = await platformService(req.log).createPlatformWithProject({
            identityId,
            name: req.body.name,
            invalidatePreviousTokens: isOnboarding,
            isFirstPlatform: isOnboarding,
            callerTokenVersion: req.principal.type === PrincipalType.ONBOARDING ? req.principal.tokenVersion : undefined,
        })
        return response
    })

    app.post('/:id', UpdatePlatformRequest, async (req, _res) => {
        if (req.principal.platform.id !== req.params.id) {
            throw new ActivepiecesError({
                code: ErrorCode.AUTHORIZATION,
                params: {
                    message: 'You are not authorized to access this platform',
                },
            })
        }
        const platformId = req.principal.platform.id

        const [logoIconUrl, fullLogoUrl, favIconUrl] = await Promise.all([
            fileService(app.log).uploadPublicAsset({
                file: req.body.logoIcon,
                type: FileType.PLATFORM_ASSET,
                platformId,
                metadata: { platformId },
            }),
            fileService(app.log).uploadPublicAsset({
                file: req.body.fullLogo,
                type: FileType.PLATFORM_ASSET,
                platformId,
                metadata: { platformId },
            }),
            fileService(app.log).uploadPublicAsset({
                file: req.body.favIcon,
                type: FileType.PLATFORM_ASSET,
                platformId,
                metadata: { platformId },
            }),
        ])

        await platformService(req.log).runWithPlatformSettingsLock({
            platformId,
            fn: () => platformService(req.log).update({
                id: platformId,
                ...req.body,
                logoIconUrl,
                fullLogoUrl,
                favIconUrl,
                userId: req.principal.id,
                ip: networkUtils.clientIp(req),
            }),
        })
        const updated = await platformService(req.log).getOneWithPlanAndUsageOrThrow(platformId)
        return addSelfServeTrialToPlatform({ platform: updated, log: req.log, includeSelfServeTrial: req.principal.type === PrincipalType.USER })
    })

    app.get('/:id', GetPlatformRequest, async (req) => {
        if (req.principal.platform.id !== req.params.id) {
            throw new ActivepiecesError({
                code: ErrorCode.AUTHORIZATION,
                params: {
                    message: 'You are not authorized to access this platform',
                },
            })
        }
        const platform = await platformService(req.log).getOneWithPlanAndUsageOrThrow(req.principal.platform.id)
        if (req.principal.type === PrincipalType.USER) {
            const isEmbedded = await userIdentityHelper(req.log).isUserEmbedded(req.principal.id)
            const chatEnabled = await chatHooks.get(req.log).resolveChatEnabledForUser({ userId: req.principal.id, platform, isEmbedded })
            return addSelfServeTrialToPlatform({
                log: req.log,
                includeSelfServeTrial: !isEmbedded,
                platform: {
                    ...platform,
                    plan: {
                        ...platform.plan,
                        chatEnabled,
                        ...(isEmbedded ? { licenseKey: null } : {}),
                    },
                },
            })
        }
        return platform
    })

    app.get('/assets/:id', GetAssetRequest, async (req, reply) => {
        const { fileName, metadata, data } = await fileService(app.log).getDataOrThrow({
            fileId: req.params.id,
            type: [FileType.PLATFORM_ASSET, FileType.USER_PROFILE_PICTURE],
        })

        return reply
            .header(
                'Content-Disposition',
                `attachment; filename="${encodeURI(fileName ?? '')}"`,
            )
            .type(metadata?.mimetype ?? 'application/octet-stream')
            .status(StatusCodes.OK)
            .send(data)
    })


    if (edition === ApEdition.CLOUD) {
        app.delete('/:id', DeletePlatformRequest, async (req, res) => {
            await ossEeAuthorization.platformToEditMustBeOwnedByCurrentUser(req, res)
            assertNotNullOrUndefined(req.principal.platform.id, 'platformId')
            const platformId = req.params.id
            const platformPlan = await platformPlanHooks.get(req.log).getOrCreateForPlatform(platformId)
            if (hasActiveSubscription(platformPlan.plan)) {
                throw new ActivepiecesError({
                    code: ErrorCode.DOES_NOT_MEET_BUSINESS_REQUIREMENTS,
                    params: {
                        message: 'Cancel your subscription before deleting this platform',
                    },
                })
            }
            await platformPlanHooks.get(req.log).deleteStripeCustomer(req.params.id)

            const user = await userService(req.log).getOneOrFail({ id: req.principal.id })
            await userRepo().update(
                { id: user.id, platformId },
                { status: UserStatus.INACTIVE },
            )

            const projectIds = await projectService(req.log).getProjectIdsByPlatform(platformId)
            await Promise.all(
                projectIds.map((projectId) =>
                    platformProjectHooks.get(req.log).markForDeletion({
                        id: projectId,
                        platformId,
                    }),
                ),
            )
            const purgeDate = apDayjs().add(PLATFORM_PURGE_DELAY_DAYS, 'day')

            await systemJobsSchedule(req.log).upsertJob({
                job: {
                    name: SystemJobName.HARD_DELETE_PLATFORM,
                    data: { platformId },
                    jobId: `hard-delete-platform-${platformId}`,
                },
                schedule: {
                    type: 'one-time',
                    date: purgeDate,
                },
                customConfig: {
                    attempts: 25,
                    backoff: {
                        type: 'fixed',
                        delay: 60000,
                    },
                },
            })

            await platformTeardown(req.log).begin({ platformId })
            const { error: emailError } = await tryCatch(async () => {
                const identity = await userIdentityService(req.log).getBasicInformation(user.identityId)
                await platformTeardown(req.log).sendDeletedEmail({ platformId, ownerEmail: identity.email, purgeDate })
            })
            if (!isNil(emailError)) {
                req.log.warn({ err: emailError, platform: { id: platformId } }, 'Failed to send the platform deleted email')
            }

            return res.status(StatusCodes.NO_CONTENT).send()
        })
    }
}

async function addSelfServeTrialToPlatform<T extends PlatformWithoutSensitiveData>({ platform, log, includeSelfServeTrial }: AddSelfServeTrialToPlatformParams<T>): Promise<T & { selfServeTrial?: StartedSelfServeTrial }> {
    if (!includeSelfServeTrial) {
        return platform
    }
    const selfServeTrial = await billingProvider.get(log).getSelfServeTrialInfo({ platformId: platform.id })
    switch (selfServeTrial.state) {
        case SelfServeTrialState.ACTIVE:
        case SelfServeTrialState.ENDED:
            return { ...platform, selfServeTrial }
        default:
            return platform
    }
}

const CreatePlatformEndpoint = {
    config: {
        security: securityAccess.unscoped([PrincipalType.ONBOARDING, PrincipalType.USER]),
    },
    schema: {
        body: CreatePlatformRequest,
        response: {
            [StatusCodes.OK]: AuthenticationResponse,
        },
    },
}

const UpdatePlatformRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER]),
    },
    preValidation: attachMultipartFieldsToBody,
    schema: {
        body: UpdatePlatformRequestBody,
        params: z.object({
            id: ApId,
        }),
        response: {
            [StatusCodes.OK]: PlatformResponse,
        },
    },
}


const GetPlatformRequest = {
    config: {
        security: securityAccess.publicPlatform([PrincipalType.USER, PrincipalType.SERVICE]),
    },
    schema: {
        tags: ['platforms'],
        security: [SERVICE_KEY_SECURITY_OPENAPI],
        description: 'Get a platform by id',
        params: z.object({
            id: ApId,
        }),
        response: {
            [StatusCodes.OK]: PlatformResponse,
        },
    },
}

const DeletePlatformRequest = {
    config: {
        security: securityAccess.platformAdminOnly([PrincipalType.USER]),
    },
    schema: {
        params: z.object({
            id: ApId,
        }),
    },
}

const GetAssetRequest = {
    config: {
        security: securityAccess.public(),
    },
    schema: {
        params: z.object({
            id: z.string(),
        }),
    },
}

type AddSelfServeTrialToPlatformParams<T> = {
    platform: T
    log: FastifyBaseLogger
    includeSelfServeTrial: boolean
}
