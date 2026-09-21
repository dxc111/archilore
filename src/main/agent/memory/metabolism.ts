// ============================================================================
// Archilore — 长期记忆代谢引擎 (Memory Metabolism)
// ============================================================================

import { eq } from 'drizzle-orm';
import { getDrizzleDb, schema } from '../../storage/database.js';
import { getActivePathMessages, getChatSession } from '../chat-session.js';
import { getPiModels, resolvePiModel, getProviderCallAuth } from '../llm-client.js';
import type { MetabolismResult } from '@shared/types/index.js';
import { v4 as uuidv4 } from 'uuid';

export const METABOLISM_SYSTEM_PROMPT = `你是 Archilore 的叙事记忆代谢引擎。
你的任务是将创作者与伴写 Agent 在一段会话中的推演和对话历史，消化提炼为结构化长期记忆：

你必须严格输出合法的 JSON 格式（不要附带任何 markdown 标记外的闲聊）：
{
  "summary": "100~200字的高密度剧情推演摘要",
  "keyEvents": ["核心事件1", "核心事件2"],
  "characterStateChanges": [
    { "characterName": "角色名", "change": "状态/心境/负伤/获得物变更" }
  ],
  "relationshipChanges": [
    { "sourceName": "角色A", "targetName": "角色B", "change": "关系变化描述" }
  ],
  "plantedForeshadowing": [
    { "description": "新埋下的未解悬念或伏笔线索" }
  ]
}`;

/**
 * 将指定会话的历史对话代谢沉淀为 L1 图谱与 L2 滚动摘要
 */
export async function metabolizeChatSession(
  sessionId: string,
  provider = 'anthropic',
  modelId = 'claude-3-5-sonnet-20241022'
): Promise<MetabolismResult> {
  const session = getChatSession(sessionId);
  if (!session) {
    throw new Error(`Chat session not found: ${sessionId}`);
  }

  const messages = getActivePathMessages(sessionId);
  if (messages.length === 0) {
    return {
      sessionId,
      summary: '',
      keyEvents: [],
      characterStateChanges: [],
      relationshipChanges: [],
      plantedForeshadowing: [],
    };
  }

  // 整理会话内容纯文本
  const dialogueText = messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => `[${m.role.toUpperCase()}]: ${m.content}`)
    .join('\n\n');

  let result: MetabolismResult | null = null;

  // 尝试通过 LLM 深度提取
  try {
    const models = getPiModels();
    const model = resolvePiModel(provider, modelId);
    const auth = getProviderCallAuth(provider);

    if (auth && auth.apiKey) {
      const response = await models.complete(
        model,
        {
          systemPrompt: METABOLISM_SYSTEM_PROMPT,
          messages: [
            {
              role: 'user' as const,
              content: `请对以下会话推演记录进行记忆代谢：\n\n${dialogueText}`,
              timestamp: Date.now(),
            },
          ],
        },
        { ...auth, temperature: 0.2 }
      );

      const textBlock = response.content.find((b) => b.type === 'text');
      if (textBlock && 'text' in textBlock) {
        const rawJson = textBlock.text
          .trim()
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/\s*```$/i, '');
        const parsed = JSON.parse(rawJson);
        result = {
          sessionId,
          summary: parsed.summary || '',
          keyEvents: parsed.keyEvents || [],
          characterStateChanges: parsed.characterStateChanges || [],
          relationshipChanges: parsed.relationshipChanges || [],
          plantedForeshadowing: parsed.plantedForeshadowing || [],
        };
      }
    }
  } catch (err) {
    console.warn('[metabolizeChatSession] LLM extraction failed or no auth, falling back to rule heuristic:', err);
  }

  // 兜底规则启发式代谢
  if (!result) {
    const firstMsg = messages.find((m) => m.role === 'user')?.content.slice(0, 80) || '';
    const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant')?.content.slice(0, 120) || '';
    result = {
      sessionId,
      summary: `会话围绕【${firstMsg}...】展开推演，阶段性成果：${lastAssistantMsg}...`,
      keyEvents: ['完成本段剧情研讨与起草'],
      characterStateChanges: [],
      relationshipChanges: [],
      plantedForeshadowing: [],
    };
  }

  // 1. 将代谢摘要写回 chat_sessions 表
  const now = new Date().toISOString();
  const drizzleDb = getDrizzleDb();

  drizzleDb
    .update(schema.chatSessions)
    .set({
      contextSummary: result.summary,
      updatedAt: now,
    })
    .where(eq(schema.chatSessions.id, sessionId))
    .run();

  // 2. 若绑定了 outline_node，写入/更新 L2 rolling_summaries 与 outline_nodes.ai_summary
  if (session.nodeId) {
    const node = await drizzleDb.query.outlineNodes.findFirst({
      where: eq(schema.outlineNodes.id, session.nodeId),
      columns: { title: true, level: true },
    });

    const nodeTitle = node?.title || '未命名章节';
    const nodeLevel = node?.level || 'chapter';

    drizzleDb
      .insert(schema.rollingSummaries)
      .values({
        nodeId: session.nodeId,
        projectId: session.projectId,
        nodeTitle,
        level: nodeLevel,
        summary: result.summary,
        keyEvents: JSON.stringify(result.keyEvents),
        characterStateChanges: JSON.stringify(result.characterStateChanges),
        relationshipChanges: JSON.stringify(result.relationshipChanges),
        generatedAt: now,
      })
      .onConflictDoUpdate({
        target: schema.rollingSummaries.nodeId,
        set: {
          summary: result.summary,
          keyEvents: JSON.stringify(result.keyEvents),
          characterStateChanges: JSON.stringify(result.characterStateChanges),
          relationshipChanges: JSON.stringify(result.relationshipChanges),
          generatedAt: now,
        },
      })
      .run();

    drizzleDb
      .update(schema.outlineNodes)
      .set({
        aiSummary: result.summary,
        summaryUpdatedAt: now,
      })
      .where(eq(schema.outlineNodes.id, session.nodeId))
      .run();
  }

  // 3. 将新提炼出的伏笔写入 foreshadowing 表
  if (result.plantedForeshadowing && result.plantedForeshadowing.length > 0 && session.nodeId) {
    for (const fs of result.plantedForeshadowing) {
      if (fs.description) {
        drizzleDb
          .insert(schema.foreshadowing)
          .values({
            id: `fs_${uuidv4()}`,
            projectId: session.projectId,
            nodeId: session.nodeId,
            description: fs.description,
            type: 'plant',
            resolved: 0,
          })
          .run();
      }
    }
  }

  return result;
}
