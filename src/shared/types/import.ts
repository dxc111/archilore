// ============================================================================
// Archilore — 共享类型：作品导入 (TXT / Markdown 等)
// ============================================================================

import type { ArchiveCandidate } from '../manuscript-rules.js';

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
  /** 从正文抽出的人物、地点和伏笔，未勾选则不入库 */
  candidates?: ArchiveCandidate[];
}

export interface ImportTxtOptions {
  filePath: string;
  projectName: string;
  /** 所属系列；不填为单本书 */
  seriesId?: string | null;
  description?: string;
  template?: 'novel' | 'screenplay' | 'short-story';
  volumes: ParsedVolumePreview[];
  characters?: Array<{ name: string; summary?: string }>;
  locations?: Array<{ name: string; summary?: string }>;
  hooks?: Array<{ title: string; content: string }>;
}
