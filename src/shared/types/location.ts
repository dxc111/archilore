// ============================================================================
// Archilore — 共享类型：场景与地理空间设定
// ============================================================================

import type { LoreScope } from './project.js';

export type LocationType =
  | 'landmark'  // 地标 / 城邦 / 宗门据点
  | 'interior'  // 室内 / 密室 / 殿堂
  | 'exterior'  // 旷野 / 战场 / 险境
  | 'realm';    // 秘境 / 位面 / 异度空间

/** 地点类型在界面上的名称，各处统一引用。 */
export const LOCATION_TYPE_LABELS: Record<LocationType, string> = {
  landmark: '城镇地标',
  interior: '室内',
  exterior: '野外',
  realm: '秘境',
};

/**
 * 场景与地点卡片 — 作为 L1 知识图谱的核心空间节点与 L3 工作记忆的环境载体。
 */
export interface Location {
  id: string;
  /** 创建它的书 */
  projectId?: string;
  /** 仅本书，或系列里的书都能用 */
  scope: LoreScope;
  /** 伴写是否带上：总是 / 提到时 / 从不 */
  contextMode?: 'always' | 'auto' | 'never';
  aliases?: string[];
  parentId?: string | null;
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
  /** 此地规则或禁忌（如“禁魔领域”、“入夜百鬼夜行”） */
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
  usedFallback?: boolean;
  fallbackReason?: string;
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
