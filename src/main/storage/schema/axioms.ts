import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { projects } from './projects.js';
import { workspaces } from './workspaces.js';

export const axioms = sqliteTable(
  'axioms',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    scope: text('scope').notNull().default('project'),
    title: text('title').notNull(),
    content: text('content').notNull(),
    category: text('category').notNull().default('custom'),
    enabled: integer('enabled').notNull().default(1),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  },
  (table) => [
    index('idx_axioms_project').on(table.projectId),
    index('idx_axioms_workspace').on(table.workspaceId),
    index('idx_axioms_scope').on(table.scope),
  ]
);
