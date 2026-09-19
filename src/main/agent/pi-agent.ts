// ============================================================================
// ArchiLore — Pi Agent 微内核实现
// 基于开源 @earendil-works/pi-agent-core 与 @earendil-works/pi-ai
// ============================================================================

import { Agent, type AgentTool, type AgentMessage } from '@earendil-works/pi-agent-core';
import { Type, type Model } from '@earendil-works/pi-ai';
import { getPiModels, resolvePiModel, getProviderCallAuth } from './llm-client.js';
import {
  loadL0Context,
  loadL1Graph,
  loadL3Workspace,
  queryL1ByKeywords,
} from './memory/index.js';
import { getDatabase } from '../storage/database.js';
import type {
  Axiom,
  L0AxiomContext,
  WizardOutput,
  AuditResult,
} from '@shared/types/index.js';

// ============================================================================
// L0 公理序列化 (固定格式以 100% 命中大模型 Prompt Caching)
// ============================================================================

export function serializeAxioms(axioms: Axiom[], projectName: string): L0AxiomContext {
  const enabledAxioms = axioms
    .filter((a) => a.enabled)
    .map((a) => ({
      title: a.title,
      content: a.content,
      category: a.category,
      scope: a.scope,
    }));

  const serialized = [
    `[WORLD_AXIOMS: ${projectName}]`,
    '// 以下公理为世界运行之最高绝对法则，任何情节、魔法/科技与人物言行绝不可逾越：',
    ...enabledAxioms.map(
      (a, i) => `${i + 1}. [${a.scope === 'universe' ? '🌌 宇宙母体公理' : '📖 本篇专有公理'} · ${a.category}] ${a.title}: ${a.content}`
    ),
    '[/WORLD_AXIOMS]',
  ].join('\n');

  return {
    projectName,
    template: 'novel',
    axioms: enabledAxioms,
    serialized,
  };
}

// ============================================================================
// Prompts 模板定义
// ============================================================================

export const WIZARD_SYSTEM_PROMPT = `你是 ArchiLore (筑界) 的全模态 IP 创世向导。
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

export const COWRITE_SYSTEM_PROMPT = `你是 ArchiLore (筑界) 的伴写助手。
你依托于世界观公理与在场角色记忆，协助创作者起草与推演精彩正文。

核心指令：
1. 严格受 [WORLD_AXIOMS] 的绝对法则制约，严禁吃书与战力崩坏。
2. 尊重在场角色的性格、动机与当前好感度/关系网。
3. 保持与前置章节叙事风格的平滑过渡。
4. 每次续写字数控制在 400~800 字，注重白描与动作张力。`;

export const AUDIT_SYSTEM_PROMPT = `你是 ArchiLore (筑界) 的设定一致性审计督察。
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
      const l0 = loadL0Context(projectId);
      // 快速规则粗检
      const violations = [];
      for (const axiom of l0.axioms) {
        if (axiom.category === 'power' && text.includes('过载') && text.includes('释放电击')) {
          violations.push({
            type: 'axiom' as const,
            severity: 'error' as const,
            message: `违反公理【${axiom.title}】：主角未进入过载状态不可施展电击。`,
            rule: axiom.content,
            suggestion: '先描写能量核心充能过热后，再行释放电弧。',
          });
        }
      }
      return {
        content: [{ type: 'text', text: JSON.stringify({ passed: violations.length === 0, violations }) }],
        details: { passed: violations.length === 0, violations },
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
    description: '在当前节点登记一条新伏笔，或将已有的伏笔标记为已回收',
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
      const db = getDatabase();
      const id = `fs_${Date.now()}`;
      if (action === 'plant') {
        db.prepare(`
          INSERT INTO foreshadowing (id, project_id, node_id, description, type, resolved)
          VALUES (?, ?, ?, ?, 'plant', 0)
        `).run(id, projectId, nodeId, description);
        return {
          content: [{ type: 'text', text: `成功埋设伏笔: ${description} (ID: ${id})` }],
          details: { id, description, action: 'plant' },
        };
      } else {
        if (linkedForeshadowId) {
          db.prepare('UPDATE foreshadowing SET resolved = 1 WHERE id = ?').run(linkedForeshadowId);
        }
        db.prepare(`
          INSERT INTO foreshadowing (id, project_id, node_id, description, type, linked_id, resolved)
          VALUES (?, ?, ?, ?, 'payoff', ?, 1)
        `).run(id, projectId, nodeId, description, linkedForeshadowId || null);
        return {
          content: [{ type: 'text', text: `成功回收伏笔: ${description}` }],
          details: { id, description, action: 'payoff', linkedForeshadowId },
        };
      }
    },
  };
}

// ============================================================================
// Pi Agent 实例构建器
// ============================================================================

export interface PiAgentOptions {
  projectId: string;
  activeNodeId?: string;
  provider?: string;
  modelId?: string;
  systemPromptOverride?: string;
}

/**
 * 构建配置好的 Pi Agent 实例。
 * 将 L0~L3 分层记忆注入到 Agent 的 transformContext 管道中。
 */
export function createPiAgent(options: PiAgentOptions): { agent: Agent; model: Model<any> } {
  const models = getPiModels();
  const provider = options.provider || 'openai';
  const model = resolvePiModel(provider, options.modelId);
  const auth = getProviderCallAuth(provider);

  const l0 = loadL0Context(options.projectId);
  const baseSystemPrompt = options.systemPromptOverride || COWRITE_SYSTEM_PROMPT;
  const fullSystemPrompt = `${baseSystemPrompt}\n\n${l0.serialized}`;

  // 挂载设定审计与伏笔管理工具
  const tools: AgentTool[] = [
    createAuditTool(options.projectId),
    createForeshadowTool(options.projectId),
  ];

  const agent = new Agent({
    initialState: {
      systemPrompt: fullSystemPrompt,
      model,
      tools,
    },
    streamFn: (m, ctx, opts) => {
      return models.streamSimple(m, ctx, { ...opts, ...auth });
    },
    // 上下文变换钩子：动态组装 L1 图谱 + L2 滚动前情 + L3 在场角色
    transformContext: async (messages: AgentMessage[]) => {
      if (!options.activeNodeId) return messages;

      const workspace = loadL3Workspace(options.projectId, options.activeNodeId);
      const graph = loadL1Graph(options.projectId);

      const injectedMessages: AgentMessage[] = [];

      // 注入 L2 前情提要
      if (workspace.previousContext) {
        injectedMessages.push({
          role: 'user',
          content: [{ type: 'text', text: workspace.previousContext }],
          timestamp: Date.now(),
        });
      }

      // 注入 L3 在场角色信息
      if (workspace.activeCharacters.length > 0) {
        const charactersText = [
          '[ACTIVE_CHARACTERS]',
          ...workspace.activeCharacters.map((c) => `- ${c.compactProfile}`),
          workspace.activeLocation ? `[LOCATION] ${workspace.activeLocation.name}` : '',
          '[/ACTIVE_CHARACTERS]',
        ]
          .filter(Boolean)
          .join('\n');

        injectedMessages.push({
          role: 'user',
          content: [{ type: 'text', text: charactersText }],
          timestamp: Date.now(),
        });
      }

      // 注入未回收伏笔提示
      if (graph.unresolvedForeshadowing.length > 0) {
        const fsText = [
          '[UNRESOLVED_FORESHADOWING]',
          ...graph.unresolvedForeshadowing.slice(0, 5).map((f) => `- [${f.plantedAtTitle}] ${f.description}`),
          '[/UNRESOLVED_FORESHADOWING]',
        ].join('\n');

        injectedMessages.push({
          role: 'user',
          content: [{ type: 'text', text: fsText }],
          timestamp: Date.now(),
        });
      }

      return [...injectedMessages, ...messages];
    },
  });

  return { agent, model };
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

  const rawJson = textBlock.text.trim().replace(/^```json\s*/i, '').replace(/\s*```$/i, '');
  return JSON.parse(rawJson) as WizardOutput;
}

/**
 * 伴写流式接口：基于当前节点及 L0~L3 记忆推进续写
 */
export async function streamCowrite(
  options: PiAgentOptions,
  prompt: string,
  onChunk: (delta: string) => void
): Promise<string> {
  const { agent } = createPiAgent(options);

  let fullOutput = '';

  const unsubscribe = agent.subscribe((event) => {
    if (
      event.type === 'message_update' &&
      event.assistantMessageEvent.type === 'text_delta'
    ) {
      const delta = event.assistantMessageEvent.delta;
      fullOutput += delta;
      onChunk(delta);
    }
  });

  try {
    await agent.prompt(prompt);
  } finally {
    unsubscribe();
  }

  return fullOutput;
}
