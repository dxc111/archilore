import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { projects } from './projects.js';

export const knowledgeEntities = sqliteTable(
  'knowledge_entities',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    name: text('name').notNull(),
    summary: text('summary').notNull().default(''),
    firstAppearanceNodeId: text('first_appearance_node_id'),
    lastAppearanceNodeId: text('last_appearance_node_id'),
  },
  (table) => [index('idx_knowledge_entities_project').on(table.projectId)]
);

export const knowledgeRelations = sqliteTable(
  'knowledge_relations',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    sourceId: text('source_id').notNull(),
    targetId: text('target_id').notNull(),
    type: text('type').notNull(),
    description: text('description').notNull().default(''),
    strength: integer('strength').notNull().default(0),
    establishedAtNodeId: text('established_at_node_id'),
  },
  (table) => [index('idx_knowledge_relations_source').on(table.sourceId)]
);
