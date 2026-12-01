// ============================================================================
// Archilore — 当前版本稿纸规则
// 与 docs/PROJECT-SPEC.md 的验收对齐：确认前不入库、核对只出清单、按预算说明少了什么。
// ============================================================================
import type { BackfillEstimate, Project, Series, WritingStyleProfile } from './types/index.js';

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
  seriesPov: string | undefined | null
): NarrativePov {
  if (projectPov && POV_VALUES.includes(projectPov as NarrativePov)) {
    return projectPov as NarrativePov;
  }
  if (seriesPov && POV_VALUES.includes(seriesPov as NarrativePov)) {
    return seriesPov as NarrativePov;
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

/** 伴写草稿里可插入正文的部分。暂停与失败记录在消息元数据里，不混进正文。 */
/**
 * 去掉模型仍会写出的 Markdown 粗体与标题记号。面板显示和插入正文都用它，
 * 避免星号、井号进入作品；列表序号与引号等正文标点不动。
 */
export function plainReply(content: string): string {
  return (content || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^#{1,6}\s+/gm, '');
}

/** 写作技法的正文给作者读：去掉与包名相同的开头标题，以及 Markdown 记号 */
export function skillReading(name: string, body: string): string {
  const lines = (body || '').trim().split('\n');
  if (lines[0] && lines[0].replace(/^#{1,6}\s*/, '').trim() === name.trim()) lines.shift();
  return plainReply(lines.join('\n')).trim();
}

export function insertableDraft(content: string): string | null {
  return plainReply(content).trim() || null;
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
          title: '规则用词可能不一致',
          detail: `正文里的「${match[0]}」和规则「${title}」只差一字`,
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
  if (trimAxioms) omissions.push('这次没有带上全部规则');

  return { keepArchives, keepPrevious, trimPresent, trimAxioms, omissions };
}

export function chaptersForExport<
  T extends { level?: string | null; wordCount?: number | null; text?: string | null; content?: string | null },
>(nodes: T[]): T[] {
  return nodes.filter((node) => {
    if (node.level === 'volume' || node.level === 'part') return false;
    if (typeof node.text === 'string' || typeof node.content === 'string') {
      return proseText(node.text ?? node.content).length > 0;
    }
    if (typeof node.wordCount === 'number') return node.wordCount > 0;
    return true;
  });
}

/** 递归统计可导出正文节点数量（与 Rust collect_chapters 同口径，含 chapter/section/scene） */
export function countExportableChapters<
  T extends { level?: string | null; wordCount?: number | null; children?: T[] },
>(nodes: T[]): number {
  let count = 0;
  for (const node of nodes) {
    if (node.level !== 'volume' && node.level !== 'part' && (node.wordCount ?? 0) > 0) {
      count += 1;
    }
    if (node.children && node.children.length > 0) {
      count += countExportableChapters(node.children);
    }
  }
  return count;
}

/** 按地点 id 或名称解析章节场景地点，避免页眉显示地点 ID。 */
export function resolveChapterLocation<T extends { id: string; name: string }>(
  rawLocation: string | undefined | null,
  locations: T[]
): { location: T | null; displayName: string } {
  const value = (rawLocation ?? '').trim();
  if (!value) return { location: null, displayName: '' };
  const byId = locations.find((item) => item.id === value);
  if (byId) return { location: byId, displayName: byId.name };
  const byName = locations.find((item) => item.name === value);
  if (byName) return { location: byName, displayName: byName.name };
  return { location: null, displayName: value };
}

/** R10：线索看板按三列分组，旧 overdue 数据和平并入“推进中”，不因隔章判失败。 */
export function groupHooksByColumn<T extends { status: string }>(hooks: T[]): {
  planted: T[];
  inProgress: T[];
  resolved: T[];
} {
  return {
    planted: hooks.filter((h) => h.status === 'planted'),
    inProgress: hooks.filter((h) => h.status === 'hinted' || h.status === 'overdue'),
    resolved: hooks.filter((h) => h.status === 'resolved'),
  };
}

export interface LineDiffRow {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

/** 章节快照对照用的段落级 LCS 差异计算。 */
export function computeLineDiff(beforeText: string, afterText: string): LineDiffRow[] {
  const a = beforeText ? beforeText.split(/\n+/).map((s) => s.trim()).filter(Boolean) : [];
  const b = afterText ? afterText.split(/\n+/).map((s) => s.trim()).filter(Boolean) : [];
  const n = a.length;
  const m = b.length;
  // 极端超长章降级为直接分段展示，避免 O(N*M) 内存膨胀
  if (n * m > 250_000) {
    return [
      ...a.map((text): LineDiffRow => ({ kind: 'removed', text })),
      ...b.map((text): LineDiffRow => ({ kind: 'added', text })),
    ];
  }
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const rows: LineDiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      rows.push({ kind: 'same', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rows.push({ kind: 'removed', text: a[i] });
      i += 1;
    } else {
      rows.push({ kind: 'added', text: b[j] });
      j += 1;
    }
  }
  while (i < n) {
    rows.push({ kind: 'removed', text: a[i] });
    i += 1;
  }
  while (j < m) {
    rows.push({ kind: 'added', text: b[j] });
    j += 1;
  }
  return rows;
}

/** R15：@ 人物时的一行近期状态。先看随章状态记录，再退回人物简介。 */
export function recentCharacterStatus(input: {
  summary?: string;
  state?: Record<string, string>;
}): string {
  const order = ['所在', '伤病', '境界', '身份', '持有', '目标'];
  const state = input.state ?? {};
  const keys = [
    ...order.filter((key) => state[key]),
    ...Object.keys(state).filter((key) => !order.includes(key) && state[key]),
  ];
  const bits = keys.slice(0, 2).map((key) => `${key} ${state[key]}`);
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

/**
 * 这本书实际使用的文风：单本书用书上的文风；
 * 属于系列时用系列文风，人称仍取书上的设置。与 Rust 伴写装配一致。
 */
export function bookWritingStyle(
  project: Pick<Project, 'seriesId' | 'settings'> | null | undefined,
  series: Series[]
): Partial<WritingStyleProfile> {
  if (!project) return {};
  const own = project.settings?.writingStyle ?? {};
  const owner = project.seriesId ? series.find((item) => item.id === project.seriesId) : undefined;
  if (!owner) return own;
  const shared = owner.settings?.writingStyle ?? {};
  return own.pov ? { ...shared, pov: own.pov } : shared;
}

/** 卡片第一句：没有摘要与摘要过期分开说，作者才知道为什么要整理 */
export function backfillReason(estimate: Pick<BackfillEstimate, 'missing' | 'stale'>): string {
  const parts: string[] = [];
  if (estimate.missing > 0) parts.push(`${estimate.missing} 章还没有摘要`);
  if (estimate.stale > 0) parts.push(`${estimate.stale} 章改过之后摘要还没更新`);
  return parts.length > 0 ? `有 ${parts.join('，')}，伴写写后面的章节时用不上它们的前情。` : '';
}
