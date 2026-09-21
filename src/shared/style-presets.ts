// ============================================================================
// Archilore — 经典作品创作文风预设库 (style-presets.ts)
// 开箱即用的 4 大经典流派文风档案与叙事法则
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
    name: '网文快节奏爽文流',
    badge: '短促高能 · 强情节',
    description: '短句冲击，动作干脆，拒绝拖沓与说教，严苛剔除网文常见机械套话。',
    profile: {
      pov: 'third_limited',
      tone: '爽快果断，强冲突，高情绪密度与即时回馈',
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
      customStylePrompt: '段落紧凑，动作与打脸反转干脆利落，杜绝作文式抒情结语',
    },
  },
  {
    id: 'hard-scifi',
    name: '硬派科幻白描流',
    badge: '冷峻克制 · 物理敬畏',
    description: '强调精确因果律、时间戳与工业质感，少用抽象情绪词，多用物理事实说话。',
    profile: {
      pov: 'third_limited',
      tone: '冷峻克制，严守物理定律，工业质感与技术敬畏',
      cadence: 'balanced',
      deAiRigor: 'strict',
      bannedClichés: [
        '神鬼莫测',
        '玄之又玄',
        '仿佛时间在这一刻静止',
        '不由自主地',
      ],
      customStylePrompt: '强调物理尺度、相对位置与机械触感，杜绝神学玄虚修辞',
    },
  },
  {
    id: 'classical-xianxia',
    name: '古典仙侠雅致流',
    badge: '古意空灵 · 飘逸苍凉',
    description: '注重天道意境与自然物象，句式错落，词章雅致，兼具出尘仙气与世事苍茫。',
    profile: {
      pov: 'third_omniscient',
      tone: '古意盎然，出尘飘逸，兼具浩瀚天道与人间烟火',
      cadence: 'literary_long',
      deAiRigor: 'standard',
      bannedClichés: [
        '不可置信地瞪大眼睛',
        '嘴角挂着冷笑',
        '整个人都不好了',
      ],
      customStylePrompt: '行文讲究平仄声韵与白描意境，打斗重势与意，非纯碎数值碰撞',
    },
  },
  {
    id: 'suspense-first-person',
    name: '悬疑反转第一人称',
    badge: '主观压抑 · 步步悬疑',
    description: '全篇以“我”的受限视点层层推进，多感官描写与环境线索，章末设高强度留钩。',
    profile: {
      pov: 'first_person',
      tone: '阴郁压抑，第一人称主观猜忌，高频感官细节',
      cadence: 'short_impact',
      deAiRigor: 'strict',
      bannedClichés: [
        '说时迟那时快',
        '只见',
        '顿时',
        '心中暗自发誓',
      ],
      customStylePrompt: '多描写微弱脚步声、昏暗光影与心跳加速，章末务必留悬念钩子',
    },
  },
];
