// ============================================================================
// Archilore — L0~L3 分层记忆引擎
// ============================================================================

import { eq, and, or, inArray, notInArray, asc, desc, lt, like, sql } from 'drizzle-orm';
import { getDrizzleDb, schema } from '../../storage/database.js';
import { serializeAxioms } from '../pi-agent.js';
import { estimateTokens } from '../chat-session.js';
import { planContextCarry } from '../../../shared/manuscript-rules.js';
import type {
  Axiom,
  L0AxiomContext,
  L1KnowledgeGraph,
  KnowledgeEntity,
  KnowledgeRelation,
  UnresolvedForeshadowing,
  L2RollingSummary,
  L3WorkspaceMemory,
  ActiveCharacterContext,
  LocationContext,
  AssembledPrompt,
  PromptMessage,
  Character,
} from '@shared/types/index.js';

// ============================================================================
// Token 动态预算与切片治理
// ============================================================================

export interface DynamicContextBudgets {
  contextWindow: number;
  generationReserve: number;
  maxInputBudget: number;
  l0AxiomsBudget: number;
  l1GraphBudget: number;
  l2SummaryBudget: number;
  l3WorkspaceBudget: number;
  historyBudget: number;
}

/**
 * 依据模型的上下文窗口大小动态计算各切片的 Token 安全预算
 * 1. 预留 25% 输出缓冲区（1024~4096 tokens）
 * 2. 限制单回合推演输入上限不超过 32768，防止长上下文模型注意力稀释
 * 3. 动态按优先级分配 P0~P5 切片
 */
export function calculateDynamicBudgets(contextWindow = 8192): DynamicContextBudgets {
  const safeWindow = Math.max(2048, contextWindow);
  const generationReserve = Math.min(4096, Math.max(1024, Math.floor(safeWindow * 0.25)));
  const maxInputBudget = Math.min(safeWindow - generationReserve, 32768);

  // 优先级权重切分
  const l0AxiomsBudget = Math.min(800, Math.max(300, Math.floor(maxInputBudget * 0.08)));
  const l2SummaryBudget = Math.min(2000, Math.max(400, Math.floor(maxInputBudget * 0.15)));
  const l3WorkspaceBudget = Math.min(3000, Math.max(500, Math.floor(maxInputBudget * 0.2)));
  const l1GraphBudget = Math.min(3000, Math.max(300, Math.floor(maxInputBudget * 0.15)));
  const historyBudget = Math.max(
    800,
    maxInputBudget - l0AxiomsBudget - l2SummaryBudget - l3WorkspaceBudget - l1GraphBudget
  );

  return {
    contextWindow: safeWindow,
    generationReserve,
    maxInputBudget,
    l0AxiomsBudget,
    l1GraphBudget,
    l2SummaryBudget,
    l3WorkspaceBudget,
    historyBudget,
  };
}

// 静态兜底常量（保持向后兼容）
export const TOKEN_BUDGET = {
  L0_AXIOMS: 500,
  L1_GRAPH: 3000,
  L2_SUMMARY: 2000,
  L3_WORKSPACE: 3000,
  GENERATION_RESERVE: 2000,
  TOTAL: 10500,
} as const;


// ============================================================================
// L0: 绝对公理层
// ============================================================================

/**
 * 加载项目的 L0 公理上下文。
 */
export function loadL0Context(projectId: string): L0AxiomContext {
  const drizzleDb = getDrizzleDb();

  const project = drizzleDb.query.projects.findFirst({
    where: eq(schema.projects.id, projectId),
    columns: { name: true, workspaceId: true },
  }).sync();

  const wsId = project?.workspaceId || 'default';

  const rawAxioms = drizzleDb.query.axioms.findMany({
    where: and(
      or(
        eq(schema.axioms.projectId, projectId),
        and(
          eq(schema.axioms.workspaceId, wsId),
          eq(schema.axioms.scope, 'universe')
        )
      ),
      eq(schema.axioms.enabled, 1)
    ),
    orderBy: [
      sql`CASE WHEN ${schema.axioms.scope} = 'universe' THEN 0 ELSE 1 END`,
      asc(schema.axioms.sortOrder),
    ],
  }).sync();

  const axioms: Axiom[] = rawAxioms.map((a) => ({
    id: a.id,
    projectId: a.projectId ?? undefined,
    workspaceId: a.workspaceId,
    scope: (a.scope as 'universe' | 'project') || 'project',
    title: a.title,
    content: a.content,
    category: a.category as any,
    enabled: a.enabled === 1,
    createdAt: a.createdAt,
  }));

  return serializeAxioms(axioms, project?.name ?? 'Untitled');
}

// ============================================================================
// L1: 知识图谱层
// ============================================================================

/**
 * 加载项目的 L1 知识图谱。
 */
export function loadL1Graph(projectId: string): L1KnowledgeGraph {
  const drizzleDb = getDrizzleDb();

  const entities = drizzleDb.query.knowledgeEntities.findMany({
    where: eq(schema.knowledgeEntities.projectId, projectId),
  }).sync() as KnowledgeEntity[];

  const relations = drizzleDb.query.knowledgeRelations.findMany({
    where: eq(schema.knowledgeRelations.projectId, projectId),
  }).sync() as KnowledgeRelation[];

  const unresolvedForeshadowing = drizzleDb
    .select({
      id: schema.foreshadowing.id,
      description: schema.foreshadowing.description,
      plantedAtNodeId: schema.foreshadowing.nodeId,
      plantedAtTitle: schema.outlineNodes.title,
      createdAt: schema.foreshadowing.createdAt,
    })
    .from(schema.foreshadowing)
    .innerJoin(
      schema.outlineNodes,
      eq(schema.foreshadowing.nodeId, schema.outlineNodes.id)
    )
    .where(
      and(
        eq(schema.foreshadowing.projectId, projectId),
        eq(schema.foreshadowing.resolved, 0),
        eq(schema.foreshadowing.type, 'plant')
      )
    )
    .orderBy(asc(schema.foreshadowing.createdAt))
    .all() as UnresolvedForeshadowing[];

  return { entities, relations, unresolvedForeshadowing };
}

/**
 * 按关键词在 L1 图谱中检索相关实体。
 * 实现级联激活：匹配到的实体关联的实体也会被拉入（最大深度=2）。
 */
export function queryL1ByKeywords(
  projectId: string,
  keywords: string[],
  maxDepth = 2
): KnowledgeEntity[] {
  const drizzleDb = getDrizzleDb();
  const activated = new Set<string>();
  let currentKeywords = [...keywords];

  for (let depth = 0; depth < maxDepth; depth++) {
    if (currentKeywords.length === 0) break;

    const nameConditions = currentKeywords.map((k) =>
      like(schema.knowledgeEntities.name, `%${k}%`)
    );

    const conditions = [
      eq(schema.knowledgeEntities.projectId, projectId),
      or(...nameConditions),
    ];

    if (activated.size > 0) {
      conditions.push(notInArray(schema.knowledgeEntities.id, [...activated]));
    }

    const entities = drizzleDb
      .select()
      .from(schema.knowledgeEntities)
      .where(and(...conditions))
      .all() as KnowledgeEntity[];

    const newIds: string[] = [];
    for (const entity of entities) {
      if (!activated.has(entity.id)) {
        activated.add(entity.id);
        newIds.push(entity.id);
      }
    }

    if (newIds.length === 0) break;

    // 获取关联实体的名称作为下一轮关键词
    const relConditions = [
      inArray(schema.knowledgeRelations.sourceId, newIds),
    ];
    if (activated.size > 0) {
      relConditions.push(notInArray(schema.knowledgeEntities.id, [...activated]));
    }

    const related = drizzleDb
      .selectDistinct({ name: schema.knowledgeEntities.name })
      .from(schema.knowledgeRelations)
      .innerJoin(
        schema.knowledgeEntities,
        eq(schema.knowledgeRelations.targetId, schema.knowledgeEntities.id)
      )
      .where(and(...relConditions))
      .all();

    currentKeywords = related.map((r) => r.name);
  }

  if (activated.size === 0) return [];

  return drizzleDb
    .select()
    .from(schema.knowledgeEntities)
    .where(inArray(schema.knowledgeEntities.id, [...activated]))
    .all() as KnowledgeEntity[];
}

// ============================================================================
// L2: 滚动摘要层
// ============================================================================

/**
 * 加载指定节点的前情摘要链。
 * 策略：当前章节的前置兄弟节点完整摘要 + 前置卷的压缩摘要。
 */
export function loadL2PreviousContext(
  projectId: string,
  currentNodeId: string
): string {
  const drizzleDb = getDrizzleDb();

  // 获取当前节点信息
  const currentNode = drizzleDb.query.outlineNodes.findFirst({
    where: eq(schema.outlineNodes.id, currentNodeId),
    columns: { parentId: true, sortOrder: true, level: true },
  }).sync();

  if (!currentNode) return '';

  const parts: string[] = [];

  // 获取同级前置节点的摘要
  if (currentNode.parentId) {
    const siblingsSummaries = drizzleDb
      .select({
        summary: schema.rollingSummaries.summary,
        nodeTitle: schema.rollingSummaries.nodeTitle,
      })
      .from(schema.rollingSummaries)
      .innerJoin(
        schema.outlineNodes,
        eq(schema.rollingSummaries.nodeId, schema.outlineNodes.id)
      )
      .where(
        and(
          eq(schema.outlineNodes.parentId, currentNode.parentId),
          lt(schema.outlineNodes.sortOrder, currentNode.sortOrder)
        )
      )
      .orderBy(desc(schema.outlineNodes.sortOrder))
      .limit(5)
      .all();

    if (siblingsSummaries.length > 0) {
      parts.push('[前情提要]');
      for (const s of siblingsSummaries.reverse()) {
        parts.push(`${s.nodeTitle}: ${s.summary}`);
      }
    }
  }

  // 获取上级卷/篇的摘要（压缩版）
  const volumeSummaries = drizzleDb
    .select({
      summary: schema.rollingSummaries.summary,
      nodeTitle: schema.rollingSummaries.nodeTitle,
    })
    .from(schema.rollingSummaries)
    .innerJoin(
      schema.outlineNodes,
      eq(schema.rollingSummaries.nodeId, schema.outlineNodes.id)
    )
    .where(
      and(
        eq(schema.outlineNodes.projectId, projectId),
        inArray(schema.outlineNodes.level, ['volume', 'part'])
      )
    )
    .orderBy(asc(schema.outlineNodes.sortOrder))
    .all();

  if (volumeSummaries.length > 0) {
    parts.push('[全局背景]');
    for (const s of volumeSummaries) {
      parts.push(`${s.nodeTitle}: ${s.summary}`);
    }
  }

  return parts.join('\n');
}

// ============================================================================
// L3: 工作记忆层
// ============================================================================

/**
 * 加载当前编辑场景的工作记忆。
 */
export function loadL3Workspace(
  projectId: string,
  activeNodeId: string,
  mentionedCharacterIds: string[] = [],
  compact = false
): L3WorkspaceMemory {
  const drizzleDb = getDrizzleDb();

  // 获取当前节点关联的角色
  const nodeCharacters = drizzleDb.query.nodeCharacters.findMany({
    where: eq(schema.nodeCharacters.nodeId, activeNodeId),
    columns: { characterId: true },
  }).sync();

  const allCharacterIds = [
    ...new Set([
      ...nodeCharacters.map((r) => r.characterId),
      ...mentionedCharacterIds,
    ]),
  ];

  // 加载角色紧凑档案
  const activeCharacters: ActiveCharacterContext[] = [];
  if (allCharacterIds.length > 0) {
    const characters = drizzleDb.query.characters.findMany({
      where: inArray(schema.characters.id, allCharacterIds),
    }).sync();

    for (const char of characters) {
      const personality = JSON.parse(char.personality || '[]') as string[];
      const compactProfile = compact
        ? `${char.name}(${char.role}): ${char.summary || '暂无描述'}`
        : [
            `${char.name}(${char.role})`,
            char.summary,
            personality.length > 0 ? `性格: ${personality.join(', ')}` : '',
          ]
            .filter(Boolean)
            .join(' | ');

      activeCharacters.push({
        characterId: char.id,
        characterName: char.name,
        compactProfile,
        currentMood: undefined,
        relevantRelationships: [],
      });
    }
  }

  // 加载前情提要
  const previousContext = loadL2PreviousContext(projectId, activeNodeId);

  // 加载地点信息
  const node = drizzleDb.query.outlineNodes.findFirst({
    where: eq(schema.outlineNodes.id, activeNodeId),
    columns: { location: true },
  }).sync();

  let activeLocation: LocationContext | undefined = undefined;
  if (node?.location) {
    const locName = node.location.trim();
    try {
      const locRow = drizzleDb.query.locations.findFirst({
        where: and(
          eq(schema.locations.projectId, projectId),
          eq(schema.locations.name, locName)
        ),
      }).sync();

      if (locRow) {
        let rules: string[] = [];
        try {
          rules = JSON.parse(locRow.rules || '[]');
        } catch {}
        activeLocation = {
          name: locRow.name,
          description: [locRow.summary, locRow.description].filter(Boolean).join(' | '),
          geographicConstraints: rules,
        };
      } else {
        activeLocation = { name: locName, description: '' };
      }
    } catch {
      activeLocation = { name: locName, description: '' };
    }
  }

  return {
    activeNodeId,
    activeCharacters,
    activeLocation,
    previousContext,
    manuallyReferencedEntities: mentionedCharacterIds,
  };
}

// ============================================================================
// Prompt 组装器
// ============================================================================

/**
 * 组装最终发送给 LLM 的 Prompt。
 * 按层级注入：L0 → L1 → L2 → L3 → 用户指令。
 * 自动管理 Token 预算（支持动态切片预算）。
 */
export function assemblePrompt(
  systemPrompt: string,
  l0: L0AxiomContext,
  l1Entities: KnowledgeEntity[],
  l2PreviousContext: string,
  l3Workspace: L3WorkspaceMemory,
  userMessage: string,
  budgets?: Partial<DynamicContextBudgets>
): AssembledPrompt {
  const messages: PromptMessage[] = [];

  const effectiveBudgets = {
    l0Axioms: budgets?.l0AxiomsBudget ?? TOKEN_BUDGET.L0_AXIOMS,
    l1Graph: budgets?.l1GraphBudget ?? TOKEN_BUDGET.L1_GRAPH,
    l2Summary: budgets?.l2SummaryBudget ?? TOKEN_BUDGET.L2_SUMMARY,
    l3Workspace: budgets?.l3WorkspaceBudget ?? TOKEN_BUDGET.L3_WORKSPACE,
  };

  // L0: 公理 (固定在 system 头部)
  const systemWithAxioms = `${systemPrompt}\n\n${l0.serialized}`;
  messages.push({ role: 'system', content: systemWithAxioms, layer: 'L0' });

  const l1Text =
    l1Entities.length > 0
      ? [
          '[ACTIVE_LORE]',
          ...l1Entities.map((e) => `- ${e.name}(${e.type}): ${e.summary}`),
          '[/ACTIVE_LORE]',
        ].join('\n')
      : '';

  const l3Text =
    l3Workspace.activeCharacters.length > 0
      ? [
          '[ACTIVE_CHARACTERS]',
          ...l3Workspace.activeCharacters.map((c) => `- ${c.compactProfile}`),
          l3Workspace.activeLocation
            ? `[LOCATION] ${l3Workspace.activeLocation.name}`
            : '',
          '[/ACTIVE_CHARACTERS]',
        ]
          .filter(Boolean)
          .join('\n')
      : '';

  const carry = planContextCarry({
    hadAxioms: Boolean(l0.serialized),
    axiomTokens: estimateTokens(l0.serialized),
    axiomBudget: effectiveBudgets.l0Axioms,
    hadPresent: Boolean(l3Text),
    presentTokens: estimateTokens(l3Text),
    presentBudget: effectiveBudgets.l3Workspace,
    hadPrevious: Boolean(l2PreviousContext),
    previousTokens: estimateTokens(l2PreviousContext),
    previousBudget: effectiveBudgets.l2Summary,
    hadArchives: Boolean(l1Text),
    archiveTokens: estimateTokens(l1Text),
    archiveBudget: effectiveBudgets.l1Graph,
  });

  if (carry.keepArchives && l1Text) {
    messages.push({ role: 'user', content: l1Text, layer: 'L1' });
  }

  if (carry.keepPrevious && l2PreviousContext) {
    messages.push({ role: 'user', content: l2PreviousContext, layer: 'L2' });
  }

  if (l3Text) {
    messages.push({ role: 'user', content: l3Text, layer: 'L3' });
  }

  // 用户指令
  messages.push({ role: 'user', content: userMessage, layer: 'user' });

  // 估算总 token
  const totalText = messages.map((m) => m.content).join('\n');
  const estimatedTokens = estimateTokens(totalText);

  return {
    systemPrompt: systemWithAxioms,
    contextMessages: messages,
    userMessage,
    estimatedTokens,
    omissions: [
      ...(!carry.keepArchives && l1Text ? ['这次没有带上其余档案'] : []),
      ...(!carry.keepPrevious && l2PreviousContext ? ['这次没有带上前情'] : []),
    ],
  };
}

