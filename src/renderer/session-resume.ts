import type { LastChapterBookmark } from '@shared/manuscript-rules';

const KEY = 'archilore_last_chapter';

export function rememberLastChapter(bookmark: LastChapterBookmark): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(bookmark));
  } catch {
    // ignore storage failures
  }
}

export function readLastChapter(): LastChapterBookmark | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LastChapterBookmark;
    if (!parsed.projectId || !parsed.nodeId) return null;
    return parsed;
  } catch {
    return null;
  }
}
