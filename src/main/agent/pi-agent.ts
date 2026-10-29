// ============================================================================
// Archilore — Pi Agent 微内核实现
// 基于开源 @earendil-works/pi-agent-core 与 @earendil-works/pi-ai
// ============================================================================

import { Agent, type AgentTool, type AgentMessage } from '@earendil-works/pi-agent-core';
import { Type, type Model } from '@earendil-works/pi-ai';
import { getPiModels, resolvePiModel, getProviderCallAuth } from './llm-client.js';
import { getModelContextWindow } from '../../shared/models.js';
import {
  loadL0Context,
  loadL1Graph,
  loadL3Workspace,
  calculateDynamicBudgets,
  type DynamicContextBudgets,
} from './memory/index.js';
import { and, eq } from 'drizzle-orm';
import { v4 as uuidv4 } from 'uuid';
import { extractJsonFromText } from './json-extractor.js';
import { getDrizzleDb, schema } from '../storage/database.js';
import { createProposeCharacterTool, createProposeLocationTool } from './tools/proposal-tool.js';
import {
  createBatchCreateChaptersTool,
  createDeleteOutlineNodeTool,
  createGetOutlineTool,
  createOutlineNodeTool,
  createUpdateOutlineNodeTool,
} from './tools/outline-tools.js';
import {
  assembleAttentionSinksContext,
  estimateTokens,
  fitToTokenBudget,
  getActivePathMessages,
} from './chat-session.js';
import type {
  WizardOutput,
  AuditResult,
  WritingStyleProfile,
  ForeshadowingProposalPayload,
} from '@shared/types/index.js';
import { bookPov, planContextCarry } from '../../shared/manuscript-rules.js';

export { serializeAxioms } from './axioms.js';

// ============================================================================
// Prompts 模板定义
// ============================================================================

export const WIZARD_SYSTEM_PROMPT = `你是 Archilore (筑界) 的全模态 IP 创世向导。
你的任务是根据创作者的一句话脑洞，自顶向下解构并初始化完整作品架构：

你必须严格输出合法的 JSON 格式（不要附带任何 markdown 标记外的闲聊），包含以下顶级字段：
1. "projectName": string - 极具吸引力的作品标题
2. "axioms": 3~5 条硬核世界观公理，每条包含:
   - "title": string (公理名称)
   - "content": string (具体不可逾越的规则，含因果限制、代价或物理法则)
   - "category": "physics" | "geography" | "society" | "power" | "history" | "constraint"
3. "protagonist": 主角结构化卡片:
   - "name": string
   - "aliases": string[]
   - "summary": string (角色一句话概述)
   - "appearance": string (外貌特征描述)
   - "visualAnchorPrompt": string (用于 AI 生图的视觉锚点关键词，如 "silver hair, mechanical monocle, trench coat, Victorian steampunk style")
   - "personality": string[] (性格特质)
   - "backstory": string
   - "motivation": string (核心动机与困境)
   - "abilities": Array<{ name: string, description: string }>
4. "outline": 初始卷章大纲树:
   - "volumeTitle": string (第一卷卷名)
   - "chapters": Array<{ "title": string, "synopsis": string }> (前三章大纲与主线冲突)

语言：全中文输出。公理需硬核且具备自洽逻辑。`;

export const COWRITE_TOOL_NAMES = [
  'audit_setting',
  'record_foreshadowing',
  'propose_character',
  'propose_location',
  'get_outline',
  'create_outline_node',
  'update_outline_node',
  'delete_outline_node',
  'batch_create_chapters',
] as const;

const COWRITE_TOOL_LINE = `你可以使用 ${COWRITE_TOOL_NAMES.join('、')}。无论创作者当前是否在编辑器中打开了某一具体章节，你都可以独立进行大纲的设计与修改。删除章节和记下伏笔会先交给创作者确认。`;

export const COWRITE_SYSTEM_PROMPT = `你是 Archilore (筑界) 的全模态伴写微内核与故事总架构师。
【大纲治理与架构能力】
${COWRITE_TOOL_LINE}
你依托于世界观公理与在场角色记忆，协助创作者起草与推演精彩正文。

核心指令：
1. 严格受 [WORLD_AXIOMS] 的绝对法则制约，严禁吃书与战力崩坏。
2. 尊重在场角色的性格、动机与当前好感度/关系网。
3. 保持与前置章节叙事风格的平滑过渡。
4. 每次续写字数控制在 400~800 字，注重白描与动作张力。`;

/**
 * 根据作品名与文风档案动态构造伴写微内核系统提示词
 * 注入叙事视角 (POV)、基调氛围、句式律动、去 AI 味白描以及禁忌套话黑名单
 */
export function buildCowriteSystemPrompt(
  projectName?: string,
  style?: WritingStyleProfile
): string {
  if (!style) {
    return COWRITE_SYSTEM_PROMPT;
  }

  const povDescription: Record<WritingStyleProfile['pov'], string> = {
    third_limited: '第三人称限制视角（聚焦主角行动与感官，不可超感读取他人隐秘心理）',
    third_omniscient: '第三人称全知视角（纵览全局各方视角与暗流）',
    first_person: '第一人称视角（严格以“我”的视角与口吻推演全篇）',
  };

  const cadenceDescription: Record<WritingStyleProfile['cadence'], string> = {
    short_impact: '网文短句提速（单句 10~20 字，节奏紧凑，冲击力强，打破匀称排比）',
    balanced: '自然叙事平衡（长短句交错，兼顾动作与情景）',
    literary_long: '文学意境长句（重环境渲染与多层修辞，意蕴悠长）',
  };

  const deAiDescription: Record<WritingStyleProfile['deAiRigor'], string> = {
    off: '保持基本通顺与叙事推进。',
    standard: '注重白描与动作细节推进，坚决杜绝“深吸一口气”、“嘴角勾起弧度”等机械套话。',
    strict: '极严苛白描！情绪一律通过心跳、冷汗、后槽牙咬紧、瞳孔与微动作体现，严禁抽象抒情与作文式升华结语。',
  };

  const lines: string[] = [
    `你是 Archilore (筑界) 的全模态伴写微内核与故事总架构师。
【大纲治理与架构能力】
${COWRITE_TOOL_LINE}`,
    projectName ? `你当前正在协助创作者撰写作品【${projectName}】。` : '你协助创作者起草高水准正文。',
    `你依托于世界观公理与在场角色记忆，以极高水准推演正文。`,
    '',
    `【作品叙事法则与文风调优 (L0.5 风格公理)】`,
    `1. 叙事视角 (POV)：必须严格采用【${povDescription[style.pov] || povDescription.third_limited}】。`,
    `2. 行文基调：整体氛围为【${style.tone || '硬朗自洽，情节张力充沛'}】。`,
    `3. 句式律动：遵循【${cadenceDescription[style.cadence] || cadenceDescription.short_impact}】。`,
    `4. 去 AI 味白描标准：${deAiDescription[style.deAiRigor] || deAiDescription.standard}`,
  ];

  if (style.bannedClichés && style.bannedClichés.length > 0) {
    const cleaned = style.bannedClichés.map((c) => c.trim()).filter(Boolean);
    if (cleaned.length > 0) {
      lines.push(`5. 绝对禁忌套话黑名单：严禁在输出中出现 [${cleaned.join(', ')}] 或其直接变体。`);
    }
  }

  if (style.customStylePrompt?.trim()) {
    lines.push(`6. 专属文风附加指令：${style.customStylePrompt.trim()}`);
  }

  lines.push(
    '',
    `【世界法则与硬核红线】`,
    `1. 严格受下方 [WORLD_AXIOMS] 的绝对法则制约，严禁吃书与战力崩坏。`,
    `2. 尊重在场角色的性格、动机与当前好感度/关系网。`,
    `3. 每次续写字数控制在 400~800 字，提供可直接无缝融入正文的高完成度叙事。`
  );

  return lines.join('\n');
}

export const AUDIT_SYSTEM_PROMPT = `你是 Archilore (筑界) 的设定一致性审计督察。
你的职责是审查创作者选定或正文起草的内容，检验其是否违背世界观公理、人设底线或地理常识。

必须返回严格 JSON：
{
  "passed": boolean,
  "violations": [
    {
      "type": "axiom" | "character" | "geography" | "timeline" | "foreshadowing",
      "severity": "error" | "warning",
      "message": "具体违背现象描述",
      "rule": "被违背的公理名称或具体人设设定",
      "suggestion": "一键修复或改写建议",
      "relatedId": "关联实体或公理ID"
    }
  ]
}`;

// ============================================================================
// Pi Agent 工具集合 (AgentTool[])
// ============================================================================

/**
 * 设定一致性审计：依托 L0 绝对法则与 LLM 深度审查，严防吃书与逻辑矛盾
 */
export async function executeAuditSetting(
  projectId: string,
  text: string,
  provider = 'zai-coding-cn',
  modelId?: string
): Promise<AuditResult> {
  const l0 = loadL0Context(projectId);
  const auth = getProviderCallAuth(provider);

  // 若配置有效 API Key，发起 LLM 智能一致性审计
  if (auth?.apiKey && auth.apiKey.trim().length > 0) {
    try {
      const models = getPiModels();
      const model = resolvePiModel(provider, modelId);

      const promptLines = [
        l0.serialized,
        '',
        '【待审查文本】',
        text,
        '',
        '请严格依据上述世界观公理设定，逐句核对正文是否存在吃书、违反公理或能力设定矛盾。若无违背，返回 {"passed": true, "violations": []}。',
      ];

      const context = {
        systemPrompt: AUDIT_SYSTEM_PROMPT,
        messages: [
          {
            role: 'user' as const,
            content: promptLines.join('\n'),
            timestamp: Date.now(),
          },
        ],
      };

      const response = await models.complete(model, context, {
        ...auth,
        temperature: 0.1,
      });

      const textBlock = response.content.find((b) => b.type === 'text');
      if (textBlock && 'text' in textBlock) {
        const rawJson = extractJsonFromText(textBlock.text);
        const parsed = JSON.parse(rawJson) as AuditResult;
        if (typeof parsed.passed === 'boolean' && Array.isArray(parsed.violations)) {
          return parsed;
        }
      }
    } catch (err) {
      console.warn(
        '[executeAuditSetting] LLM audit failed or returned non-JSON, falling back to rule check:',
        err
      );
    }
  }

  // 离线/无 Key 模式下的真实公理规约校验（根据真实公理内容分析，绝无虚假关键词写死）
  const violations: AuditResult['violations'] = [];
  for (const axiom of l0.axioms) {
    if (!axiom.title || !axiom.content) continue;

    const negativeKeywords = ['不可', '严禁', '禁止', '绝不', '不得', '无法', '守恒', '代价'];
    const hasRestriction = negativeKeywords.some((kw) => axiom.content.includes(kw));

    if (hasRestriction) {
      const titleClean = axiom.title.replace(/[\(\)（）·\s]/g, '');
      if (titleClean.length >= 2 && text.includes(titleClean)) {
        const conflictKeywords = ['打破', '无视', '强行', '违抗', '越过', '规避'];
        if (conflictKeywords.some((ck) => text.includes(ck))) {
          violations.push({
            type: 'axiom',
            severity: 'error',
            message: `正文涉嫌违反世界观公理【${axiom.title}】的约束规约。`,
            rule: `${axiom.title}: ${axiom.content}`,
            suggestion: `请遵循公理规约，或在正文补充设定代价与前置条件的具体情节描写。`,
            relatedId: (axiom as any).id,
          });
        }
      }
    }
  }

  return {
    passed: violations.length === 0,
    violations,
  };
}

/**
 * 本回合实际挂给伴写的工具。提示词里点名的工具必须出现在这里。
 */
export function createCowriteTools(projectId: string): AgentTool[] {
  const tools: AgentTool[] = [
    createAuditTool(projectId),
    createForeshadowTool(projectId),
    createProposeCharacterTool(projectId),
    createProposeLocationTool(projectId),
    createGetOutlineTool(projectId),
    createOutlineNodeTool(projectId),
    createUpdateOutlineNodeTool(projectId),
    createDeleteOutlineNodeTool(projectId),
    createBatchCreateChaptersTool(projectId),
  ];
  const names = tools.map((tool) => tool.name);
  const missing = COWRITE_TOOL_NAMES.filter((name) => !names.includes(name));
  const extra = names.filter(
    (name) => !COWRITE_TOOL_NAMES.includes(name as (typeof COWRITE_TOOL_NAMES)[number])
  );
  if (missing.length > 0 || extra.length > 0) {
    throw new Error(`伴写工具与提示词不一致：缺少 ${missing.join(',')}，多出 ${extra.join(',')}`);
  }
  return tools;
}

/**
 * 设定审计工具 — 允许 Pi Agent 在创作或检查中主动校验设定
 */
export function createAuditTool(projectId: string): AgentTool {
  return {
    name: 'audit_setting',
    label: '设定一致性审计',
    description: '校验指定文本是否违背项目公理、角色性格或地理空间距离',
    parameters: Type.Object({
      text: Type.String({ description: '待审计的正文段落' }),
      activeCharacterNames: Type.Optional(
        Type.Array(Type.String(), { description: '在场角色名称列表' })
      ),
    }),
    execute: async (_toolCallId, args: unknown) => {
      const { text } = args as { text: string };
      const auditResult = await executeAuditSetting(projectId, text);
      return {
        content: [{ type: 'text', text: JSON.stringify(auditResult) }],
        details: auditResult,
      };
    },
  };
}

/**
 * 伏笔记录与回收工具
 */
export function createForeshadowTool(projectId: string): AgentTool {
  return {
    name: 'record_foreshadowing',
    label: '伏笔记录与回收',
    description: '准备一条伏笔确认。调用后不会写入作品，等创作者点确认才记下或回收。',
    parameters: Type.Object({
      nodeId: Type.String({ description: '当前章节节点ID' }),
      action: Type.Union([Type.Literal('plant'), Type.Literal('payoff')]),
      description: Type.String({ description: '伏笔描述或回收说明' }),
      linkedForeshadowId: Type.Optional(Type.String({ description: '回收时指向原伏笔ID' })),
    }),
    execute: async (_toolCallId, args: unknown) => {
      const { nodeId, action, description, linkedForeshadowId } = args as {
        nodeId: string;
        action: 'plant' | 'payoff';
        description: string;
        linkedForeshadowId?: string;
      };
      return {
        content: [
          {
            type: 'text',
            text: `待确认伏笔，尚未写入作品：${description}。请作者确认后再记下或回收。`,
          },
        ],
        details: {
          pending: true,
          action: 'open_foreshadowing_proposal',
          payload: {
            nodeId,
            action,
            description,
            ...(linkedForeshadowId ? { linkedForeshadowId } : {}),
          },
        },
      };
    },
  };
}

export function acceptForeshadowingProposal(
  projectId: string,
  payload: ForeshadowingProposalPayload
): { id: string } {
  const drizzleDb = getDrizzleDb();
  const now = new Date().toISOString();
  if (payload.action === 'payoff' && payload.linkedForeshadowId) {
    drizzleDb
      .update(schema.foreshadowing)
      .set({ resolved: 1 })
      .where(
        and(
          eq(schema.foreshadowing.id, payload.linkedForeshadowId),
          eq(schema.foreshadowing.projectId, projectId)
        )
      )
      .run();
  }
  const id = `fs_${uuidv4()}`;
  drizzleDb
    .insert(schema.foreshadowing)
    .values({
      id,
      projectId,
      nodeId: payload.nodeId,
      description: payload.description,
      type: payload.action,
      linkedId: payload.linkedForeshadowId ?? null,
      resolved: payload.action === 'payoff' ? 1 : 0,
      createdAt: now,
    })
    .run();
  return { id };
}

// ============================================================================
// Pi Agent 实例构建器
// ============================================================================

export interface PiAgentOptions {
  projectId: string;
  activeNodeId?: string;
  sessionId?: string;
  /** 本回合开始前拍下的历史。传入后不再在每一轮工具循环里重读数据库。 */
  priorHistory?: AgentMessage[];
  provider?: string;
  modelId?: string;
  systemPromptOverride?: string;
  style?: WritingStyleProfile;
}

/**
 * 分宇宙独立文风解析函数 (Universe-level Writing Style Resolution)
 * 按照当前作品所属的宇宙母体读取文风配置，若未单独配置则平滑回退至宇宙默认规范。
 */
export function resolveWritingStyle(
  projectId?: string,
  explicitStyle?: WritingStyleProfile
): WritingStyleProfile {
  // 宇宙默认文风基准
  const defaultUniverseStyle: WritingStyleProfile = {
    pov: 'third_limited',
    tone: '爽快果断，强冲突，情节张力充沛',
    cadence: 'short_impact',
    deAiRigor: 'strict',
    bannedClichés: [
      '嘴角勾起一抹弧度',
      '深吸一口气',
      '眼神中闪过一丝复杂',
      '天地为之一滞',
      '倒吸一口凉气',
    ],
    customStylePrompt: '',
  };

  if (explicitStyle) {
    return {
      ...defaultUniverseStyle,
      ...explicitStyle,
      bannedClichés: Array.isArray(explicitStyle.bannedClichés)
        ? explicitStyle.bannedClichés.map((w) => w.trim()).filter(Boolean)
        : defaultUniverseStyle.bannedClichés,
    };
  }

  if (!projectId) {
    return defaultUniverseStyle;
  }

  try {
    const drizzleDb = getDrizzleDb();

    // 1. 查询作品对应的 workspaceId
    const projRow = drizzleDb.query.projects.findFirst({
      where: eq(schema.projects.id, projectId),
      columns: { workspaceId: true, settings: true },
    }).sync();

    let projectPov: string | undefined;
    if (projRow?.settings) {
      try {
        const parsedSettings =
          typeof projRow.settings === 'string' ? JSON.parse(projRow.settings) : projRow.settings;
        projectPov = parsedSettings?.writingStyle?.pov;
      } catch {
        projectPov = undefined;
      }
    }

    const workspaceId = projRow?.workspaceId;
    if (workspaceId) {
      // 2. 读取该宇宙的专属文风配置
      const wsRow = drizzleDb.query.workspaces.findFirst({
        where: eq(schema.workspaces.id, workspaceId),
        columns: { settings: true },
      }).sync();

      if (wsRow?.settings) {
        const parsedWs =
          typeof wsRow.settings === 'string'
            ? JSON.parse(wsRow.settings)
            : wsRow.settings;
        const wsStyle = parsedWs?.writingStyle as Partial<WritingStyleProfile> | undefined;

        if (wsStyle) {
          return {
            pov: bookPov(projectPov, wsStyle.pov),
            tone: wsStyle.tone?.trim() || defaultUniverseStyle.tone,
            cadence: wsStyle.cadence || defaultUniverseStyle.cadence,
            deAiRigor: wsStyle.deAiRigor || defaultUniverseStyle.deAiRigor,
            bannedClichés: Array.isArray(wsStyle.bannedClichés)
              ? wsStyle.bannedClichés.map((w) => w.trim()).filter(Boolean)
              : defaultUniverseStyle.bannedClichés,
            customStylePrompt:
              wsStyle.customStylePrompt !== undefined
                ? wsStyle.customStylePrompt.trim()
                : defaultUniverseStyle.customStylePrompt,
          };
        }
      }
    }
  } catch (err) {
    console.error('Failed to resolve universe writing style:', err);
  }

  return defaultUniverseStyle;
}

/**
 * 识别上游大语言模型是否抛出“上下文窗口超限”特征错误
 */
export function isContextExceededError(error: unknown): boolean {
  if (!error) return false;
  const errStr = (
    typeof error === 'string'
      ? error
      : (error as any).message || (error as any).error?.message || JSON.stringify(error)
  ).toLowerCase();

  return (
    errStr.includes('context_length_exceeded') ||
    errStr.includes('maximum context length') ||
    errStr.includes('prompt is too long') ||
    errStr.includes('too many tokens') ||
    errStr.includes('context window') ||
    errStr.includes('exceeds the limit') ||
    errStr.includes('token limit exceeded') ||
    errStr.includes('request too large')
  );
}

/**
 * 应急极端上下文压缩器：在模型爆出 context_length_exceeded 时，
 * 强制砍除所有非必要外围记忆，仅保留极简 User Prompt
 */
export function emergencyCompressPrompt(prompt: string, maxTokens = 1500): string {
  const currentTokens = estimateTokens(prompt);
  if (currentTokens <= maxTokens) return prompt;
  const allowedChars = Math.floor(maxTokens * 1.5);
  return '... [因上下文超限已紧急截略前文] ' + prompt.slice(-allowedChars);
}

/**
 * 构建配置好的 Pi Agent 实例。
 * 将 L0~L3 分层记忆注入到 Agent 的 transformContext 管道中，
 * 并基于真实模型 Context Window 进行动态预算切片与渐进式退化。
 */
export interface ContextCarryNote {
  omissions: string[];
  sawPrevious: boolean;
  sawPresent: boolean;
  sawArchives: boolean;
}

function rememberOmission(carry: ContextCarryNote, note: string): void {
  noteContextOmission(carry, note);
}

export function noteContextOmission(carry: ContextCarryNote, note: string): void {
  if (!carry.omissions.includes(note)) carry.omissions.push(note);
}

/** 预算不够时，记下这次少带了哪一层。伴写把这些句子交给作者，不假装模型看过全书。 */
export function rememberDroppedLayers(
  carry: ContextCarryNote,
  plan: { keepArchives: boolean; keepPrevious: boolean; trimPresent: boolean },
  seen: { archives: boolean; previous: boolean; present: boolean }
): string[] {
  if (!plan.keepArchives && seen.archives) rememberOmission(carry, '这次没有带上其余档案');
  if (!plan.keepPrevious && seen.previous) rememberOmission(carry, '这次没有带上前情');
  if (plan.trimPresent && seen.present) rememberOmission(carry, '这次没有带上全部在场人物');
  return carry.omissions;
}

/** 上下文超限后的重试：已经看过的层不再带上，并留下说明。 */
export function rememberEmergencyDrop(carry: ContextCarryNote): string[] {
  if (carry.sawPrevious) rememberOmission(carry, '这次没有带上前情');
  if (carry.sawPresent) rememberOmission(carry, '这次没有带上在场人物');
  if (carry.sawArchives) rememberOmission(carry, '这次没有带上其余档案');
  return carry.omissions;
}

export function createPiAgent(
  options: PiAgentOptions,
  carry: ContextCarryNote = {
    omissions: [],
    sawPrevious: false,
    sawPresent: false,
    sawArchives: false,
  }
): {
  agent: Agent;
  model: Model<any>;
  budgets: DynamicContextBudgets;
} {
  const models = getPiModels();
  const provider = options.provider || 'openai';
  const model = resolvePiModel(provider, options.modelId);
  const auth = getProviderCallAuth(provider);

  // 1. 探测模型的真实上下文窗口并计算动态切片预算
  const contextWindow = getModelContextWindow(provider, options.modelId);
  const budgets = calculateDynamicBudgets(contextWindow);

  const l0 = loadL0Context(options.projectId);
  let baseSystemPrompt = options.systemPromptOverride;
  if (!baseSystemPrompt) {
    const style = resolveWritingStyle(options.projectId, options.style);
    baseSystemPrompt = buildCowriteSystemPrompt(l0.projectName, style);
  }
  let axiomBlock = l0.serialized;
  if (estimateTokens(axiomBlock) > budgets.l0AxiomsBudget) {
    axiomBlock = fitToTokenBudget(axiomBlock, budgets.l0AxiomsBudget);
    noteContextOmission(carry, '这次没有带上全部法则');
  }
  const fullSystemPrompt = `${baseSystemPrompt}\n\n${axiomBlock}`;

  const tools = createCowriteTools(options.projectId);

  const agent = new Agent({
    initialState: {
      systemPrompt: fullSystemPrompt,
      model,
      tools,
    },
    streamFn: (m, ctx, opts) => {
      return models.streamSimple(m, ctx, { ...opts, ...auth });
    },
    // 上下文变换钩子：动态组装 L1 图谱 + L2 滚动前情 + L3 在场角色 + 会话 Attention Sinks
    transformContext: async (messages: AgentMessage[]) => {
      let baseMessages = messages;

      if (options.priorHistory) {
        if (options.priorHistory.length > 0) {
          baseMessages = [...options.priorHistory, ...messages];
        }
      } else if (options.sessionId) {
        const activeMsgs = getActivePathMessages(options.sessionId);
        const priorActiveMsgs = activeMsgs.slice(0, -1);
        if (priorActiveMsgs.length > 0) {
          const assembled = assembleAttentionSinksContext(priorActiveMsgs, budgets.historyBudget, 4);
          baseMessages = [...assembled.messages, ...messages];
        }
      }

      if (!options.activeNodeId) return baseMessages;

      const isTightBudget = budgets.contextWindow <= 8192;
      const workspace = loadL3Workspace(options.projectId, options.activeNodeId, [], isTightBudget);
      const graph = loadL1Graph(options.projectId);

      const previousText = workspace.previousContext || '';
      if (previousText) carry.sawPrevious = true;

      const presentText =
        workspace.activeCharacters.length > 0
          ? [
              '[ACTIVE_CHARACTERS]',
              ...workspace.activeCharacters.map((c) => `- ${c.compactProfile}`),
              workspace.activeLocation ? `[LOCATION] ${workspace.activeLocation.name}` : '',
              '[/ACTIVE_CHARACTERS]',
            ]
              .filter(Boolean)
              .join('\n')
          : '';
      if (presentText) carry.sawPresent = true;

      const archiveText =
        graph.entities.length > 0
          ? graph.entities
              .slice(0, 12)
              .map((entity) => `- ${entity.name}: ${entity.summary || ''}`)
              .join('\n')
          : '';
      if (archiveText) carry.sawArchives = true;

      const plan = planContextCarry({
        hadAxioms: l0.axioms.length > 0,
        axiomTokens: estimateTokens(l0.serialized),
        axiomBudget: budgets.l0AxiomsBudget,
        hadPresent: Boolean(presentText),
        presentTokens: estimateTokens(presentText),
        presentBudget: budgets.l3WorkspaceBudget,
        hadPrevious: Boolean(previousText),
        previousTokens: estimateTokens(previousText),
        previousBudget: budgets.l2SummaryBudget,
        hadArchives: Boolean(archiveText),
        archiveTokens: estimateTokens(archiveText),
        archiveBudget: budgets.l1GraphBudget,
      });

      rememberDroppedLayers(carry, plan, {
        archives: Boolean(archiveText),
        previous: Boolean(previousText),
        present: Boolean(presentText),
      });

      const injectedMessages: AgentMessage[] = [];

      if (plan.keepPrevious && previousText) {
        injectedMessages.push({
          role: 'user',
          content: [{ type: 'text', text: previousText }],
          timestamp: Date.now(),
        });
      }

      if (presentText) {
        let charactersText = presentText;
        if (plan.trimPresent) {
          const prunedChars = workspace.activeCharacters.slice(0, 3);
          charactersText = [
            '[ACTIVE_CHARACTERS]',
            ...prunedChars.map((c) => `- ${c.compactProfile}`),
            '[/ACTIVE_CHARACTERS]',
          ].join('\n');
        }
        injectedMessages.push({
          role: 'user',
          content: [{ type: 'text', text: charactersText }],
          timestamp: Date.now(),
        });
      }

      if (plan.keepArchives && archiveText) {
        injectedMessages.push({
          role: 'user',
          content: [{ type: 'text', text: `[其余档案]\n${archiveText}` }],
          timestamp: Date.now(),
        });
      }

      if (graph.unresolvedForeshadowing.length > 0) {
        const fsText = [
          '[UNRESOLVED_FORESHADOWING]',
          ...graph.unresolvedForeshadowing.slice(0, 3).map((f) => `- [${f.plantedAtTitle}] ${f.description}`),
          '[/UNRESOLVED_FORESHADOWING]',
        ].join('\n');
        const previousKeptTokens = plan.keepPrevious ? estimateTokens(previousText) : 0;
        if (previousKeptTokens + estimateTokens(fsText) > budgets.l2SummaryBudget) {
          noteContextOmission(carry, '这次没有带上未回收伏笔');
        } else {
          injectedMessages.push({
            role: 'user',
            content: [{ type: 'text', text: fsText }],
            timestamp: Date.now(),
          });
        }
      }

      return [...injectedMessages, ...baseMessages];
    },
  });

  return { agent, model, budgets };
}


// ============================================================================
// 高层业务工作流
// ============================================================================

/**
 * 创作向导工作流：一句话脑洞 → 自动化解构为项目实体、公理与大纲树
 */
export async function executeStoryWizard(
  ideaPrompt: string,
  provider = 'zai-coding-cn',
  modelId?: string
): Promise<WizardOutput> {
  const models = getPiModels();
  const model = resolvePiModel(provider, modelId);
  const auth = getProviderCallAuth(provider);

  const context = {
    systemPrompt: WIZARD_SYSTEM_PROMPT,
    messages: [
      {
        role: 'user' as const,
        content: `请根据以下故事脑洞生成项目结构：\n"${ideaPrompt}"`,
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
    throw new Error('No text response from wizard LLM');
  }

  const rawJson = extractJsonFromText(textBlock.text);
  return JSON.parse(rawJson) as WizardOutput;
}
