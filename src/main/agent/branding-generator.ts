// ============================================================================
// Archilore — 书名、简介文案与章节标题智能生成引擎
// 提供商业网文与文学多流派（爆款爽文、正剧史诗、悬疑新潮、诗意白描）命名与黄金钩子提炼
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import type {
  GenerateBrandingInput,
  GenerateBrandingOutput,
  BookBrandingCandidate,
  GenerateChapterTitlesInput,
  GenerateChapterTitlesOutput,
  ChapterTitleCandidate,
} from '@shared/types/index.js';
import { getPiModels, resolvePiModel, getProviderCallAuth } from './llm-client.js';

// ============================================================================
// 1. 书名与文案简介 Prompt & 规则
// ============================================================================

const BRANDING_SYSTEM_PROMPT = `你是一位深谙网文商业逻辑、图书出版与剧本宣发的金牌策划总编。
请根据作者提供的主题脑洞、世界观公理与题材方向，生成 4 到 6 组具有极高吸引力、流派鲜明且风格各异的书名与宣传简介方案。

风格分类需涵盖：
1. 【爆款爽感流】：字数适中，主打核心反差、金手指或压迫感逆袭，极具点击欲望；
2. 【史诗正剧流】：大气磅礴，意象深沉，突出世界格局与命运抗争；
3. 【悬疑隐秘流】：留白设扣，带有一丝惊悚、未知与诡谲危机；
4. 【新潮轻小说/脑洞流】：趣味反差，视角独特，节奏欢快。

返回要求：
严格返回合法的 JSON 对象，不要包含 markdown 代码块包裹之外的多余废话：
{
  "candidates": [
    {
      "id": "b-1",
      "title": "书名",
      "logline": "一句话核心爽点/吸睛黄金钩子（20~35字）",
      "synopsis": "完整宣传简介（100~200字，分段清晰，涵盖核心危机、金手指/看点、追读悬念）",
      "style": "爆款爽感 / 史诗正剧 / 悬疑惊悚 / 脑洞反差",
      "tags": ["穿越", "无敌", "克苏鲁", "种田"]
    }
  ]
}`;

// 离线/降级启发式书名与简介模板
function generateFallbackBranding(input: GenerateBrandingInput): GenerateBrandingOutput {
  const seed = (input.idea || input.currentName || '神秘世界').slice(0, 20);
  const genre = input.genre || '奇幻冒险';

  const candidates: BookBrandingCandidate[] = [
    {
      id: `fallback-b-1-${uuidv4().slice(0, 6)}`,
      title: input.currentName && input.currentName !== '未命名小说' && input.currentName !== '未命名作品'
        ? `${input.currentName}：神级觉醒`
        : `全球异变：从${seed.slice(0, 4) || '废土'}开始神级推演`,
      logline: '当旧世界法则崩塌，他手握唯一的禁忌底牌，以凡人之躯逆伐诸神。',
      synopsis: `天地大劫骤降，规则重写，整座世界沦为未知存在的猎场。\n\n意外觉醒古老推演能力的少年，在死亡边缘截获了第一缕神性法则。面对强权垄断与不可名状的窥视，他步步为营，以微末之身撬动崩坏的世界天平！`,
      style: '爆款爽感流',
      tags: [genre, '杀伐果断', '神级推演', '逆袭破局'],
    },
    {
      id: `fallback-b-2-${uuidv4().slice(0, 6)}`,
      title: `星火纪元：${seed.slice(0, 5) || '深渊'}彼岸`,
      logline: '星海寂灭前夕，最后的守火人点亮了刺破长夜的第一柄审判之刃。',
      synopsis: `这是一曲关于宿命与抗争的长夜史诗。文明的余晖行将熄灭，三大帝国在废墟前尔虞我诈，古老的禁制正在无声瓦解。\n\n身负罪血之名的孤独行者，从荒原边境重返风暴核心。这一路，他将踏碎权贵编织的谎言，重铸属于凡人的不朽纪元！`,
      style: '史诗正剧流',
      tags: [genre, '群像权谋', '宿命史诗', '世界观宏大'],
    },
    {
      id: `fallback-b-3-${uuidv4().slice(0, 6)}`,
      title: `不可名状之境：第${Math.floor(Math.random() * 7 + 1)}类秘辛`,
      logline: '不要直视深渊，除非你已经成为了深渊本身。',
      synopsis: `看似平静的都市阴影下，理智的界限正被悄然侵蚀。午夜走廊中回荡的滴答声、镜中多出的倒影……\n\n调查员手持沾染血迹的笔记，每翻开一页，都在逼近那个足以颠覆全人类认知的终极疯狂。`,
      style: '悬疑隐秘流',
      tags: [genre, '克苏鲁', '智斗解谜', '悬疑反转'],
    },
    {
      id: `fallback-b-4-${uuidv4().slice(0, 6)}`,
      title: `我在${seed.slice(0, 4) || '异界'}打造至高天庭`,
      logline: '开局一座破道观，信徒全是大反派？',
      synopsis: `穿越成为人人喊打的没落宗门之主，宗门上下全是各路惹祸精。\n\n本想低调种田苟到大结局，奈何随便指点的一句话，在弟子眼里竟是无上大道真解！一不小心，竟把整个修真界卷成了诸天第一圣地！`,
      style: '脑洞反差流',
      tags: [genre, '轻松搞笑', '反差萌', '宗门建设'],
    },
  ];

  return { candidates };
}

// ============================================================================
// 2. 章节标题 Prompt & 规则
// ============================================================================

const CHAPTER_TITLE_SYSTEM_PROMPT = `你是一位网文长篇小说资深编辑与起名大师。
请根据作者提供的本章最新正文片段、章节梗概与全书背景，提炼并生成 5 个抓人眼球、节奏鲜明且风格各异的章节标题。

命名风格必须涵盖：
1. 【四字成语/对仗工整】：如《剑出青冥》、《风起微澜》、《暗流汹涌》
2. 【高潮戏剧冲突】：如《背叛者的终局》、《谁动了禁忌之门》、《第一张底牌》
3. 【悬念断章留钩】：如《门外的呼吸声》、《致命倒计时》、《未拆封的密信》
4. 【动作白描/名场面】：如《这一刀，斩断因果》、《掌心雷动，夜斩妖王》
5. 【诗意留白/意象沉浸】：如《落雪无声听惊雷》、《风过长生殿》

返回要求：
严格返回合法的 JSON 对象，不要包含 markdown 代码块之外的废话：
{
  "candidates": [
    {
      "id": "t-1",
      "title": "章节标题（4~10字，可包含或不包含第X章，词句抓人）",
      "style": "四字对仗 / 戏剧冲突 / 悬念留钩 / 动作场面 / 诗意意象",
      "rationale": "简短阐述该标题的起名巧思与剧情契合点（20字以内）"
    }
  ]
}`;

// 离线/降级章节标题提取器
function generateFallbackChapterTitles(input: GenerateChapterTitlesInput): GenerateChapterTitlesOutput {
  const text = (input.chapterText || input.chapterSummary || '').trim();
  const titlePrefix = input.currentTitle?.match(/^第[一二三四五六七八九十百千万0-9]+[章节卷回]?/)?.[0] || '';

  // 提取正文高频动作/意象词
  const keywords: string[] = [];
  const matches = text.match(/(刀|剑|雷|火|血|夜|雨|杀|战|风|影|雪|令|琴|符|塔|门|瞳|镜|痕|碑)/g) || [];
  const uniqueChars = Array.from(new Set(matches)).slice(0, 4);
  const core = uniqueChars.join('') || '风云';

  const candidates: ChapterTitleCandidate[] = [
    {
      id: `fallback-t-1-${uuidv4().slice(0, 6)}`,
      title: titlePrefix ? `${titlePrefix} 剑破虚空，寒芒裂夜` : '剑破虚空，寒芒裂夜',
      style: '四字对仗',
      rationale: '突出凌厉的战斗张力与视觉冲击感',
    },
    {
      id: `fallback-t-2-${uuidv4().slice(0, 6)}`,
      title: titlePrefix ? `${titlePrefix} 局中之局，谁为弃子` : '局中之局，谁为弃子',
      style: '戏剧冲突',
      rationale: '暗示人物背叛或信息差反转',
    },
    {
      id: `fallback-t-3-${uuidv4().slice(0, 6)}`,
      title: titlePrefix ? `${titlePrefix} 门缝下的最后一封信` : '门缝下的最后一封信',
      style: '悬念留钩',
      rationale: '营造章末追读期待感，紧扣伏笔',
    },
    {
      id: `fallback-t-4-${uuidv4().slice(0, 6)}`,
      title: titlePrefix ? `${titlePrefix} 这一刀，斩断因果！` : '这一刀，斩断因果！',
      style: '动作场面',
      rationale: '高潮宣泄，极具爆发力与爽感',
    },
    {
      id: `fallback-t-5-${uuidv4().slice(0, 6)}`,
      title: titlePrefix ? `${titlePrefix} 霜雪落尽，故人长绝` : '霜雪落尽，故人长绝',
      style: '诗意意象',
      rationale: '渲染落寞氛围与人物情感羁绊',
    },
  ];

  return { candidates };
}

// ============================================================================
// 3. 核心对外执行函数
// ============================================================================

/**
 * 智能生成书名与文案简介
 */
export async function executeGenerateBranding(
  input: GenerateBrandingInput
): Promise<GenerateBrandingOutput> {
  const provider = input.provider || 'zai-coding-cn';
  const modelId = input.modelId;

  try {
    const auth = getProviderCallAuth(provider);
    if (!auth || !auth.apiKey) {
      return generateFallbackBranding(input);
    }

    const models = getPiModels();
    const model = resolvePiModel(provider, modelId);

    const userPrompt = [
      input.idea ? `【故事核心设想/脑洞】：\n${input.idea}` : '',
      input.currentName ? `【当前暂定书名】：${input.currentName}` : '',
      input.currentDescription ? `【现有描述】：${input.currentDescription}` : '',
      input.genre ? `【题材流派】：${input.genre}` : '',
      input.axioms && input.axioms.length > 0
        ? `【世界观核心公理】：\n${input.axioms.map((a) => `- ${a.title}: ${a.content}`).join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const context = {
      systemPrompt: BRANDING_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user' as const,
          content: `请为以下创作构思推演 4~6 组高爆款属性的书名与简介：\n\n${userPrompt || '请构思一部具有创新设定与爽快节奏的长篇网络小说'}`,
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
      return generateFallbackBranding(input);
    }

    const rawJson = textBlock.text
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/\s*```$/i, '');

    const parsed = JSON.parse(rawJson) as GenerateBrandingOutput;
    if (parsed.candidates && Array.isArray(parsed.candidates) && parsed.candidates.length > 0) {
      return parsed;
    }
    return generateFallbackBranding(input);
  } catch (err) {
    console.warn('[BrandingGenerator] LLM failed, using fallback rules:', err);
    return generateFallbackBranding(input);
  }
}

/**
 * 智能生成章节标题
 */
export async function executeGenerateChapterTitles(
  input: GenerateChapterTitlesInput
): Promise<GenerateChapterTitlesOutput> {
  const provider = input.provider || 'zai-coding-cn';
  const modelId = input.modelId;

  try {
    const auth = getProviderCallAuth(provider);
    if (!auth || !auth.apiKey) {
      return generateFallbackChapterTitles(input);
    }

    const models = getPiModels();
    const model = resolvePiModel(provider, modelId);

    // 提取正文精华（前 1200 字 + 后 800 字）
    const fullText = (input.chapterText || input.chapterSummary || '').trim();
    let excerpt = fullText;
    if (fullText.length > 2000) {
      excerpt = `${fullText.slice(0, 1200)}\n\n……【中略】……\n\n${fullText.slice(-800)}`;
    }

    const userPrompt = [
      input.bookName ? `【所属作品】：${input.bookName}` : '',
      input.volumeTitle ? `【所属卷名】：${input.volumeTitle}` : '',
      input.currentTitle ? `【当前章节原名】：${input.currentTitle}` : '',
      `【本章正文内容摘选】：\n"${excerpt || '（章节正在草拟中，请构思经典有吸引力的章节名）'}"`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const context = {
      systemPrompt: CHAPTER_TITLE_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user' as const,
          content: `请为本章节拟定 5 组不同风格的吸睛章节标题：\n\n${userPrompt}`,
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
      return generateFallbackChapterTitles(input);
    }

    const rawJson = textBlock.text
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/\s*```$/i, '');

    const parsed = JSON.parse(rawJson) as GenerateChapterTitlesOutput;
    if (parsed.candidates && Array.isArray(parsed.candidates) && parsed.candidates.length > 0) {
      return parsed;
    }
    return generateFallbackChapterTitles(input);
  } catch (err) {
    console.warn('[ChapterTitleGenerator] LLM failed, using fallback rules:', err);
    return generateFallbackChapterTitles(input);
  }
}
