// ============================================================================
// Archilore — 共享类型：项目与世界观
// ============================================================================

/**
 * 一个 Archilore 工作区 / IP 宇宙 (Workspace)。
 * 工作区是最高世界观母体，可承载多个系列作品（Project），
 * 并在宇宙内部共享 L0 绝对公理、L1 知识图谱与核心角色资产。
 */
export interface WorkspaceSettings {
  /** 宇宙世界观文风与叙事法则配置 (Universe-level Writing Style) */
  writingStyle?: Partial<WritingStyleProfile>;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  color?: string;
  icon?: string;
  isDefault?: boolean;
  /** 本地文件系统映射 Vault 路径 (Phase 2 透明文件夹) */
  vaultPath?: string;
  /** 宇宙空间设置（包含宇宙级文风法则等） */
  settings?: WorkspaceSettings;
  createdAt: string;
  updatedAt: string;
}

/**
 * 一个 Archilore 创作项目。
 * 项目是具体故事叙事载体，包含分卷大纲、正文等创作资产。
 */
export interface Project {
  id: string;
  /** 所属工作区 / IP 宇宙 ID */
  workspaceId?: string;
  /** 项目名称 */
  name: string;
  /** 项目描述 / 一句话脑洞 */
  description: string;
  /** 项目模板类型 */
  template: ProjectTemplate;
  /** 软删除时间戳（如果非空，表示位于回收站中） */
  deletedAt?: string | null;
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
  /** 所属项目 ID */
  projectId?: string;
  /** 所属 IP 宇宙 ID */
  workspaceId?: string;
  /** 作用域范围: universe (宇宙全局共享) | project (单部作品专属) */
  scope?: 'universe' | 'project';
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

/**
 * 作品创作风格档案与叙事法则配置 (Writing Style Profile)
 * 作为 L0.5 风格公理层，动态装配至伴写与润色微内核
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
  /** 是否自动继承上级设定 (宇宙继承全局 / 作品继承宇宙) */
  inherit?: boolean;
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
  /** 作品创作文风与叙事法则配置 */
  writingStyle?: WritingStyleProfile;
}

export interface ExportDefaults {
  /** 默认导出格式 */
  format: 'epub' | 'txt' | 'pdf' | 'fdx' | 'latex';
  /** 纸张尺寸 (印刷 PDF) */
  paperSize: 'a4' | 'a5' | 'b5' | '6x9' | 'custom';
  /** 是否包含出血位 */
  bleed: boolean;
}
