// ============================================================================
// Archilore — 共享类型：伏笔暗线与埋坑填坑全生命周期管理 (Plot Hooks)
// ============================================================================

export type HookCategory =
  | 'main_mystery'     // 主线核心秘辛（如身世之谜、天道崩塌真相）
  | 'character_secret' // 角色秘密/隐秘动机/昔年恩怨
  | 'chekhov_gun'      // 关键道具/契诃夫之枪/无名残篇
  | 'countdown'        // 危机倒计时/三年之约/秘境开启
  | 'world_lore';      // 世界观失落神话/禁区秘闻

export type HookImportance =
  | 'vital'  // 核心主线（不可遗忘）
  | 'major'  // 重要支线（影响卷级走向）
  | 'minor'; // 趣味伏笔/彩蛋

export type HookStatus =
  | 'planted'     // 刚埋下/待解
  | 'hinted'      // 推进中/已投喂线索
  | 'resolved'    // 已圆满填坑
  | 'overdue'     // 滞留超期预警
  | 'abandoned';  // 已废弃/作废

export interface HookBreadcrumb {
  nodeId: string;
  nodeTitle?: string;
  note: string;
  createdAt: string;
}

export interface PlotHook {
  id: string;
  projectId: string;
  title: string;
  content: string;
  category: HookCategory;
  importance: HookImportance;
  status: HookStatus;
  plantedNodeId?: string | null;
  plantedNodeTitle?: string | null;
  expectedNodeId?: string | null;
  expectedNodeTitle?: string | null;
  resolvedNodeId?: string | null;
  resolvedNodeTitle?: string | null;
  breadcrumbs: HookBreadcrumb[];
  resolutionNotes: string;
  createdAt: string;
  updatedAt: string;
  /** 动态计算：沉睡章节数（当前章节与最后一次线索投喂之间的跨度） */
  dormantChaptersCount?: number;
}

export interface CreateHookInput {
  projectId: string;
  title: string;
  content?: string;
  category?: HookCategory;
  importance?: HookImportance;
  plantedNodeId?: string | null;
  expectedNodeId?: string | null;
}

export interface UpdateHookInput {
  id: string;
  title?: string;
  content?: string;
  category?: HookCategory;
  importance?: HookImportance;
  status?: HookStatus;
  plantedNodeId?: string | null;
  expectedNodeId?: string | null;
  resolvedNodeId?: string | null;
  resolutionNotes?: string;
}
