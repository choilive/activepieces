import { OssEeFeature } from '../oss-ee-feature'
import { projectRoleModule } from './project-roles-rbac.module'

export const projectRolesRbacFeature: OssEeFeature = {
    name: 'project-roles-rbac',
    register: async ({ app }) => {
        await app.register(projectRoleModule)
    },
}
