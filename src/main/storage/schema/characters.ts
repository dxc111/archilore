import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { projects } from './projects.js';
import { workspaces } from './workspaces.js';

export const characters = sqliteTable(
  'characters',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    workspaceId: text('workspace_id')
      .notNull()
      .default('default')
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    scope: text('scope').notNull().default('project'),
    name: text('name').notNull(),
    aliases: text('aliases').notNull().default('[]'),
    role: text('role').notNull().default('supporting'),
    summary: text('summary').notNull().default(''),
    appearance: text('appearance').notNull().default(''),
    visualAnchorPrompt: text('visual_anchor_prompt').notNull().default(''),
    personality: text('personality').notNull().default('[]'),
    backstory: text('backstory').notNull().default(''),
    motivation: text('motivation').notNull().default(''),
    weaknesses: text('weaknesses').notNull().default('[]'),
    abilities: text('abilities').notNull().default('[]'),
    constraints: text('constraints').notNull().default('[]'),
    currentState: text('current_state').notNull().default('{}'),
    voiceConfig: text('voice_config'),
    createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
    updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
  },
  (table) => [
    index('idx_characters_project').on(table.projectId),
    index('idx_characters_workspace').on(table.workspaceId),
    index('idx_characters_scope').on(table.scope),
  ]
);

export const relationships = sqliteTable(
  'relationships',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    sourceId: text('source_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    targetId: text('target_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    type: text('type').notNull().default('custom'),
    description: text('description').notNull().default(''),
    affinity: integer('affinity').notNull().default(0),
  },
  (table) => [
    index('idx_relationships_source').on(table.sourceId),
    index('idx_relationships_target').on(table.targetId),
  ]
);

export const portraitAssets = sqliteTable('portrait_assets', {
  id: text('id').primaryKey(),
  characterId: text('character_id')
    .notNull()
    .references(() => characters.id, { onDelete: 'cascade' }),
  path: text('path').notNull(),
  expression: text('expression').notNull().default('default'),
  seed: integer('seed'),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});
