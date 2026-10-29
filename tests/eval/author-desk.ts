/**
 * 作者桌上能看见的结果。
 * 决策调用稿纸规则；正文、档案和推演分叉只在作者确认后改变。
 */
import {
  MANUSCRIPT_LEAVES_NOTICE,
  bookPov,
  chaptersForExport,
  confirmedWizardPieces,
  describeHookRecovery,
  extractArchiveCandidates,
  formatChapterSavedAt,
  planContextCarry,
  povMismatchNote,
  reviewChapter,
  selectedArchives,
  type ArchiveCandidate,
  type NarrativePov,
  type ReviewFinding,
  type WizardDraftShape,
  type WizardSelection,
} from '../../src/shared/manuscript-rules.js';

export interface DeskChapter {
  id: string;
  title: string;
  level: 'volume' | 'chapter';
  text: string;
}

export interface DeskHook {
  id: string;
  title: string;
  status?: string | null;
  expectedNodeId?: string | null;
}

export interface DeskBook {
  id: string;
  name: string;
  seriesPov: NarrativePov;
  bookPov?: NarrativePov;
  chapters: DeskChapter[];
  characters: string[];
  pendingNames: string[];
  hooks: DeskHook[];
  axioms: Array<{ id: string; title: string }>;
  relations: Array<{ source: string; target: string; change: string }>;
  drafts: Record<string, string>;
  revisions: Record<string, { proposed: string; note: string | null }>;
  threads: Array<{ id: string; note: string }>;
  activeThreadId: string;
  playerChoices: string[];
}

export function serialBook(): DeskBook {
  return {
    id: 'book-qingshi',
    name: '青石夜',
    seriesPov: 'third_limited',
    chapters: [
      { id: 'vol-1', title: '第一卷', level: 'volume', text: '' },
      {
        id: 'ch-48',
        title: '第48章 夜诊',
        level: 'chapter',
        text: '陆沉说道：「药炉灭了。」沈清问道：「青石镇的夜市还开着吗？」真相还没人知道。',
      },
    ],
    characters: ['陆沉', '沈清'],
    pendingNames: [],
    hooks: [{ id: 'hook-recipe', title: '药方的来历', status: 'planted' }],
    axioms: [{ id: 'ax-fly', title: '不能飞' }],
    relations: [],
    drafts: {},
    revisions: {},
    threads: [{ id: 'thread-a', note: '按原定出诊' }],
    activeThreadId: 'thread-a',
    playerChoices: [],
  };
}

export function chapterText(book: DeskBook, chapterId: string): string {
  return book.chapters.find((chapter) => chapter.id === chapterId)?.text ?? '';
}

export function writeChapter(book: DeskBook, chapterId: string, text: string): DeskBook {
  return {
    ...book,
    chapters: book.chapters.map((chapter) =>
      chapter.id === chapterId ? { ...chapter, text } : chapter
    ),
  };
}

export function saveAndReopen(book: DeskBook): DeskBook {
  return JSON.parse(JSON.stringify(book)) as DeskBook;
}

export function continueLabel(book: DeskBook, savedAt: string, now: Date): string {
  const chapter = [...book.chapters].reverse().find((item) => item.level === 'chapter');
  return `${book.name} · ${chapter?.title ?? '未命名章节'} · ${formatChapterSavedAt(savedAt, now)}`;
}

export function finishCowrite(book: DeskBook, chapterId: string, draft: string): DeskBook {
  return { ...book, drafts: { ...book.drafts, [chapterId]: draft } };
}

export function insertCowrite(book: DeskBook, chapterId: string): DeskBook {
  const draft = book.drafts[chapterId];
  if (!draft) return book;
  const next = writeChapter(book, chapterId, `${chapterText(book, chapterId)}${draft}`);
  const drafts = { ...next.drafts };
  delete drafts[chapterId];
  return { ...next, drafts };
}

export function confirmArchives(book: DeskBook, candidates: ArchiveCandidate[], selectedIds: string[]): DeskBook {
  const chosen = selectedArchives(candidates, selectedIds);
  const characters = [...book.characters];
  const pendingNames = [...book.pendingNames];
  const hooks = [...book.hooks];
  for (const item of chosen) {
    if (item.kind === 'character' && !characters.includes(item.name)) characters.push(item.name);
    if (item.kind === 'hook') hooks.push({ id: item.id, title: item.name, status: 'planted' });
  }
  return { ...book, characters, pendingNames, hooks };
}

export function notePendingNames(book: DeskBook, chapterId: string): DeskBook {
  const findings = reviewChapter({
    text: chapterText(book, chapterId),
    characterNames: book.characters,
    axioms: book.axioms,
    hooks: [],
  }).filter((finding) => finding.kind === 'name' && finding.title === '可能是新称呼');
  const pendingNames = [...book.pendingNames];
  for (const finding of findings) {
    if (!pendingNames.includes(finding.snippet) && !book.characters.includes(finding.snippet)) {
      pendingNames.push(finding.snippet);
    }
  }
  return { ...book, pendingNames };
}

export function promotePending(book: DeskBook, name: string): DeskBook {
  if (!book.pendingNames.includes(name) || book.characters.includes(name)) return book;
  return {
    ...book,
    pendingNames: book.pendingNames.filter((item) => item !== name),
    characters: [...book.characters, name],
  };
}

export function reviewWithoutEditing(book: DeskBook, chapterId: string): {
  book: DeskBook;
  findings: ReviewFinding[];
} {
  const before = chapterText(book, chapterId);
  const findings = reviewChapter({
    text: before,
    characterNames: book.characters,
    axioms: book.axioms,
    hooks: book.hooks,
  });
  return { book: writeChapter(book, chapterId, before), findings };
}

export function hookLabel(hook: DeskHook): string {
  return describeHookRecovery(hook).label;
}

export function proposeRevision(book: DeskBook, chapterId: string, proposed: string): DeskBook {
  const pov = bookPov(book.bookPov, book.seriesPov);
  return {
    ...book,
    revisions: {
      ...book.revisions,
      [chapterId]: { proposed, note: povMismatchNote(proposed, pov) },
    },
  };
}

export function acceptRevision(book: DeskBook, chapterId: string): DeskBook {
  const revision = book.revisions[chapterId];
  if (!revision) return book;
  const next = writeChapter(book, chapterId, revision.proposed);
  const revisions = { ...next.revisions };
  delete revisions[chapterId];
  return { ...next, revisions };
}

export function discardRevision(book: DeskBook, chapterId: string): DeskBook {
  const revisions = { ...book.revisions };
  delete revisions[chapterId];
  return { ...book, revisions };
}

export function confirmedDraft(draft: WizardDraftShape, selection: WizardSelection) {
  return confirmedWizardPieces(draft, selection);
}

export function exportChapterTitles(book: DeskBook): string[] {
  return chaptersForExport(book.chapters).map((chapter) => chapter.title);
}

export function contextOmissions(input: {
  previousTokens: number;
  previousBudget: number;
}): string[] {
  return planContextCarry({
    hadAxioms: true,
    axiomTokens: 20,
    axiomBudget: 100,
    hadPresent: true,
    presentTokens: 20,
    presentBudget: 100,
    hadPrevious: true,
    previousTokens: input.previousTokens,
    previousBudget: input.previousBudget,
    hadArchives: false,
    archiveTokens: 0,
    archiveBudget: 100,
  }).omissions;
}

export function switchThread(book: DeskBook, threadId: string, note: string): DeskBook {
  const exists = book.threads.some((thread) => thread.id === threadId);
  return {
    ...book,
    threads: exists ? book.threads : [...book.threads, { id: threadId, note }],
    activeThreadId: threadId,
  };
}

export function confirmRelation(book: DeskBook, source: string, target: string, change: string): DeskBook {
  return { ...book, relations: [...book.relations, { source, target, change }] };
}

export function leavesNotice(): string {
  return MANUSCRIPT_LEAVES_NOTICE;
}

export function importCandidates(text: string): ArchiveCandidate[] {
  return extractArchiveCandidates(text);
}

export const SERIAL_SAMPLE = [
  '第一章 夜诊',
  '陆沉说道：「药炉灭了。」',
  '沈清问道：「青石镇的夜市还开着吗？」',
  '真相还没人知道。',
].join('\n');

export function tenChapterImport(): string {
  return Array.from({ length: 10 }, (_, index) => {
    return `第${index + 1}章\n${SERIAL_SAMPLE}`;
  }).join('\n\n');
}
