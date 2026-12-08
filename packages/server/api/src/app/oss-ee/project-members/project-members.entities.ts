import { ProjectRole } from '@activepieces/core-utils'
import { Project, ProjectMember, User, UserIdentity } from '@activepieces/shared'
import { EntitySchema } from 'typeorm'
import { ApIdSchema, BaseColumnSchemaPart } from '../../database/database-common'

const ProjectMemberEntity = new EntitySchema<ProjectMemberSchema>({
    name: 'project_member',
    columns: {
        ...BaseColumnSchemaPart,
        projectId: ApIdSchema,
        platformId: ApIdSchema,
        userId: ApIdSchema,
        projectRoleId: ApIdSchema,
    },
    indices: [
        {
            name: 'idx_project_member_project_id_user_id_platform_id',
            columns: ['projectId', 'userId', 'platformId'],
            unique: true,
        },
    ],
    relations: {
        project: {
            type: 'many-to-one',
            target: 'project',
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'projectId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_project_member_project_id',
            },
        },
        user: {
            type: 'many-to-one',
            target: 'user',
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'userId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_project_member_user_id',
            },
        },
        projectRole: {
            type: 'many-to-one',
            target: 'project_role',
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'projectRoleId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_project_member_project_role_id',
            },
        },
    },
})

const projectMembersEntities: EntitySchema<unknown>[] = [ProjectMemberEntity]

export { ProjectMemberEntity, projectMembersEntities }

export type ProjectMemberSchema = ProjectMember & {
    project?: Project
    user?: User & { identity?: UserIdentity }
    projectRole?: ProjectRole
}
