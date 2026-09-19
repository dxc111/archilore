// ============================================================================
// ArchiLore — 共享类型：导出
// ============================================================================

/**
 * 导出任务配置。
 */
export interface ExportTask {
  id: string;
  projectId: string;
  /** 导出格式 */
  format: ExportFormat;
  /** 导出范围 */
  scope: ExportScope;
  /** 格式特定选项 */
  options: ExportOptions;
  /** 导出状态 */
  status: ExportStatus;
  /** 输出文件路径 */
  outputPath?: string;
  /** 错误信息 */
  error?: string;
  createdAt: string;
  completedAt?: string;
}

export type ExportFormat =
  | 'epub'           // 标准电子书
  | 'txt'            // 纯文本
  | 'pdf-print'      // Typst 印刷级 PDF
  | 'pdf-screen'     // 屏幕阅读 PDF
  | 'fdx'            // Final Draft 剧本
  | 'latex'          // LaTeX 学术包
  | 'html'           // HTML
  | 'docx';          // Word 文档

export interface ExportScope {
  /** 导出全部 or 指定节点 */
  type: 'full' | 'selection';
  /** 指定导出的节点 ID 列表 */
  nodeIds?: string[];
  /** 是否包含作者备注 */
  includeNotes: boolean;
  /** 是否包含角色卡片附录 */
  includeCharacterAppendix: boolean;
}

export type ExportOptions =
  | EpubExportOptions
  | PrintPdfExportOptions
  | FdxExportOptions
  | LatexExportOptions;

// ---- EPUB ----
export interface EpubExportOptions {
  format: 'epub';
  /** 书名 */
  title: string;
  /** 作者 */
  author: string;
  /** 封面图路径 */
  coverImagePath?: string;
  /** 语言代码 */
  language: string;
  /** 是否生成目录 */
  generateToc: boolean;
}

// ---- 印刷 PDF (Typst) ----
export interface PrintPdfExportOptions {
  format: 'pdf-print';
  /** 纸张尺寸 */
  paperSize: 'a4' | 'a5' | 'b5' | '6x9';
  /** 出血位 (mm) */
  bleedMm: number;
  /** 装订内侧额外边距 (mm) */
  bindingMarginMm: number;
  /** 是否奇偶对开页眉 */
  mirrorHeaders: boolean;
  /** 色彩空间 */
  colorSpace: 'rgb' | 'cmyk';
  /** 正文字体 */
  bodyFont: string;
  /** 正文字号 (pt) */
  bodyFontSize: number;
  /** 行距倍数 */
  lineSpacing: number;
}

// ---- FDX 剧本 ----
export interface FdxExportOptions {
  format: 'fdx';
  /** 剧本标题 */
  title: string;
  /** 编剧 */
  writtenBy: string;
  /** 是否包含分镜注释 */
  includeStoryboardNotes: boolean;
}

// ---- LaTeX 学术包 ----
export interface LatexExportOptions {
  format: 'latex';
  /** 期刊/会议模板 */
  template: 'ieee' | 'acm' | 'springer' | 'custom';
  /** 是否打包 .bib 文件 */
  includeBib: boolean;
  /** 是否打包矢量图 */
  includeVectorGraphics: boolean;
  /** 自定义宏包路径 */
  customTemplatePath?: string;
}

export type ExportStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed';
