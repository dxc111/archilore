import { extractJsonFromText } from '../json-extractor.js';
// ============================================================================
// Archilore — 人物与场景智能构想与提取引擎 (Entity Generator & Extractor)
// 支持根据世界观公理深度构想新角色、设计新场景空间，以及从正文一键识别提取实体
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { eq, or, and } from 'drizzle-orm';
import { getDrizzleDb, schema } from '../../storage/database.js';
import { getPiModels, resolvePiModel, getProviderCallAuth } from '../llm-client.js';
import {
  checkEntityDisambiguation,
  checkLocationDisambiguation,
  checkAxiomDisambiguation,
} from './proposal-tool.js';
import type {
  CharacterProposalPayload,
  CharacterProposalResult,
  LocationProposalPayload,
  LocationProposalResult,
  AxiomProposalPayload,
  AxiomProposalResult,
  AxiomCategory,
  ExtractedEntitiesResult,
  LocationType,
} from '@shared/types/index.js';

// ============================================================================
// 1. 人物构想 Prompt 与启发式保底
// ============================================================================

const CHARACTER_GENERATOR_SYSTEM_PROMPT = `你是 Archilore (筑界) 的高级人物构想大师与设定执笔者。
你的使命是根据作品世界观与创作者的核心诉求，设计出性格立体、动机强烈、具备视觉辨识度与矛盾张力的人物档案。

输出必须严格为合法 JSON（不要添加任何 markdown 代码块包裹之外的多余废话），格式如下：
{
  "name": "角色标准姓名",
  "aliases": ["尊号/绰号/曾用名"],
  "role": "protagonist" | "antagonist" | "supporting" | "minor",
  "summary": "一句话身份定位与辨识特征（20~40字）",
  "appearance": "具象外貌特征与穿着服饰描写（50~100字，突出面容神态与视觉细节）",
  "visualAnchorPrompt": "跨模态 AI 生图专用英文视觉锚点关键词 (例如: 'young swordsman, silver-threaded black robe, cold jade hairpin, amber eyes, sharp jawline, cinematic lighting, photorealistic 8k')",
  "personality": ["性格标签1", "性格标签2", "性格标签3"],
  "backstory": "简短渊源与过往经历交代（80~150字）",
  "motivation": "核心内在驱动力与当前最强烈的具体诉求",
  "weaknesses": ["致命弱点或性格缺陷"],
  "abilities": [
    { "name": "招式/能力名", "description": "能力效果及代价" }
  ],
  "constraints": ["能力禁忌或行为底线"]
}`;

function generateFallbackCharacter(prompt?: string): CharacterProposalPayload {
  const seed = (prompt || '神秘隐者').slice(0, 10);
  return {
    name: prompt ? `${seed.slice(0, 2)}清玄` : '沈青霜',
    aliases: ['青玉剑客', '夜游子'],
    role: 'supporting',
    summary: '身负师门重托、孤身游走在黑白两道边界的冷峻剑士。',
    appearance: '面容清秀而线条冷硬，常着一袭洗得发白的青灰劲装，腰佩一柄无鞘玄铁短剑，眼眸深邃如古井寒潭。',
    visualAnchorPrompt: 'stoic young swordsman, faded cyan-grey martial robes, sheathless obsidian short sword, cold piercing gaze, cinematic fantasy lighting, high detail 8k',
    personality: ['隐忍', '重诺', '外冷内热'],
    backstory: '幼年遭逢变故被隐世名宿收养，十六岁下山清算过往恩仇，却在一次护送行动中意外卷入牵扯朝堂与宗门的深水风暴。',
    motivation: '追查当年导致满门罹难的真正幕后主使，并护送关键信物至归宿。',
    weaknesses: ['重度旧伤在阴雨之夜会剧烈反噬', '极度抗拒轻易欠他人人情'],
    abilities: [
      { name: '断水剑诀', description: '刹那间封锁局部空间气机，刺破重盾防御' },
      { name: '凭虚踏影', description: '借助阴影瞬间挪移三步，避让致命一击' },
    ],
    constraints: ['不可滥杀毫无还手之力的凡夫', '每月月圆之夜真气滞涩'],
  };
}

// ============================================================================
// 2. 场景构想 Prompt 与启发式保底
// ============================================================================

const LOCATION_GENERATOR_SYSTEM_PROMPT = `你是 Archilore (筑界) 的空间概念架构师与环境描写专家。
你的使命是根据作品世界观与创作者的核心诉求，设计出感官细节丰富（光影、气味、声音、气候）、富有地理辨识度与叙事功能的场景空间。

输出必须严格为合法 JSON（不要添加任何 markdown 代码块包裹之外的多余废话），格式如下：
{
  "name": "场景/地点标准名称，如“忘川渡口”、“黑石城第七区地下市集”",
  "type": "landmark" | "interior" | "exterior" | "realm",
  "summary": "一句话空间定位与辨识特征（20~40字）",
  "description": "细腻感官环境描写（光影色彩、气候声效、气味温度、地貌与建筑细节，100~200字）",
  "visualAnchorPrompt": "跨模态 AI 生图专用英文场景视觉锚点提示词 (例如: 'massive floating daoist citadel, stormy clouds, glowing azure runes, cascading waterfalls into void, epic scale, cinematic fantasy lighting, Unreal Engine 5 render, 8k')",
  "factions": ["归属势力或主要常驻人群"],
  "rules": ["场景特殊法则或禁忌红线 (例如: '入夜百鬼夜行', '神识压制五十步以内')"]
}`;

function generateFallbackLocation(prompt?: string): LocationProposalPayload {
  const seed = (prompt || '幽谷').slice(0, 10);
  return {
    name: prompt ? `${seed.slice(0, 3)}古墟` : '栖云古渡',
    type: 'landmark',
    summary: '横跨天堑巨渊的废弃浮空渡口，常年笼罩在不散的青霭与电芒之中。',
    description: '渡口由数十根粗逾十围的青铜锁链串联起悬空的浮岛碎石，狂风裹挟着湿冷的硫磺与松脂气味呼啸而过。断崖边残留着上古时期的残破阵盘，夜幕降临时，岩层缝隙间会渗出幽蓝色的磷光，与远方雷云的低吼交相辉映。',
    visualAnchorPrompt: 'ancient floating ferry dock, broken bronze chains connecting celestial floating rocks, eerie blue phosphorescent mist, stormy overcast sky, epic depth, cinematic fantasy concept art, 8k',
    factions: ['流亡修士', '黑市摆渡人'],
    rules: ['暴风雨期间浮岛重力紊乱，禁止御剑浮空', '不可在渡头点燃明火招引渊兽'],
  };
}

// ============================================================================
// 3. 世界设定法则构想 Prompt 与启发式保底
// ============================================================================

const CATEGORY_LABEL_MAP: Record<string, string> = {
  power: '力量体系',
  physics: '物理法则',
  geography: '地理空间',
  society: '社会阶层',
  constraint: '行为红线',
  custom: '世界设定',
};

const AXIOM_GENERATOR_SYSTEM_PROMPT = `你是 Archilore (筑界) 的高级世界观概念架构师与设定守门人。
你的使命是根据作品题材、背景以及创作者的核心诉求，设计出逻辑闭环、因果严密、兼具戏剧张力与代价反噬的世界观法则（L0 绝对公理）。

【世界观法则设计守则】：
1. 每一条法则都必须具备严密的因果机制与不可逾越的边界，杜绝空洞的套话或含糊的概念。
2. 明确“代价与反噬”机制：力量借用或违背法则时需付出何种代价（如寿元折损、心魔反噬、物理熵增）。
3. 契合所选分类（power 力量体系 / physics 物理法则 / geography 地理空间 / society 社会阶层 / constraint 行为红线）。
4. 若创作者提供了初步构思或粗略草稿，在此基础上深度提炼升华；若未提供则基于世界观推演出最具新意与冲突张力的规则。

输出必须严格为合法 JSON（不要添加任何 markdown 代码块包裹之外的多余废话），格式如下：
{
  "title": "法则标题（简练有力，8~16字，如“灵气潮汐与境界反噬律”、“血誓契约之魂火禁制”）",
  "content": "法则的具体运转机制、判定条件、边界红线与触碰后果（80~200字）",
  "category": "power" | "physics" | "geography" | "society" | "constraint",
  "scope": "project" | "universe"
}`;

function generateFallbackAxiom(
  prompt?: string,
  category: AxiomCategory = 'power',
  scope: 'universe' | 'project' = 'project'
): AxiomProposalPayload {
  const seed = (prompt || '').trim();
  const titleSeed = seed ? seed.slice(0, 10) : '';

  switch (category) {
    case 'physics':
      return {
        title: titleSeed ? `${titleSeed}与能量潮汐律` : '天地灵气守恒与潮汐衰竭律',
        content: seed
          ? `基于“${seed}”的核心逻辑：本界能量流转受绝对守恒律制约。每一次大范围引动自然威能，必在对冲位面引起同等强度的反向潮汐，持续施法超过三刻钟将引发局部空间坍缩。`
          : '本界虚空灵气遵循绝对守恒。天地万物引动灵能必伴随等量灵压损耗，过度汲取灵气将导致方圆百里在随后七日内沦为灵力枯竭的“禁法死地”。',
        category: 'physics',
        scope,
      };
    case 'geography':
      return {
        title: titleSeed ? `${titleSeed}之天堑禁空界` : '九渊煞气与罡风禁空界标',
        content: seed
          ? `基于“${seed}”：跨越特定地理分界线时，地脉磁场与天然阵法将彻底压制御空器物，神识感知范围骤降八成，地面重力按距离呈几何倍数递增。`
          : '凡跨越黑水断渊上方三千丈虚空，天道罡风与重力禁制骤现，一切御剑与浮空法宝失效，坠入绝渊者神魂皆被九渊死气侵蚀。',
        category: 'geography',
        scope,
      };
    case 'society':
      return {
        title: titleSeed ? `${titleSeed}之铁律序列` : '道契契约与命魂烙印律',
        content: seed
          ? `基于“${seed}”：阶层契约受命魂烙印约束，上位者对下位者的神魂施加不可逆血引，下位者一旦生出忤逆之心，心脉逆行当场引爆命火。`
          : '三宗九阁共立太虚律令，凡入宗门者必立血誓命牌。背叛宗门或私传核心禁典者，命牌自燃，万里之内神魂自焚俱灭。',
        category: 'society',
        scope,
      };
    case 'constraint':
      return {
        title: titleSeed ? `${titleSeed}之不可违红线` : '天道因果反噬与诛心劫数',
        content: seed
          ? `基于“${seed}”所设红线：任何修行者不可违背此准则，凡涉足禁忌者必引动因果反冲，心魔丛生且修为当场跌落一个大境界。`
          : '凡修行者若强行夺取凡夫气运寿元，必遭天道因果劫罚，三日内必降九霄诛心神雷，渡劫成仙之路彻底断绝。',
        category: 'constraint',
        scope,
      };
    case 'power':
    default:
      return {
        title: titleSeed ? `${titleSeed}与本源代价律` : '灵海九品序列与道伤反噬律',
        content: seed
          ? `基于“${seed}”：本门功法与力量跨阶借用必以燃烧自身精血为媒。越阶爆发三倍战力后，经脉气穴封死七日，且有三成几率造成永久性道基损伤。`
          : '修士纳气归元分凡境与超凡九品。每次跨越阶位强催禁术，气血消耗翻倍且直接损耗十年寿元，若连催三次则道基瓦解、神识泯灭。',
        category: 'power',
        scope,
      };
  }
}

// ============================================================================
// 4. 正文实体提取 Prompt
// ============================================================================

const EXTRACT_ENTITIES_SYSTEM_PROMPT = `你是一位高敏锐度的文学编辑与叙事分析专家。
请仔细阅读所提供的正文文本，从中精准提取：
1. 出场的所有人物（包括主角、配角、龙套或仅在对白中重点提及的重要角色）；
2. 出现的关键场景与地点（发生剧情的核心室内外空间、地标、秘境）。

对每一个识别出的实体，提取关键人设与环境描写，并补全跨模态 AI 生图专用英文锚点 Prompt。

输出必须严格为合法 JSON（不要添加任何 markdown 代码块包裹之外的多余废话），格式如下：
{
  "characters": [
    {
      "name": "姓名",
      "role": "protagonist" | "antagonist" | "supporting" | "minor",
      "summary": "一句话身份定位",
      "appearance": "外貌神态特征",
      "visualAnchorPrompt": "英文生图提示词",
      "personality": ["性格标签1", "性格标签2"]
    }
  ],
  "locations": [
    {
      "name": "地点名",
      "type": "landmark" | "interior" | "exterior" | "realm",
      "summary": "一句话空间概述",
      "description": "环境与氛围描写",
      "visualAnchorPrompt": "英文场景生图提示词",
      "rules": ["特殊规则或环境特征"]
    }
  ]
}`;

// ============================================================================
// 4. 执行实现函数
// ============================================================================

/**
 * AI 自动构想新人物
 */
export async function executeGenerateCharacter(input: {
  projectId: string;
  prompt?: string;
  provider?: string;
  modelId?: string;
}): Promise<CharacterProposalResult> {
  const drizzleDb = getDrizzleDb();

  // 1. 读取项目公理与已有角色列表
  const project = drizzleDb.query.projects.findFirst({
    where: eq(schema.projects.id, input.projectId),
    columns: { name: true, workspaceId: true },
  }).sync();

  const wsId = project?.workspaceId || 'default';

  const axioms = drizzleDb.query.axioms.findMany({
    where: or(
      eq(schema.axioms.projectId, input.projectId),
      and(eq(schema.axioms.workspaceId, wsId), eq(schema.axioms.scope, 'universe'))
    ),
    columns: { title: true, content: true },
  }).sync();

  const existingCharacters = drizzleDb.query.characters.findMany({
    where: or(
      eq(schema.characters.projectId, input.projectId),
      eq(schema.characters.workspaceId, wsId)
    ),
    columns: { name: true, role: true },
  }).sync();

  try {
    const provider = input.provider || 'openai';
    const auth = getProviderCallAuth(provider);
    if (!auth || (!auth.apiKey && provider !== 'ollama')) {
      const fallback = generateFallbackCharacter(input.prompt);
      return {
        proposal: fallback,
        isNew: true,
      };
    }

    const models = getPiModels();
    const model = resolvePiModel(provider, input.modelId);

    const userPrompt = [
      `【作品名称】：${project?.name || '未命名作品'}`,
      input.prompt ? `【创作者核心诉求/人设灵感】：\n${input.prompt}` : '',
      axioms.length > 0
        ? `【世界观核心法则】：\n${axioms.map((a) => `- ${a.title}: ${a.content}`).join('\n')}`
        : '',
      existingCharacters.length > 0
        ? `【已有登场角色（请避免重名，注重人物互补与戏剧冲突）】：\n${existingCharacters.map((c) => `- ${c.name} (${c.role})`).join('、')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const context = {
      systemPrompt: CHARACTER_GENERATOR_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user' as const,
          content: `请为作品设计一名具有极高辨识度与戏剧张力的全新人物：\n\n${userPrompt}`,
          timestamp: Date.now(),
        },
      ],
    };

    const response = await models.complete(model, context, {
      ...auth,
      temperature: 0.85,
    });

    const textBlock = response.content.find((b) => b.type === 'text');
    if (!textBlock || !('text' in textBlock)) {
      const fallback = generateFallbackCharacter(input.prompt);
      return { proposal: fallback, isNew: true };
    }

    const rawJson = extractJsonFromText(textBlock.text);
    const parsed = JSON.parse(rawJson) as CharacterProposalPayload;

    const disambig = checkEntityDisambiguation(
      input.projectId,
      parsed.name,
      parsed.aliases || []
    );

    return {
      proposal: parsed,
      existingMatch: disambig.match,
      isNew: !disambig.isDuplicate,
    };
  } catch (err) {
    console.warn('[EntityGenerator] LLM generate character failed, fallback:', err);
    const fallback = generateFallbackCharacter(input.prompt);
    return {
      proposal: fallback,
      isNew: true,
    };
  }
}

/**
 * AI 自动构想新场景与地点
 */
export async function executeGenerateLocation(input: {
  projectId: string;
  prompt?: string;
  provider?: string;
  modelId?: string;
}): Promise<LocationProposalResult> {
  const drizzleDb = getDrizzleDb();

  const project = drizzleDb.query.projects.findFirst({
    where: eq(schema.projects.id, input.projectId),
    columns: { name: true, workspaceId: true },
  }).sync();

  const wsId = project?.workspaceId || 'default';

  const axioms = drizzleDb.query.axioms.findMany({
    where: or(
      eq(schema.axioms.projectId, input.projectId),
      and(eq(schema.axioms.workspaceId, wsId), eq(schema.axioms.scope, 'universe'))
    ),
    columns: { title: true, content: true },
  }).sync();

  const existingLocations = drizzleDb.query.locations.findMany({
    where: or(
      eq(schema.locations.projectId, input.projectId),
      eq(schema.locations.workspaceId, wsId)
    ),
    columns: { name: true, type: true },
  }).sync();

  try {
    const provider = input.provider || 'openai';
    const auth = getProviderCallAuth(provider);
    if (!auth || (!auth.apiKey && provider !== 'ollama')) {
      const fallback = generateFallbackLocation(input.prompt);
      return {
        proposal: fallback,
        isNew: true,
      };
    }

    const models = getPiModels();
    const model = resolvePiModel(provider, input.modelId);

    const userPrompt = [
      `【作品名称】：${project?.name || '未命名作品'}`,
      input.prompt ? `【创作者核心诉求/场景设想】：\n${input.prompt}` : '',
      axioms.length > 0
        ? `【世界观法则约束】：\n${axioms.map((a) => `- ${a.title}: ${a.content}`).join('\n')}`
        : '',
      existingLocations.length > 0
        ? `【已有场景地点（请避免重名，拓展未知地理疆界）】：\n${existingLocations.map((l) => `- ${l.name} (${l.type})`).join('、')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const context = {
      systemPrompt: LOCATION_GENERATOR_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user' as const,
          content: `请为作品构想一个兼具感官深度与叙事张力的全新场景空间：\n\n${userPrompt}`,
          timestamp: Date.now(),
        },
      ],
    };

    const response = await models.complete(model, context, {
      ...auth,
      temperature: 0.85,
    });

    const textBlock = response.content.find((b) => b.type === 'text');
    if (!textBlock || !('text' in textBlock)) {
      const fallback = generateFallbackLocation(input.prompt);
      return { proposal: fallback, isNew: true };
    }

    const rawJson = extractJsonFromText(textBlock.text);
    const parsed = JSON.parse(rawJson) as LocationProposalPayload;

    const disambig = checkLocationDisambiguation(input.projectId, parsed.name);

    return {
      proposal: parsed,
      existingMatch: disambig.match,
      isNew: !disambig.isDuplicate,
    };
  } catch (err) {
    console.warn('[EntityGenerator] LLM generate location failed, fallback:', err);
    const fallback = generateFallbackLocation(input.prompt);
    return {
      proposal: fallback,
      isNew: true,
    };
  }
}

/**
 * AI 自动构想世界观公理与法则设定
 */
export async function executeGenerateAxiom(input: {
  projectId: string;
  prompt?: string;
  category?: AxiomCategory;
  scope?: 'universe' | 'project';
  provider?: string;
  modelId?: string;
}): Promise<AxiomProposalResult> {
  const drizzleDb = getDrizzleDb();
  const category: AxiomCategory = input.category || 'power';
  const scope: 'universe' | 'project' = input.scope || 'project';

  const project = drizzleDb.query.projects.findFirst({
    where: eq(schema.projects.id, input.projectId),
    columns: { name: true, workspaceId: true },
  }).sync();

  const wsId = project?.workspaceId || 'default';

  const existingAxioms = drizzleDb.query.axioms.findMany({
    where: or(
      eq(schema.axioms.projectId, input.projectId),
      and(eq(schema.axioms.workspaceId, wsId), eq(schema.axioms.scope, 'universe'))
    ),
    columns: { title: true, content: true, category: true },
  }).sync();

  try {
    const provider = input.provider || 'openai';
    const auth = getProviderCallAuth(provider);
    if (!auth || (!auth.apiKey && provider !== 'ollama')) {
      const fallback = generateFallbackAxiom(input.prompt, category, scope);
      return {
        proposal: fallback,
        isNew: true,
      };
    }

    const models = getPiModels();
    const model = resolvePiModel(provider, input.modelId);

    const userPrompt = [
      `【作品名称】：${project?.name || '未命名作品'}`,
      `【设定类别需求】：${category} (${CATEGORY_LABEL_MAP[category] || category})`,
      input.prompt ? `【创作者核心诉求/初步草案】：\n${input.prompt}` : '',
      existingAxioms.length > 0
        ? `【已有世界观设定（请避免逻辑冲突与吃书，保持体系互补）：\n${existingAxioms.map((a) => `- [${a.category}] ${a.title}: ${a.content}`).join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const context = {
      systemPrompt: AXIOM_GENERATOR_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user' as const,
          content: `请为当前作品推演一条逻辑严谨、机制鲜明且具备代价反噬的世界观公理法则：\n\n${userPrompt}`,
          timestamp: Date.now(),
        },
      ],
    };

    const response = await models.complete(model, context, {
      ...auth,
      temperature: 0.8,
    });

    const textBlock = response.content.find((b) => b.type === 'text');
    if (!textBlock || !('text' in textBlock)) {
      const fallback = generateFallbackAxiom(input.prompt, category, scope);
      return { proposal: fallback, isNew: true };
    }

    const rawJson = extractJsonFromText(textBlock.text);
    const parsed = JSON.parse(rawJson) as AxiomProposalPayload;
    if (!parsed.category) parsed.category = category;
    if (!parsed.scope) parsed.scope = scope;

    const disambig = checkAxiomDisambiguation(input.projectId, parsed.title);

    return {
      proposal: parsed,
      existingMatch: disambig.match,
      isNew: !disambig.isDuplicate,
    };
  } catch (err) {
    console.warn('[EntityGenerator] LLM generate axiom failed, fallback:', err);
    const fallback = generateFallbackAxiom(input.prompt, category, scope);
    return {
      proposal: fallback,
      isNew: true,
    };
  }
}

/**
 * 从正文批量提取人物与场景实体
 */
export async function executeExtractEntities(input: {
  projectId: string;
  text: string;
  provider?: string;
  modelId?: string;
}): Promise<ExtractedEntitiesResult> {
  const drizzleDb = getDrizzleDb();

  const existingCharacters = drizzleDb.query.characters.findMany({
    where: eq(schema.characters.projectId, input.projectId),
    columns: { id: true, name: true, aliases: true },
  }).sync();

  const existingLocations = drizzleDb.query.locations.findMany({
    where: eq(schema.locations.projectId, input.projectId),
    columns: { id: true, name: true },
  }).sync();

  // 若文本过长，截取前 4000 字以防超出分析预算
  const cleanText = input.text.slice(0, 4000);

  try {
    const provider = input.provider || 'openai';
    const auth = getProviderCallAuth(provider);

    if (!auth || (!auth.apiKey && provider !== 'ollama')) {
      // 离线/无网络情况下的启发式规则提取
      return extractEntitiesByHeuristics(cleanText, existingCharacters, existingLocations);
    }

    const models = getPiModels();
    const model = resolvePiModel(provider, input.modelId);

    const context = {
      systemPrompt: EXTRACT_ENTITIES_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user' as const,
          content: `请深度分析以下正文，提取出场的人物与场景，并输出结构化 JSON：\n\n${cleanText}`,
          timestamp: Date.now(),
        },
      ],
    };

    const response = await models.complete(model, context, {
      ...auth,
      temperature: 0.3,
    });

    const textBlock = response.content.find((b) => b.type === 'text');
    if (!textBlock || !('text' in textBlock)) {
      return extractEntitiesByHeuristics(cleanText, existingCharacters, existingLocations);
    }

    const rawJson = extractJsonFromText(textBlock.text);
    const parsed = JSON.parse(rawJson) as {
      characters?: any[];
      locations?: any[];
    };

    const characters: ExtractedEntitiesResult['characters'] = (parsed.characters || []).map((c) => {
      const match = checkEntityDisambiguation(input.projectId, c.name, c.aliases || []);
      return {
        name: c.name,
        role: c.role || 'supporting',
        summary: c.summary || '',
        appearance: c.appearance || '',
        visualAnchorPrompt: c.visualAnchorPrompt || '',
        personality: Array.isArray(c.personality) ? c.personality : [],
        isExisting: match.isDuplicate,
        existingId: match.match?.id,
      };
    });

    const locations: ExtractedEntitiesResult['locations'] = (parsed.locations || []).map((l) => {
      const match = checkLocationDisambiguation(input.projectId, l.name);
      return {
        name: l.name,
        type: (l.type as LocationType) || 'landmark',
        summary: l.summary || '',
        description: l.description || '',
        visualAnchorPrompt: l.visualAnchorPrompt || '',
        rules: Array.isArray(l.rules) ? l.rules : [],
        isExisting: match.isDuplicate,
        existingId: match.match?.id,
      };
    });

    return { characters, locations };
  } catch (err) {
    console.warn('[EntityGenerator] LLM extract entities failed, fallback to heuristics:', err);
    return extractEntitiesByHeuristics(cleanText, existingCharacters, existingLocations);
  }
}

/**
 * 启发式规则实体提取（保底）
 */
function extractEntitiesByHeuristics(
  text: string,
  existingChars: Array<{ id: string; name: string; aliases: string }>,
  existingLocs: Array<{ id: string; name: string }>
): ExtractedEntitiesResult {
  const characters: ExtractedEntitiesResult['characters'] = [];
  const locations: ExtractedEntitiesResult['locations'] = [];

  // 1. 比对已有角色是否在文本中被提及
  for (const char of existingChars) {
    if (text.includes(char.name)) {
      characters.push({
        name: char.name,
        role: 'supporting',
        summary: '已有出场角色',
        appearance: '',
        visualAnchorPrompt: '',
        personality: [],
        isExisting: true,
        existingId: char.id,
      });
    }
  }

  // 2. 比对已有场景
  for (const loc of existingLocs) {
    if (text.includes(loc.name)) {
      locations.push({
        name: loc.name,
        type: 'landmark',
        summary: '已有场景地点',
        description: '',
        visualAnchorPrompt: '',
        rules: [],
        isExisting: true,
        existingId: loc.id,
      });
    }
  }

  return { characters, locations };
}
