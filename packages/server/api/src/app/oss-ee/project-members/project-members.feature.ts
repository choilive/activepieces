import { OssEeFeature } from '../oss-ee-feature'
import { projectMemberModule } from './project-members.module'

export const projectMembersFeature: OssEeFeature = {
    name: 'project-members',
    register: async ({ app }) => {
        await app.register(projectMemberModule)
    },
}
