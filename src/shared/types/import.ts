// ============================================================================
// Archilore — 共享类型：作品导入 (TXT / Markdown 等)
// ============================================================================

export interface ParsedChapterPreview {
  title: string;
  content: string;
  wordCount: number;
  previewSnippet: string;
}

export interface ParsedVolumePreview {
  title: string;
  chapters: ParsedChapterPreview[];
  wordCount: number;
}

export interface TxtAnalysisResult {
  filePath: string;
  fileName: string;
  detectedEncoding: string;
  fileSizeBytes: number;
  suggestedTitle: string;
  preamble: string;
  totalWordCount: number;
  totalChapters: number;
  totalVolumes: number;
  volumes: ParsedVolumePreview[];
}

export interface ImportTxtOptions {
  filePath: string;
  projectName: string;
  workspaceId: string;
  description?: string;
  template?: 'novel' | 'screenplay' | 'short-story';
  volumes: ParsedVolumePreview[];
}
