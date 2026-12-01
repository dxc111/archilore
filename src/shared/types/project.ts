// ============================================================================
// Archilore — 共享类型：项目与世界观
// ============================================================================

export interface SeriesSettings {
  /** 系列文风。系列里的书共用；人称仍由每本书各自保存。 */
  writingStyle?: Partial<WritingStyleProfile>;
}

/**
 * 系列：可选的一组书，共用设定（人物、地点、规则）与文风。
 * 单本书不属于任何系列，也不与其他书共享任何东西。
 */
export interface Series {
  id: string;
  name: string;
  description: string;
  color?: string;
  settings?: SeriesSettings;
  createdAt: string;
  updatedAt: string;
}

/**
 * 一本书（内部名 Project）：卷、章、正文和本书设定的载体。
 */
export interface Project {
  id: string;
  /** 所属系列；单本书为 null */
  seriesId: string | null;
  /** 项目名称 */
  name: string;
  /** 项目描述 / 一句话脑洞 */
  description: string;
  /** 全书总纲：故事前提、主线与大结局 */
  premise?: string;
  /** 总纲来源：作者亲笔或 AI 草案 */
  premiseOrigin?: 'author' | 'ai';
  /** 项目模板类型 */
  template: ProjectTemplate;
  /** 软删除时间戳（如果非空，表示位于回收站中） */
  deletedAt?: string | null;
  /** 创建时间 */
  createdAt: string;
  /** 最后修改时间 */
  updatedAt: string;
  /** 本书可见的规则（含系列共享的规则） */
  axioms: Axiom[];
  /** 项目设置 */
  settings: ProjectSettings;
}

export type ProjectTemplate =
  | 'novel'           // 长篇小说
  | 'short-story'     // 短篇小说
  | 'screenplay'      // 影视剧本
  | 'interactive'     // 互动小说
  | 'custom';         // 自定义虚构体裁

/**
 * 设定的共享范围：仅本书，或系列里的书都能用。
 * `series` 只在书属于某个系列时可选。
 */
export type LoreScope = 'project' | 'series';

/**
 * 规则（内部名 Axiom）：作者确认过、正文不得写反的世界设定。
 * 按共享范围和预算装配到提示词头部。
 */
export interface Axiom {
  id: string;
  /** 创建它的书 */
  projectId?: string;
  scope?: LoreScope;
  /** 规则标题 */
  title: string;
  /** 规则内容 */
  content: string;
  /** 规则类别 */
  category: AxiomCategory;
  /** 是否启用 */
  enabled: boolean;
  /** 伴写是否带上：每轮 / 提到时 / 从不 */
  contextMode?: 'always' | 'auto' | 'never';
  /** 创建时间 */
  createdAt: string;
}

export type AxiomCategory =
  | 'physics'       // 物理法则（如魔法体系、科技水平）
  | 'geography'     // 地理规则（如大陆分布、城市间距）
  | 'society'       // 社会规则（如阶级制度、法律体系）
  | 'power'         // 力量体系（如武功等级、魔法阶位）
  | 'history'       // 历史事件（如建国、战争）
  | 'constraint'    // 行为约束（如角色禁忌、剧情红线）
  | 'custom';       // 自定义

/**
 * 文风档案。单本书存在书上；系列里的书使用系列文风，人称仍按书保存。
 * 伴写与润色时装配进提示词。
 */
export interface WritingStyleProfile {
  /** 叙事视角 (POV 锁定) */
  pov: 'third_limited' | 'third_omniscient' | 'first_person';
  /** 核心文风基调 (如：冷峻硬核、热血爽快、古典仙侠、悬疑诡谲、轻快幽默) */
  tone: string;
  /** 句式律动与节奏 */
  cadence: 'short_impact' | 'balanced' | 'literary_long';
  /** 伴写时默认去 AI 味白描强度 */
  deAiRigor: 'off' | 'standard' | 'strict';
  /** 绝对禁忌套话与烂俗词汇黑名单 */
  bannedClichés: string[];
  /** 专属风格提示词 (可选个性化补充) */
  customStylePrompt?: string;
}

export interface ProjectSettings {
  /** 默认 LLM provider */
  llmProvider?: string;
  /** LLM model */
  llmModel?: string;
  /** 生成语言 */
  language: 'zh' | 'en';
  /** 自动保存间隔（毫秒） */
  autoSaveInterval: number;
  /** 导出设置 */
  exportDefaults: ExportDefaults;
  /** 本书文风；属于系列时只读取其中的人称 */
  writingStyle?: Partial<WritingStyleProfile>;
}

export interface ExportDefaults {
  /** 默认导出格式 */
  format: 'epub' | 'txt' | 'pdf' | 'fdx';
  /** 纸张尺寸 (印刷 PDF) */
  paperSize: 'a4' | 'a5' | 'b5' | '6x9' | 'custom';
  /** 是否包含出血位 */
  bleed: boolean;
}
