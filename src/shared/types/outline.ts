// ============================================================================
// Archilore — 共享类型：大纲树
// ============================================================================

/**
 * 大纲树 — 多级目录结构。
 * 支持 卷 → 章 → 节 的层级结构，每个节点都可以包含子节点。
 * 采用 Block 分块存储，支持懒加载。
 */
export interface OutlineTree {
  /** 根节点列表（通常是卷/Part） */
  roots: OutlineNode[];
  /** 项目 ID */
  projectId: string;
}

/**
 * 大纲节点 — 大纲树中的单个节点。
 */
export interface OutlineNode {
  id: string;
  projectId: string;
  /** 节点标题 */
  title: string;
  /** 节点层级类型 */
  level: OutlineLevel;
  /** 排序序号 */
  order: number;
  /** 父节点 ID（根节点为 null） */
  parentId: string | null;
  /** 子节点 ID 列表 */
  childIds: string[];
  /** 子节点列表 (内存树结构) */
  children?: OutlineNode[];
  /** 节点状态 */
  status: NodeStatus;

  // ---- 内容 ----
  /** 内容概要/大纲描述 */
  synopsis: string;
  /** 梗概来源：作者亲笔或 AI 草案 */
  synopsisOrigin?: 'author' | 'ai';
  /** 章尾悬念 */
  ending?: string;
  /** 收工留言（本章结束时留给下次开工的提醒） */
  handoffNote?: string;
  /** 正文 Block IDs（实际正文分块存储） */
  contentBlockIds: string[];
  /** 字数统计 */
  wordCount: number;

  // ---- 场景元数据 ----
  /** 涉及的角色 ID 列表 */
  characterIds: string[];
  /** 场景地点 */
  location?: string;
  /** 场景时间 */
  timeline?: string;
  /** 伏笔标记 */
  foreshadowing: Foreshadowing[];
  /** 标签 */
  tags: string[];
  /** 备注 */
  notes: string;

  // ---- 场景卡 ----
  /** 视角人物 */
  povCharacterId?: string | null;
  /** 这一场要推进什么 */
  goal?: string;
  /** 阻力 */
  conflict?: string;
  /** 这一场怎样结束 */
  outcome?: string;
  /** 目标字数，0 表示未设 */
  targetWords?: number;

  // ---- 元数据 ----
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type OutlineLevel =
  | 'volume'     // 卷
  | 'part'       // 篇 (可选层级)
  | 'chapter'    // 章
  | 'section'    // 节
  | 'scene';     // 场景 (最小粒度)

export type NodeStatus =
  | 'idea'        // 灵感/构想
  | 'outline'     // 已写大纲
  | 'draft'       // 草稿中
  | 'revised'     // 已修订
  | 'finalized';  // 已定稿

/**
 * 伏笔标记 — 用于伏笔埋设与回收追踪。
 */
export interface Foreshadowing {
  id: string;
  /** 伏笔描述 */
  description: string;
  /** 类型：埋设 or 回收 */
  type: 'plant' | 'payoff';
  /** 关联的伏笔 ID（回收时指向埋设的伏笔） */
  linkedId?: string;
  /** 是否已回收 */
  resolved: boolean;
  /** 标记时间 */
  createdAt: string;
}

export type PlanOrigin = 'author' | 'ai';
export type BeatStatus = 'todo' | 'drafted' | 'done' | 'dropped';

export interface Beat {
  id: string;
  projectId: string;
  nodeId: string;
  ord: number;
  text: string;
  origin: PlanOrigin;
  status: BeatStatus;
  targetWords: number;
  createdAt: string;
  updatedAt: string;
}

export interface DraftMark {
  id: string;
  projectId: string;
  nodeId: string;
  beatId: string | null;
  blockId: string;
  state: 'draft' | 'edited' | 'confirmed';
  createdAt: string;
  updatedAt: string;
}

export interface PlanChain {
  projectId: string;
  bookName: string;
  premise: string;
  premiseOrigin: PlanOrigin;
  volume: OutlineNode | null;
  chapter: OutlineNode | null;
  nextChapter: OutlineNode | null;
  beats: Beat[];
}

export interface ParsedChapter {
  title: string;
  synopsis: string;
  beats: string[];
}

export interface ParsedVolume {
  title: string;
  synopsis: string;
  chapters: ParsedChapter[];
}

export interface ParsedPlan {
  premise: string;
  volumes: ParsedVolume[];
  looseChapters: ParsedChapter[];
}

export interface ApplyPlanResult {
  premiseUpdated: boolean;
  volumesCreated: number;
  chaptersCreated: number;
  beatsCreated: number;
}

export interface ThreadTouch {
  id: string;
  projectId: string;
  threadId: string;
  nodeId: string;
  kind: 'plant' | 'advance' | 'hint' | 'resolve' | 'drop';
  note: string;
  source: 'author' | 'proposal';
  createdAt: string;
}

export interface ChapterRead {
  id: string;
  projectId: string;
  nodeId: string;
  proseHash: string;
  report: Record<string, unknown>;
  createdAt: string;
}

/**
 * 正文内容 Block — 实际正文的分块存储单元。
 * 每个 Block 对应编辑器中的一个段落/块。
 */
export interface ContentBlock {
  id: string;
  /** 所属大纲节点 ID */
  nodeId: string;
  /** Block 类型 */
  type: BlockType;
  /** Block 内容（TipTap JSON 格式） */
  content: unknown;
  /** 排序序号 */
  order: number;
  /** 字数 */
  wordCount: number;
  /** 内容哈希（用于增量同步与缓存） */
  hash: string;
  /** 关联的角色 ID（通过 @ 引用） */
  mentionedCharacterIds: string[];
  /** 更新时间 */
  updatedAt: string;
}

export type BlockType =
  | 'paragraph'
  | 'heading'
  | 'dialogue'       // 对白块（可绑定角色音色）
  | 'description'    // 描写块
  | 'note'           // 作者备注（不导出）
  | 'divider';       // 分隔符
