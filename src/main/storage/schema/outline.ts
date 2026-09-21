import { sqliteTable, text, integer, index, primaryKey } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { projects } from './projects.js';
import { characters } from './characters.js';

export const outlineNodes = sqliteTable(
  'outline_nodes',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    parentId: text('parent_id').references((): any => outlineNodes.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    level: text('level').notNull().default('chapter'),
    sortOrder: integer('sort_order').notNull().default(0),
    status: text('status').notNull().default('idea'),
    synopsis: text('synopsis').notNull().default(''),
    wordCount: integer('word_count').notNull().default(0),
    aiSummary: text('ai_summary'),
    summaryUpdatedAt: text('summary_updated_at'),
    location: text('location'),
    timeline: text('timeline'),
    tags: text('tags').notNull().default('[]'),
    notes: text('notes').notNull().default(''),
    deletedAt: text('deleted_at'),
    createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
    updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
  },
  (table) => [
    index('idx_outline_project').on(table.projectId),
    index('idx_outline_parent').on(table.parentId),
    index('idx_outline_deleted').on(table.deletedAt),
  ]
);

export const nodeCharacters = sqliteTable(
  'node_characters',
  {
    nodeId: text('node_id')
      .notNull()
      .references(() => outlineNodes.id, { onDelete: 'cascade' }),
    characterId: text('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.nodeId, table.characterId] }),
  ]
);
