import { apId, isNil, spreadIfDefined } from '@activepieces/core-utils'
import { CreateTemplateRequestBody, Template, TemplateStatus, TemplateType, UpdateTemplateRequestBody } from '@activepieces/shared'
import { repoFactory } from '../../core/db/repo-factory'
import { TemplateEntity } from '../../template/template.entity'

const templateRepo = repoFactory<Template>(TemplateEntity)

export const platformTemplateService = () => ({
    async create({ platformId, name, summary, description, pieces, tags, blogUrl, metadata, author, categories, flows }: CreateParams): Promise<Template> {
        return templateRepo().save({
            id: apId(),
            type: TemplateType.CUSTOM,
            status: TemplateStatus.PUBLISHED,
            platformId,
            name,
            summary,
            description,
            pieces,
            tags,
            blogUrl,
            metadata,
            author,
            categories,
            flows,
        })
    },

    async update({ id, params, flows, pieces }: UpdateParams): Promise<Template> {
        const { name, summary, description, tags, blogUrl, metadata, categories, status } = params
        const hasNewFlows = !isNil(flows) && flows.length > 0
        await templateRepo().update(id, {
            ...spreadIfDefined('name', name),
            ...spreadIfDefined('summary', summary),
            ...spreadIfDefined('description', description),
            ...spreadIfDefined('tags', tags),
            ...spreadIfDefined('blogUrl', blogUrl),
            ...spreadIfDefined('metadata', metadata),
            ...spreadIfDefined('categories', categories),
            ...spreadIfDefined('status', status),
            ...(hasNewFlows ? { flows, pieces } : {}),
        })
        return templateRepo().findOneByOrFail({ id })
    },
})

type CreateParams = Pick<CreateTemplateRequestBody, 'name' | 'summary' | 'description' | 'blogUrl' | 'metadata' | 'author' | 'categories'> & {
    platformId: string
    tags: NonNullable<CreateTemplateRequestBody['tags']>
    pieces: string[]
    flows: NonNullable<Template['flows']>
}

type UpdateParams = {
    id: string
    params: UpdateTemplateRequestBody
    flows: Template['flows'] | undefined
    pieces: string[] | undefined
}
