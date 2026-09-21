import { sqliteTable, text, integer, primaryKey } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const apiProviders = sqliteTable('api_providers', {
  id: text('id').primaryKey(),
  provider: text('provider').notNull().unique(),
  model: text('model').notNull().default(''),
  defaultModel: text('default_model').notNull().default(''),
  baseUrl: text('base_url'),
  enabled: integer('enabled').notNull().default(1),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});

export const syncConfig = sqliteTable('sync_config', {
  id: text('id').primaryKey().default('default'),
  type: text('type').notNull().default('none'),
  endpoint: text('endpoint'),
  bucket: text('bucket'),
  lastSyncAt: text('last_sync_at'),
  config: text('config').notNull().default('{}'),
});

export const cachedModels = sqliteTable(
  'cached_models',
  {
    provider: text('provider').notNull(),
    id: text('id').notNull(),
    name: text('name').notNull(),
    contextWindow: integer('context_window'),
    reasoning: integer('reasoning').default(0),
    description: text('description'),
    tag: text('tag'),
    createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  },
  (table) => [
    primaryKey({ columns: [table.provider, table.id] }),
  ]
);

export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
});

