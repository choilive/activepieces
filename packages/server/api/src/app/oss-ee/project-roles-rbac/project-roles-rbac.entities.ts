import { ProjectRole } from '@activepieces/core-utils'
import { EntitySchema } from 'typeorm'
import { BaseColumnSchemaPart } from '../../database/database-common'

const ProjectRoleEntity = new EntitySchema<ProjectRole>({
    name: 'project_role',
    columns: {
        ...BaseColumnSchemaPart,
        name: { type: String },
        permissions: { type: String, array: true },
        platformId: { type: String, nullable: true },
        type: { type: String },
    },
})

const projectRolesRbacEntities: EntitySchema<unknown>[] = [ProjectRoleEntity]

export { ProjectRoleEntity, projectRolesRbacEntities }
