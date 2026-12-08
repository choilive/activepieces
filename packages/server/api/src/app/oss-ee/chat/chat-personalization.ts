import { apId, isNil } from '@activepieces/core-utils'
import { ChatPersonalizationProgressEvent, ChatPersonalizationScope, ChatPersonalizationStatus, chatPersonalizationUtils, ChatPersonalizationView, ExecutePersonalizationResearchJobData, LATEST_JOB_DATA_SCHEMA_VERSION, PersonalizationConfigResponse, PersonalizationProfile, PersonalizationScope, PersonalizationUseCase, SavePersonalizationPrefillRequest, SavePersonalizationResultRequest, SendPersonalizationProgressRequest, UpsertChatPersonalizationRequest, WebsocketClientEvent, WorkerJobType } from '@activepieces/shared'
import dayjs from 'dayjs'
import { FastifyBaseLogger } from 'fastify'
import { FindOptionsWhere, In, IsNull } from 'typeorm'
import { z } from 'zod'
import { ProviderScope } from '../../ai/ai-key-scope'
import { aiProviderService } from '../../ai/ai-provider-service'
import { aiToolConfigService } from '../../ai/ai-tool-config-service'
import { repoFactory } from '../../core/db/repo-factory'
import { websocketService } from '../../core/websockets.service'
import { platformService } from '../../platform/platform.service'
import { userService } from '../../user/user-service'
import { jobQueue, JobType } from '../../workers/job-queue/job-queue'
import { chatDb } from './chat-db'
import { chatModels } from './chat-models'
import { chatPersonalizationEntity, ChatPersonalizationSchema } from './chat.entities'

const STALE_RESEARCH_MINUTES = 10
const IN_FLIGHT: ChatPersonalizationStatus[] = [ChatPersonalizationStatus.PENDING, ChatPersonalizationStatus.RESEARCHING]
const OPTED_OUT: ChatPersonalizationStatus[] = [ChatPersonalizationStatus.SKIPPED, ChatPersonalizationStatus.DISMISSED_LEGACY]

const personalizationRepo = repoFactory(chatPersonalizationEntity)

async function getView({ platformId, userId }: Scope): Promise<ChatPersonalizationView> {
    const { company, caller } = await loadRows({ platformId, userId })
    return buildView({ company: await failIfStale({ row: company }), caller: await failIfStale({ row: caller }) })
}

async function promptSection({ platformId, userId }: Scope): Promise<string | null> {
    const view = await getView({ platformId, userId })
    if (view.status !== ChatPersonalizationStatus.READY || isNil(view.profile)) {
        return null
    }
    const { profile } = view
    return [
        '## About the user\'s company',
        `- Company: ${profile.companyName} (${profile.website})`,
        `- What it does: ${profile.description}`,
        `- Industry: ${profile.industry}`,
        ...(isNil(profile.userRole) || profile.userRole.length === 0 ? [] : [`- The user\'s role: ${profile.userRole}`]),
    ].join('\n')
}

async function upsert({ platformId, userId, request, log }: Scope & { request: UpsertChatPersonalizationRequest, log: FastifyBaseLogger }): Promise<ChatPersonalizationView> {
    if (!request.personalize) {
        await saveCaller({ platformId, userId, changes: { status: ChatPersonalizationStatus.SKIPPED, researchToken: null } })
        return getView({ platformId, userId })
    }
    if (isNil(request.website) && isNil(request.role)) {
        await startUserResearch({ platformId, userId, log })
    }
    else {
        await startCompanyResearch({ platformId, userId, request, log })
    }
    return getView({ platformId, userId })
}

async function startCompanyResearch({ platformId, userId, request, log }: Scope & { request: UpsertChatPersonalizationRequest, log: FastifyBaseLogger }): Promise<void> {
    const { company } = await loadRows({ platformId, userId })
    const role = isNil(request.role) || request.role.length === 0 ? null : request.role
    await saveCaller({ platformId, userId, changes: { status: ChatPersonalizationStatus.PENDING, researchToken: null, ...(role === null ? {} : { role }) } })

    const platformName = isNil(company) ? (await platformService(log).getOneOrThrow(platformId)).name : null
    const website = isNil(request.website) || request.website.length === 0 ? null : parseWebsite({ website: request.website })
    const domain = website === null ? company?.domain ?? null : website.domain
    const companyText = website === null ? company?.companyText ?? chatPersonalizationUtils.companyFromPlatformName(platformName) : website.companyText
    const inputChanged = !isNil(company) && (domain !== company.domain || companyText !== company.companyText)
    const reusable = !isNil(company) && !inputChanged && (company.status === ChatPersonalizationStatus.READY || company.status === ChatPersonalizationStatus.RESEARCHING)
    if (reusable) {
        return
    }
    const researchToken = apId()
    await saveCompany({ platformId, changes: { domain, companyText, status: ChatPersonalizationStatus.PENDING, researchToken, profile: null, useCases: null } })
    await enqueue({ platformId, userId, scope: 'company', website: domain, companyText, role, researchToken, log })
}

async function startUserResearch({ platformId, userId, log }: Scope & { log: FastifyBaseLogger }): Promise<void> {
    const { company, caller } = await loadRows({ platformId, userId })
    const alreadyRunning = !isNil(caller) && (caller.status === ChatPersonalizationStatus.READY || (IN_FLIGHT.includes(caller.status) && !isNil(caller.researchToken)))
    if (alreadyRunning) {
        return
    }
    if (company?.status !== ChatPersonalizationStatus.READY) {
        await saveCaller({ platformId, userId, changes: { status: ChatPersonalizationStatus.PENDING, researchToken: null } })
        return
    }
    const researchToken = apId()
    await saveCaller({ platformId, userId, changes: { status: ChatPersonalizationStatus.PENDING, researchToken } })
    await enqueue({ platformId, userId, scope: 'user', website: company.domain ?? null, companyText: company.companyText ?? null, role: caller?.role ?? null, researchToken, log })
}

async function claimConfig({ platformId, userId, scope, researchToken, log }: Scope & { scope: PersonalizationScope, researchToken: string | null, log: FastifyBaseLogger }): Promise<PersonalizationConfigResponse> {
    if (isNil(researchToken)) {
        return { claimed: false }
    }
    const claimed = await chatDb.updateAndCount({
        repo: personalizationRepo(),
        where: { ...rowFilter({ platformId, userId, scope }), status: ChatPersonalizationStatus.PENDING, researchToken },
        set: { status: ChatPersonalizationStatus.RESEARCHING },
    })
    if (claimed === 0) {
        return { claimed: false }
    }
    const providerScope: ProviderScope = { type: 'platform' }
    const provider = await aiProviderService(log).getChatProvider({ platformId, scope: providerScope })
    if (isNil(provider)) {
        await finish({ platformId, userId, scope, researchToken, status: ChatPersonalizationStatus.FAILED, profile: null, useCases: null, message: 'No AI provider is configured', log })
        return { claimed: false }
    }
    const [modelId, fastModelId, { company, caller }, user, platform, aiTools] = await Promise.all([
        chatModels.resolveModelId({ provider, tierId: 'smart', scope: providerScope, log }),
        chatModels.resolveModelId({ provider, tierId: 'fast', scope: providerScope, log }),
        loadRows({ platformId, userId }),
        userService(log).getMetaInformation({ id: userId }),
        platformService(log).getOneOrThrow(platformId),
        aiToolConfigService(log).getEnabledTools({ platformId }),
    ])
    return {
        claimed: true,
        credentials: provider,
        modelId,
        fastModelId,
        user: { firstName: user.firstName, lastName: user.lastName, email: user.email },
        platformName: platform.name,
        website: company?.domain ?? null,
        companyText: company?.companyText ?? null,
        role: caller?.role ?? null,
        companyProfile: scope === 'user' ? company?.profile ?? null : null,
        webSearch: aiTools.webSearch ?? null,
    }
}

async function sendProgress({ platformId, userId, scope, researchToken, phase, message }: SendPersonalizationProgressRequest): Promise<void> {
    if (!(await tokenMatches({ platformId, userId, scope, researchToken }))) {
        return
    }
    emit({ userId, event: { platformId, scope: scopeEnum({ scope }), phase, message, done: false } })
}

async function saveResult({ platformId, userId, scope, researchToken, status, profile, useCases, log }: SavePersonalizationResultRequest & { log: FastifyBaseLogger }): Promise<void> {
    if (isNil(researchToken) || !(await tokenMatches({ platformId, userId, scope, researchToken }))) {
        return
    }
    const parsedProfile = PersonalizationProfile.safeParse(profile)
    const parsedUseCases = z.array(PersonalizationUseCase).safeParse(useCases)
    const ready = status === 'READY' && parsedProfile.success && parsedUseCases.success
    await finish({
        platformId,
        userId,
        scope,
        researchToken,
        status: ready ? ChatPersonalizationStatus.READY : ChatPersonalizationStatus.FAILED,
        profile: parsedProfile.success ? parsedProfile.data : null,
        useCases: parsedUseCases.success ? parsedUseCases.data : null,
        message: ready ? 'Done' : 'Research failed',
        log,
    })
}

async function sendPrefill({ platformId, userId, role, confidence }: SavePersonalizationPrefillRequest): Promise<void> {
    emit({ userId, event: { platformId, scope: ChatPersonalizationScope.COMPANY, phase: 'prefill', message: 'Prefill', done: false, prefill: { role, confidence } } })
}

async function finish({ platformId, userId, scope, researchToken, status, profile, useCases, message, log }: Scope & {
    scope: PersonalizationScope
    researchToken: string
    status: ChatPersonalizationStatus
    profile: PersonalizationProfile | null
    useCases: PersonalizationUseCase[] | null
    message: string
    log: FastifyBaseLogger
}): Promise<void> {
    await personalizationRepo().update(
        { ...rowFilter({ platformId, userId, scope }), researchToken },
        { status, profile, useCases, researchToken: null },
    )
    if (scope === 'company' && status === ChatPersonalizationStatus.FAILED) {
        await personalizationRepo().update(
            { platformId, userId, status: ChatPersonalizationStatus.PENDING, researchToken: IsNull() },
            { status: ChatPersonalizationStatus.FAILED },
        )
    }
    log.info({ platform: { id: platformId }, user: { id: userId }, personalization: { scope, status } }, '[chatPersonalization#finish] Research finished')
    emit({ userId, event: { platformId, scope: scopeEnum({ scope }), phase: 'done', message, done: true, result: await getView({ platformId, userId }) } })
}

async function tokenMatches({ platformId, userId, scope, researchToken }: Scope & { scope: PersonalizationScope, researchToken: string | null }): Promise<boolean> {
    if (isNil(researchToken)) {
        return false
    }
    return personalizationRepo().existsBy({ ...rowFilter({ platformId, userId, scope }), researchToken })
}

function buildView({ company, caller }: { company: ChatPersonalizationSchema | null, caller: ChatPersonalizationSchema | null }): ChatPersonalizationView {
    const inputs = {
        companyInput: company?.domain ?? company?.companyText ?? null,
        roleInput: caller?.role ?? null,
        prefill: null,
    }
    if (isNil(company) && isNil(caller)) {
        return { status: ChatPersonalizationStatus.UNSET, personalStatus: ChatPersonalizationStatus.UNSET, scope: ChatPersonalizationScope.COMPANY, useCases: [], profile: null, ...inputs }
    }
    if (!isNil(caller) && OPTED_OUT.includes(caller.status)) {
        return { status: caller.status, personalStatus: caller.status, scope: ChatPersonalizationScope.COMPANY, useCases: [], profile: null, ...inputs }
    }
    if (caller?.status === ChatPersonalizationStatus.READY) {
        return { status: ChatPersonalizationStatus.READY, personalStatus: ChatPersonalizationStatus.READY, scope: ChatPersonalizationScope.USER, useCases: caller.useCases ?? [], profile: caller.profile, ...inputs }
    }
    return {
        status: company?.status ?? ChatPersonalizationStatus.UNSET,
        personalStatus: caller?.status ?? ChatPersonalizationStatus.UNSET,
        scope: ChatPersonalizationScope.COMPANY,
        useCases: company?.useCases ?? [],
        profile: company?.profile ?? null,
        ...inputs,
    }
}

async function failIfStale({ row }: { row: ChatPersonalizationSchema | null }): Promise<ChatPersonalizationSchema | null> {
    if (isNil(row) || !IN_FLIGHT.includes(row.status) || !dayjs(row.updated).isBefore(dayjs().subtract(STALE_RESEARCH_MINUTES, 'minute'))) {
        return row
    }
    await personalizationRepo().update({ id: row.id, status: In(IN_FLIGHT) }, { status: ChatPersonalizationStatus.FAILED, researchToken: null })
    return { ...row, status: ChatPersonalizationStatus.FAILED, researchToken: null }
}

async function loadRows({ platformId, userId }: Scope): Promise<{ company: ChatPersonalizationSchema | null, caller: ChatPersonalizationSchema | null }> {
    const [company, caller] = await Promise.all([
        personalizationRepo().findOneBy({ platformId, userId: IsNull() }),
        personalizationRepo().findOneBy({ platformId, userId }),
    ])
    return { company, caller }
}

async function saveCompany({ platformId, changes }: { platformId: string, changes: RowChanges }): Promise<void> {
    await ensureRow({ platformId, userId: null })
    await personalizationRepo().update({ platformId, userId: IsNull() }, changes)
}

async function saveCaller({ platformId, userId, changes }: Scope & { changes: RowChanges }): Promise<void> {
    await ensureRow({ platformId, userId })
    await personalizationRepo().update({ platformId, userId }, changes)
}

async function ensureRow({ platformId, userId }: { platformId: string, userId: string | null }): Promise<void> {
    await personalizationRepo().createQueryBuilder().insert().values({
        id: apId(),
        platformId,
        userId,
        domain: null,
        companyText: null,
        role: null,
        status: ChatPersonalizationStatus.PENDING,
        researchToken: null,
        profile: null,
        useCases: null,
    }).orIgnore().execute()
}

function rowFilter({ platformId, userId, scope }: Scope & { scope: PersonalizationScope }): FindOptionsWhere<ChatPersonalizationSchema> {
    return scope === 'company' ? { platformId, userId: IsNull() } : { platformId, userId }
}

async function enqueue({ platformId, userId, scope, website, companyText, role, researchToken, log }: Scope & {
    scope: ExecutePersonalizationResearchJobData['scope']
    website: string | null
    companyText: string | null
    role: string | null
    researchToken: string
    log: FastifyBaseLogger
}): Promise<void> {
    await jobQueue(log).add({
        id: apId(),
        type: JobType.ONE_TIME,
        data: {
            schemaVersion: LATEST_JOB_DATA_SCHEMA_VERSION,
            jobType: WorkerJobType.EXECUTE_PERSONALIZATION_RESEARCH,
            platformId,
            projectId: null,
            userId,
            scope,
            website,
            companyText,
            role,
            prefillOnly: false,
            researchToken,
        },
    })
}

function parseWebsite({ website }: { website: string }): { domain: string | null, companyText: string | null } {
    const host = website.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split(/[/?#]/)[0]
    return host.includes('.') ? { domain: host, companyText: null } : { domain: null, companyText: website.trim() }
}

function scopeEnum({ scope }: { scope: PersonalizationScope }): ChatPersonalizationScope {
    return scope === 'company' ? ChatPersonalizationScope.COMPANY : ChatPersonalizationScope.USER
}

function emit({ userId, event }: { userId: string, event: ChatPersonalizationProgressEvent }): void {
    websocketService.to(userId).emit(WebsocketClientEvent.CHAT_PERSONALIZATION_PROGRESS, event)
}

export const chatPersonalization = {
    getView,
    promptSection,
    upsert,
    claimConfig,
    sendProgress,
    saveResult,
    sendPrefill,
}

type Scope = {
    platformId: string
    userId: string
}

type RowChanges = {
    domain?: string | null
    companyText?: string | null
    role?: string | null
    status?: ChatPersonalizationStatus
    researchToken?: string | null
    profile?: PersonalizationProfile | null
    useCases?: PersonalizationUseCase[] | null
}
