// ============================================================================
// Archilore — 数据持久层：场景与地点 Schema (Drizzle ORM)
// ============================================================================

import { sqliteTable, text, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { projects } from './projects.js';
import { workspaces } from './workspaces.js';

export const locations = sqliteTable(
  'locations',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    scope: text('scope').notNull().default('project'),
    name: text('name').notNull(),
    type: text('type').notNull().default('location'),
    summary: text('summary').notNull().default(''),
    description: text('description').notNull().default(''),
    visualAnchorPrompt: text('visual_anchor_prompt').notNull().default(''),
    factions: text('factions').notNull().default('[]'),
    rules: text('rules').notNull().default('[]'),
    firstAppearanceNodeId: text('first_appearance_node_id'),
    createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
    updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
  },
  (table) => [
    index('idx_locations_project').on(table.projectId),
    index('idx_locations_workspace').on(table.workspaceId),
    index('idx_locations_scope').on(table.scope),
  ]
);
