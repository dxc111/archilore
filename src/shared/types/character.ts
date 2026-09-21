// ============================================================================
// Archilore — 共享类型：角色卡片
// ============================================================================

/**
 * 角色卡片 — 完整的角色设定信息。
 * 作为 L1 知识图谱的核心节点。
 */
export interface Character {
  id: string;
  /** 所属项目 ID */
  projectId?: string;
  /** 所属 IP 宇宙 ID */
  workspaceId?: string;
  /** 作用域范围: universe (宇宙全局共享) | project (单部作品专属) */
  scope?: 'universe' | 'project';
  /** 角色名称 */
  name: string;
  /** 别名/昵称 */
  aliases: string[];
  /** 角色类型 */
  role: CharacterRole;
  /** 角色简介 */
  summary: string;

  // ---- 外貌与视觉锚点 ----
  /** 外貌描述（自然语言） */
  appearance: string;
  /**
   * 视觉锚点 Prompt — 用于生成立绘时的固定描述。
   * 锁定外貌与服饰关键词，保证跨媒介画风一致性。
   */
  visualAnchorPrompt: string;
  /** 立绘图片路径列表 */
  portraits: PortraitAsset[];

  // ---- 性格与背景 ----
  /** 性格特征 */
  personality: string[];
  /** 背景故事 */
  backstory: string;
  /** 动机与目标 */
  motivation: string;
  /** 弱点与缺陷 */
  weaknesses: string[];

  // ---- 能力与约束 ----
  /** 能力/技能列表 */
  abilities: Ability[];
  /** 角色约束（基于世界观公理） */
  constraints: string[];

  // ---- 关系 ----
  /** 与其他角色的关系 */
  relationships: Relationship[];

  // ---- 状态追踪 ----
  /** 当前状态（可随剧情变化） */
  currentState: CharacterState;

  // ---- 音色绑定（V1.5） ----
  /** TTS 音色配置 */
  voiceConfig?: VoiceConfig;

  // ---- 元数据 ----
  createdAt: string;
  updatedAt: string;
}

export type CharacterRole =
  | 'protagonist'      // 主角
  | 'antagonist'       // 反派
  | 'supporting'       // 配角
  | 'minor'            // 龙套
  | 'narrator';        // 叙述者

export interface PortraitAsset {
  id: string;
  /** 图片本地路径 */
  path: string;
  /** 表情/姿态标签 */
  expression: string;
  /** 生成时使用的 Seed */
  seed?: number;
  /** 生成时间 */
  createdAt: string;
}

export interface Ability {
  name: string;
  description: string;
  /** 触发条件/约束 */
  conditions?: string;
  /** 冷却/代价 */
  cost?: string;
}

export interface Relationship {
  /** 目标角色 ID */
  targetId: string;
  /** 目标角色名（冗余存储便于显示） */
  targetName: string;
  /** 关系类型 */
  type: RelationshipType;
  /** 关系描述 */
  description: string;
  /** 好感度 (-100 ~ 100) */
  affinity: number;
}

export type RelationshipType =
  | 'family'
  | 'friend'
  | 'rival'
  | 'enemy'
  | 'mentor'
  | 'student'
  | 'lover'
  | 'colleague'
  | 'custom';

export interface CharacterState {
  /** 当前所在地点 */
  location?: string;
  /** 当前情绪 */
  mood?: string;
  /** 是否存活 */
  alive: boolean;
  /** 自定义状态标签 */
  tags: string[];
  /** 最后出场章节 */
  lastAppearanceNodeId?: string;
}

export interface VoiceConfig {
  /** TTS 引擎 */
  engine: 'xtts' | 'bark' | 'elevenlabs' | 'azure';
  /** 音色 ID 或参考音频路径 */
  voiceId: string;
  /** 语速调整 (0.5 ~ 2.0) */
  speed: number;
  /** 音调调整 */
  pitch: number;
}
