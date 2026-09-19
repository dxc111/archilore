import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { projects } from './projects.js';
import { outlineNodes } from './outline.js';

export const foreshadowing = sqliteTable(
  'foreshadowing',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    nodeId: text('node_id')
      .notNull()
      .references(() => outlineNodes.id, { onDelete: 'cascade' }),
    description: text('description').notNull(),
    type: text('type').notNull().default('plant'),
    linkedId: text('linked_id'),
    resolved: integer('resolved').notNull().default(0),
    createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  },
  (table) => [
    index('idx_foreshadowing_project').on(table.projectId),
  ]
);

export const rollingSummaries = sqliteTable('rolling_summaries', {
  nodeId: text('node_id')
    .primaryKey()
    .references(() => outlineNodes.id, { onDelete: 'cascade' }),
  projectId: text('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' }),
  nodeTitle: text('node_title').notNull(),
  level: text('level').notNull(),
  summary: text('summary').notNull(),
  keyEvents: text('key_events').notNull().default('[]'),
  characterStateChanges: text('character_state_changes').notNull().default('[]'),
  relationshipChanges: text('relationship_changes').notNull().default('[]'),
  generatedAt: text('generated_at').notNull().default(sql`(datetime('now'))`),
  sourceHash: text('source_hash').notNull().default(''),
});
