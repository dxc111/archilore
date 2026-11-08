// ============================================================================
// Archilore — 文风预设 (style-presets.ts)
// 4 种流派文风。name、badge、description 是界面文案；profile 会写进提示词
// ============================================================================

import type { WritingStyleProfile } from './types/index.js';

export interface StylePresetMeta {
  id: string;
  name: string;
  badge: string;
  description: string;
  profile: WritingStyleProfile;
}

export const STYLE_PRESETS: StylePresetMeta[] = [
  {
    id: 'webnovel-fast',
    name: '网文快节奏',
    badge: '短句 · 强情节',
    description: '短句，动作干脆，不拖沓不说教，去掉网文常见套话。',
    profile: {
      pov: 'third_limited',
      tone: '节奏快，冲突直接，情绪起落分明',
      cadence: 'short_impact',
      deAiRigor: 'strict',
      bannedClichés: [
        '嘴角勾起一抹弧度',
        '深吸一口气',
        '眼神中闪过一丝复杂',
        '天地为之一滞',
        '倒吸一口凉气',
        '令人窒息的沉默',
      ],
      customStylePrompt: '段落短；动作和反转写得干脆；不在段尾总结感想或抒情',
    },
  },
  {
    id: 'hard-scifi',
    name: '硬派科幻',
    badge: '克制 · 重物理细节',
    description: '写清因果、时间和机械细节，少用抽象的情绪词。',
    profile: {
      pov: 'third_limited',
      tone: '冷静克制，尊重物理规律，重技术与工业细节',
      cadence: 'balanced',
      deAiRigor: 'strict',
      bannedClichés: [
        '神鬼莫测',
        '玄之又玄',
        '仿佛时间在这一刻静止',
        '不由自主地',
      ],
      customStylePrompt: '写清距离、方位、时间和机械的手感；不用玄虚的修辞',
    },
  },
  {
    id: 'classical-xianxia',
    name: '古典仙侠',
    badge: '古雅 · 句式错落',
    description: '多写自然景物与意境，句式长短错落，用词古雅。',
    profile: {
      pov: 'third_omniscient',
      tone: '古雅从容，既写山川天地，也写人间烟火',
      cadence: 'literary_long',
      deAiRigor: 'standard',
      bannedClichés: [
        '不可置信地瞪大眼睛',
        '嘴角挂着冷笑',
        '整个人都不好了',
      ],
      customStylePrompt: '句子讲究声韵，景物用白描；打斗写气势和招式的意，不写成数值比拼',
    },
  },
  {
    id: 'suspense-first-person',
    name: '悬疑反转',
    badge: '第一人称 · 层层设疑',
    description: '从“我”看到的推进，多写感官和环境线索，章末留悬念。',
    profile: {
      pov: 'first_person',
      tone: '压抑，多疑，从“我”的感官写起',
      cadence: 'short_impact',
      deAiRigor: 'strict',
      bannedClichés: [
        '说时迟那时快',
        '只见',
        '顿时',
        '心中暗自发誓',
      ],
      customStylePrompt: '多写细小的声响、昏暗的光线和身体的反应；每章结尾留一个悬念',
    },
  },
];
