// ============================================================================
// ArchiLore — 共享类型：项目与世界观
// ============================================================================

/**
 * 一个 ArchiLore 创作项目。
 * 项目是顶层容器，包含世界观、角色、大纲等所有创作资产。
 */
export interface Project {
  id: string;
  /** 项目名称 */
  name: string;
  /** 项目描述 / 一句话脑洞 */
  description: string;
  /** 项目模板类型 */
  template: ProjectTemplate;
  /** 创建时间 */
  createdAt: string;
  /** 最后修改时间 */
  updatedAt: string;
  /** 世界观公理 (L0 绝对公理) */
  axioms: Axiom[];
  /** 项目设置 */
  settings: ProjectSettings;
}

export type ProjectTemplate =
  | 'novel'           // 长篇小说
  | 'short-story'     // 短篇小说
  | 'screenplay'      // 影视剧本
  | 'academic'        // 学术论文
  | 'interactive'     // 互动小说
  | 'custom';         // 自定义

/**
 * L0 绝对公理 — 不可逾越的世界观规则。
 * 始终置于 Prompt 头部，100% 命中 Prompt Caching。
 */
export interface Axiom {
  id: string;
  /** 公理标题 */
  title: string;
  /** 公理详细描述 */
  content: string;
  /** 公理类别 */
  category: AxiomCategory;
  /** 是否启用 */
  enabled: boolean;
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
}

export interface ExportDefaults {
  /** 默认导出格式 */
  format: 'epub' | 'txt' | 'pdf' | 'fdx' | 'latex';
  /** 纸张尺寸 (印刷 PDF) */
  paperSize: 'a4' | 'a5' | 'b5' | '6x9' | 'custom';
  /** 是否包含出血位 */
  bleed: boolean;
}
