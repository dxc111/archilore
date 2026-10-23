// ============================================================================
// Archilore — 数据库持久化层：Drizzle ORM + better-sqlite3
// ============================================================================

import Database from 'better-sqlite3';
import { drizzle, BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { app } from 'electron';
import { join } from 'path';
import { mkdirSync, existsSync } from 'fs';
import * as schema from './schema/index.js';

export { schema };
export * from './schema/index.js';

let rawDb: Database.Database | null = null;
let drizzleDb: BetterSQLite3Database<typeof schema> | null = null;

/**
 * 获取用户数据目录下的数据库路径。
 */
function getDbPath(): string {
  const userDataPath = app.getPath('userData');
  const dbDir = join(userDataPath, 'data');
  if (!existsSync(dbDir)) {
    mkdirSync(dbDir, { recursive: true });
  }
  return join(dbDir, 'archilore.db');
}

/**
 * 获取底层的 better-sqlite3 数据库实例（单例）。
 */
export function getDatabase(): Database.Database {
  if (!rawDb) {
    rawDb = new Database(getDbPath());
    rawDb.pragma('journal_mode = WAL');
    initializeSchema(rawDb);
    rawDb.pragma('foreign_keys = ON');
    drizzleDb = drizzle(rawDb, { schema });
  }
  return rawDb;
}

/**
 * 获取强类型的 Drizzle ORM 数据库实例。
 */
export function getDrizzleDb(): BetterSQLite3Database<typeof schema> {
  if (!drizzleDb) {
    getDatabase();
  }
  return drizzleDb!;
}

/**
 * 关闭数据库连接。
 */
export function closeDatabase(): void {
  if (rawDb) {
    rawDb.close();
    rawDb = null;
    drizzleDb = null;
  }
}

/**
 * 初始化数据库 Schema 并执行向后兼容增量迁移。
 */
export function initializeSchema(db: Database.Database): void {
  // 1. 幂等创建所有基础业务数据表（仅建表，不在此处建包含增量字段的索引）
  db.exec(`
    -- ============================================
    -- 工作区 / IP 宇宙表 (Workspaces)
    -- ============================================
    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#0ea5e9',
      icon TEXT NOT NULL DEFAULT 'Sparkles',
      is_default INTEGER NOT NULL DEFAULT 0,
      vault_path TEXT NOT NULL DEFAULT '',
      settings TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ============================================
    -- 项目表
    -- ============================================
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      template TEXT NOT NULL DEFAULT 'novel',
      settings TEXT NOT NULL DEFAULT '{}',
      deleted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    -- ============================================
    -- L0 世界观公理表
    -- ============================================
    CREATE TABLE IF NOT EXISTS axioms (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      scope TEXT NOT NULL DEFAULT 'project',
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'custom',
      enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    -- ============================================
    -- 角色卡片表
    -- ============================================
    CREATE TABLE IF NOT EXISTS characters (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      scope TEXT NOT NULL DEFAULT 'project',
      name TEXT NOT NULL,
      aliases TEXT NOT NULL DEFAULT '[]',
      role TEXT NOT NULL DEFAULT 'supporting',
      summary TEXT NOT NULL DEFAULT '',
      appearance TEXT NOT NULL DEFAULT '',
      visual_anchor_prompt TEXT NOT NULL DEFAULT '',
      personality TEXT NOT NULL DEFAULT '[]',
      backstory TEXT NOT NULL DEFAULT '',
      motivation TEXT NOT NULL DEFAULT '',
      weaknesses TEXT NOT NULL DEFAULT '[]',
      abilities TEXT NOT NULL DEFAULT '[]',
      constraints TEXT NOT NULL DEFAULT '[]',
      current_state TEXT NOT NULL DEFAULT '{}',
      voice_config TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    -- ============================================
    -- 场景与地理空间表 (Locations)
    -- ============================================
    CREATE TABLE IF NOT EXISTS locations (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      scope TEXT NOT NULL DEFAULT 'project',
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'location',
      summary TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      visual_anchor_prompt TEXT NOT NULL DEFAULT '',
      factions TEXT NOT NULL DEFAULT '[]',
      rules TEXT NOT NULL DEFAULT '[]',
      first_appearance_node_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    -- ============================================
    -- 角色关系表
    -- ============================================
    CREATE TABLE IF NOT EXISTS relationships (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      source_id TEXT NOT NULL,
      target_id TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'custom',
      description TEXT NOT NULL DEFAULT '',
      affinity INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (source_id) REFERENCES characters(id) ON DELETE CASCADE,
      FOREIGN KEY (target_id) REFERENCES characters(id) ON DELETE CASCADE
    );

    -- ============================================
    -- 大纲节点表
    -- ============================================
    CREATE TABLE IF NOT EXISTS outline_nodes (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      parent_id TEXT,
      title TEXT NOT NULL,
      level TEXT NOT NULL DEFAULT 'chapter',
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'idea',
      synopsis TEXT NOT NULL DEFAULT '',
      word_count INTEGER NOT NULL DEFAULT 0,
      ai_summary TEXT,
      summary_updated_at TEXT,
      location TEXT,
      timeline TEXT,
      tags TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      deleted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (parent_id) REFERENCES outline_nodes(id) ON DELETE CASCADE
    );

    -- ============================================
    -- 大纲节点-角色关联表
    -- ============================================
    CREATE TABLE IF NOT EXISTS node_characters (
      node_id TEXT NOT NULL,
      character_id TEXT NOT NULL,
      PRIMARY KEY (node_id, character_id),
      FOREIGN KEY (node_id) REFERENCES outline_nodes(id) ON DELETE CASCADE,
      FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
    );

    -- ============================================
    -- 伏笔表
    -- ============================================
    CREATE TABLE IF NOT EXISTS foreshadowing (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      node_id TEXT NOT NULL,
      description TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'plant',
      linked_id TEXT,
      resolved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (node_id) REFERENCES outline_nodes(id) ON DELETE CASCADE
    );

    -- ============================================
    -- 伏笔暗线与埋坑填坑全生命周期表
    -- ============================================
    CREATE TABLE IF NOT EXISTS plot_hooks (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'main_mystery',
      importance TEXT NOT NULL DEFAULT 'major',
      status TEXT NOT NULL DEFAULT 'planted',
      planted_node_id TEXT,
      expected_node_id TEXT,
      resolved_node_id TEXT,
      breadcrumbs TEXT NOT NULL DEFAULT '[]',
      resolution_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (planted_node_id) REFERENCES outline_nodes(id) ON DELETE SET NULL,
      FOREIGN KEY (expected_node_id) REFERENCES outline_nodes(id) ON DELETE SET NULL,
      FOREIGN KEY (resolved_node_id) REFERENCES outline_nodes(id) ON DELETE SET NULL
    );

    -- ============================================
    -- 章内待确认称呼（一行记录，升级后才成为人物档案）
    -- ============================================
    CREATE TABLE IF NOT EXISTS pending_mentions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      node_id TEXT,
      name TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- ============================================
    -- L1 知识图谱实体表
    -- ============================================
    CREATE TABLE IF NOT EXISTS knowledge_entities (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      first_appearance_node_id TEXT,
      last_appearance_node_id TEXT,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- ============================================
    -- L1 知识图谱关系表
    -- ============================================
    CREATE TABLE IF NOT EXISTS knowledge_relations (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      source_id TEXT NOT NULL,
      target_id TEXT NOT NULL,
      type TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      strength INTEGER NOT NULL DEFAULT 0,
      established_at_node_id TEXT,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- ============================================
    -- L2 滚动摘要表
    -- ============================================
    CREATE TABLE IF NOT EXISTS rolling_summaries (
      node_id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      node_title TEXT NOT NULL,
      level TEXT NOT NULL,
      summary TEXT NOT NULL,
      key_events TEXT NOT NULL DEFAULT '[]',
      character_state_changes TEXT NOT NULL DEFAULT '[]',
      relationship_changes TEXT NOT NULL DEFAULT '[]',
      generated_at TEXT NOT NULL DEFAULT (datetime('now')),
      source_hash TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (node_id) REFERENCES outline_nodes(id) ON DELETE CASCADE
    );

    -- ============================================
    -- 立绘资产表
    -- ============================================
    CREATE TABLE IF NOT EXISTS portrait_assets (
      id TEXT PRIMARY KEY,
      character_id TEXT NOT NULL,
      path TEXT NOT NULL,
      expression TEXT NOT NULL DEFAULT 'default',
      seed INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
    );

    -- ============================================
    -- BYOK 凭据元数据表（密钥本身由 safeStorage 管理）
    -- ============================================
    CREATE TABLE IF NOT EXISTS api_providers (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL UNIQUE,
      model TEXT NOT NULL DEFAULT '',
      default_model TEXT NOT NULL DEFAULT '',
      base_url TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ============================================
    -- 同步配置表
    -- ============================================
    CREATE TABLE IF NOT EXISTS sync_config (
      id TEXT PRIMARY KEY DEFAULT 'default',
      type TEXT NOT NULL DEFAULT 'none',
      endpoint TEXT,
      bucket TEXT,
      last_sync_at TEXT,
      config TEXT NOT NULL DEFAULT '{}'
    );

    -- ============================================
    -- 云端拉取的远程模型缓存表
    -- ============================================
    CREATE TABLE IF NOT EXISTS cached_models (
      provider TEXT NOT NULL,
      id TEXT NOT NULL,
      name TEXT NOT NULL,
      context_window INTEGER,
      reasoning INTEGER DEFAULT 0,
      description TEXT,
      tag TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (provider, id)
    );

    -- ============================================
    -- 全局应用配置与偏好表 (App Settings)
    -- ============================================
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ============================================
    -- 会话历史与 DAG 消息树表 (Chat Sessions & Messages)
    -- ============================================
    CREATE TABLE IF NOT EXISTS chat_sessions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      node_id TEXT,
      title TEXT NOT NULL DEFAULT '新灵感会话',
      session_type TEXT NOT NULL DEFAULT 'cowrite',
      active_message_id TEXT,
      context_summary TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (node_id) REFERENCES outline_nodes(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      parent_id TEXT,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      tool_calls TEXT,
      tool_call_id TEXT,
      tokens_count INTEGER NOT NULL DEFAULT 0,
      is_pruned INTEGER NOT NULL DEFAULT 0,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (parent_id) REFERENCES chat_messages(id) ON DELETE SET NULL
    );
  `);

  // 2. 针对历史旧库补充增量字段（保证已存在的旧数据库补齐所有字段，杜绝后续索引创建与查询时的 "no such column" 崩溃）
  const columnMigrations = [
    `ALTER TABLE workspaces ADD COLUMN vault_path TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE workspaces ADD COLUMN settings TEXT NOT NULL DEFAULT '{}'`,
    `ALTER TABLE projects ADD COLUMN workspace_id TEXT NOT NULL DEFAULT 'default'`,
    `ALTER TABLE projects ADD COLUMN settings TEXT NOT NULL DEFAULT '{}'`,
    `ALTER TABLE projects ADD COLUMN deleted_at TEXT`,
    `ALTER TABLE outline_nodes ADD COLUMN deleted_at TEXT`,
    `ALTER TABLE axioms ADD COLUMN workspace_id TEXT NOT NULL DEFAULT 'default'`,
    `ALTER TABLE axioms ADD COLUMN scope TEXT NOT NULL DEFAULT 'project'`,
    `ALTER TABLE characters ADD COLUMN workspace_id TEXT NOT NULL DEFAULT 'default'`,
    `ALTER TABLE characters ADD COLUMN scope TEXT NOT NULL DEFAULT 'project'`,
    `ALTER TABLE api_providers ADD COLUMN default_model TEXT NOT NULL DEFAULT ''`,
  ];

  for (const sql of columnMigrations) {
    try {
      db.exec(sql);
    } catch {
      // 字段已存在或表不存在时忽略
    }
  }

  // 3. 幂等创建所有核心业务表索引（必须在增量字段迁移执行之后，确保所有索引字段已就绪）
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_projects_workspace ON projects(workspace_id);
    CREATE INDEX IF NOT EXISTS idx_projects_deleted ON projects(deleted_at);
    CREATE INDEX IF NOT EXISTS idx_axioms_project ON axioms(project_id);
    CREATE INDEX IF NOT EXISTS idx_axioms_workspace ON axioms(workspace_id);
    CREATE INDEX IF NOT EXISTS idx_axioms_scope ON axioms(scope);
    CREATE INDEX IF NOT EXISTS idx_characters_project ON characters(project_id);
    CREATE INDEX IF NOT EXISTS idx_characters_workspace ON characters(workspace_id);
    CREATE INDEX IF NOT EXISTS idx_characters_scope ON characters(scope);
    CREATE INDEX IF NOT EXISTS idx_locations_project ON locations(project_id);
    CREATE INDEX IF NOT EXISTS idx_locations_workspace ON locations(workspace_id);
    CREATE INDEX IF NOT EXISTS idx_locations_scope ON locations(scope);
    CREATE INDEX IF NOT EXISTS idx_relationships_source ON relationships(source_id);
    CREATE INDEX IF NOT EXISTS idx_relationships_target ON relationships(target_id);
    CREATE INDEX IF NOT EXISTS idx_outline_project ON outline_nodes(project_id);
    CREATE INDEX IF NOT EXISTS idx_outline_parent ON outline_nodes(parent_id);
    CREATE INDEX IF NOT EXISTS idx_outline_deleted ON outline_nodes(deleted_at);
    CREATE INDEX IF NOT EXISTS idx_foreshadowing_project ON foreshadowing(project_id);
    CREATE INDEX IF NOT EXISTS idx_foreshadowing_unresolved ON foreshadowing(project_id, resolved) WHERE resolved = 0;
    CREATE INDEX IF NOT EXISTS idx_plot_hooks_project ON plot_hooks(project_id);
    CREATE INDEX IF NOT EXISTS idx_plot_hooks_status ON plot_hooks(status);
    CREATE INDEX IF NOT EXISTS idx_knowledge_entities_project ON knowledge_entities(project_id);
    CREATE INDEX IF NOT EXISTS idx_knowledge_relations_source ON knowledge_relations(source_id);
    CREATE INDEX IF NOT EXISTS idx_chat_sessions_project ON chat_sessions(project_id);
    CREATE INDEX IF NOT EXISTS idx_chat_sessions_node ON chat_sessions(node_id);
    CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages(session_id);
    CREATE INDEX IF NOT EXISTS idx_chat_messages_parent ON chat_messages(parent_id);
  `);

  // 4. 补充默认母体 IP 宇宙数据
  try {
    db.exec(`
      INSERT OR IGNORE INTO workspaces (id, name, description, color, icon, is_default)
      VALUES ('default', '主创世宇宙', '默认母体 IP 宇宙，承载主要创作系列与公理', '#0ea5e9', 'Sparkles', 1);
    `);
  } catch {}

  // 5. 同步历史数据：让已有关联项目的公理和角色自动同步其所属项目的 workspace_id
  try {
    db.exec(`
      UPDATE axioms
      SET workspace_id = (SELECT workspace_id FROM projects WHERE projects.id = axioms.project_id)
      WHERE project_id IS NOT NULL AND project_id IN (SELECT id FROM projects) AND (workspace_id IS NULL OR workspace_id = 'default');

      UPDATE characters
      SET workspace_id = (SELECT workspace_id FROM projects WHERE projects.id = characters.project_id)
      WHERE project_id IS NOT NULL AND project_id IN (SELECT id FROM projects) AND (workspace_id IS NULL OR workspace_id = 'default');
    `);
  } catch {}
}
