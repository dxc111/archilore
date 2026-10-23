import { extractJsonFromText } from '../json-extractor.js';
// ============================================================================
// Archilore — 宇宙万物灵感起名工坊底层引擎 (Naming Forge Engine)
// 支持角色、场景、功法、法宝、势力多模态智能推演，具备自动消歧防撞名与离线保底
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { eq, or, and, isNull } from 'drizzle-orm';
import { getDrizzleDb, schema } from '../../storage/database.js';
import { getPiModels, resolvePiModel, getProviderCallAuth } from '../llm-client.js';
import type {
  NamingCategory,
  NamingRequestPayload,
  NamingCandidate,
  NamingResult,
} from '@shared/types/index.js';

// ============================================================================
// 1. LLM Prompt 模板定义
// ============================================================================

const NAMING_ENGINE_SYSTEM_PROMPT = `你是 Archilore (筑界) 的宇宙概念起名大师与世界观命名专家。
你的使命是根据作品所属的宇宙世界观、流派基调与创作者的具体意图，推演出一组音律优美、寓意深远、无违和感的名称候选。

严格遵守以下原则：
1. 【去俗气化与语境契合】：绝不使用网文粗俗烂梗（如“龙傲天”、“赵日天”、“无敌霸天”）。
2. 【文学底蕴与意象】：若为仙侠/古风，契合诗经、楚辞、道家释家典籍与传统意象；若为科幻/赛博，契合技术代号、军工编号与希腊神话；若为西幻，契合音译典雅；若为都市悬疑，贴近写实年代感。
3. 【绝对避让碰撞名单】：严禁使用在【避让重名列表】中已存在的名字，亦避免极度音似。
4. 【强类型 JSON 输出】：必须严格输出 JSON 数组，每项包含:
   - "name": string (名称本体)
   - "meaning": string (简明寓意、字面出处或文化隐喻，20~50字)
   - "tag": string (风格标签，如"道骨清峻 / 卦术之意"、"凶煞冷硬 / 魔修")
   - "detail": string (可选，附加特征，如"五行属水"、"天阶上品")

输出格式示例：
[
  {
    "name": "陆沉舟",
    "meaning": "取自'沉舟侧畔千帆过'，暗喻道基虽残破沉沦，仍求一线破局破妄之真意",
    "tag": "坚毅隐忍 / 剑道求真",
    "detail": "本命飞剑：问真"
  }
]`;

// ============================================================================
// 2. 离线高质量词库与启发式规则库 (Local Fallback Matrices)
// ============================================================================

const SURNAMES_CLASSIC = [
  '陆', '叶', '萧', '林', '沈', '顾', '楚', '裴', '谢', '宁',
  '姜', '容', '戚', '墨', '白', '苏', '严', '厉', '云', '孟',
  '方', '祝', '闻', '封', '步', '纪', '宗', '楼', '司徒', '东方',
  '澹台', '百里', '独孤', '令狐', '公孙', '皇甫', '长孙',
];

const GIVEN_NAMES_MALE = [
  '沉舟', '玄机', '清玄', '怀瑾', '沧澜', '景渊', '翊枫', '凌霄',
  '无咎', '长风', '明烛', '见微', '守愚', '修竹', '归尘', '策安',
  '照夜', '行舟', '止水', '临渊', '拂衣', '听涛', '破晓', '问天',
];

const GIVEN_NAMES_FEMALE = [
  '清漪', '素问', '凝霜', '若华', '怀柔', '云舒', '望舒', '静姝',
  '朝颜', '汀兰', '晚照', '含光', '折柳', '弄影', '知微', '如晦',
  '听雪', '落霞', '微澜', '书竹', '青黛', '采薇', '疏桐', '弄晚',
];

const GIVEN_NAMES_NEUTRAL = [
  '惊鸿', '青寻', '半夏', '重光', '岁安', '见月', '空谷', '不语',
  '行川', '寒山', '忘机', '知秋', '流光', '如风', '天籁', '寄尘',
];

const LOCATION_PREFIXES = [
  '青云', '落魂', '万劫', '紫霄', '苍冥', '归墟', '断剑', '寒玉',
  '赤炼', '坠星', '天枢', '幻月', '封魔', '栖霞', '幽泉', '浮屠',
  '太乙', '百草', '无量', '碧落', '沉渊', '忘川', '九幽', '千仞',
];

const LOCATION_SUFFIXES = [
  '峰', '崖', '渊', '阁', '洞', '谷', '墟', '渡', '坪', '泽',
  '原', '城', '关', '坞', '泊', '陵', '窟', '殿', '台', '道场',
];

const TECHNIQUE_ROOTS = [
  '太虚', '玄冥', '大罗', '九幽', '青莲', '纯阳', '混元', '罗汉',
  '诸天', '幽冥', '乾坤', '惊神', '斩妄', '万象', '焚天', '枯荣',
  '逐月', '霜杀', '寂灭', '天罡', '太白', '长生', '定风', '破虚',
];

const TECHNIQUE_TYPES = [
  '剑诀', '心经', '枪法', '掌印', '步法', '引龙劲', '逆命策', '破天典',
  '神照经', '遁法', '真解', '指法', '镇狱录', '长卷', '密咒', '玄功',
];

const ARTIFACT_ROOTS = [
  '斩龙', '霜寒', '七星', '照胆', '破军', '惊鲵', '赤霄', '苍雷',
  '玄冥', '太阿', '纯钧', '掩日', '贯日', '鸣鸿', '焚寂', '寒渊',
  '紫电', '青霜', '辟邪', '定海', '照夜', '昆吾', '胜邪', '渊虹',
];

const ARTIFACT_TYPES = [
  '剑', '刀', '戟', '盘', '炉', '幡', '梭', '印', '镜', '环',
  '珠', '佩', '琴', '甲', '鼎', '钟', '刃', '尺', '枪', '伞',
];

const FACTION_ROOTS = [
  '天剑', '灵鹫', '万宝', '隐煞', '星陨', '太清', '罗浮', '药仙',
  '铸剑', '拜月', '万毒', '斩魔', '浩气', '摘星', '无量', '栖霞',
  '玄天', '神霄', '紫阳', '洗剑', '青阳', '阴阳', '天涯', '归元',
];

const FACTION_TYPES = [
  '宗', '阁', '门', '商盟', '古族', '教', '山庄', '圣地',
  '仙阙', '皇朝', '杀手楼', '行会', '院', '盟', '剑派', '道庭',
];

// 随机挑选元素辅助函数
function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// 启发式保底生成器
function generateFallbackCandidates(
  payload: NamingRequestPayload,
  existingCollisionSet: Set<string>
): NamingCandidate[] {
  const count = Math.min(Math.max(payload.count || 6, 1), 12);
  const candidates: NamingCandidate[] = [];
  const generatedNames = new Set<string>();

  let attempts = 0;
  while (candidates.length < count && attempts < 100) {
    attempts++;
    let name = '';
    let meaning = '';
    let tag = '';
    let detail = '';

    switch (payload.category) {
      case 'character': {
        const surname = payload.surname?.trim() || pickRandom(SURNAMES_CLASSIC);
        let givenName = '';
        if (payload.gender === 'female') {
          givenName = pickRandom(GIVEN_NAMES_FEMALE);
          tag = '温婉清冷 / 仙门闺秀';
        } else if (payload.gender === 'male') {
          givenName = pickRandom(GIVEN_NAMES_MALE);
          tag = '英朗沉凝 / 志在求真';
        } else {
          givenName = pickRandom(GIVEN_NAMES_NEUTRAL);
          tag = '超然出尘 / 行止随心';
        }
        name = `${surname}${givenName}`;
        meaning = `以姓氏“${surname}”承古意，名取“${givenName}”，意境高远而不落俗套。`;
        detail = payload.hint ? `契合提示：${payload.hint}` : '修仙中人，气机冲和';
        break;
      }
      case 'location': {
        const prefix = pickRandom(LOCATION_PREFIXES);
        const suffix = pickRandom(LOCATION_SUFFIXES);
        name = `${prefix}${suffix}`;
        meaning = `以“${prefix}”表其天象地貌，以“${suffix}”明其空间规制。`;
        tag = '地势险奇 / 灵气交汇';
        detail = payload.tier || '重要地理据点';
        break;
      }
      case 'technique': {
        const root = pickRandom(TECHNIQUE_ROOTS);
        const type = pickRandom(TECHNIQUE_TYPES);
        name = `${root}${type}`;
        meaning = `源出古代道家典籍，“${root}”载道，化为“${type}”攻守兼备。`;
        tag = payload.element ? `${payload.element}系功法` : '道家正宗玄门神功';
        detail = payload.tier ? `品阶：${payload.tier}` : '直通元神大道';
        break;
      }
      case 'artifact': {
        const root = pickRandom(ARTIFACT_ROOTS);
        const type = pickRandom(ARTIFACT_TYPES);
        name = `${root}${type}`;
        meaning = `取自古名兵器之制，以“${root}”聚煞纳灵，形制为“${type}”。`;
        tag = '神兵灵宝 / 杀伐重器';
        detail = payload.tier ? `评级：${payload.tier}` : '通体玄晶熔铸';
        break;
      }
      case 'faction': {
        const root = pickRandom(FACTION_ROOTS);
        const type = pickRandom(FACTION_TYPES);
        name = `${root}${type}`;
        meaning = `立派千载，以“${root}”为图腾道统，称“${type}”威震一方。`;
        tag = '天下巨擘 / 根基深厚';
        detail = payload.hint ? `定位：${payload.hint}` : '门下修士如云';
        break;
      }
    }

    // 防重名过滤：既不能与已存数据库实体撞车，也不能在本次候选内重复
    if (
      name &&
      !existingCollisionSet.has(name) &&
      !generatedNames.has(name)
    ) {
      generatedNames.add(name);
      candidates.push({
        id: uuidv4(),
        name,
        category: payload.category,
        meaning,
        tag,
        detail,
      });
    }
  }

  return candidates;
}

// ============================================================================
// 3. 核心执行入口 (executeGenerateNames)
// ============================================================================

export async function executeGenerateNames(
  payload: NamingRequestPayload
): Promise<NamingResult> {
  const db = getDrizzleDb();
  const existingCollisionSet = new Set<string>();

  // 1. 从数据库中收集现有实体进行消歧防撞车
  try {
    if (payload.projectId) {
      // 提取所有已有角色名称与别名
      const projectChars = db.query.characters.findMany({
        where: eq(schema.characters.projectId, payload.projectId),
        columns: { id: true, name: true, aliases: true },
      }).sync();

      for (const c of projectChars) {
        if (c.name) existingCollisionSet.add(c.name.trim());
        const aliases = typeof c.aliases === 'string' ? JSON.parse(c.aliases || '[]') : c.aliases;
        if (Array.isArray(aliases)) {
          aliases.forEach((a) => {
            if (typeof a === 'string') existingCollisionSet.add(a.trim());
          });
        }
      }

      // 提取所有已有场景地点名称
      const projectLocs = db.query.locations.findMany({
        where: eq(schema.locations.projectId, payload.projectId),
        columns: { id: true, name: true },
      }).sync();

      for (const l of projectLocs) {
        if (l.name) existingCollisionSet.add(l.name.trim());
      }
    }
  } catch (err) {
    console.warn('[NamingEngine] Failed to query existing entities for anti-collision:', err);
  }

  // 2. 尝试调用当前配置的 LLM 端点
  let candidates: NamingCandidate[] = [];
  let usedFallback = false;
  let collisionCount = 0;

  try {
    const provider = payload.provider || 'openai';
    const auth = getProviderCallAuth(provider);
    if (!auth || (!auth.apiKey && provider !== 'ollama')) {
      throw new Error('No API Key configured, fallback to local heuristics');
    }

    const models = getPiModels();
    const model = resolvePiModel(provider, payload.modelId);

    // 组装用户诉求
    const userPromptParts: string[] = [
      `【命题分类】：${payload.category}（${
        payload.category === 'character' ? '人物人名' :
        payload.category === 'location' ? '场景地点' :
        payload.category === 'technique' ? '功法绝技' :
        payload.category === 'artifact' ? '神兵器物' : '宗门势力'
      }）`,
      `【期望数量】：${payload.count || 6} 个`,
    ];

    if (payload.genre) userPromptParts.push(`【流派风格】：${payload.genre}`);
    if (payload.hint) userPromptParts.push(`【创作者灵感提示】：${payload.hint}`);
    if (payload.category === 'character') {
      if (payload.surname) userPromptParts.push(`【指定姓氏】：${payload.surname}`);
      if (payload.gender) userPromptParts.push(`【性别定位】：${payload.gender}`);
    }
    if (payload.tier) userPromptParts.push(`【品阶/规模】：${payload.tier}`);
    if (payload.element) userPromptParts.push(`【属性/五行】：${payload.element}`);

    // 加入防重名约束
    if (existingCollisionSet.size > 0) {
      const collisionList = Array.from(existingCollisionSet).slice(0, 50).join('、');
      userPromptParts.push(`【严禁重名的在册列表 (千万不可撞车)】：${collisionList}`);
    }

    const context = {
      systemPrompt: NAMING_ENGINE_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user' as const,
          content: userPromptParts.join('\n'),
          timestamp: Date.now(),
        },
      ],
    };

    const response = await models.complete(model, context, {
      ...auth,
      temperature: 0.85, // 稍高的温度鼓励起名创意多样性
    });

    const textBlock = response.content.find((b) => b.type === 'text');
    if (!textBlock || !('text' in textBlock)) {
      throw new Error('LLM did not return text response');
    }

    const rawJson = extractJsonFromText(textBlock.text);
    const jsonMatch = rawJson.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      throw new Error('LLM did not return a valid JSON array');
    }

    const parsed = JSON.parse(jsonMatch[0]);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item.name === 'string' && item.name.trim()) {
          const candidateName = item.name.trim();
          // 二次防撞车过滤
          if (existingCollisionSet.has(candidateName)) {
            collisionCount++;
            continue;
          }
          candidates.push({
            id: uuidv4(),
            name: candidateName,
            category: payload.category,
            meaning: typeof item.meaning === 'string' ? item.meaning : '意蕴深远，自成一家',
            tag: typeof item.tag === 'string' ? item.tag : '独特风格',
            detail: typeof item.detail === 'string' ? item.detail : undefined,
          });
        }
      }
    }
  } catch (llmErr) {
    console.info('[NamingEngine] LLM generate names unavailable or failed, switching to heuristics:', (llmErr as Error).message);
    usedFallback = true;
  }

  // 3. 如果 LLM 失败或结果过少，使用离线启发式规则库补充补齐
  if (candidates.length === 0) {
    usedFallback = true;
    candidates = generateFallbackCandidates(payload, existingCollisionSet);
  }

  return {
    candidates,
    usedFallback,
    existingCollisionCount: collisionCount,
  };
}
