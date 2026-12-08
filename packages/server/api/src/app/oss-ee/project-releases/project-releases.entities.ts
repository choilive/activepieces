import { File, GitRepo, Project, ProjectRelease, User } from '@activepieces/shared'
import { EntitySchema } from 'typeorm'
import { ApIdSchema, BaseColumnSchemaPart } from '../../database/database-common'

const gitRepoEntity = new EntitySchema<GitRepoSchema>({
    name: 'git_repo',
    columns: {
        ...BaseColumnSchemaPart,
        remoteUrl: { type: String, nullable: false },
        branch: { type: String, nullable: false },
        branchType: { type: String, nullable: false, default: 'DEVELOPMENT' },
        projectId: { ...ApIdSchema, nullable: false },
        sshPrivateKey: { type: String, nullable: true },
        slug: { type: String, nullable: false },
    },
    indices: [
        {
            name: 'idx_git_repo_project_id',
            columns: ['projectId'],
            unique: true,
        },
    ],
    relations: {
        project: {
            type: 'one-to-one',
            target: 'project',
            cascade: true,
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'projectId',
                foreignKeyConstraintName: 'fk_git_repo_project_id',
            },
        },
    },
})

const projectReleaseEntity = new EntitySchema<ProjectReleaseSchema>({
    name: 'project_release',
    columns: {
        ...BaseColumnSchemaPart,
        projectId: { type: String, nullable: false },
        name: { type: String, nullable: false },
        description: { type: String, nullable: true },
        importedBy: { ...ApIdSchema, nullable: true },
        fileId: { type: String, nullable: false },
        type: { type: String, nullable: false },
    },
    indices: [
        {
            name: 'idx_project_release_project_id',
            columns: ['projectId'],
        },
    ],
    relations: {
        project: {
            type: 'many-to-one',
            target: 'project',
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'projectId',
                foreignKeyConstraintName: 'fk_project_release_project_id',
            },
        },
        importedByUser: {
            type: 'many-to-one',
            target: 'user',
            onDelete: 'SET NULL',
            joinColumn: {
                name: 'importedBy',
                foreignKeyConstraintName: 'fk_project_release_imported_by',
            },
        },
        file: {
            type: 'many-to-one',
            target: 'file',
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'fileId',
                foreignKeyConstraintName: 'fk_project_release_file_id',
            },
        },
    },
})

export const projectReleasesEntities: EntitySchema<unknown>[] = [gitRepoEntity, projectReleaseEntity]

export { gitRepoEntity, projectReleaseEntity }

type GitRepoSchema = GitRepo & {
    project: Project
}

type ProjectReleaseSchema = Omit<ProjectRelease, 'importedByUser'> & {
    project: Project
    importedByUser: User
    file: File
}
