import { describe, it, expect, vi } from 'vitest';

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/tmp/archilore-pacing-test'),
  },
  safeStorage: {
    isEncryptionAvailable: vi.fn(() => false),
  },
}));

vi.mock('../../src/main/agent/llm-client.js', () => ({
  getPiModels: vi.fn(() => {
    throw new Error('Offline fallback test');
  }),
  resolvePiModel: vi.fn(),
  getProviderCallAuth: vi.fn(() => ({})),
}));

import { deAiLint, deAiRewrite } from '../../src/main/agent/de-ai-cleaner.js';
import {
  evaluateChapterText,
  detectPacingWarnings,
} from '../../src/main/agent/pacing-evaluator.js';
import type { ChapterPacingMetric } from '@shared/types/index.js';

describe('去 AI 味道与动作化白描引擎测试 (De-AI Cleaner)', () => {
  it('能够准确拦截经典 AI 机械套话与说明文腔调', () => {
    const aiText =
      '他嘴角不由得勾起了一抹玩味的弧度。空气中弥漫着一股压抑的气息，值得一提的是，他不难看出对方眼底悄然闪过了一丝冷冽的杀机。';
    const result = deAiLint(aiText);

    expect(result.totalIssues).toBeGreaterThanOrEqual(4);
    expect(result.aiTasteScore).toBeGreaterThan(30);

    const categories = result.issues.map((i) => i.category);
    expect(categories).toContain('cliche');
    expect(categories).toContain('discursive');
  });

  it('能够坚决拦截段末作文式主旨升华说教', () => {
    const moralizingText =
      '林寻收剑入鞘。这场试炼不仅锻炼了他的道心，更为日后的风云变幻拉开了序幕。';
    const result = deAiLint(moralizingText);

    expect(result.totalIssues).toBeGreaterThanOrEqual(1);
    const moralizingIssue = result.issues.find((i) => i.category === 'moralizing');
    expect(moralizingIssue).toBeDefined();
    expect(moralizingIssue?.explanation).toContain('段末作文式主旨升华');
  });

  it('原汁原味的自然段落应评为 0 分且无拦截', () => {
    const naturalText =
      '更夫敲响三更锣。长街两旁瓦片凝霜，萧寒反手按住刀柄，步子放得很轻，靴底踩在石板上的沙沙声瞬间被夜风吞没。';
    const result = deAiLint(naturalText);

    expect(result.totalIssues).toBe(0);
    expect(result.aiTasteScore).toBe(0);
    expect(result.summary).toContain('未检出常见的 AI 机械套话');
  });

  it('本地降级重构能有效清洗套话并斩断升华结尾', async () => {
    const raw =
      '他嘴角勾起了一抹玩味的弧度，心中不由得升起了一股莫名的寒意。这场恶战不仅证明了他的实力，也为未来的波澜揭开了序曲！';
    const rewritten = await deAiRewrite({
      projectId: 'test',
      text: raw,
      style: 'show_dont_tell',
    });

    expect(rewritten.polishedText).not.toContain('嘴角勾起了一抹玩味的弧度');
    expect(rewritten.polishedText).not.toContain('为未来的波澜揭开了序曲');
    expect(rewritten.changesSummary.length).toBeGreaterThanOrEqual(2);
  });
});

describe('爽点波浪与情节心流评估引擎测试 (Pacing Evaluator)', () => {
  it('破局逆袭战斗段落应给出高张力与高爽感评分', () => {
    const climaxText = `
      刹那间，萧寒翻开底牌，体内雷芒轰然震碎周遭虚空！
      剑光爆开，强敌身形战栗颤抖，不可置信地被一指轰然倒地斩杀！
      全场寂静，所有围观弟子倒吸一口凉气，瞠目结舌，惊骇欲绝！
      到底是谁在背后操纵这场生死逆转？！阴影深处赫然传来冰冷的脚步声...
    `.repeat(2);

    const metric = evaluateChapterText('chap-1', '第一章 底牌爆发', 1, climaxText);

    expect(metric.payoff).toBeGreaterThan(60);
    expect(metric.tension).toBeGreaterThan(50);
    expect(metric.stage).toBe('climax');
    expect(metric.flowScore).toBeGreaterThan(50);
    expect(metric.hook).toBeGreaterThan(50);
  });

  it('连续受压无反击能精准触发【憋屈虐主预警】', () => {
    const metrics: ChapterPacingMetric[] = [
      {
        chapterId: 'c1',
        chapterTitle: '第1章 屈辱逐出',
        order: 1,
        wordCount: 3000,
        tension: 50,
        suppression: 80,
        payoff: 10,
        reward: 10,
        hook: 50,
        flowScore: 30,
        stage: 'buildup',
        keyEvents: [],
        feedback: '',
      },
      {
        chapterId: 'c2',
        chapterTitle: '第2章 强敌再踩',
        order: 2,
        wordCount: 3000,
        tension: 60,
        suppression: 85,
        payoff: 15,
        reward: 10,
        hook: 40,
        flowScore: 32,
        stage: 'buildup',
        keyEvents: [],
        feedback: '',
      },
    ];

    const warnings = detectPacingWarnings(metrics);
    expect(warnings.some((w) => w.type === 'suffocation')).toBe(true);
    const suffocateWarn = warnings.find((w) => w.type === 'suffocation');
    expect(suffocateWarn?.severity).toBe('danger');
    expect(suffocateWarn?.message).toContain('持续受制憋屈');
  });

  it('连续高潮狂飙能精准触发【审美疲劳预警】', () => {
    const metrics: ChapterPacingMetric[] = [1, 2, 3].map((order) => ({
      chapterId: `c${order}`,
      chapterTitle: `第${order}章 秒杀强敌`,
      order,
      wordCount: 3000,
      tension: 85,
      suppression: 20,
      payoff: 90,
      reward: 30,
      hook: 60,
      flowScore: 80,
      stage: 'climax',
      keyEvents: [],
      feedback: '',
    }));

    const warnings = detectPacingWarnings(metrics);
    expect(warnings.some((w) => w.type === 'fatigue')).toBe(true);
    const fatigueWarn = warnings.find((w) => w.type === 'fatigue');
    expect(fatigueWarn?.severity).toBe('warning');
    expect(fatigueWarn?.message).toContain('持续秒杀高潮轰炸');
  });

  it('章末平淡无钩能触发【断章疲软提醒】', () => {
    const flatChapterText =
      '天色渐渐暗了下来。李玄吃完了晚饭，收拾好桌椅，便关上门回房入睡了。一夜无话。'.repeat(
        20
      );
    const metric = evaluateChapterText('c-flat', '平淡一章', 1, flatChapterText);
    const warnings = detectPacingWarnings([metric]);

    expect(warnings.some((w) => w.type === 'weak_hook')).toBe(true);
  });
});
