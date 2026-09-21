import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { projects } from './projects.js';
import { outlineNodes } from './outline.js';

export const chatSessions = sqliteTable(
  'chat_sessions',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    nodeId: text('node_id').references(() => outlineNodes.id, { onDelete: 'set null' }),
    title: text('title').notNull().default('新灵感会话'),
    sessionType: text('session_type').notNull().default('cowrite'),
    activeMessageId: text('active_message_id'),
    contextSummary: text('context_summary').notNull().default(''),
    createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
    updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
  },
  (table) => [
    index('idx_chat_sessions_project').on(table.projectId),
    index('idx_chat_sessions_node').on(table.nodeId),
  ]
);

export const chatMessages = sqliteTable(
  'chat_messages',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => chatSessions.id, { onDelete: 'cascade' }),
    parentId: text('parent_id').references((): any => chatMessages.id, { onDelete: 'set null' }),
    role: text('role').notNull(),
    content: text('content').notNull(),
    toolCalls: text('tool_calls'),
    toolCallId: text('tool_call_id'),
    tokensCount: integer('tokens_count').notNull().default(0),
    isPruned: integer('is_pruned').notNull().default(0),
    metadata: text('metadata').notNull().default('{}'),
    createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  },
  (table) => [
    index('idx_chat_messages_session').on(table.sessionId),
    index('idx_chat_messages_parent').on(table.parentId),
  ]
);
