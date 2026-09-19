// ============================================================================
// ArchiLore — SQLite 数据库管理
// ============================================================================

import Database from 'better-sqlite3';
import { app } from 'electron';
import { join } from 'path';
import { mkdirSync, existsSync } from 'fs';

let db: Database.Database | null = null;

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
 * 获取数据库实例（单例）。
 */
export function getDatabase(): Database.Database {
  if (!db) {
    db = new Database(getDbPath());
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initializeSchema(db);
  }
  return db;
}

/**
 * 关闭数据库连接。
 */
export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
  }
}

/**
 * 初始化数据库 Schema。
 */
function initializeSchema(db: Database.Database): void {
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
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_projects_workspace ON projects(workspace_id);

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
    CREATE INDEX IF NOT EXISTS idx_axioms_project ON axioms(project_id);
    CREATE INDEX IF NOT EXISTS idx_axioms_workspace ON axioms(workspace_id);
    CREATE INDEX IF NOT EXISTS idx_axioms_scope ON axioms(scope);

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
    CREATE INDEX IF NOT EXISTS idx_characters_project ON characters(project_id);
    CREATE INDEX IF NOT EXISTS idx_characters_workspace ON characters(workspace_id);
    CREATE INDEX IF NOT EXISTS idx_characters_scope ON characters(scope);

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
    CREATE INDEX IF NOT EXISTS idx_relationships_source ON relationships(source_id);
    CREATE INDEX IF NOT EXISTS idx_relationships_target ON relationships(target_id);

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
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (parent_id) REFERENCES outline_nodes(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_outline_project ON outline_nodes(project_id);
    CREATE INDEX IF NOT EXISTS idx_outline_parent ON outline_nodes(parent_id);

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
    CREATE INDEX IF NOT EXISTS idx_foreshadowing_project ON foreshadowing(project_id);
    CREATE INDEX IF NOT EXISTS idx_foreshadowing_unresolved
      ON foreshadowing(project_id, resolved) WHERE resolved = 0;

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
    CREATE INDEX IF NOT EXISTS idx_knowledge_entities_project ON knowledge_entities(project_id);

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
    CREATE INDEX IF NOT EXISTS idx_knowledge_relations_source ON knowledge_relations(source_id);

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
  `);

  // 针对已有本地库增加 default_model 字段平滑升级
  try {
    db.exec(`ALTER TABLE api_providers ADD COLUMN default_model TEXT NOT NULL DEFAULT ''`);
  } catch {
    // 字段已存在时忽略
  }
  try {
    db.exec(`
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
    `);
  } catch {
    // ignore
  }

  // 针对历史库平滑升级：工作区表与默认宇宙数据
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        color TEXT NOT NULL DEFAULT '#0ea5e9',
        icon TEXT NOT NULL DEFAULT 'Sparkles',
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
  } catch {
    // ignore
  }

  try {
    db.exec(`
      INSERT OR IGNORE INTO workspaces (id, name, description, color, icon, is_default)
      VALUES ('default', '主创世宇宙', '默认母体 IP 宇宙，承载主要创作系列与公理', '#0ea5e9', 'Sparkles', 1);
    `);
  } catch {
    // ignore
  }

  try {
    db.exec(`ALTER TABLE projects ADD COLUMN workspace_id TEXT NOT NULL DEFAULT 'default'`);
  } catch {
    // 字段已存在时忽略
  }

  try {
    db.exec(`CREATE INDEX IF NOT EXISTS idx_projects_workspace ON projects(workspace_id);`);
  } catch {
    // ignore
  }

  // 针对历史库平滑升级：工作区 vault_path 字段
  try {
    db.exec(`ALTER TABLE workspaces ADD COLUMN vault_path TEXT NOT NULL DEFAULT ''`);
  } catch {
    // ignore
  }

  // 针对历史库平滑升级：公理支持 workspace_id 与 scope
  try {
    db.exec(`ALTER TABLE axioms ADD COLUMN workspace_id TEXT NOT NULL DEFAULT 'default'`);
  } catch {
    // ignore
  }
  try {
    db.exec(`ALTER TABLE axioms ADD COLUMN scope TEXT NOT NULL DEFAULT 'project'`);
  } catch {
    // ignore
  }
  try {
    db.exec(`CREATE INDEX IF NOT EXISTS idx_axioms_workspace ON axioms(workspace_id);`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_axioms_scope ON axioms(scope);`);
  } catch {
    // ignore
  }

  // 针对历史库平滑升级：角色支持 workspace_id 与 scope
  try {
    db.exec(`ALTER TABLE characters ADD COLUMN workspace_id TEXT NOT NULL DEFAULT 'default'`);
  } catch {
    // ignore
  }
  try {
    db.exec(`ALTER TABLE characters ADD COLUMN scope TEXT NOT NULL DEFAULT 'project'`);
  } catch {
    // ignore
  }
  try {
    db.exec(`CREATE INDEX IF NOT EXISTS idx_characters_workspace ON characters(workspace_id);`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_characters_scope ON characters(scope);`);
  } catch {
    // ignore
  }

  // 同步历史数据：让已有关联项目的公理和角色自动同步其项目的 workspace_id
  try {
    db.exec(`
      UPDATE axioms
      SET workspace_id = (SELECT workspace_id FROM projects WHERE projects.id = axioms.project_id)
      WHERE project_id IS NOT NULL AND project_id IN (SELECT id FROM projects);
    `);
    db.exec(`
      UPDATE characters
      SET workspace_id = (SELECT workspace_id FROM projects WHERE projects.id = characters.project_id)
      WHERE project_id IS NOT NULL AND project_id IN (SELECT id FROM projects);
    `);
  } catch {
    // ignore
  }
}
