// ============================================================================
// Archilore — 爽点波浪与网文心流评估引擎 (pacing-evaluator.ts)
// 5 维心流：张力(Tension)、受压(Suppression)、爽感(Payoff)、回甘(Reward)、留钩(Hook)
// ============================================================================

import { getDrizzleDb } from '../storage/database.js';
import * as schema from '../storage/schema/index.js';
import { eq, asc, and, isNull } from 'drizzle-orm';
import { loadBlocks } from '../storage/block-store.js';
import type {
  ChapterPacingMetric,
  PacingWarning,
  PacingAnalysisReport,
  PacingStage,
} from '@shared/types/index.js';
import { getPiModels, resolvePiModel, getProviderCallAuth } from './llm-client.js';

// ============================================================================
// 启发式网文情绪词法雷达
// ============================================================================

const TENSION_KEYWORDS = [
  '杀', '斩', '爆', '裂', '轰', '敌', '死', '逼', '刺', '战',
  '压制', '绝境', '危机', '围攻', '凶险', '生死', '剧毒', '偷袭',
  '崩塌', '狂暴', '冷酷', '血芒', '残暴', '杀意', '杀气', '迫近',
];

const SUPPRESSION_KEYWORDS = [
  '憋屈', '屈辱', '嘲笑', '不屑', '吐血', '重伤', '废柴', '逐出',
  '抢夺', '逼迫', '动弹不得', '束手无策', '咬牙切齿', '下跪', '踩在脚下',
  '蝼蚁', '狂妄', '欺凌', '绝望', '暗算', '冷嘲热讽', '落井下石', '封印',
];

const PAYOFF_KEYWORDS = [
  '震碎', '秒杀', '轰然倒地', '目瞪口呆', '倒吸一口凉气', '逆转', '底牌',
  '破境', '斩杀', '战栗', '颤抖', '打脸', '跪地求饶', '惊骇欲绝', '全场寂静',
  '骇然', '不可置信', '瞠目结舌', '反杀', '雷霆之势', '碾压', '以指破剑',
];

const REWARD_KEYWORDS = [
  '储物袋', '战利品', '突破', '灵石', '功法', '残卷', '认主', '进阶',
  '恭敬', '掌声', '拜见', '奖励', '丰厚', '稳固', '欢呼', '名动天下',
  '敬畏', '尊称', '奇珍异宝', '脱胎换骨', '洗髓', '蜕变',
];

const HOOK_KEYWORDS = [
  '忽然', '赫然', '竟然是', '到底是谁', '危机来临', '不速之客', '异变突起',
  '瞳孔骤缩', '脚步声', '信笺', '阴影中', '低沉的声音', '撕心裂肺',
];

function countOccurrences(text: string, words: string[]): number {
  let count = 0;
  for (const w of words) {
    let pos = 0;
    while ((pos = text.indexOf(w, pos)) !== -1) {
      count++;
      pos += w.length;
    }
  }
  return count;
}

/**
 * 提取章末最后 250 字的情绪抓手强度 (留钩断章)
 */
function evaluateHook(text: string): number {
  if (!text || text.length < 50) return 20;
  const tail = text.slice(-300);
  const hookCount = countOccurrences(tail, HOOK_KEYWORDS);
  const questionMarks = (tail.match(/[？?]/g) || []).length;
  const exclamations = (tail.match(/[！!]/g) || []).length;
  const ellipses = (tail.match(/[…\.]{2,}/g) || []).length;

  let score = 20 + hookCount * 14 + questionMarks * 10 + exclamations * 8 + ellipses * 6;
  return Math.min(100, Math.max(10, Math.round(score)));
}

/**
 * 启发式计算单章多维爽点指标
 */
export function evaluateChapterText(
  chapterId: string,
  chapterTitle: string,
  order: number,
  text: string
): ChapterPacingMetric {
  const wordCount = text.length;

  if (wordCount < 100) {
    return {
      chapterId,
      chapterTitle,
      order,
      wordCount,
      tension: 30,
      suppression: 20,
      payoff: 20,
      reward: 20,
      hook: 35,
      flowScore: 25,
      stage: 'transitional',
      keyEvents: ['本章字数较少，建议扩写情节铺垫'],
      feedback: '篇幅偏短，尚未展开充分的冲突对抗或情绪蓄水。',
    };
  }

  // 词频密度归一化 (按每千字出现频次)
  const factor = 1000 / Math.max(wordCount, 300);
  const tensionHits = countOccurrences(text, TENSION_KEYWORDS) * factor;
  const suppressionHits = countOccurrences(text, SUPPRESSION_KEYWORDS) * factor;
  const payoffHits = countOccurrences(text, PAYOFF_KEYWORDS) * factor;
  const rewardHits = countOccurrences(text, REWARD_KEYWORDS) * factor;

  // 映射到 0~100 区间并增加自然波动曲线
  const tension = Math.min(100, Math.max(10, Math.round(25 + tensionHits * 6)));
  const suppression = Math.min(100, Math.max(5, Math.round(15 + suppressionHits * 8)));
  const payoff = Math.min(100, Math.max(10, Math.round(20 + payoffHits * 7)));
  const reward = Math.min(100, Math.max(10, Math.round(15 + rewardHits * 7)));
  const hook = evaluateHook(text);

  // 综合心流得分：爽感与破局权重最高 (0.35)，其次张力与断章 (0.2)，回甘 (0.15)，受压蓄力 (0.1)
  const flowScore = Math.min(
    100,
    Math.max(
      10,
      Math.round(tension * 0.2 + suppression * 0.1 + payoff * 0.35 + reward * 0.15 + hook * 0.2)
    )
  );

  // 阶段定性
  let stage: PacingStage = 'transitional';
  if (payoff >= 65 || tension >= 75) {
    stage = 'climax';
  } else if (reward >= 55 && payoff < 60) {
    stage = 'relief';
  } else if (suppression >= 45 || tension >= 50) {
    stage = 'buildup';
  }

  // 生成关键剧情亮点事件
  const keyEvents: string[] = [];
  if (suppression > 60) keyEvents.push('外部强敌施压 / 主角处境受制');
  if (tension > 70) keyEvents.push('生死一线 / 局势骤然紧迫');
  if (payoff > 65) keyEvents.push('底牌逆转 / 强势打脸破局');
  if (reward > 55) keyEvents.push('清点战利品 / 境界收获回甘');
  if (hook > 70) keyEvents.push('高悬念断章 / 强追读诱饵');
  if (keyEvents.length === 0) keyEvents.push('剧情过渡与信息铺垫');

  // 生成节奏诊断建议
  let feedback = '';
  if (suppression > 65 && payoff < 30) {
    feedback = '受压指数过高且未获释放，读者憋屈感堆积，建议尽快安排破局爽点或微打脸过渡。';
  } else if (payoff > 75) {
    feedback = '破局释放充分，爽感爆棚！下一章可适当承接战利品清点或声望回甘。';
  } else if (hook < 35) {
    feedback = '章末收尾相对平淡，缺乏钩子悬念，建议在最后两段追加异变、不速之客或关键倒计时。';
  } else if (tension < 30 && payoff < 30) {
    feedback = '本章情节波澜较小，属舒缓过渡段，注意紧扣主线目标避免阅读疲劳。';
  } else {
    feedback = '张力与蓄力节奏平稳，情节推进自然。';
  }

  return {
    chapterId,
    chapterTitle,
    order,
    wordCount,
    tension,
    suppression,
    payoff,
    reward,
    hook,
    flowScore,
    stage,
    keyEvents,
    feedback,
  };
}

/**
 * 诊断全局节奏病态并生成智能预警
 */
export function detectPacingWarnings(metrics: ChapterPacingMetric[]): PacingWarning[] {
  const warnings: PacingWarning[] = [];

  // 1. 憋屈虐主预警 (Suffocation): 连续 2 章及以上 suppression >= 60 且 payoff < 35
  let suffocationRun: ChapterPacingMetric[] = [];
  for (let i = 0; i < metrics.length; i++) {
    const m = metrics[i];
    if (m.suppression >= 55 && m.payoff < 35) {
      suffocationRun.push(m);
    } else {
      if (suffocationRun.length >= 2) {
        warnings.push({
          id: `warn-suffocate-${suffocationRun[0].chapterId}`,
          type: 'suffocation',
          severity: 'danger',
          title: '🚨 憋屈虐主预警 (抑郁蓄压过长)',
          chapterIds: suffocationRun.map((c) => c.chapterId),
          chapterTitles: suffocationRun.map((c) => c.chapterTitle),
          message: `第 ${suffocationRun[0].order} 章至第 ${suffocationRun[suffocationRun.length - 1].order} 章持续受制憋屈，缺乏反击或小爽点调剂。`,
          suggestion: '长篇连载中连续高压极易劝退读者。建议在第二章末揭露主角的一张暗牌或安排反派自食恶果的小挫折。',
        });
      }
      suffocationRun = [];
    }
  }
  if (suffocationRun.length >= 2) {
    warnings.push({
      id: `warn-suffocate-${suffocationRun[0].chapterId}`,
      type: 'suffocation',
      severity: 'danger',
      title: '🚨 憋屈虐主预警 (抑郁蓄压过长)',
      chapterIds: suffocationRun.map((c) => c.chapterId),
      chapterTitles: suffocationRun.map((c) => c.chapterTitle),
      message: `第 ${suffocationRun[0].order} 章至第 ${suffocationRun[suffocationRun.length - 1].order} 章持续受制憋屈，缺乏反击或小爽点调剂。`,
      suggestion: '长篇连载中连续高压极易劝退读者。建议在受压过程中安插主角早有预谋的暗示。',
    });
  }

  // 2. 审美疲劳预警 (Fatigue): 连续 3 章 payoff >= 65 且 tension >= 60，无舒缓与蓄力
  let fatigueRun: ChapterPacingMetric[] = [];
  for (const m of metrics) {
    if (m.payoff >= 65 && m.tension >= 60) {
      fatigueRun.push(m);
    } else {
      if (fatigueRun.length >= 3) {
        warnings.push({
          id: `warn-fatigue-${fatigueRun[0].chapterId}`,
          type: 'fatigue',
          severity: 'warning',
          title: '⚠️ 审美疲劳预警 (高频轰炸无呼吸感)',
          chapterIds: fatigueRun.map((c) => c.chapterId),
          chapterTitles: fatigueRun.map((c) => c.chapterTitle),
          message: `连续 ${fatigueRun.length} 章持续秒杀高潮轰炸，情节缺少张弛有度的波谷。`,
          suggestion: '读者心流需要呼吸缓冲。建议穿插战后清点收获、红颜交心或幽默日常，让下一波高潮更具期待。',
        });
      }
      fatigueRun = [];
    }
  }
  if (fatigueRun.length >= 3) {
    warnings.push({
      id: `warn-fatigue-${fatigueRun[0].chapterId}`,
      type: 'fatigue',
      severity: 'warning',
      title: '⚠️ 审美疲劳预警 (高频轰炸无呼吸感)',
      chapterIds: fatigueRun.map((c) => c.chapterId),
      chapterTitles: fatigueRun.map((c) => c.chapterTitle),
      message: `连续 ${fatigueRun.length} 章持续秒杀高潮轰炸，情节缺少张弛有度的波谷。`,
      suggestion: '读者心流需要呼吸缓冲。建议穿插战后清点收获、红颜交心或幽默日常，让下一波高潮更具期待。',
    });
  }

  // 3. 断章疲软预警 (Weak Hook): 篇幅正常但 hook < 35
  for (const m of metrics) {
    if (m.wordCount >= 500 && m.hook < 35) {
      warnings.push({
        id: `warn-hook-${m.chapterId}`,
        type: 'weak_hook',
        severity: 'tip',
        title: '🎣 断章疲软提醒 (缺乏追读钩子)',
        chapterIds: [m.chapterId],
        chapterTitles: [m.chapterTitle],
        message: `【${m.chapterTitle}】章末平铺直叙，缺乏留白或突发变量。`,
        suggestion: '在章末最后一段设置三类悬念钩子之一：① 人物危机的临界点；② 颠覆性反常情报；③ 新势力登场。',
      });
    }
  }

  // 4. 平淡如水预警 (Flat): 连续 2 章综合心流分 < 35
  let flatRun: ChapterPacingMetric[] = [];
  for (const m of metrics) {
    if (m.flowScore < 35) {
      flatRun.push(m);
    } else {
      if (flatRun.length >= 2) {
        warnings.push({
          id: `warn-flat-${flatRun[0].chapterId}`,
          type: 'flat',
          severity: 'warning',
          title: '💤 情节平淡预警 (缺少有效冲突推动)',
          chapterIds: flatRun.map((c) => c.chapterId),
          chapterTitles: flatRun.map((c) => c.chapterTitle),
          message: `连续多章心流指数过低，主线目标推进缓慢。`,
          suggestion: '检查是否陷入无意义的说明性对话或环境描写，引入时间倒计时压力或角色冲突。',
        });
      }
      flatRun = [];
    }
  }
  if (flatRun.length >= 2) {
    warnings.push({
      id: `warn-flat-${flatRun[0].chapterId}`,
      type: 'flat',
      severity: 'warning',
      title: '💤 情节平淡预警 (缺少有效冲突推动)',
      chapterIds: flatRun.map((c) => c.chapterId),
      chapterTitles: flatRun.map((c) => c.chapterTitle),
      message: `连续多章心流指数过低，主线目标推进缓慢。`,
      suggestion: '检查是否陷入无意义的说明性对话或环境描写，引入时间倒计时压力或角色冲突。',
    });
  }

  return warnings;
}

/**
 * 完整项目大纲爽点波浪评估
 */
export async function analyzeProjectPacing(projectId: string): Promise<PacingAnalysisReport> {
  const drizzleDb = getDrizzleDb();

  // 查找项目的所有大纲节点
  const nodes = await drizzleDb
    .select()
    .from(schema.outlineNodes)
    .where(
      and(
        eq(schema.outlineNodes.projectId, projectId),
        isNull(schema.outlineNodes.deletedAt)
      )
    )
    .orderBy(asc(schema.outlineNodes.sortOrder));

  // 过滤出章节叶子节点或按顺序排列的章节
  const chapterNodes = nodes.filter((n) => n.level === 'chapter' || !n.parentId);

  const metrics: ChapterPacingMetric[] = [];

  for (let i = 0; i < chapterNodes.length; i++) {
    const node = chapterNodes[i];
    // 加载该节点的正文内容
    const blocks = loadBlocks(projectId, node.id);

    const fullText = blocks
      .map((b) => {
        if (typeof b.content === 'string') return b.content;
        return (b.content as any)?.text || JSON.stringify(b.content);
      })
      .join('\n');

    const m = evaluateChapterText(node.id, node.title, i + 1, fullText);
    metrics.push(m);
  }

  // 智能预警
  const warnings = detectPacingWarnings(metrics);

  // 全局平均
  const total = metrics.length || 1;
  const avgTension = Math.round(metrics.reduce((acc, m) => acc + m.tension, 0) / total);
  const avgPayoff = Math.round(metrics.reduce((acc, m) => acc + m.payoff, 0) / total);
  const avgHook = Math.round(metrics.reduce((acc, m) => acc + m.hook, 0) / total);

  let summary = '';
  if (metrics.length === 0) {
    summary = '项目中尚未创建章节或录入正文。可在创建大纲并撰写章节后运行心流曲线评估。';
  } else {
    summary = `共评估 ${metrics.length} 章。平均剧情张力 ${avgTension}分，爽点强度 ${avgPayoff}分，断章追读钩 ${avgHook}分。已检出 ${warnings.length} 处节奏优化契机。`;
  }

  return {
    projectId,
    generatedAt: Date.now(),
    chapterMetrics: metrics,
    warnings,
    overallAvgTension: avgTension,
    overallAvgPayoff: avgPayoff,
    overallAvgHook: avgHook,
    summary,
  };
}
