import { projectReleaseHooks } from '../../project-release/project-release-hooks'
import { OssEeFeature } from '../oss-ee-feature'
import { gitRepoModule } from './git-sync/git-sync.module'
import { gitRepoService } from './git-sync/git-sync.service'
import { projectReleaseModule } from './project-release/project-release.module'
import { projectReplaceModule } from './project-replace/project-replace.module'

const projectReleasesFeature: OssEeFeature = {
    name: 'project-releases',
    register: async ({ app }) => {
        projectReleaseHooks.set((log) => ({
            onDeleted: (params) => gitRepoService(log).onDeleted(params),
        }))
        await app.register(gitRepoModule)
        await app.register(projectReleaseModule)
        await app.register(projectReplaceModule)
    },
}

export { projectReleasesFeature }
