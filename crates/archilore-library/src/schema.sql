-- Archilore 作品库表结构（发布前唯一的建表迁移；发布后才追加新迁移）

CREATE TABLE series (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '',
  settings TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  series_id TEXT REFERENCES series(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  -- 全书总纲：故事前提、主线与大结局；origin 区分作者亲笔与 AI 起草
  premise TEXT NOT NULL DEFAULT '',
  premise_origin TEXT NOT NULL DEFAULT 'author' CHECK (premise_origin IN ('author', 'ai')),
  template TEXT NOT NULL DEFAULT 'novel',
  settings TEXT NOT NULL DEFAULT '{}',
  deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE outline_nodes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  parent_id TEXT,
  title TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'chapter',
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'idea',
  synopsis TEXT NOT NULL DEFAULT '',
  synopsis_origin TEXT NOT NULL DEFAULT 'author' CHECK (synopsis_origin IN ('author', 'ai')),
  -- 章尾悬念与收工留言（本章结束时给下次开工自己的短提醒）
  ending TEXT NOT NULL DEFAULT '',
  handoff_note TEXT NOT NULL DEFAULT '',
  word_count INTEGER NOT NULL DEFAULT 0,
  location TEXT,
  timeline TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  -- 场景卡：视角人物、这一场要推进什么、阻力、结果；timeline 为故事内时间
  pov_character_id TEXT,
  goal TEXT NOT NULL DEFAULT '',
  conflict TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL DEFAULT '',
  target_words INTEGER NOT NULL DEFAULT 0,
  -- 正文索引对应的正文哈希；与块文件不一致时重建该章索引
  index_hash TEXT NOT NULL DEFAULT '',
  deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (parent_id) REFERENCES outline_nodes(id) ON DELETE CASCADE
);
CREATE INDEX idx_outline_project ON outline_nodes(project_id);
CREATE INDEX idx_outline_parent ON outline_nodes(parent_id);
CREATE INDEX idx_outline_deleted ON outline_nodes(deleted_at);

CREATE TABLE chat_sessions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  node_id TEXT,
  title TEXT NOT NULL DEFAULT '新灵感会话',
  session_type TEXT NOT NULL DEFAULT 'cowrite',
  active_message_id TEXT,
  context_summary TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE chat_messages (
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
CREATE INDEX idx_chat_sessions_project ON chat_sessions(project_id);
CREATE INDEX idx_chat_sessions_node ON chat_sessions(node_id);
CREATE INDEX idx_chat_messages_session ON chat_messages(session_id);
CREATE INDEX idx_chat_messages_parent ON chat_messages(parent_id);

CREATE TABLE relationships (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'custom',
  description TEXT NOT NULL DEFAULT '',
  affinity INTEGER NOT NULL DEFAULT 0,
  scope TEXT NOT NULL DEFAULT 'project' CHECK (scope IN ('project', 'series')),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (source_id) REFERENCES characters(id) ON DELETE CASCADE,
  FOREIGN KEY (target_id) REFERENCES characters(id) ON DELETE CASCADE
);

-- 线索（伏笔、暗线、坑）：埋设 → 暗示 → 回收 / 放弃。伏笔的埋设与回收也记在这里。
CREATE TABLE threads (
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
  entity_ids TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
CREATE INDEX idx_threads_project ON threads(project_id);

CREATE TABLE pending_mentions (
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

CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE node_characters (
  node_id TEXT NOT NULL REFERENCES outline_nodes(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  PRIMARY KEY (node_id, character_id)
);

CREATE TABLE rolling_summaries (
  node_id TEXT PRIMARY KEY REFERENCES outline_nodes(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  node_title TEXT NOT NULL,
  level TEXT NOT NULL,
  summary TEXT NOT NULL,
  -- 约 40 字的短版，篇幅紧张时代替完整摘要
  brief TEXT NOT NULL DEFAULT '',
  -- chapter_text：由正文沉淀；author：作者写的，只标过期不覆盖
  source TEXT NOT NULL DEFAULT 'chapter_text',
  stale INTEGER NOT NULL DEFAULT 0,
  -- 卷摘要：生成时各章摘要的合并哈希
  child_hash TEXT NOT NULL DEFAULT '',
  key_events TEXT NOT NULL DEFAULT '[]',
  character_state_changes TEXT NOT NULL DEFAULT '[]',
  relationship_changes TEXT NOT NULL DEFAULT '[]',
  generated_at TEXT NOT NULL,
  source_hash TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_summaries_project ON rolling_summaries(project_id);

CREATE TABLE axioms (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  scope TEXT NOT NULL DEFAULT 'project' CHECK (scope IN ('project', 'series')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'custom',
  enabled INTEGER NOT NULL DEFAULT 1,
  -- always：每轮带上；auto：本轮提到时带上
  context_mode TEXT NOT NULL DEFAULT 'always' CHECK (context_mode IN ('always', 'auto', 'never')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE characters (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  scope TEXT NOT NULL DEFAULT 'project' CHECK (scope IN ('project', 'series')),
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
  voice_config TEXT,
  context_mode TEXT NOT NULL DEFAULT 'auto' CHECK (context_mode IN ('always', 'auto', 'never')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE locations (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  scope TEXT NOT NULL DEFAULT 'project' CHECK (scope IN ('project', 'series')),
  name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  parent_id TEXT REFERENCES locations(id) ON DELETE SET NULL,
  context_mode TEXT NOT NULL DEFAULT 'auto' CHECK (context_mode IN ('always', 'auto', 'never')),
  type TEXT NOT NULL DEFAULT 'location',
  summary TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  visual_anchor_prompt TEXT NOT NULL DEFAULT '',
  factions TEXT NOT NULL DEFAULT '[]',
  rules TEXT NOT NULL DEFAULT '[]',
  first_appearance_node_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_projects_series ON projects(series_id);
CREATE INDEX idx_projects_deleted ON projects(deleted_at);
CREATE INDEX idx_axioms_project ON axioms(project_id);
CREATE INDEX idx_characters_project ON characters(project_id);
CREATE INDEX idx_locations_project ON locations(project_id);

-- 通用设定条目：势力、物品、术语、力量体系、自定义
CREATE TABLE lore_entries (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  scope TEXT NOT NULL DEFAULT 'project' CHECK (scope IN ('project', 'series')),
  kind TEXT NOT NULL DEFAULT 'custom' CHECK (kind IN ('faction', 'item', 'term', 'power', 'custom')),
  name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  fields TEXT NOT NULL DEFAULT '{}',
  context_mode TEXT NOT NULL DEFAULT 'auto' CHECK (context_mode IN ('always', 'auto', 'never')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_lore_entries_project ON lore_entries(project_id);

-- 随章状态：某条设定从哪一章起，某一面变成什么。按阅读顺序求“截至某章”。
CREATE TABLE lore_states (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  subject_kind TEXT NOT NULL CHECK (subject_kind IN ('character', 'location', 'entry', 'relationship')),
  subject_id TEXT NOT NULL,
  node_id TEXT NOT NULL REFERENCES outline_nodes(id) ON DELETE CASCADE,
  aspect TEXT NOT NULL,
  value TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'author' CHECK (source IN ('author', 'proposal')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_lore_states_subject ON lore_states(subject_kind, subject_id);
CREATE INDEX idx_lore_states_project ON lore_states(project_id);

-- 待作者确认的提议：人物、地点、条目、状态、关系、线索、大纲改动、节拍与总纲
CREATE TABLE proposals (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL,
  source_kind TEXT NOT NULL DEFAULT 'session'
    CHECK (source_kind IN ('session', 'distill', 'import', 'expand', 'reconcile')),
  source_id TEXT,
  node_id TEXT,
  -- 一次向下展开或对照可能同时产生多条提议，共享同一个 group_id
  group_id TEXT,
  -- 提议生成时目标内容的哈希，用于展示“写时依据已变”的过期提示
  base_hash TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_proposals_project ON proposals(project_id, status);
CREATE INDEX idx_proposals_group ON proposals(group_id);

-- 正文段落索引：全文检索（trigram，至少三个字）与提及表（两字人名也能找到）
CREATE TABLE prose_paragraphs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  node_id TEXT NOT NULL REFERENCES outline_nodes(id) ON DELETE CASCADE,
  ord INTEGER NOT NULL,
  hash TEXT NOT NULL,
  text TEXT NOT NULL,
  UNIQUE (node_id, ord)
);
CREATE INDEX idx_prose_paragraphs_project ON prose_paragraphs(project_id);
CREATE VIRTUAL TABLE prose_fts USING fts5(text, content='prose_paragraphs', content_rowid='id', tokenize='trigram');
CREATE TRIGGER prose_paragraphs_ai AFTER INSERT ON prose_paragraphs BEGIN
  INSERT INTO prose_fts(rowid, text) VALUES (new.id, new.text);
END;
CREATE TRIGGER prose_paragraphs_ad AFTER DELETE ON prose_paragraphs BEGIN
  INSERT INTO prose_fts(prose_fts, rowid, text) VALUES ('delete', old.id, old.text);
END;
CREATE TRIGGER prose_paragraphs_au AFTER UPDATE ON prose_paragraphs BEGIN
  INSERT INTO prose_fts(prose_fts, rowid, text) VALUES ('delete', old.id, old.text);
  INSERT INTO prose_fts(rowid, text) VALUES (new.id, new.text);
END;

CREATE TABLE entity_mentions (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  node_id TEXT NOT NULL REFERENCES outline_nodes(id) ON DELETE CASCADE,
  ord INTEGER NOT NULL,
  PRIMARY KEY (kind, entity_id, node_id, ord)
);
CREATE INDEX idx_entity_mentions_node ON entity_mentions(node_id);

-- 章节历史快照：定稿、整章润色、全书替换前自动留档，也支持作者手动存版与对照恢复
CREATE TABLE chapter_snapshots (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  node_id TEXT NOT NULL REFERENCES outline_nodes(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT 'manual' CHECK (reason IN ('manual', 'finalize', 'rewrite', 'replace', 'restore')),
  word_count INTEGER NOT NULL DEFAULT 0,
  prose_hash TEXT NOT NULL DEFAULT '',
  blocks_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_snapshots_node ON chapter_snapshots(node_id, created_at DESC);

-- 章内节拍：每一拍是一句要写的事，可按拍起草与标状态
CREATE TABLE beats (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  node_id TEXT NOT NULL REFERENCES outline_nodes(id) ON DELETE CASCADE,
  ord INTEGER NOT NULL DEFAULT 0,
  text TEXT NOT NULL,
  origin TEXT NOT NULL DEFAULT 'author' CHECK (origin IN ('author', 'ai')),
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'drafted', 'done', 'dropped')),
  target_words INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_beats_node ON beats(node_id, ord);

-- AI 刚放进正文的草稿段落：未由作者改过或确认前，能标出来也能一键删回
CREATE TABLE drafts (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  node_id TEXT NOT NULL REFERENCES outline_nodes(id) ON DELETE CASCADE,
  beat_id TEXT REFERENCES beats(id) ON DELETE SET NULL,
  block_id TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'edited', 'confirmed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_drafts_node ON drafts(node_id, state);

-- 线索在各章被碰到的记录：埋设、推进、暗示、回收或放弃
CREATE TABLE thread_touches (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  node_id TEXT NOT NULL REFERENCES outline_nodes(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('plant', 'advance', 'hint', 'resolve', 'drop')),
  note TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'author' CHECK (source IN ('author', 'proposal')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_thread_touches_thread ON thread_touches(thread_id, created_at);
CREATE INDEX idx_thread_touches_node ON thread_touches(node_id);

-- 试读报告：站在普通读者角度读完当前章后的顺畅度、悬念与出戏点记录
CREATE TABLE chapter_reads (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  node_id TEXT NOT NULL REFERENCES outline_nodes(id) ON DELETE CASCADE,
  prose_hash TEXT NOT NULL,
  report TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_chapter_reads_node ON chapter_reads(node_id, created_at DESC);
