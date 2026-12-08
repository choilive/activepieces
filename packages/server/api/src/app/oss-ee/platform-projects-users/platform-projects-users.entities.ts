import { Project, ProjectPlan } from '@activepieces/shared'
import { EntitySchema } from 'typeorm'
import { ApIdSchema, BaseColumnSchemaPart } from '../../database/database-common'

const ProjectPlanEntity = new EntitySchema<ProjectPlanSchema>({
    name: 'project_plan',
    columns: {
        ...BaseColumnSchemaPart,
        projectId: ApIdSchema,
        name: {
            type: String,
            nullable: false,
        },
        pieces: {
            type: String,
            array: true,
            nullable: false,
        },
        piecesFilterType: {
            type: String,
            nullable: false,
        },
        locked: {
            type: Boolean,
            nullable: false,
            default: false,
        },
        activeFlowsLimit: {
            type: Number,
            nullable: true,
        },
    },
    indices: [
        {
            name: 'idx_plan_project_id',
            columns: ['projectId'],
            unique: true,
        },
    ],
    relations: {
        project: {
            type: 'one-to-one',
            target: 'project',
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'projectId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_project_plan_project_id',
            },
        },
    },
})

const platformProjectsUsersEntities: EntitySchema<unknown>[] = [ProjectPlanEntity]

export { platformProjectsUsersEntities, ProjectPlanEntity }

export type ProjectPlanSchema = ProjectPlan & {
    project?: Project
}
