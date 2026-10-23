import { extractJsonFromText } from './json-extractor.js';
// ============================================================================
// Archilore — 内置网文专属工具箱：「去 AI 味道」规则库与白描动作化润色引擎
// 治理 AI 机械套话、段末作文式升华、抽象形容词堆叠与均称长难句
// ============================================================================

import type {
  DeAiIssue,
  DeAiLintResult,
  DeAiIssueCategory,
  DeAiRewriteOptions,
  DeAiRewriteResult,
} from '@shared/types/index.js';
import { getPiModels, resolvePiModel, getProviderCallAuth } from './llm-client.js';

// ============================================================================
// 经典 AI 套话规则库
// ============================================================================

interface ClichéRule {
  id: string;
  pattern: RegExp;
  category: DeAiIssueCategory;
  explanation: string;
  suggestion: string;
}

const CLICHE_RULES: ClichéRule[] = [
  {
    id: 'mouth-smile-cliche',
    pattern: /嘴角(?:不由得)?勾起(?:了一抹|了一丝)?(?:玩味的|冷冽的|玩味而冷酷的|不屑的)?弧度/g,
    category: 'cliche',
    explanation: 'AI 高频陈腐面部套话（“嘴角弧度”），严重机械化。',
    suggestion: '改为具体微动作，如“冷笑一声”、“下颌微微扬起”或视线冷冷扫过。',
  },
  {
    id: 'eye-flash-cliche',
    pattern: /(?:眼底|眼眸中|双眸中|眼中)(?:悄然)?闪过(?:了一抹|了一丝|一道)?(?:冷冽的|玩味的|复杂的|极其复杂的)?(?:惊讶|决绝|杀机|异色|玩味|复杂|冰冷|寒芒)/g,
    category: 'cliche',
    explanation: 'AI 眼部跑马灯式套话，缺乏真实视觉说服力。',
    suggestion: '改为生理细节，如“瞳孔微缩”、“眉峰骤敛”、“视线牢牢钉在对方身上”。',
  },
  {
    id: 'telling-atmosphere-cliche',
    pattern: /空气中弥漫着(?:一股|浓郁的)?(?:压抑|肃杀|危险|紧张|诡异|凝重)的气息/g,
    category: 'cliche',
    explanation: '空洞的氛围总结，违反 Show Don\'t Tell 原则。',
    suggestion: '改为具体环境与身体感知：如“烛火被压得极低，呼吸在冷冽夜风中化作白雾”。',
  },
  {
    id: 'telling-as-if-cliche',
    pattern: /仿佛在(?:诉说着|低语着|倾诉着)(?:什么|一段古老的故事|岁月的沧桑|过往的悲凉)/g,
    category: 'cliche',
    explanation: '假大空虚化修饰，读者无法形成具象感知。',
    suggestion: '删除虚词，直接描写器物磨损、刀痕锈迹或风声呼啸的物理质感。',
  },
  {
    id: 'abstract-feeling-cliche',
    pattern: /心中(?:不由得)?升起(?:了|出一股)?莫名的(?:寒意|悸动|警惕|恐惧|烦躁|不安)/g,
    category: 'show_dont_tell',
    explanation: '抽象心理概念通报，缺乏身体真实应激反应。',
    suggestion: '改为生理白描：如“后颈汗毛倒竖”、“后背忽地沁出一层冷汗”、“心跳漏了半拍”。',
  },
  {
    id: 'invisible-force-cliche',
    pattern: /无形的力量(?:在|正)?悄然(?:蔓延|扩散|涌动|席卷|爆发)/g,
    category: 'over_adorned',
    explanation: '泛滥的玄学虚浮套话，缺乏打击感与物质阻抗。',
    suggestion: '描写具象物理作用：如“周遭尘土簌簌震落”、“气浪将衣角撕扯得猎猎作响”。',
  },
  {
    id: 'faint-aura-cliche',
    pattern: /周身(?:环绕|散发|笼罩)着(?:淡淡的|令人心悸的)?(?:威压|金光|寒气|杀气|光晕)/g,
    category: 'over_adorned',
    explanation: '廉价玄幻发光特效，使冲突失去重力与触感。',
    suggestion: '改为重压白描：脚下青石板如蛛网般寸寸皲裂，周遭空气被挤压得发出轻爆。',
  },
  {
    id: 'discursive-worth-mentioning',
    pattern: /(?:值得一提的是|不难看出|显而易见|总而言之|综上所述|毋庸置疑)/g,
    category: 'discursive',
    explanation: '说明文/议论文口吻，瞬间打破小说的沉浸式叙事流。',
    suggestion: '直接删去，融入角色台词或直陈情节事实。',
  },
  {
    id: 'discursive-little-did-they-know',
    pattern: /(?:殊不知|不得不说|不得不承认)/g,
    category: 'discursive',
    explanation: '作者突兀跳出全知视角的旁白插嘴，影响网文追读节奏。',
    suggestion: '删去该过渡词，让读者从情节发展中自然体会反转。',
  },
  {
    id: 'moralizing-ending-cliche',
    pattern: /(?:这场|这次|此番|这一战|这一幕)[\s\S]{0,30}?(?:不仅|既)[\s\S]{0,40}?(?:更为|也为|拉开了|揭开了)[\s\S]{0,25}?(?:序幕|伏笔|篇章|序曲|隐患)/g,
    category: 'moralizing',
    explanation: 'AI 经典恶习：段末作文式主旨升华与说教，网文大忌。',
    suggestion: '坚决斩断！直接删除此类总结句，保留悬念或行动结尾。',
  },
  {
    id: 'extreme-emotion-tell',
    pattern: /感到(?:了)?(?:极致的|前所未有的|难以言喻的)(?:愤怒|绝望|恐惧|悲伤|耻辱)/g,
    category: 'show_dont_tell',
    explanation: '直接宣布情绪，而非通过感官让读者感同身受。',
    suggestion: '展现动作细节：后槽牙咬破口腔溢出铁锈味、指甲深深掐入掌心。',
  },
];

// ============================================================================
// 本地毫秒级规则扫描 (Linting)
// ============================================================================

export function deAiLint(text: string): DeAiLintResult {
  if (!text || text.trim().length === 0) {
    return {
      totalIssues: 0,
      aiTasteScore: 0,
      issues: [],
      summary: '文本为空，无 AI 套话检出。',
    };
  }

  const issues: DeAiIssue[] = [];

  for (const rule of CLICHE_RULES) {
    // 拷贝全局正则以防状态污染
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
      issues.push({
        id: `${rule.id}-${match.index}`,
        category: rule.category,
        matchedText: match[0],
        index: match.index,
        length: match[0].length,
        explanation: rule.explanation,
        suggestion: rule.suggestion,
      });
    }
  }

  // 排序
  issues.sort((a, b) => a.index - b.index);

  // 计算 AI 味指数 (0~100)
  // 根据每千字检出密度与严重性加权
  const wordCount = text.length;
  const density = (issues.length * 1000) / Math.max(wordCount, 200);
  const aiTasteScore = Math.min(100, Math.round(density * 18));

  let summary = '';
  if (issues.length === 0) {
    summary = '极佳！未检出常见的 AI 机械套话或作文式升华，行文具备原生自然感。';
  } else {
    const clicheCount = issues.filter((i) => i.category === 'cliche').length;
    const moralizingCount = issues.filter((i) => i.category === 'moralizing').length;
    const showTellCount = issues.filter((i) => i.category === 'show_dont_tell').length;
    const discCount = issues.filter((i) => i.category === 'discursive').length;

    const parts: string[] = [];
    if (clicheCount > 0) parts.push(`${clicheCount} 处机械套话`);
    if (moralizingCount > 0) parts.push(`${moralizingCount} 处段末升华说教`);
    if (showTellCount > 0) parts.push(`${showTellCount} 处抽象概念宣称`);
    if (discCount > 0) parts.push(`${discCount} 处说明文腔调`);

    summary = `共检出 ${issues.length} 处 AI 痕迹（${parts.join('、')}）。AI 机械感指数：${aiTasteScore}/100。建议启动动作化白描润色。`;
  }

  return {
    totalIssues: issues.length,
    aiTasteScore,
    issues,
    summary,
  };
}

// ============================================================================
// LLM 动作化白描与去 AI 味润色引擎
// ============================================================================

export const DE_AI_SYSTEM_PROMPT = `你是 Archilore (筑界) 商业网文的去 AI 味道与白描动作化重构专家。
你的任务是将充斥着 AI 腔调、假大空套话、抽象形容词和作文式升华结语的段落，重塑为具备强烈画面感、生理动作白描与适读节奏的现代商业网文。

三大重构铁则：
1. 【彻底剔除 AI 标志性陈腐套话】：
   - 严禁出现“嘴角勾起玩味弧度”、“眼中闪过一抹异色”、“仿佛在诉说着”、“空气中弥漫着压抑的气息”、“心中升起莫名的寒意”等机械表达。
   - 严禁在段末出现任何总结式、升华式、说教式的结语（如“这场战斗为日后拉开了序幕”），遇到一律彻底斩断删除！
2. 【Show, Don't Tell (动作化与生理白描)】：
   - 绝不使用“他感到极其愤怒/恐惧”等抽象形容词。
   - 转化为即时可见的生理反应与微动作：后背渗出冷汗、瞳孔收缩、后槽牙咬得咯咯响、握刀指节发白、喉结剧烈滚动、呼吸停滞。
   - 转化为具体物理环境交互：刀刃颤鸣、灰尘簌簌落下、烛火猛然拉长、地面震颤。
3. 【网文适读节奏优化】：
   - 打破 AI 常见的均称冗长排比长句，按网文手机端阅读心流优化为短促紧凑的短句，增强冲击力。

请务必输出严格的合法 JSON（不要包含 markdown 外的多余闲聊）：
{
  "polishedText": "重写润色后的正文片段",
  "changesSummary": [
    "说明第1条修改：如将抽象愤怒改为后槽牙咬破血腥味",
    "说明第2条修改：如斩断段末作文式升华结尾"
  ]
}`;

export async function deAiRewrite(options: DeAiRewriteOptions): Promise<DeAiRewriteResult> {
  let styleInstruction = '';
  if (options.style === 'show_dont_tell') {
    styleInstruction = '【重点风格】：极致强化动作生理白描 (Show, Don\'t Tell)，将所有抽象心理转为可感知的微表情、肌肉反应与物理作用。';
  } else if (options.style === 'pacing_speedup') {
    styleInstruction = '【重点风格】：网文短句提速重构，句子长度精炼在 10~18 字内，击碎匀称长句，提升对抗与交手张力。';
  } else {
    styleInstruction = '【重点风格】：纯净除味，剔除一切 AI 套话与段末升华，完全保留原文本意与情节推进。';
  }

  const userPrompt = [
    `请对以下小说段落进行去 AI 味道与动作化白描重写：`,
    styleInstruction,
    options.customInstruction ? `【额外要求】：${options.customInstruction}` : '',
    `\n待润色原文：\n"""\n${options.text}\n"""`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const models = getPiModels();
    const provider = options.provider || 'openai';
    const model = resolvePiModel(provider, options.modelId);
    const auth = getProviderCallAuth(provider);

    const response = await models.complete(
      model,
      {
        systemPrompt: DE_AI_SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: userPrompt,
            timestamp: Date.now(),
          },
        ],
      },
      {
        ...auth,
        temperature: 0.7,
      }
    );

    const textBlock = response.content.find((b) => b.type === 'text');
    if (!textBlock || !('text' in textBlock)) {
      throw new Error('No text response from De-AI LLM');
    }

    const rawJson = extractJsonFromText(textBlock.text);
    const parsed = JSON.parse(rawJson);

    return {
      originalText: options.text,
      polishedText: parsed.polishedText || textBlock.text,
      style: options.style,
      changesSummary: parsed.changesSummary || ['已去除机械套话并转换为动作白描'],
    };
  } catch (err: any) {
    // 降级保护：如果 API 未配置或失败，执行纯本地启发式规则清洗
    let cleaned = options.text;
    const changes: string[] = [];

    cleaned = cleaned.replace(/嘴角(?:不由得)?勾起(?:了一抹|了一丝)?(?:玩味的|冷冽的|玩味而冷酷的|不屑的)?弧度/g, () => {
      changes.push('移除“嘴角勾起玩味弧度”，替换为白描冷笑');
      return '冷哼了一声，下颌微抬';
    });

    cleaned = cleaned.replace(/空气中弥漫着(?:一股|浓郁的)?(?:压抑|肃杀|危险|紧张)的气息/g, () => {
      changes.push('去除“空气弥漫压抑气息”抽象套话');
      return '寒风刺骨，烛火剧烈摇曳';
    });

    cleaned = cleaned.replace(/心中(?:不由得)?升起(?:了|出一股)?莫名的(?:寒意|悸动|警惕|恐惧)/g, () => {
      changes.push('将抽象心理由来替换为身体冷汗反应');
      return '后背蓦地沁出一层冷汗';
    });

    cleaned = cleaned.replace(/(?:这场|这次|此番)[\s\S]{0,30}?(?:不仅|既)[\s\S]{0,40}?(?:更为|也为|拉开了|揭开了)[\s\S]{0,25}?(?:序幕|伏笔|篇章|序曲|隐患)[。！!]?/g, () => {
      changes.push('斩断段末作文式主旨升华结语');
      return '';
    });

    cleaned = cleaned.replace(/(?:值得一提的是|不难看出|显而易见|殊不知|不得不说)[，,]/g, () => {
      changes.push('剔除说明文/议论文书卷腔过渡词');
      return '';
    });

    return {
      originalText: options.text,
      polishedText: cleaned.trim(),
      style: options.style,
      changesSummary: changes.length > 0 ? changes : ['已通过内置本地规则库清洗高频 AI 套话'],
    };
  }
}
