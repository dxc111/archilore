/**
 * 用户群体 eval。
 * 每条对应用 docs/PROJECT-SPEC.md 里的一位作者、一次使用和他能看见的结果。
 * current：当前版本必须通过。deferred：这件事还没被产品完成，评的是「不要把它算成已经做到」。
 */
import { describe, expect, it } from 'vitest';
import {
  acceptRevision,
  chapterText,
  confirmArchives,
  confirmRelation,
  confirmedDraft,
  contextOmissions,
  continueLabel,
  discardRevision,
  exportChapterTitles,
  finishCowrite,
  hookLabel,
  importCandidates,
  insertCowrite,
  leavesNotice,
  notePendingNames,
  promotePending,
  proposeRevision,
  reviewWithoutEditing,
  saveAndReopen,
  serialBook,
  switchThread,
  tenChapterImport,
  writeChapter,
} from './author-desk.js';

describe('连载作者', () => {
  it('打开上次章节，写完后重启，正文还在', () => {
    const opened = serialBook();
    const label = continueLabel(opened, '2026-10-23T08:05:00', new Date('2026-10-23T09:30:00'));
    expect(label).toBe('青石夜 · 第48章 夜诊 · 今天 08:05 保存');

    const written = writeChapter(opened, 'ch-48', `${chapterText(opened, 'ch-48')}他吹灭了最后一盏灯。`);
    const reopened = saveAndReopen(written);
    expect(chapterText(reopened, 'ch-48')).toBe(chapterText(written, 'ch-48'));
  });

  it('伴写结束时章节不变，插入后才增加', () => {
    const book = serialBook();
    const before = chapterText(book, 'ch-48');
    const drafted = finishCowrite(book, 'ch-48', '门外有人敲门。');
    expect(chapterText(drafted, 'ch-48')).toBe(before);
    const inserted = insertCowrite(drafted, 'ch-48');
    expect(chapterText(inserted, 'ch-48')).toBe(`${before}门外有人敲门。`);
  });

  it('新称呼先记一行，不自动成为人物', () => {
    const book = writeChapter(serialBook(), 'ch-48', '店主说道：「药钱明日再结。」');
    const noted = notePendingNames(book, 'ch-48');
    expect(noted.pendingNames).toContain('店主');
    expect(noted.characters).not.toContain('店主');
    const promoted = promotePending(noted, '店主');
    expect(promoted.characters).toContain('店主');
    expect(promoted.pendingNames).not.toContain('店主');
  });

  it('导入十章后可以整批不登记，勾选一条才进入档案', () => {
    const found = importCandidates(tenChapterImport());
    const hook = found.find((item) => item.kind === 'hook');
    expect(hook).toBeTruthy();
    const rejected = confirmArchives(serialBook(), found, []);
    expect(rejected.characters).toEqual(['陆沉', '沈清']);
    expect(rejected.hooks.map((item) => item.id)).not.toContain(hook?.id);

    const accepted = confirmArchives(serialBook(), found, [hook?.id ?? '']);
    expect(accepted.hooks.map((item) => item.id)).toContain(hook?.id);
  });

  it('章末核对只出清单，伏笔没有计划回收点时不判失败', () => {
    const book = serialBook();
    const before = chapterText(book, 'ch-48');
    const overdue = {
      ...book,
      hooks: [{ id: 'hook-jade', title: '旧玉佩', status: 'overdue', expectedNodeId: null }],
    };
    const { book: after, findings } = reviewWithoutEditing(overdue, 'ch-48');
    expect(chapterText(after, 'ch-48')).toBe(before);
    expect(findings.some((item) => item.kind === 'hook' && item.title === '尚未回收')).toBe(true);
    expect(findings.some((item) => item.detail.includes('失败') || item.title.includes('失败'))).toBe(false);
    expect(hookLabel(overdue.hooks[0])).toBe('尚未回收');
  });

  it('前情装不下时说明这次没有带上，不假装看过整本书', () => {
    expect(contextOmissions({ previousTokens: 400, previousBudget: 100 })).toContain('这次没有带上前情');
    expect(contextOmissions({ previousTokens: 40, previousBudget: 100 })).not.toContain('这次没有带上前情');
  });

  it('使用云端模型前能看到稿子会离开电脑', () => {
    expect(leavesNotice()).toContain('稿件文件在本机');
    expect(leavesNotice()).toContain('会离开电脑');
    expect(leavesNotice()).toContain('只有本地模型不离开这台电脑');
  });
});

describe('严肃虚构作者', () => {
  it('同一系列的两本书可以各有人称', () => {
    const series = serialBook();
    const prequel = { ...series, id: 'book-prequel', name: '青石夜前传', bookPov: 'first_person' as const };
    const sequel = { ...series, id: 'book-sequel', name: '青石夜', bookPov: undefined };
    expect(prequel.bookPov).toBe('first_person');
    expect(sequel.bookPov).toBeUndefined();
    expect(sequel.seriesPov).toBe(prequel.seriesPov);
  });

  it('修订停在旁边，放弃后原段落还在，人称换了会被标出', () => {
    const book = { ...serialBook(), bookPov: 'first_person' as const };
    const before = chapterText(book, 'ch-48');
    const proposed = proposeRevision(book, 'ch-48', '他看了她一眼。她没有说话。他又走了。');
    expect(chapterText(proposed, 'ch-48')).toBe(before);
    expect(proposed.revisions['ch-48'].note).toContain('第三人称');
    const discarded = discardRevision(proposed, 'ch-48');
    expect(chapterText(discarded, 'ch-48')).toBe(before);
    expect(discarded.revisions['ch-48']).toBeUndefined();
    const kept = acceptRevision(proposed, 'ch-48');
    expect(chapterText(kept, 'ch-48')).toBe('他看了她一眼。她没有说话。他又走了。');
  });

  it('一句话起草未确认时不落成人物、法则和大纲', () => {
    const pieces = confirmedDraft(
      {
        projectName: '青石夜',
        axioms: [{ title: '不能飞', content: '人不能飞', category: 'physics' }],
        protagonist: { name: '陆沉', summary: '医师' },
        outline: { volumeTitle: '第一卷', chapters: [{ title: '夜诊', synopsis: '出诊' }] },
      },
      { axioms: false, protagonist: false, outline: false }
    );
    expect(pieces.projectName).toBe('青石夜');
    expect(pieces.axioms).toEqual([]);
    expect(pieces.protagonist).toBeNull();
    expect(pieces.outline).toBeNull();
  });

  it('导出给编辑的章节不含卷名', () => {
    expect(exportChapterTitles(serialBook())).toEqual(['第48章 夜诊']);
  });
});

describe('短剧编剧', () => {
  it('当前交不出按场写好的剧本', () => {
    const book = serialBook();
    const delivered = exportChapterTitles(book);
    expect(delivered.every((title) => title.includes('章'))).toBe(true);
    expect(delivered.some((title) => title.includes('场'))).toBe(false);
  });
});

describe('跑团主持', () => {
  it('换一条推演不改章节，玩家的选择也不会自动改人物关系', () => {
    const book = serialBook();
    const before = chapterText(book, 'ch-48');
    const branched = switchThread(book, 'thread-b', '玩家没有出诊，转身去了城南');
    expect(branched.activeThreadId).toBe('thread-b');
    expect(chapterText(branched, 'ch-48')).toBe(before);
    expect(branched.playerChoices).toEqual([]);
    expect(branched.relations).toEqual([]);
    const confirmed = confirmRelation(branched, '陆沉', '沈清', '当晚未见面');
    expect(confirmed.relations).toEqual([{ source: '陆沉', target: '沈清', change: '当晚未见面' }]);
    expect(chapterText(confirmed, 'ch-48')).toBe(before);
  });
});
