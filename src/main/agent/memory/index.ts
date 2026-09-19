// ============================================================================
// ArchiLore — L0~L3 分层记忆引擎
// ============================================================================

import { getDatabase } from '../../storage/database.js';
import { serializeAxioms } from '../pi-agent.js';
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
  AssembledPrompt,
  PromptMessage,
  Character,
} from '@shared/types/index.js';

// ============================================================================
// Token 预算常量
// ============================================================================

const TOKEN_BUDGET = {
  L0_AXIOMS: 500,
  L1_GRAPH: 3000,
  L2_SUMMARY: 2000,
  L3_WORKSPACE: 3000,
  GENERATION_RESERVE: 2000,
  TOTAL: 10500,
} as const;

// 粗略估算: 1 token ≈ 1.5 中文字 ≈ 4 英文字符
function estimateTokens(text: string): number {
  const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const otherChars = text.length - chineseChars;
  return Math.ceil(chineseChars / 1.5 + otherChars / 4);
}

// ============================================================================
// L0: 绝对公理层
// ============================================================================

/**
 * 加载项目的 L0 公理上下文。
 */
export function loadL0Context(projectId: string): L0AxiomContext {
  const db = getDatabase();

  const project = db
    .prepare('SELECT name, workspace_id as workspaceId FROM projects WHERE id = ?')
    .get(projectId) as { name: string; workspaceId: string } | undefined;

  const wsId = project?.workspaceId || 'default';

  const axioms = db
    .prepare(
      `SELECT id, project_id as projectId, workspace_id as workspaceId, scope, title, content, category, enabled, created_at as createdAt
       FROM axioms
       WHERE (project_id = ? OR (workspace_id = ? AND scope = 'universe')) AND enabled = 1
       ORDER BY CASE WHEN scope = 'universe' THEN 0 ELSE 1 END, sort_order ASC`
    )
    .all(projectId, wsId) as Axiom[];

  return serializeAxioms(axioms, project?.name ?? 'Untitled');
}

// ============================================================================
// L1: 知识图谱层
// ============================================================================

/**
 * 加载项目的 L1 知识图谱。
 */
export function loadL1Graph(projectId: string): L1KnowledgeGraph {
  const db = getDatabase();

  const entities = db
    .prepare('SELECT * FROM knowledge_entities WHERE project_id = ?')
    .all(projectId) as KnowledgeEntity[];

  const relations = db
    .prepare('SELECT * FROM knowledge_relations WHERE project_id = ?')
    .all(projectId) as KnowledgeRelation[];

  const unresolvedForeshadowing = db
    .prepare(`
      SELECT f.id, f.description, f.node_id as plantedAtNodeId,
             n.title as plantedAtTitle, f.created_at as createdAt
      FROM foreshadowing f
      JOIN outline_nodes n ON f.node_id = n.id
      WHERE f.project_id = ? AND f.resolved = 0 AND f.type = 'plant'
      ORDER BY f.created_at
    `)
    .all(projectId) as UnresolvedForeshadowing[];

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
  const db = getDatabase();
  const activated = new Set<string>();
  let currentKeywords = [...keywords];

  for (let depth = 0; depth < maxDepth; depth++) {
    if (currentKeywords.length === 0) break;

    const placeholders = currentKeywords.map(() => '?').join(' OR name LIKE ');
    const likePatterns = currentKeywords.map((k) => `%${k}%`);

    const entities = db
      .prepare(
        `SELECT * FROM knowledge_entities
         WHERE project_id = ? AND (name LIKE ${placeholders})
         AND id NOT IN (${[...activated].map(() => '?').join(',') || "''"})
        `
      )
      .all(projectId, ...likePatterns, ...activated) as KnowledgeEntity[];

    const newIds: string[] = [];
    for (const entity of entities) {
      if (!activated.has(entity.id)) {
        activated.add(entity.id);
        newIds.push(entity.id);
      }
    }

    if (newIds.length === 0) break;

    // 获取关联实体的名称作为下一轮关键词
    const related = db
      .prepare(
        `SELECT DISTINCT ke.name FROM knowledge_relations kr
         JOIN knowledge_entities ke ON kr.target_id = ke.id
         WHERE kr.source_id IN (${newIds.map(() => '?').join(',')})
         AND ke.id NOT IN (${[...activated].map(() => '?').join(',') || "''"})`
      )
      .all(...newIds, ...activated) as Array<{ name: string }>;

    currentKeywords = related.map((r) => r.name);
  }

  if (activated.size === 0) return [];

  return db
    .prepare(
      `SELECT * FROM knowledge_entities WHERE id IN (${[...activated].map(() => '?').join(',')})`
    )
    .all(...activated) as KnowledgeEntity[];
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
  const db = getDatabase();

  // 获取当前节点信息
  const currentNode = db
    .prepare('SELECT * FROM outline_nodes WHERE id = ?')
    .get(currentNodeId) as { parent_id: string | null; sort_order: number; level: string } | undefined;

  if (!currentNode) return '';

  const parts: string[] = [];

  // 获取同级前置节点的摘要
  if (currentNode.parent_id) {
    const siblingsSummaries = db
      .prepare(`
        SELECT rs.summary, rs.node_title
        FROM rolling_summaries rs
        JOIN outline_nodes n ON rs.node_id = n.id
        WHERE n.parent_id = ? AND n.sort_order < ?
        ORDER BY n.sort_order DESC
        LIMIT 5
      `)
      .all(currentNode.parent_id, currentNode.sort_order) as Array<{
        summary: string;
        node_title: string;
      }>;

    if (siblingsSummaries.length > 0) {
      parts.push('[前情提要]');
      for (const s of siblingsSummaries.reverse()) {
        parts.push(`${s.node_title}: ${s.summary}`);
      }
    }
  }

  // 获取上级卷/篇的摘要（压缩版）
  const volumeSummaries = db
    .prepare(`
      SELECT rs.summary, rs.node_title
      FROM rolling_summaries rs
      JOIN outline_nodes n ON rs.node_id = n.id
      WHERE n.project_id = ? AND n.level IN ('volume', 'part')
      ORDER BY n.sort_order
    `)
    .all(projectId) as Array<{ summary: string; node_title: string }>;

  if (volumeSummaries.length > 0) {
    parts.push('[全局背景]');
    for (const s of volumeSummaries) {
      parts.push(`${s.node_title}: ${s.summary}`);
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
  mentionedCharacterIds: string[] = []
): L3WorkspaceMemory {
  const db = getDatabase();

  // 获取当前节点关联的角色
  const nodeCharacterIds = db
    .prepare('SELECT character_id FROM node_characters WHERE node_id = ?')
    .all(activeNodeId) as Array<{ character_id: string }>;

  const allCharacterIds = [
    ...new Set([
      ...nodeCharacterIds.map((r) => r.character_id),
      ...mentionedCharacterIds,
    ]),
  ];

  // 加载角色紧凑档案
  const activeCharacters: ActiveCharacterContext[] = [];
  for (const charId of allCharacterIds) {
    const char = db
      .prepare('SELECT * FROM characters WHERE id = ?')
      .get(charId) as Record<string, unknown> | undefined;

    if (char) {
      const personality = JSON.parse((char.personality as string) || '[]') as string[];
      const compactProfile = [
        `${char.name}(${char.role})`,
        char.summary,
        personality.length > 0 ? `性格: ${personality.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      activeCharacters.push({
        characterId: charId,
        characterName: char.name as string,
        compactProfile,
        currentMood: undefined,
        relevantRelationships: [],
      });
    }
  }

  // 加载前情提要
  const previousContext = loadL2PreviousContext(projectId, activeNodeId);

  // 加载地点信息
  const node = db
    .prepare('SELECT location FROM outline_nodes WHERE id = ?')
    .get(activeNodeId) as { location: string | null } | undefined;

  return {
    activeNodeId,
    activeCharacters,
    activeLocation: node?.location
      ? { name: node.location, description: '' }
      : undefined,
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
 * 自动管理 Token 预算。
 */
export function assemblePrompt(
  systemPrompt: string,
  l0: L0AxiomContext,
  l1Entities: KnowledgeEntity[],
  l2PreviousContext: string,
  l3Workspace: L3WorkspaceMemory,
  userMessage: string
): AssembledPrompt {
  const messages: PromptMessage[] = [];

  // L0: 公理 (固定在 system 头部)
  const systemWithAxioms = `${systemPrompt}\n\n${l0.serialized}`;
  messages.push({ role: 'system', content: systemWithAxioms, layer: 'L0' });

  // L1: 知识图谱实体
  if (l1Entities.length > 0) {
    const l1Text = [
      '[ACTIVE_LORE]',
      ...l1Entities.map((e) => `- ${e.name}(${e.type}): ${e.summary}`),
      '[/ACTIVE_LORE]',
    ].join('\n');

    const l1Tokens = estimateTokens(l1Text);
    if (l1Tokens <= TOKEN_BUDGET.L1_GRAPH) {
      messages.push({ role: 'user', content: l1Text, layer: 'L1' });
    }
  }

  // L2: 前情提要
  if (l2PreviousContext) {
    const l2Tokens = estimateTokens(l2PreviousContext);
    if (l2Tokens <= TOKEN_BUDGET.L2_SUMMARY) {
      messages.push({ role: 'user', content: l2PreviousContext, layer: 'L2' });
    }
  }

  // L3: 在场角色
  if (l3Workspace.activeCharacters.length > 0) {
    const l3Text = [
      '[ACTIVE_CHARACTERS]',
      ...l3Workspace.activeCharacters.map((c) => `- ${c.compactProfile}`),
      l3Workspace.activeLocation
        ? `[LOCATION] ${l3Workspace.activeLocation.name}`
        : '',
      '[/ACTIVE_CHARACTERS]',
    ]
      .filter(Boolean)
      .join('\n');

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
  };
}
