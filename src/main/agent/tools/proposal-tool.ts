// ============================================================================
// Archilore — 角色实体自动提取与提议卡工具 (Proposal Tool & Entity Disambiguation)
// ============================================================================

import { Type } from '@earendil-works/pi-ai';
import type { AgentTool } from '@earendil-works/pi-agent-core';
import { eq, or, and } from 'drizzle-orm';
import { getDrizzleDb, schema } from '../../storage/database.js';
import { v4 as uuidv4 } from 'uuid';
import type {
  Character,
  CharacterProposalPayload,
  CharacterProposalResult,
} from '@shared/types/index.js';

/**
 * 扫描项目及工作区角色库，执行实体消歧与别名匹配
 */
export function checkEntityDisambiguation(
  projectId: string,
  candidateName: string,
  candidateAliases: string[] = []
): { isDuplicate: boolean; match?: { id: string; name: string; matchType: 'exact_name' | 'alias' } } {
  const drizzleDb = getDrizzleDb();

  // 获取作品及其所属的工作区
  const project = drizzleDb.query.projects.findFirst({
    where: eq(schema.projects.id, projectId),
    columns: { workspaceId: true },
  }).sync();
  const workspaceId = project?.workspaceId || 'default';

  const existingCharacters = drizzleDb.query.characters.findMany({
    where: or(
      eq(schema.characters.projectId, projectId),
      eq(schema.characters.workspaceId, workspaceId)
    ),
    columns: { id: true, name: true, aliases: true },
  }).sync();

  const targetNameClean = candidateName.trim().toLowerCase();
  const targetAliasesClean = candidateAliases.map((a) => a.trim().toLowerCase()).filter(Boolean);

  for (const char of existingCharacters) {
    const charNameClean = char.name.trim().toLowerCase();
    if (charNameClean === targetNameClean) {
      return {
        isDuplicate: true,
        match: { id: char.id, name: char.name, matchType: 'exact_name' },
      };
    }

    let parsedAliases: string[] = [];
    try {
      parsedAliases = JSON.parse(char.aliases || '[]');
    } catch {}

    const lowerAliases = parsedAliases.map((a) => a.trim().toLowerCase());
    if (lowerAliases.includes(targetNameClean)) {
      return {
        isDuplicate: true,
        match: { id: char.id, name: char.name, matchType: 'alias' },
      };
    }

    // 反向匹配：候选者的别名中是否命中了已有名字
    for (const ca of targetAliasesClean) {
      if (ca === charNameClean || lowerAliases.includes(ca)) {
        return {
          isDuplicate: true,
          match: { id: char.id, name: char.name, matchType: 'alias' },
        };
      }
    }
  }

  return { isDuplicate: false };
}

/**
 * 角色自动提议工具 — 允许 Pi Agent 在会话识别出新人物时，生成结构化草案并向创作者推荐
 */
export function createProposeCharacterTool(projectId: string): AgentTool {
  return {
    name: 'propose_character',
    label: '角色卡提议',
    description:
      '在对话中识别出重要新角色登场或用户提出新角色构想时调用。系统会自动进行消歧去重，生成带视觉锚点的卡片草案，供创作者一键采纳。',
    parameters: Type.Object({
      name: Type.String({ description: '角色标准姓名' }),
      aliases: Type.Optional(
        Type.Array(Type.String(), { description: '角色的代称、绰号或尊号' })
      ),
      role: Type.Union([
        Type.Literal('protagonist'),
        Type.Literal('antagonist'),
        Type.Literal('supporting'),
        Type.Literal('minor'),
      ]),
      summary: Type.String({ description: '一句话身份定位与特征概括' }),
      appearance: Type.String({ description: '外貌、穿着与具象体貌特征' }),
      visualAnchorPrompt: Type.String({
        description:
          '跨模态AI生图专用的英文视觉锚点提示词 (如 "blind astrologer, brass mask, starry robes, silver astrolabe, cinematic lighting")',
      }),
      personality: Type.Array(Type.String(), { description: '核心性格特质标签 (如 ["隐忍", "冷酷", "执念"])' }),
      backstory: Type.Optional(Type.String({ description: '人物简短渊源或背景交代' })),
      motivation: Type.String({ description: '核心内在驱动力或当前的具体诉求' }),
      weaknesses: Type.Optional(Type.Array(Type.String(), { description: '致命弱点或性格缺陷' })),
      abilities: Type.Optional(
        Type.Array(
          Type.Object({
            name: Type.String({ description: '能力或招式名称' }),
            description: Type.String({ description: '效果描述' }),
          })
        )
      ),
      constraints: Type.Optional(Type.Array(Type.String(), { description: '能力使用代价或禁忌' })),
      relationToActiveCharacters: Type.Optional(
        Type.Array(
          Type.Object({
            targetCharacterName: Type.String({ description: '关联的目标已有角色名称' }),
            relationType: Type.String({ description: '关系类型，如 "宿敌", "师徒", "挚友"' }),
            description: Type.String({ description: '关系渊源描述' }),
          })
        )
      ),
    }),
    execute: async (_toolCallId, args: unknown) => {
      const payload = args as CharacterProposalPayload;

      // 1. 实体消歧与别名对齐
      const disambig = checkEntityDisambiguation(
        projectId,
        payload.name,
        payload.aliases || []
      );

      if (disambig.isDuplicate && disambig.match) {
        return {
          content: [
            {
              type: 'text',
              text: `[实体已存在] 检测到角色【${disambig.match.name}】已在作品/宇宙档案中注册 (ID: ${disambig.match.id}, 匹配类型: ${disambig.match.matchType})。无需重复创建，请直接引用该角色。`,
            },
          ],
          details: {
            action: 'existing_match',
            match: disambig.match,
            payload,
          },
        };
      }

      // 2. 构造提议结果
      const proposalResult: CharacterProposalResult = {
        proposal: payload,
        isNew: true,
      };

      return {
        content: [
          {
            type: 'text',
            text: `已为新角色【${payload.name}】（${payload.summary}）生成结构化档案草案与视觉生图锚点，已呈现为提议卡等待创作者一键采纳。`,
          },
        ],
        details: {
          action: 'open_proposal_modal',
          proposal: proposalResult,
        },
      };
    },
  };
}

/**
 * 创作者一键采纳角色提议卡，原子化落盘至 characters 表与 L1 知识图谱
 */
export function acceptCharacterProposal(
  projectId: string,
  proposal: CharacterProposalPayload,
  workspaceId = 'default'
): Character {
  const drizzleDb = getDrizzleDb();
  const id = `char_${uuidv4()}`;
  const now = new Date().toISOString();

  const aliasesJson = JSON.stringify(proposal.aliases || []);
  const personalityJson = JSON.stringify(proposal.personality || []);
  const weaknessesJson = JSON.stringify(proposal.weaknesses || []);
  const abilitiesJson = JSON.stringify(proposal.abilities || []);
  const constraintsJson = JSON.stringify(proposal.constraints || []);

  drizzleDb
    .insert(schema.characters)
    .values({
      id,
      projectId,
      workspaceId,
      scope: 'project',
      name: proposal.name,
      aliases: aliasesJson,
      role: proposal.role,
      summary: proposal.summary,
      appearance: proposal.appearance,
      visualAnchorPrompt: proposal.visualAnchorPrompt,
      personality: personalityJson,
      backstory: proposal.backstory || '',
      motivation: proposal.motivation,
      weaknesses: weaknessesJson,
      abilities: abilitiesJson,
      constraints: constraintsJson,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  // 同步登记至 L1 知识图谱实体表 (knowledge_entities)
  drizzleDb
    .insert(schema.knowledgeEntities)
    .values({
      id: `ke_${id}`,
      projectId,
      type: 'character',
      name: proposal.name,
      summary: proposal.summary,
    })
    .run();

  // 处理关系登记
  if (proposal.relationToActiveCharacters && proposal.relationToActiveCharacters.length > 0) {
    for (const rel of proposal.relationToActiveCharacters) {
      const targetChar = drizzleDb.query.characters.findFirst({
        where: and(
          eq(schema.characters.projectId, projectId),
          eq(schema.characters.name, rel.targetCharacterName)
        ),
        columns: { id: true },
      }).sync();

      if (targetChar && targetChar.id) {
        drizzleDb
          .insert(schema.relationships)
          .values({
            id: `rel_${uuidv4()}`,
            projectId,
            sourceId: id,
            targetId: targetChar.id,
            type: rel.relationType,
            description: rel.description,
          })
          .run();
      }
    }
  }

  return {
    id,
    projectId,
    workspaceId,
    scope: 'project',
    name: proposal.name,
    aliases: proposal.aliases || [],
    role: proposal.role,
    summary: proposal.summary,
    appearance: proposal.appearance,
    portraits: [],
    relationships: [],
    currentState: { alive: true, tags: [] },
    visualAnchorPrompt: proposal.visualAnchorPrompt,
    personality: proposal.personality,
    backstory: proposal.backstory || '',
    motivation: proposal.motivation,
    weaknesses: proposal.weaknesses || [],
    abilities: (proposal.abilities as any) || [],
    constraints: proposal.constraints || [],
    createdAt: now,
    updatedAt: now,
  };
}
