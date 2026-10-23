import { sqliteTable, text, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { projects } from './projects.js';

export const pendingMentions = sqliteTable(
  'pending_mentions',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    nodeId: text('node_id'),
    name: text('name').notNull(),
    note: text('note').notNull().default(''),
    status: text('status').notNull().default('pending'),
    createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
    updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
  },
  (table) => [
    index('idx_pending_mentions_project').on(table.projectId),
    index('idx_pending_mentions_status').on(table.status),
  ]
);
