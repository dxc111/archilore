// ============================================================================
// Archilore — 共享类型：场景与地理空间设定
// ============================================================================

export type LocationType =
  | 'landmark'  // 地标 / 城邦 / 宗门据点
  | 'interior'  // 室内 / 密室 / 殿堂
  | 'exterior'  // 旷野 / 战场 / 险境
  | 'realm';    // 秘境 / 位面 / 异度空间

/**
 * 场景与地点卡片 — 作为 L1 知识图谱的核心空间节点与 L3 工作记忆的环境载体。
 */
export interface Location {
  id: string;
  /** 所属作品 ID (若为宇宙全局地点则可为可选或空) */
  projectId?: string;
  /** 所属 IP 宇宙 ID */
  workspaceId: string;
  /** 作用域范围: universe (宇宙全局共享) | project (单部作品专属) */
  scope: 'universe' | 'project';
  /** 场景/地点名称 */
  name: string;
  /** 场景类型 */
  type: LocationType;
  /** 一句话空间定位与辨识特征 */
  summary: string;
  /** 细腻感官环境描写（光影视觉、气味温度、声音声效、地貌建筑） */
  description: string;
  /**
   * 视觉生图锚点 Prompt — 跨模态 AI 生图专用提示词
   * 锁定环境、地貌、构图与画风关键词，保障场景插画一致性
   */
  visualAnchorPrompt: string;
  /** 归属势力或常驻人群标签 */
  factions: string[];
  /** 场景特殊法则或禁忌红线（如“禁魔领域”、“入夜百鬼夜行”） */
  rules: string[];
  /** 首次登场章节节点 ID */
  firstAppearanceNodeId?: string;
  /** 创建时间 */
  createdAt: string;
  /** 更新时间 */
  updatedAt: string;
}

/**
 * 场景提议卡荷载（用于会话中自动识别或构想新场景）
 */
export interface LocationProposalPayload {
  name: string;
  type: LocationType;
  summary: string;
  description: string;
  visualAnchorPrompt: string;
  factions?: string[];
  rules?: string[];
  firstAppearanceNodeId?: string;
}

/**
 * 场景实体消歧结果
 */
export interface LocationProposalResult {
  proposal: LocationProposalPayload;
  existingMatch?: {
    id: string;
    name: string;
    matchType: 'exact_name' | 'alias' | 'fuzzy';
  };
  isNew: boolean;
}

/**
 * 从正文提取实体的结果集合
 */
export interface ExtractedEntitiesResult {
  characters: Array<{
    name: string;
    role: 'protagonist' | 'antagonist' | 'supporting' | 'minor';
    summary: string;
    appearance: string;
    visualAnchorPrompt: string;
    personality: string[];
    isExisting: boolean;
    existingId?: string;
  }>;
  locations: Array<{
    name: string;
    type: LocationType;
    summary: string;
    description: string;
    visualAnchorPrompt: string;
    rules: string[];
    isExisting: boolean;
    existingId?: string;
  }>;
}
