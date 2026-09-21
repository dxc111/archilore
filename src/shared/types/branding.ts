// ============================================================================
// Archilore — 共享类型：书名、作品简介与章节标题生成
// ============================================================================

export interface BookBrandingCandidate {
  id: string;
  title: string;
  logline: string;
  synopsis: string;
  style: string;
  tags: string[];
}

export interface GenerateBrandingInput {
  idea?: string;
  currentName?: string;
  currentDescription?: string;
  genre?: string;
  axioms?: Array<{ title: string; content: string }>;
  provider?: string;
  modelId?: string;
}

export interface GenerateBrandingOutput {
  candidates: BookBrandingCandidate[];
}

export interface ChapterTitleCandidate {
  id: string;
  title: string;
  style: string;
  rationale: string;
}

export interface GenerateChapterTitlesInput {
  chapterText: string;
  chapterSummary?: string;
  currentTitle?: string;
  volumeTitle?: string;
  bookName?: string;
  provider?: string;
  modelId?: string;
}

export interface GenerateChapterTitlesOutput {
  candidates: ChapterTitleCandidate[];
}
