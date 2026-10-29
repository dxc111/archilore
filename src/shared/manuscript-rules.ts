// ============================================================================
// Archilore — 当前版本稿纸规则
// 与 docs/PROJECT-SPEC.md 的验收对齐：确认前不入库、核对只出清单、按预算说明少了什么。
// ============================================================================

export const MANUSCRIPT_LEAVES_NOTICE =
  '稿件文件在本机。使用云端模型时，这次发送的正文和设定会离开电脑；只有本地模型不离开这台电脑。';

export type NarrativePov = 'third_limited' | 'third_omniscient' | 'first_person';

export interface WizardSelection {
  axioms: boolean;
  protagonist: boolean;
  outline: boolean;
  axiomTitles?: string[];
  chapterTitles?: string[];
}

export interface WizardDraftShape {
  projectName: string;
  axioms: Array<{ title: string; content: string; category: string }>;
  protagonist: {
    name: string;
    aliases?: string[];
    summary?: string;
    appearance?: string;
    visualAnchorPrompt?: string;
    personality?: string[];
    backstory?: string;
    motivation?: string;
    abilities?: Array<{ name: string; description: string }>;
  };
  outline: {
    volumeTitle: string;
    chapters: Array<{ title: string; synopsis: string }>;
  };
}

export interface ConfirmedWizardPieces {
  projectName: string;
  axioms: WizardDraftShape['axioms'];
  protagonist: WizardDraftShape['protagonist'] | null;
  outline: WizardDraftShape['outline'] | null;
}

export interface ArchiveCandidate {
  id: string;
  kind: 'character' | 'location' | 'hook';
  name: string;
  detail: string;
}

export interface ReviewFinding {
  id: string;
  kind: 'name' | 'hook' | 'axiom';
  title: string;
  detail: string;
  snippet: string;
}

export interface ContextCarryInput {
  hadAxioms: boolean;
  axiomTokens: number;
  axiomBudget: number;
  hadPresent: boolean;
  presentTokens: number;
  presentBudget: number;
  hadPrevious: boolean;
  previousTokens: number;
  previousBudget: number;
  hadArchives: boolean;
  archiveTokens: number;
  archiveBudget: number;
}

export interface ContextCarryPlan {
  keepPrevious: boolean;
  keepArchives: boolean;
  trimPresent: boolean;
  trimAxioms: boolean;
  omissions: string[];
}

const POV_VALUES: NarrativePov[] = ['third_limited', 'third_omniscient', 'first_person'];

const SPEAKER_STOPWORDS = new Set([
  '然后',
  '于是',
  '突然',
  '只见',
  '这时',
  '不禁',
  '心中',
  '众人',
  '有人',
  '对方',
  '自己',
  '他们',
  '她们',
  '我们',
  '你们',
  '一个',
  '这个',
  '那个',
  '什么',
  '怎么',
  '因为',
  '所以',
  '但是',
  '可是',
  '如果',
  '虽然',
  '不过',
  '已经',
  '正在',
  '还是',
  '就是',
  '不是',
]);

export function bookPov(
  projectPov: string | undefined | null,
  workspacePov: string | undefined | null
): NarrativePov {
  if (projectPov && POV_VALUES.includes(projectPov as NarrativePov)) {
    return projectPov as NarrativePov;
  }
  if (workspacePov && POV_VALUES.includes(workspacePov as NarrativePov)) {
    return workspacePov as NarrativePov;
  }
  return 'third_limited';
}

export function describeHookRecovery(hook: {
  status?: string | null;
  expectedNodeId?: string | null;
}): { status: string; label: string } {
  if (hook.status === 'resolved') return { status: 'resolved', label: '已回收' };
  if (hook.status === 'abandoned') return { status: 'abandoned', label: '已放弃' };
  if (hook.status === 'hinted') return { status: 'hinted', label: '尚未回收' };
  return { status: 'planted', label: '尚未回收' };
}

export function confirmedWizardPieces(
  draft: WizardDraftShape,
  selection: WizardSelection
): ConfirmedWizardPieces {
  const axiomPool = selection.axioms ? draft.axioms || [] : [];
  const axioms = selection.axiomTitles
    ? axiomPool.filter((axiom) => selection.axiomTitles?.includes(axiom.title))
    : axiomPool;
  const outlineBase = selection.outline && draft.outline ? draft.outline : null;
  const chapters = outlineBase
    ? selection.chapterTitles
      ? outlineBase.chapters.filter((chapter) => selection.chapterTitles?.includes(chapter.title))
      : outlineBase.chapters
    : [];
  const outline =
    outlineBase && chapters.length > 0 ? { ...outlineBase, chapters } : null;

  return {
    projectName: draft.projectName?.trim() || '未命名作品',
    axioms,
    protagonist: selection.protagonist && draft.protagonist?.name ? draft.protagonist : null,
    outline,
  };
}

export function proseText(value: string | null | undefined): string {
  return (value || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface OutlineDraftItem {
  title: string;
  synopsis: string;
}

export function extractOutlineDraft(text: string): OutlineDraftItem[] {
  const items: OutlineDraftItem[] = [];
  let current: OutlineDraftItem | null = null;
  const titlePattern = /^(?:#{1,3}\s*)?第\s*[0-9０-９一二三四五六七八九十百千]+\s*章[：:\s]+(.+)$/;
  const synopsisPattern = /^(?:梗概|简介|冲突)[：:\s]+(.+)$/;

  for (const raw of (text || '').split(/\n+/)) {
    const line = raw.trim().replace(/^[-*]\s+/, '');
    const titleMatch = line.match(titlePattern);
    if (titleMatch) {
      if (current) items.push(current);
      current = { title: titleMatch[1].trim().slice(0, 40), synopsis: '' };
      continue;
    }
    const synopsisMatch = line.match(synopsisPattern);
    if (synopsisMatch && current && !current.synopsis) {
      current.synopsis = synopsisMatch[1].trim();
    }
  }
  if (current) items.push(current);
  return items.slice(0, 12);
}

export function insertableDraft(content: string): string | null {
  const text = (content || '').trim();
  if (!text) return null;
  if (text.startsWith('这次没有生成') || text.startsWith('[生成异常]')) return null;
  if (text === '（已取消）' || text === '（推演已由创作者暂停）') return null;
  const cleaned = text
    .replace(/\n*（创作者已暂停推演）\s*$/g, '')
    .replace(/\n*（推演已由创作者暂停）\s*$/g, '')
    .trim();
  return cleaned || null;
}

export function draftFailureNote(content: string): string {
  const text = (content || '').trim();
  if (text.startsWith('这次没有生成') || text.startsWith('[生成异常]')) {
    const detail = text
      .replace(/^\[生成异常\]\s*/, '')
      .replace(/^这次没有生成[。.]?\s*/, '')
      .trim();
    return detail ? `这次没有生成。${detail}` : '这次没有生成。可以继续写正文。';
  }
  return '';
}

export function extractArchiveCandidates(text: string): ArchiveCandidate[] {
  const source = text || '';
  const found: ArchiveCandidate[] = [];
  const seen = new Set<string>();

  const push = (kind: ArchiveCandidate['kind'], name: string, detail: string) => {
    const cleaned = name.replace(/^[在从到往把被让向与和]/, '').trim();
    if (cleaned.length < 2 || cleaned.length > 8) return;
    if (SPEAKER_STOPWORDS.has(cleaned)) return;
    const id = `${kind}:${cleaned}`;
    if (seen.has(id)) return;
    seen.add(id);
    found.push({ id, kind, name: cleaned, detail });
  };

  const speaker = /([\u4e00-\u9fa5]{2,4})(?:说道|问道|笑道|冷声道|低声道|沉声道|喊道|答道|叹道)/g;
  for (const match of source.matchAll(speaker)) {
    push('character', match[1], '书稿里出现的称呼');
  }

  const place = /[\u4e00-\u9fa5]{0,8}(?:城|山|谷|府|宫|镇|村|寺|观|楼|阁|林|海|渊|界|原|关)/g;
  for (const match of source.matchAll(place)) {
    const raw = match[0].replace(/^.*[在从到往]/, '');
    push('location', raw, '书稿里出现的地点');
  }

  const hook = /[^。！？\n]{0,12}(?:秘密|真相|没人知道|日后|终有一日)[^。！？\n]{0,28}/g;
  let hookCount = 0;
  for (const match of source.matchAll(hook)) {
    if (hookCount >= 5) break;
    const sentence = match[0].trim();
    if (sentence.length < 4) continue;
    push('hook', sentence.slice(0, 18), sentence);
    hookCount += 1;
  }

  return found;
}

export function selectedArchives<T extends { id: string }>(items: T[], selectedIds: string[]): T[] {
  const chosen = new Set(selectedIds);
  return items.filter((item) => chosen.has(item.id));
}

export function extractSpeakerNames(text: string): string[] {
  return extractArchiveCandidates(text)
    .filter((item) => item.kind === 'character')
    .map((item) => item.name);
}

export function reviewChapter(input: {
  text: string;
  characterNames: string[];
  aliases?: string[];
  axioms?: Array<{ id: string; title: string }>;
  hooks: Array<{ id: string; title: string; status?: string | null; expectedNodeId?: string | null }>;
}): ReviewFinding[] {
  const text = input.text || '';
  const known = new Set(
    [...input.characterNames, ...(input.aliases || [])].map((name) => name.trim()).filter(Boolean)
  );
  const findings: ReviewFinding[] = [];

  for (const name of extractSpeakerNames(text)) {
    if (known.has(name)) continue;
    findings.push({
      id: `name:${name}`,
      kind: 'name',
      title: '可能是新称呼',
      detail: `${name} 先记在待确认，不会自动成为人物档案`,
      snippet: name,
    });
  }

  for (const name of known) {
    if (name.length < 2 || name.length > 4 || text.includes(name)) continue;
    for (let i = 0; i < name.length; i += 1) {
      const pattern = `${name.slice(0, i)}[\\u4e00-\\u9fa5]${name.slice(i + 1)}`;
      const match = text.match(new RegExp(pattern));
      if (match && match[0] !== name) {
        findings.push({
          id: `near:${name}:${match[0]}`,
          kind: 'name',
          title: '名字可能不一致',
          detail: `正文里的「${match[0]}」和档案里的「${name}」只差一字`,
          snippet: match[0],
        });
        break;
      }
    }
  }

  for (const axiom of input.axioms || []) {
    const title = axiom.title.trim();
    if (title.length < 3 || title.length > 8 || text.includes(title)) continue;
    for (let i = 0; i < title.length; i += 1) {
      const pattern = `${title.slice(0, i)}[\\u4e00-\\u9fa5]${title.slice(i + 1)}`;
      const match = text.match(new RegExp(pattern));
      if (match && match[0] !== title) {
        findings.push({
          id: `axiom:${axiom.id}:${match[0]}`,
          kind: 'axiom',
          title: '法则用词可能不一致',
          detail: `正文里的「${match[0]}」和法则「${title}」只差一字`,
          snippet: match[0],
        });
        break;
      }
    }
  }

  for (const hook of input.hooks) {
    const recovery = describeHookRecovery(hook);
    if (recovery.label !== '尚未回收') continue;
    findings.push({
      id: `hook:${hook.id}`,
      kind: 'hook',
      title: '尚未回收',
      detail: hook.title,
      snippet: hook.title,
    });
  }

  return findings;
}

export function povMismatchNote(text: string, pov: NarrativePov): string | null {
  const source = text || '';
  const narratorI = (source.match(/(^|[。！？\n])\s*我/g) || []).length;
  const third = (source.match(/他|她/g) || []).length;
  if (pov === 'first_person' && third >= 3 && third > narratorI) {
    return '这版修订换成了第三人称，和这本书的人称不一致';
  }
  if (pov !== 'first_person' && narratorI >= 2) {
    return '这版修订换成了第一人称，和这本书的人称不一致';
  }
  return null;
}

export function planContextCarry(input: ContextCarryInput): ContextCarryPlan {
  const omissions: string[] = [];
  const keepArchives = !(input.hadArchives && input.archiveTokens > input.archiveBudget);
  const keepPrevious = !(input.hadPrevious && input.previousTokens > input.previousBudget);
  const trimPresent = input.hadPresent && input.presentTokens > input.presentBudget;
  const trimAxioms = input.hadAxioms && input.axiomTokens > input.axiomBudget;

  if (!keepArchives && input.hadArchives) omissions.push('这次没有带上其余档案');
  if (!keepPrevious && input.hadPrevious) omissions.push('这次没有带上前情');
  if (trimPresent) omissions.push('这次没有带上全部在场人物');
  if (trimAxioms) omissions.push('这次没有带上全部法则');

  return { keepArchives, keepPrevious, trimPresent, trimAxioms, omissions };
}

export function chaptersForExport<
  T extends { level?: string | null; wordCount?: number | null; text?: string | null; content?: string | null },
>(nodes: T[]): T[] {
  return nodes.filter((node) => {
    if (node.level !== 'chapter') return false;
    if (typeof node.text === 'string' || typeof node.content === 'string') {
      return proseText(node.text ?? node.content).length > 0;
    }
    if (typeof node.wordCount === 'number') return node.wordCount > 0;
    return true;
  });
}

export function recentCharacterStatus(input: {
  summary?: string;
  location?: string;
  mood?: string;
  alive?: boolean;
  tags?: string[];
}): string {
  const bits: string[] = [];
  if (input.alive === false) bits.push('已不在');
  if (input.location) bits.push(input.location);
  if (input.mood) bits.push(input.mood);
  if (input.tags && input.tags.length > 0) bits.push(input.tags[0]);
  if (bits.length > 0) return bits.join(' · ');
  if (input.summary?.trim()) return input.summary.trim().slice(0, 28);
  return '暂无近期状态';
}

export interface LastChapterBookmark {
  projectId: string;
  projectName: string;
  nodeId: string;
  nodeTitle: string;
  savedAt: string;
}

export function formatChapterSavedAt(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '已保存';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  if (date.toDateString() === now.toDateString()) return `今天 ${hh}:${mm} 保存`;
  return `${date.getMonth() + 1}月${date.getDate()}日 ${hh}:${mm} 保存`;
}
