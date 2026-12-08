import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { AIProviderName, isNil } from '@activepieces/core-utils'
import { aiUtils } from '@activepieces/server-utils'
import { AgentAiToolsConfig, AgentPromptOverride } from '@activepieces/shared'
import dayjs from 'dayjs'
import { system } from '../../helper/system/system'
import { AppSystemProp } from '../../helper/system/system-props'

// Resolved from the repo root (the process cwd in dev, tests and the Docker image).
const PROMPTS_DIR = path.resolve(process.cwd(), 'packages/server/api/src/assets/prompts')
const GUIDE_TOPICS = ['build_flow', 'one_time_task', 'error_handling', 'http_fallback', 'control_flow', 'state', 'tables', 'ai', 'about_activepieces']

async function readPrompt(file: string): Promise<string> {
    return readFile(path.join(PROMPTS_DIR, file), 'utf-8')
}

async function getSources(): Promise<Required<AgentPromptOverride>> {
    const [system, projectSelected, noProject, guides] = await Promise.all([
        readPrompt('chat-system-prompt.md'),
        readPrompt('chat-project-context-selected.md'),
        readPrompt('chat-project-context-none.md'),
        loadGuides(),
    ])
    return { system, projectSelected, noProject, guides }
}

async function loadGuides(): Promise<Record<string, string>> {
    const entries = await Promise.all(GUIDE_TOPICS.map(async (topic) => [topic, await readPrompt(`guides/${topic}.md`)] as const))
    return Object.fromEntries(entries)
}

async function build({ projects, selectedProject, provider, aiTools, dryRun, promptOverride }: {
    projects: { id: string, displayName: string }[]
    selectedProject: { id: string, displayName: string } | null
    provider: AIProviderName
    aiTools: AgentAiToolsConfig
    dryRun: boolean
    promptOverride?: AgentPromptOverride
}): Promise<{ systemPrompt: string, guides: Record<string, string> }> {
    const sources = await getSources()
    const frontendUrl = system.getOrThrow(AppSystemProp.FRONTEND_URL)
    const projectContextTemplate = isNil(selectedProject)
        ? promptOverride?.noProject ?? sources.noProject
        : promptOverride?.projectSelected ?? sources.projectSelected
    const projectContext = fill({
        template: projectContextTemplate,
        values: {
            PROJECT_NAME: selectedProject?.displayName ?? '',
            PROJECT_ID: selectedProject?.id ?? '',
            FRONTEND_URL: frontendUrl,
        },
    })
    const projectList = projects.map((project) => `- ${project.displayName} (id: ${project.id})`).join('\n')
    const systemPrompt = fill({
        template: promptOverride?.system ?? sources.system,
        values: {
            PROJECT_LIST: projectList,
            PROJECT_CONTEXT: projectContext,
            FRONTEND_URL: frontendUrl,
        },
    })
    return {
        systemPrompt: `${systemPrompt}\n\n${buildSessionNote({ provider, aiTools, dryRun })}`,
        guides: { ...sources.guides, ...promptOverride?.guides },
    }
}

async function buildForAgent({ instructions, agentState, builder, provider, aiTools, dryRun }: {
    instructions: string
    agentState: string
    builder: boolean
    provider: AIProviderName
    aiTools: AgentAiToolsConfig
    dryRun: boolean
}): Promise<{ systemPrompt: string, guides: Record<string, string> }> {
    const [builderTemplate, guides] = await Promise.all([builder ? readPrompt('agent-builder-prompt.md') : Promise.resolve(''), loadGuides()])
    const body = builder ? fill({ template: builderTemplate, values: { AGENT_STATE: agentState } }) : instructions
    return { systemPrompt: `${body}\n\n${buildSessionNote({ provider, aiTools, dryRun })}`, guides }
}

async function buildTaskPrompt({ projects, selectedProject }: {
    projects: { id: string, displayName: string }[]
    selectedProject: { id: string, displayName: string } | null
}): Promise<string> {
    const sources = await getSources()
    const frontendUrl = system.getOrThrow(AppSystemProp.FRONTEND_URL)
    const projectContext = fill({
        template: isNil(selectedProject) ? sources.noProject : sources.projectSelected,
        values: { PROJECT_NAME: selectedProject?.displayName ?? '', PROJECT_ID: selectedProject?.id ?? '', FRONTEND_URL: frontendUrl },
    })
    return fill({
        template: await readPrompt('task-subagent-prompt.md'),
        values: {
            PROJECT_LIST: projects.map((project) => `- ${project.displayName} (id: ${project.id})`).join('\n'),
            PROJECT_CONTEXT: projectContext,
        },
    })
}

function fill({ template, values }: { template: string, values: Record<string, string> }): string {
    return Object.entries(values).reduce((text, [key, value]) => text.split(`{{${key}}}`).join(value), template)
}

function buildSessionNote({ provider, aiTools, dryRun }: { provider: AIProviderName, aiTools: AgentAiToolsConfig, dryRun: boolean }): string {
    const date = dayjs().format('YYYY-MM-DD')
    if (dryRun) {
        return `Web access (current session): today is ${date}. All web tools are off during this preview run.`
    }
    const nativeSearch = aiUtils.supportsWebSearch(provider) && isNil(aiTools.webSearch)
    return [
        `Web access (current session): today is ${date}.`,
        `- Provider-native web search: ${nativeSearch ? 'on' : 'off'}.`,
        `- ap_web_search: ${isNil(aiTools.webSearch) ? 'not configured' : 'available'}.`,
        `- Page scraping (ap_scrape_url): ${isNil(aiTools.webScraping) ? 'not configured' : 'available'}.`,
        '- ap_fetch_url: available.',
    ].join('\n')
}

export const chatPrompt = {
    readPrompt,
    fill,
    getSources,
    build,
    buildForAgent,
    buildTaskPrompt,
}
