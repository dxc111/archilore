import { describe, expect, it } from 'vitest';
import {
  bookPov,
  chaptersForExport,
  confirmedWizardPieces,
  describeHookRecovery,
  draftFailureNote,
  extractArchiveCandidates,
  extractOutlineDraft,
  formatChapterSavedAt,
  insertableDraft,
  planContextCarry,
  povMismatchNote,
  reviewChapter,
  selectedArchives,
} from '../../src/shared/manuscript-rules.js';

describe('稿纸规则', () => {
  it('没有计划回收点时不把伏笔标成失败', () => {
    expect(describeHookRecovery({ status: 'overdue', expectedNodeId: null })).toEqual({
      status: 'planted',
      label: '尚未回收',
    });
    expect(describeHookRecovery({ status: 'planted' })).toEqual({
      status: 'planted',
      label: '尚未回收',
    });
    expect(describeHookRecovery({ status: 'resolved', expectedNodeId: 'ch-9' })).toEqual({
      status: 'resolved',
      label: '已回收',
    });
  });

  it('未勾选的档案不会被带上', () => {
    const items = [
      { id: 'character:陆沉', name: '陆沉' },
      { id: 'location:青石镇', name: '青石镇' },
    ];
    expect(selectedArchives(items, [])).toEqual([]);
    expect(selectedArchives(items, ['character:陆沉'])).toEqual([{ id: 'character:陆沉', name: '陆沉' }]);
  });

  it('一本书的人称不会改到另一本', () => {
    const workspacePov = 'third_limited';
    const book1 = bookPov('first_person', workspacePov);
    const book2 = bookPov(undefined, workspacePov);
    expect(book1).toBe('first_person');
    expect(book2).toBe('third_limited');
  });

  it('前情放不下时说明这次没有带上', () => {
    const plan = planContextCarry({
      hadAxioms: true,
      axiomTokens: 10,
      axiomBudget: 100,
      hadPresent: true,
      presentTokens: 10,
      presentBudget: 100,
      hadPrevious: true,
      previousTokens: 400,
      previousBudget: 100,
      hadArchives: false,
      archiveTokens: 0,
      archiveBudget: 100,
    });
    expect(plan.keepPrevious).toBe(false);
    expect(plan.omissions).toContain('这次没有带上前情');
    expect(plan.omissions).not.toContain('这次没有带上全部法则');
  });

  it('全部不勾选时只留下书名', () => {
    const pieces = confirmedWizardPieces(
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

  it('从书稿抽出称呼、地点和伏笔', () => {
    const found = extractArchiveCandidates('陆沉说道。沈清问道。他们走到青石镇。真相还没人知道。');
    expect(found.map((item) => `${item.kind}:${item.name}`)).toEqual(
      expect.arrayContaining(['character:陆沉', 'character:沈清', 'location:青石镇'])
    );
    expect(found.some((item) => item.kind === 'hook' && item.detail.includes('真相'))).toBe(true);
  });

  it('修订改了人称时给出说明', () => {
    expect(povMismatchNote('他看了她一眼。她没有说话。他又走了。', 'first_person')).toContain('第三人称');
    expect(povMismatchNote('我推开门。我看见灯还亮着。', 'third_limited')).toContain('第一人称');
    expect(povMismatchNote('他点了点头。', 'third_limited')).toBeNull();
  });

  it('导出只保留有正文的章节', () => {
    const nodes = [
      { level: 'volume', title: '第一卷' },
      { level: 'chapter', title: '夜诊' },
      { level: 'chapter', title: '空章', wordCount: 0 },
      { level: 'chapter', title: '有字', wordCount: 12 },
      { level: 'chapter', title: '空白正文', text: '  ' },
      { level: 'chapter', title: '夜诊正文', text: '陆沉说道。' },
    ];
    expect(chaptersForExport(nodes)).toEqual([
      { level: 'chapter', title: '夜诊' },
      { level: 'chapter', title: '有字', wordCount: 12 },
      { level: 'chapter', title: '夜诊正文', text: '陆沉说道。' },
    ]);
  });

  it('大纲草案要逐条勾选，失败说明不能插入', () => {
    expect(
      extractOutlineDraft('第一章：夜诊\n梗概：出诊\n第二章 回城\n他推开门。')
    ).toEqual([
      { title: '夜诊', synopsis: '出诊' },
      { title: '回城', synopsis: '' },
    ]);
    expect(insertableDraft('这次没有生成。密钥不可用')).toBeNull();
    expect(draftFailureNote('这次没有生成。密钥不可用')).toBe('这次没有生成。密钥不可用');
    expect(insertableDraft('灯还没亮。\n\n（创作者已暂停推演）')).toBe('灯还没亮。');
  });

  it('起草可以只留下其中一条法则', () => {
    const pieces = confirmedWizardPieces(
      {
        projectName: '青石夜',
        axioms: [
          { title: '不能飞', content: '人不能飞', category: 'physics' },
          { title: '不能复活', content: '死了就死了', category: 'constraint' },
        ],
        protagonist: { name: '陆沉', summary: '医师' },
        outline: {
          volumeTitle: '第一卷',
          chapters: [
            { title: '夜诊', synopsis: '出诊' },
            { title: '回城', synopsis: '回家' },
          ],
        },
      },
      {
        axioms: true,
        protagonist: false,
        outline: true,
        axiomTitles: ['不能飞'],
        chapterTitles: ['回城'],
      }
    );
    expect(pieces.axioms.map((axiom) => axiom.title)).toEqual(['不能飞']);
    expect(pieces.protagonist).toBeNull();
    expect(pieces.outline?.chapters.map((chapter) => chapter.title)).toEqual(['回城']);
  });

  it('核对清单不改正文', () => {
    const text = '陆沉说道。';
    const before = text;
    const findings = reviewChapter({
      text,
      characterNames: [],
      hooks: [{ id: 'h1', title: '药方的来历', status: 'planted' }],
    });
    expect(text).toBe(before);
    expect(findings.some((item) => item.snippet === '陆沉')).toBe(true);
    expect(findings.some((item) => item.title === '尚未回收')).toBe(true);
    const axiomFindings = reviewChapter({
      text: '这一夜不能菲。',
      characterNames: [],
      axioms: [{ id: 'a1', title: '不能飞' }],
      hooks: [],
    });
    expect(axiomFindings.some((item) => item.kind === 'axiom' && item.snippet === '不能菲')).toBe(true);
    expect(text).toBe(before);
  });

  it('保存时间按今天或日期显示', () => {
    const now = new Date('2026-10-23T09:30:00');
    expect(formatChapterSavedAt('2026-10-23T08:05:00', now)).toBe('今天 08:05 保存');
    expect(formatChapterSavedAt('2026-10-22T21:00:00', now)).toBe('10月22日 21:00 保存');
  });
});
