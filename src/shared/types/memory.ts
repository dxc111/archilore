// ============================================================================
// Archilore — 共享类型：L0~L3 分层记忆
// ============================================================================

/**
 * 分层记忆系统 — Archilore 的核心 AI 治理架构。
 *
 * L0 绝对公理: 始终注入 Prompt 头部，命中 Prompt Caching。
 * L1 知识图谱: 角色关系、伏笔网络、设定实体。
 * L2 滚动摘要: 子节定稿后自底向上级联汇总。
 * L3 工作记忆: 仅按需加载当前场景的在场角色与地点。
 */

// ---- L0: 绝对公理层 ----

/**
 * L0 Prompt 组装 — 公理始终置于 Prompt 最前部。
 * 设计目标：100% 深度命中大模型 Prompt Caching。
 */
export interface L0AxiomContext {
  /** 项目名称 */
  projectName: string;
  /** 项目模板类型 */
  template: string;
  /** 排序后的公理列表（仅 enabled=true） */
  axioms: Array<{
    title: string;
    content: string;
    category: string;
  }>;
  /**
   * 序列化后的文本，用于直接注入 Prompt。
   * 格式固定以最大化 Prompt Caching 命中率。
   */
  serialized: string;
}

// ---- L1: 知识图谱层 ----

/**
 * L1 知识图谱 — 结构化实体与关系网络。
 */
export interface L1KnowledgeGraph {
  /** 实体节点 */
  entities: KnowledgeEntity[];
  /** 关系边 */
  relations: KnowledgeRelation[];
  /** 未回收的伏笔列表 */
  unresolvedForeshadowing: UnresolvedForeshadowing[];
}

export interface KnowledgeEntity {
  id: string;
  type: 'character' | 'location' | 'faction' | 'item' | 'event' | 'concept';
  name: string;
  /** 核心属性摘要（一句话） */
  summary: string;
  /** 首次出场节点 ID */
  firstAppearanceNodeId?: string;
  /** 最后出场节点 ID */
  lastAppearanceNodeId?: string;
}

export interface KnowledgeRelation {
  sourceId: string;
  targetId: string;
  type: string;
  description: string;
  /** 好感度/强度 (-100 ~ 100) */
  strength: number;
  /** 关系建立的章节 */
  establishedAtNodeId?: string;
}

export interface UnresolvedForeshadowing {
  id: string;
  description: string;
  /** 埋设所在节点 ID */
  plantedAtNodeId: string;
  /** 埋设所在节点标题 */
  plantedAtTitle: string;
  /** 创建时间 */
  createdAt: string;
  /** 建议回收窗口（章节数） */
  suggestedPayoffWithin?: number;
}

// ---- L2: 滚动摘要层 ----

/**
 * L2 滚动摘要 — 子节定稿后自底向上级联生成。
 */
export interface L2RollingSummary {
  /** 节点 ID */
  nodeId: string;
  /** 节点标题 */
  nodeTitle: string;
  /** 节点层级 */
  level: string;
  /** AI 生成的高密度摘要 */
  summary: string;
  /** 关键事件列表 */
  keyEvents: string[];
  /** 角色状态变化 */
  characterStateChanges: Array<{
    characterId: string;
    characterName: string;
    change: string;
  }>;
  /** 新增/变化的关系 */
  relationshipChanges: Array<{
    sourceId: string;
    targetId: string;
    change: string;
  }>;
  /** 摘要生成时间 */
  generatedAt: string;
  /** 来源内容哈希（用于判断是否需要重新生成） */
  sourceHash: string;
}

// ---- L3: 工作记忆层 ----

/**
 * L3 工作记忆 — 仅加载当前编辑场景的上下文。
 * 避免上下文发散，精准注入相关信息。
 */
export interface L3WorkspaceMemory {
  /** 当前编辑的节点 ID */
  activeNodeId: string;
  /** 在场角色列表 */
  activeCharacters: ActiveCharacterContext[];
  /** 当前场景地点信息 */
  activeLocation?: LocationContext;
  /** 前情提要（前 N 节的 L2 摘要串联） */
  previousContext: string;
  /** 通过 @ 引用主动拉入的实体 */
  manuallyReferencedEntities: string[];
}

export interface ActiveCharacterContext {
  characterId: string;
  characterName: string;
  /** 紧凑版角色信息（非完整卡片） */
  compactProfile: string;
  /** 当前情绪/状态 */
  currentMood?: string;
  /** 与当前场景其他角色的关系摘要 */
  relevantRelationships: string[];
}

export interface LocationContext {
  name: string;
  description: string;
  /** 地理约束（如与其他地点的距离） */
  geographicConstraints?: string[];
}

// ---- Prompt 组装 ----

/**
 * 最终发送给 LLM 的 Prompt 结构。
 * 按层级组装：L0 → L1(选取) → L2(前情) → L3(工作区) → 用户指令。
 */
export interface AssembledPrompt {
  /** L0: 公理 system prompt（固定，利于 caching） */
  systemPrompt: string;
  /** L1+L2+L3: 动态上下文 */
  contextMessages: PromptMessage[];
  /** 用户实际输入/指令 */
  userMessage: string;
  /** 预估 token 数 */
  estimatedTokens: number;
  /** 这次没能带上的材料，给作者看的说明 */
  omissions?: string[];
}

export interface PromptMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  /** 来源层级标记 */
  layer: 'L0' | 'L1' | 'L2' | 'L3' | 'user';
}
