// ============================================================================
// Archilore — Pi Agent 大纲操作工具集 (Outline Tools)
// 允许 AI Agent 在会话中直接读取、创建、更新、删除大纲分卷与章节
// ============================================================================

import { Type } from '@earendil-works/pi-ai';
import type { AgentTool } from '@earendil-works/pi-agent-core';
import { eq, and, isNull, sql, asc } from 'drizzle-orm';
import { getDrizzleDb, schema } from '../../storage/database.js';
import { v4 as uuidv4 } from 'uuid';

/**
 * 格式化大纲树为易于 LLM 阅读的结构化文本
 */
export function formatOutlineOverview(projectId: string): {
  treeText: string;
  totalVolumes: number;
  totalChapters: number;
  totalWords: number;
} {
  const drizzleDb = getDrizzleDb();
  const rawNodes = drizzleDb.query.outlineNodes.findMany({
    where: and(
      eq(schema.outlineNodes.projectId, projectId),
      isNull(schema.outlineNodes.deletedAt)
    ),
    orderBy: [asc(schema.outlineNodes.sortOrder)],
  }).sync();

  if (!rawNodes || rawNodes.length === 0) {
    return {
      treeText: '（当前作品尚未创建任何大纲分卷或章节）',
      totalVolumes: 0,
      totalChapters: 0,
      totalWords: 0,
    };
  }

  const volumes = rawNodes.filter((n) => n.level === 'volume');
  const chapters = rawNodes.filter((n) => n.level === 'chapter');

  let totalWords = 0;
  rawNodes.forEach((n) => {
    totalWords += n.wordCount || 0;
  });

  const lines: string[] = [];

  if (volumes.length === 0) {
    // 无分卷，全部为独立章节
    lines.push('【单卷结构】');
    chapters.forEach((ch, idx) => {
      const syn = ch.synopsis ? ` — 梗概: ${ch.synopsis}` : '';
      lines.push(`  ${idx + 1}. [章节 ID: ${ch.id}] 【${ch.title}】(字数: ${ch.wordCount}, 状态: ${ch.status})${syn}`);
    });
  } else {
    // 多卷分层结构
    volumes.forEach((vol, vIdx) => {
      const volChapters = chapters.filter((c) => c.parentId === vol.id);
      const volSyn = vol.synopsis ? ` (梗概: ${vol.synopsis})` : '';
      lines.push(`第 ${vIdx + 1} 卷: [分卷 ID: ${vol.id}] 【${vol.title}】${volSyn}`);
      if (volChapters.length === 0) {
        lines.push('    （本卷暂无章节）');
      } else {
        volChapters.forEach((ch, cIdx) => {
          const chSyn = ch.synopsis ? ` — 梗概: ${ch.synopsis}` : '';
          lines.push(`    第 ${cIdx + 1} 章: [章节 ID: ${ch.id}] 【${ch.title}】(状态: ${ch.status})${chSyn}`);
        });
      }
    });

    // 孤立章节 (未挂载到任何分卷)
    const orphanChapters = chapters.filter((c) => !c.parentId || !volumes.some((v) => v.id === c.parentId));
    if (orphanChapters.length > 0) {
      lines.push('未归卷章节:');
      orphanChapters.forEach((ch, idx) => {
        const chSyn = ch.synopsis ? ` — 梗概: ${ch.synopsis}` : '';
        lines.push(`    ${idx + 1}. [章节 ID: ${ch.id}] 【${ch.title}】(状态: ${ch.status})${chSyn}`);
      });
    }
  }

  return {
    treeText: lines.join('\n'),
    totalVolumes: volumes.length,
    totalChapters: chapters.length,
    totalWords,
  };
}

/**
 * 1. 查询作品完整大纲工具
 */
export function createGetOutlineTool(projectId: string): AgentTool {
  return {
    name: 'get_outline',
    label: '获取完整大纲',
    description: '获取当前作品的完整大纲树（分卷、章节、ID、标题、状态、字数及剧情梗概）。在规划后续章节、梳理伏笔或调整大纲结构前调用。',
    parameters: Type.Object({
      targetProjectId: Type.Optional(Type.String({ description: '作品ID，留空默认当前作品' })),
    }),
    execute: async (_toolCallId, args: unknown) => {
      const { targetProjectId } = (args as { targetProjectId?: string }) || {};
      const pid = targetProjectId || projectId;
      const overview = formatOutlineOverview(pid);

      return {
        content: [
          {
            type: 'text',
            text: `[作品大纲全貌统计: 共 ${overview.totalVolumes} 卷，${overview.totalChapters} 章，总字数约 ${overview.totalWords} 字]\n\n${overview.treeText}`,
          },
        ],
        details: overview,
      };
    },
  };
}

/**
 * 2. 创建大纲节点工具 (分卷或章节)
 */
export function createOutlineNodeTool(projectId: string): AgentTool {
  return {
    name: 'create_outline_node',
    label: '创建大纲节点',
    description: '在作品大纲树中直接创建一个新的分卷 (volume) 或章节 (chapter)。系统会自动计算排序位置并持久化存盘。',
    parameters: Type.Object({
      title: Type.String({ description: '分卷或章节的标题，如 "第一卷 龙潜深渊" 或 "第三章 绝处逢生"' }),
      level: Type.Union([Type.Literal('volume'), Type.Literal('chapter')], {
        description: '节点层级：volume (分卷) 或 chapter (章节)',
      }),
      parentId: Type.Optional(Type.String({ description: '所属父分卷ID。如果不指定且 level 为 chapter，系统自动挂靠在第一个分卷或作为独立章节' })),
      synopsis: Type.Optional(Type.String({ description: '该卷/章的核心剧情梗概、主要冲突与伏笔设计' })),
      status: Type.Optional(
        Type.Union([
          Type.Literal('idea'),
          Type.Literal('draft'),
          Type.Literal('revised'),
          Type.Literal('final'),
        ], { description: '创作状态，默认为 idea' })
      ),
    }),
    execute: async (_toolCallId, args: unknown) => {
      const { title, level, parentId, synopsis, status } = args as {
        title: string;
        level: 'volume' | 'chapter';
        parentId?: string;
        synopsis?: string;
        status?: 'idea' | 'draft' | 'revised' | 'final';
      };

      const drizzleDb = getDrizzleDb();
      let targetParentId: string | null = parentId || null;

      // 如果创建的是章节且未指定 parentId，尝试挂靠在已有第一卷下
      if (level === 'chapter' && !targetParentId) {
        const firstVolume = drizzleDb.query.outlineNodes.findFirst({
          where: and(
            eq(schema.outlineNodes.projectId, projectId),
            eq(schema.outlineNodes.level, 'volume'),
            isNull(schema.outlineNodes.deletedAt)
          ),
          orderBy: [asc(schema.outlineNodes.sortOrder)],
        }).sync();
        if (firstVolume) {
          targetParentId = firstVolume.id;
        }
      }

      // 计算下一个 sortOrder
      const maxRows = drizzleDb
        .select({ maxOrder: sql<number | null>`MAX(${schema.outlineNodes.sortOrder})` })
        .from(schema.outlineNodes)
        .where(
          targetParentId
            ? and(
                eq(schema.outlineNodes.projectId, projectId),
                eq(schema.outlineNodes.parentId, targetParentId),
                isNull(schema.outlineNodes.deletedAt)
              )
            : and(
                eq(schema.outlineNodes.projectId, projectId),
                isNull(schema.outlineNodes.parentId),
                isNull(schema.outlineNodes.deletedAt)
              )
        )
        .all();
      const order = (maxRows[0]?.maxOrder ?? -1) + 1;

      const id = uuidv4();
      const now = new Date().toISOString();

      drizzleDb
        .insert(schema.outlineNodes)
        .values({
          id,
          projectId,
          parentId: targetParentId,
          title: title.trim(),
          level,
          sortOrder: order,
          status: status || 'idea',
          synopsis: synopsis?.trim() || '',
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const createdNode = {
        id,
        projectId,
        parentId: targetParentId,
        title: title.trim(),
        level,
        order,
        status: status || 'idea',
        synopsis: synopsis?.trim() || '',
      };

      const levelLabel = level === 'volume' ? '分卷' : '章节';
      return {
        content: [
          {
            type: 'text',
            text: `已成功在大纲中创建${levelLabel}【${title}】(ID: ${id})。${synopsis ? `\n梗概：${synopsis}` : ''}`,
          },
        ],
        details: { action: 'create_outline_node', node: createdNode },
      };
    },
  };
}

/**
 * 3. 更新大纲节点工具
 */
export function createUpdateOutlineNodeTool(projectId: string): AgentTool {
  return {
    name: 'update_outline_node',
    label: '更新大纲节点',
    description: '修改大纲树中已有分卷或章节的标题、剧情概要 (synopsis) 或创作状态。',
    parameters: Type.Object({
      nodeId: Type.String({ description: '要修改的大纲节点ID' }),
      title: Type.Optional(Type.String({ description: '修改后的标题' })),
      synopsis: Type.Optional(Type.String({ description: '修改后的剧情大纲梗概' })),
      status: Type.Optional(
        Type.Union([
          Type.Literal('idea'),
          Type.Literal('draft'),
          Type.Literal('revised'),
          Type.Literal('final'),
        ], { description: '创作状态' })
      ),
    }),
    execute: async (_toolCallId, args: unknown) => {
      const { nodeId, title, synopsis, status } = args as {
        nodeId: string;
        title?: string;
        synopsis?: string;
        status?: 'idea' | 'draft' | 'revised' | 'final';
      };

      const drizzleDb = getDrizzleDb();
      const existing = drizzleDb.query.outlineNodes.findFirst({
        where: and(
          eq(schema.outlineNodes.id, nodeId),
          eq(schema.outlineNodes.projectId, projectId),
          isNull(schema.outlineNodes.deletedAt)
        ),
      }).sync();

      if (!existing) {
        return {
          content: [{ type: 'text', text: `未找到 ID 为 ${nodeId} 的有效大纲节点，无法更新。` }],
          details: { success: false, nodeId },
        };
      }

      const now = new Date().toISOString();
      const updateData: Record<string, any> = { updatedAt: now };
      if (title !== undefined) updateData.title = title.trim();
      if (synopsis !== undefined) updateData.synopsis = synopsis.trim();
      if (status !== undefined) updateData.status = status;

      drizzleDb
        .update(schema.outlineNodes)
        .set(updateData)
        .where(eq(schema.outlineNodes.id, nodeId))
        .run();

      const finalTitle = title !== undefined ? title.trim() : existing.title;
      return {
        content: [
          {
            type: 'text',
            text: `已成功更新大纲节点【${finalTitle}】(ID: ${nodeId})。${synopsis ? `\n新梗概：${synopsis}` : ''}`,
          },
        ],
        details: { action: 'update_outline_node', nodeId, updated: updateData },
      };
    },
  };
}

/**
 * 4. 删除大纲节点工具。只生成确认，创作者点确认后才移入回收站。
 */
export function acceptOutlineDeletion(
  projectId: string,
  nodeId: string
): { deleted: boolean; title: string } {
  const drizzleDb = getDrizzleDb();
  const existing = drizzleDb.query.outlineNodes.findFirst({
    where: and(
      eq(schema.outlineNodes.id, nodeId),
      eq(schema.outlineNodes.projectId, projectId),
      isNull(schema.outlineNodes.deletedAt)
    ),
  }).sync();

  if (!existing) return { deleted: false, title: '' };

  const now = new Date().toISOString();
  if (existing.level === 'volume') {
    drizzleDb
      .update(schema.outlineNodes)
      .set({ deletedAt: now, updatedAt: now })
      .where(
        and(eq(schema.outlineNodes.parentId, nodeId), isNull(schema.outlineNodes.deletedAt))
      )
      .run();
  }

  drizzleDb
    .update(schema.outlineNodes)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(schema.outlineNodes.id, nodeId))
    .run();

  return { deleted: true, title: existing.title };
}

export function createDeleteOutlineNodeTool(projectId: string): AgentTool {
  return {
    name: 'delete_outline_node',
    label: '删除大纲节点',
    description: '请创作者确认后，再把指定章节或分卷移入回收站。调用本身不会删除。',
    parameters: Type.Object({
      nodeId: Type.String({ description: '准备移入回收站的大纲节点ID' }),
    }),
    execute: async (_toolCallId, args: unknown) => {
      const { nodeId } = args as { nodeId: string };
      const drizzleDb = getDrizzleDb();
      const existing = drizzleDb.query.outlineNodes.findFirst({
        where: and(
          eq(schema.outlineNodes.id, nodeId),
          eq(schema.outlineNodes.projectId, projectId),
          isNull(schema.outlineNodes.deletedAt)
        ),
      }).sync();

      if (!existing) {
        return {
          content: [{ type: 'text', text: `未找到 ID 为 ${nodeId} 的有效大纲节点。` }],
          details: { success: false, nodeId },
        };
      }

      return {
        content: [
          {
            type: 'text',
            text: `已准备将【${existing.title}】移入回收站，等待创作者确认。尚未删除。`,
          },
        ],
        details: {
          pending: true,
          action: 'open_outline_delete',
          payload: { nodeId: existing.id, title: existing.title },
        },
      };
    },
  };
}

/**
 * 5. 批量生成章节大纲工具
 */
export function createBatchCreateChaptersTool(projectId: string): AgentTool {
  return {
    name: 'batch_create_chapters',
    label: '批量生成章节',
    description: '为指定分卷连续批量创建多个章节及其剧情梗概。非常适合在主线构思时一次性规划后续章节走向。',
    parameters: Type.Object({
      parentId: Type.Optional(Type.String({ description: '所属父分卷ID。若不指定则自动分配到第一个分卷' })),
      chapters: Type.Array(
        Type.Object({
          title: Type.String({ description: '章节标题' }),
          synopsis: Type.Optional(Type.String({ description: '章节剧情概要与核心事件' })),
        }),
        { description: '待创建的章节列表' }
      ),
    }),
    execute: async (_toolCallId, args: unknown) => {
      const { parentId, chapters } = args as {
        parentId?: string;
        chapters: Array<{ title: string; synopsis?: string }>;
      };

      if (!chapters || chapters.length === 0) {
        return {
          content: [{ type: 'text', text: '提供的章节列表为空，未创建任何章节。' }],
          details: { count: 0 },
        };
      }

      const drizzleDb = getDrizzleDb();
      let targetParentId: string | null = parentId || null;

      if (!targetParentId) {
        const firstVolume = drizzleDb.query.outlineNodes.findFirst({
          where: and(
            eq(schema.outlineNodes.projectId, projectId),
            eq(schema.outlineNodes.level, 'volume'),
            isNull(schema.outlineNodes.deletedAt)
          ),
          orderBy: [asc(schema.outlineNodes.sortOrder)],
        }).sync();
        if (firstVolume) {
          targetParentId = firstVolume.id;
        }
      }

      const maxRows = drizzleDb
        .select({ maxOrder: sql<number | null>`MAX(${schema.outlineNodes.sortOrder})` })
        .from(schema.outlineNodes)
        .where(
          targetParentId
            ? and(
                eq(schema.outlineNodes.projectId, projectId),
                eq(schema.outlineNodes.parentId, targetParentId),
                isNull(schema.outlineNodes.deletedAt)
              )
            : and(
                eq(schema.outlineNodes.projectId, projectId),
                isNull(schema.outlineNodes.parentId),
                isNull(schema.outlineNodes.deletedAt)
              )
        )
        .all();
      let startOrder = (maxRows[0]?.maxOrder ?? -1) + 1;

      const created: Array<{ id: string; title: string; synopsis: string; order: number }> = [];
      const now = new Date().toISOString();

      for (const ch of chapters) {
        const id = uuidv4();
        drizzleDb
          .insert(schema.outlineNodes)
          .values({
            id,
            projectId,
            parentId: targetParentId,
            title: ch.title.trim(),
            level: 'chapter',
            sortOrder: startOrder,
            status: 'idea',
            synopsis: ch.synopsis?.trim() || '',
            createdAt: now,
            updatedAt: now,
          })
          .run();

        created.push({
          id,
          title: ch.title.trim(),
          synopsis: ch.synopsis?.trim() || '',
          order: startOrder,
        });
        startOrder++;
      }

      const summaryList = created.map((c, i) => `${i + 1}. 【${c.title}】${c.synopsis ? `(${c.synopsis})` : ''}`).join('\n');
      return {
        content: [
          {
            type: 'text',
            text: `已成功批量创建 ${created.length} 个章节：\n${summaryList}`,
          },
        ],
        details: { action: 'batch_create_chapters', createdCount: created.length, created },
      };
    },
  };
}
