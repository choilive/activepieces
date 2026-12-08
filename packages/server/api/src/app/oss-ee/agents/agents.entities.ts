import { Agent, AgentConversation, Folder, Platform, Project, SubagentTask, SubagentTaskStatus, User } from '@activepieces/shared'
import { EntitySchema } from 'typeorm'
import { ApIdSchema, BaseColumnSchemaPart } from '../../database/database-common'

const agentEntity = new EntitySchema<AgentSchema>({
    name: 'agent',
    columns: {
        ...BaseColumnSchemaPart,
        id: { ...BaseColumnSchemaPart.id, primaryKeyConstraintName: 'pk_agent' },
        projectId: { ...ApIdSchema, nullable: false },
        ownerId: { ...ApIdSchema, nullable: false },
        externalId: { type: String, nullable: false },
        folderId: { ...ApIdSchema, nullable: true },
        displayName: { type: String, nullable: false },
        description: { type: String, nullable: true },
        icon: { type: String, nullable: false },
        color: { type: String, nullable: false },
        visibility: { type: String, nullable: false },
        sharedWithUserIds: { type: String, array: true, nullable: false, default: '{}' },
        draft: { type: 'jsonb', nullable: false },
        published: { type: 'jsonb', nullable: true },
    },
    indices: [
        {
            name: 'idx_agent_project_created_id',
            columns: ['projectId', 'created', 'id'],
        },
        {
            name: 'idx_agent_project_external_id',
            columns: ['projectId', 'externalId'],
            unique: true,
        },
        {
            name: 'idx_agent_folder_id',
            columns: ['folderId'],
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
                foreignKeyConstraintName: 'fk_agent_project_id',
            },
        },
        owner: {
            type: 'many-to-one',
            target: 'user',
            joinColumn: {
                name: 'ownerId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_agent_owner_id',
            },
        },
        folder: {
            type: 'many-to-one',
            target: 'folder',
            onDelete: 'SET NULL',
            joinColumn: {
                name: 'folderId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_agent_folder_id',
            },
        },
    },
})

const agentTaskEntity = new EntitySchema<AgentTaskSchema>({
    name: 'agent_task',
    columns: {
        ...BaseColumnSchemaPart,
        id: { ...BaseColumnSchemaPart.id, primaryKeyConstraintName: 'pk_agent_task' },
        platformId: { ...ApIdSchema, nullable: false },
        projectId: { ...ApIdSchema, nullable: true },
        conversationId: { ...ApIdSchema, nullable: false },
        title: { type: String, nullable: false },
        status: { type: String, nullable: false, default: SubagentTaskStatus.RUNNING },
        messages: { type: 'jsonb', nullable: false, default: [] },
        summary: { type: String, nullable: true },
        artifacts: { type: 'jsonb', nullable: false, default: [] },
        claimId: { ...ApIdSchema, nullable: true },
    },
    indices: [
        {
            name: 'idx_agent_task_platform_conversation_created',
            columns: ['platformId', 'conversationId', 'created'],
        },
    ],
    relations: {
        platform: {
            type: 'many-to-one',
            target: 'platform',
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'platformId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_agent_task_platform_id',
            },
        },
        conversation: {
            type: 'many-to-one',
            target: 'agent_conversation',
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'conversationId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_agent_task_conversation_id',
            },
        },
    },
})

const agentsEntities: EntitySchema<unknown>[] = [agentEntity, agentTaskEntity]

export { agentEntity, agentsEntities, agentTaskEntity }

export type AgentSchema = Agent & {
    project?: Project
    owner?: User
    folder?: Folder | null
}

export type AgentTaskSchema = SubagentTask & {
    claimId: string | null
    platform?: Platform
    conversation?: AgentConversation
}
