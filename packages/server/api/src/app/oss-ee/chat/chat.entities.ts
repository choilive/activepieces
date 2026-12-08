import { Agent, AgentConversation, AgentConversationStatus, AgentRunSource, ChatPersonalization, ChatPersonalizationStatus, Platform, Project, User, UserMemory } from '@activepieces/shared'
import { EntitySchema } from 'typeorm'
import { ApIdSchema, BaseColumnSchemaPart } from '../../database/database-common'

const chatConversationEntity = new EntitySchema<ChatConversationSchema>({
    name: 'agent_conversation',
    columns: {
        ...BaseColumnSchemaPart,
        platformId: { ...ApIdSchema, nullable: false },
        projectId: { ...ApIdSchema, nullable: true },
        userId: { ...ApIdSchema, nullable: false },
        title: { type: String, nullable: true },
        modelName: { type: String, nullable: true },
        agentId: { ...ApIdSchema, nullable: true },
        flowRunId: { ...ApIdSchema, nullable: true },
        waitpointId: { ...ApIdSchema, nullable: true },
        aiCredits: { type: Number, nullable: true },
        source: { type: String, nullable: false, default: AgentRunSource.CHAT },
        modelTierId: { ...ApIdSchema, nullable: true },
        providerConfigId: { ...ApIdSchema, nullable: true },
        status: { type: String, nullable: false, default: AgentConversationStatus.IDLE },
        activeRunId: { type: String, nullable: true },
        messages: { type: 'jsonb', nullable: false, default: [] },
        uiMessages: { type: 'jsonb', nullable: true },
        summary: { type: 'text', nullable: true },
        summarizedUpToIndex: { type: Number, nullable: true },
    },
    indices: [
        {
            name: 'idx_agent_conversation_platform_user_created_id',
            columns: ['platformId', 'userId', 'created', 'id'],
        },
        {
            name: 'idx_agent_conversation_streaming_updated',
            columns: ['updated'],
            where: '"status" = \'STREAMING\'',
        },
        {
            name: 'idx_agent_conversation_agent_user_created_id',
            columns: ['agentId', 'userId', 'created', 'id'],
            where: '"agentId" IS NOT NULL',
        },
        {
            name: 'idx_agent_conversation_flow_step_created',
            columns: ['created', 'projectId'],
            where: '"source" = \'FLOW_STEP\'',
        },
        {
            name: 'idx_agent_conversation_agent_runs_created_id',
            columns: ['projectId', 'agentId', 'created', 'id'],
            where: '"source" = \'FLOW_STEP\' AND "agentId" IS NOT NULL',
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
                foreignKeyConstraintName: 'fk_agent_conversation_platform_id',
            },
        },
        project: {
            type: 'many-to-one',
            target: 'project',
            onDelete: 'SET NULL',
            joinColumn: {
                name: 'projectId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_agent_conversation_project_id',
            },
        },
        user: {
            type: 'many-to-one',
            target: 'user',
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'userId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_agent_conversation_user_id',
            },
        },
        agent: {
            type: 'many-to-one',
            target: 'agent',
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'agentId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_agent_conversation_agent_id',
            },
        },
    },
})

const userMemoryEntity = new EntitySchema<UserMemorySchema>({
    name: 'user_memory',
    columns: {
        ...BaseColumnSchemaPart,
        id: { ...BaseColumnSchemaPart.id, primaryKeyConstraintName: 'PK_user_memory' },
        platformId: { ...ApIdSchema, nullable: false },
        userId: { ...ApIdSchema, nullable: false },
        instructions: { type: String, nullable: true },
        memories: { type: 'jsonb', nullable: false, default: [] },
        importNudgeShownAt: { type: 'timestamp with time zone', nullable: true },
    },
    indices: [
        {
            name: 'idx_user_memory_platform_user',
            columns: ['platformId', 'userId'],
            unique: true,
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
                foreignKeyConstraintName: 'fk_user_memory_platform_id',
            },
        },
        user: {
            type: 'many-to-one',
            target: 'user',
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'userId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_user_memory_user_id',
            },
        },
    },
})

const chatPersonalizationEntity = new EntitySchema<ChatPersonalizationSchema>({
    name: 'chat_personalization',
    columns: {
        ...BaseColumnSchemaPart,
        id: { ...BaseColumnSchemaPart.id, primaryKeyConstraintName: 'pk_chat_personalization' },
        platformId: { ...ApIdSchema, nullable: false },
        userId: { ...ApIdSchema, nullable: true },
        domain: { type: String, nullable: true },
        companyText: { type: String, nullable: true },
        role: { type: String, nullable: true },
        status: { type: String, nullable: false, default: ChatPersonalizationStatus.PENDING },
        researchToken: { ...ApIdSchema, nullable: true },
        profile: { type: 'jsonb', nullable: true },
        useCases: { type: 'jsonb', nullable: true },
    },
    indices: [
        {
            name: 'idx_chat_personalization_platform',
            columns: ['platformId'],
        },
        {
            name: 'idx_chat_personalization_platform_user',
            columns: ['platformId', 'userId'],
            unique: true,
            where: '"userId" IS NOT NULL',
        },
        {
            name: 'idx_chat_personalization_platform_company',
            columns: ['platformId'],
            unique: true,
            where: '"userId" IS NULL',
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
                foreignKeyConstraintName: 'fk_chat_personalization_platform_id',
            },
        },
        user: {
            type: 'many-to-one',
            target: 'user',
            onDelete: 'CASCADE',
            joinColumn: {
                name: 'userId',
                referencedColumnName: 'id',
                foreignKeyConstraintName: 'fk_chat_personalization_user_id',
            },
        },
    },
})

const chatEntities: EntitySchema<unknown>[] = [chatConversationEntity, userMemoryEntity, chatPersonalizationEntity]

// TypeORM's deep-partial update typing cannot express arbitrary jsonb; the values were already validated by zod.
function jsonColumn(value: unknown): ReturnType<typeof JSON.parse> {
    return JSON.parse(JSON.stringify(value))
}

export { chatConversationEntity, chatEntities, chatPersonalizationEntity, jsonColumn, userMemoryEntity }

export type ChatConversationSchema = AgentConversation & {
    platform?: Platform
    project?: Project | null
    user?: User
    agent?: Agent
}

export type UserMemorySchema = UserMemory & {
    platform?: Platform
    user?: User
}

export type ChatPersonalizationSchema = ChatPersonalization & {
    platform?: Platform
    user?: User | null
}
