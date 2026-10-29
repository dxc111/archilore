// ============================================================================
// Archilore — TXT 纯文本导出引擎
// ============================================================================

import { writeFileSync } from 'fs';
import { eq, and, asc, isNull } from 'drizzle-orm';
import { getDrizzleDb, schema } from '../storage/database.js';
import { loadBlocks } from '../storage/block-store.js';
import { proseText } from '../../shared/manuscript-rules.js';

export interface TxtExportOptions {
  projectId: string;
  outputPath: string;
  includeAxioms?: boolean;
  includeCharacters?: boolean;
}

export async function exportToTxt(
  options: TxtExportOptions
): Promise<{ success: boolean; totalWords: number }> {
  const drizzleDb = getDrizzleDb();
  const { projectId, outputPath, includeAxioms = true, includeCharacters = true } = options;

  const project = await drizzleDb.query.projects.findFirst({
    where: eq(schema.projects.id, projectId),
    columns: { name: true, description: true },
  });

  if (!project) throw new Error(`Project not found: ${projectId}`);

  const lines: string[] = [];

  // 1. 书名与简介
  lines.push('='.repeat(48));
  lines.push(`  ${project.name}`);
  lines.push('='.repeat(48));
  lines.push('');
  if (project.description) {
    lines.push(`【作品简介】\n${project.description}\n`);
  }

  // 2. 角色列表（附录）
  if (includeCharacters) {
    const characters = await drizzleDb.query.characters.findMany({
      where: eq(schema.characters.projectId, projectId),
      columns: { name: true, role: true, summary: true },
    });

    if (characters.length > 0) {
      lines.push('----------------------------------------');
      lines.push('【登场角色】');
      characters.forEach((c) => {
        lines.push(`• ${c.name} (${c.role}): ${c.summary}`);
      });
      lines.push('----------------------------------------\n');
    }
  }

  // 3. 世界观公理（附录）
  if (includeAxioms) {
    const axioms = await drizzleDb.query.axioms.findMany({
      where: and(
        eq(schema.axioms.projectId, projectId),
        eq(schema.axioms.enabled, 1)
      ),
      columns: { title: true, content: true, category: true },
    });

    if (axioms.length > 0) {
      lines.push('----------------------------------------');
      lines.push('【世界观法则 (L0)】');
      axioms.forEach((a, i) => {
        lines.push(`${i + 1}. [${a.category}] ${a.title}: ${a.content}`);
      });
      lines.push('----------------------------------------\n');
    }
  }

  // 4. 正文节点遍历
  const nodes = await drizzleDb.query.outlineNodes.findMany({
    where: and(eq(schema.outlineNodes.projectId, projectId), isNull(schema.outlineNodes.deletedAt)),
    orderBy: [asc(schema.outlineNodes.sortOrder)],
  });

  let totalWords = 0;

  for (const node of nodes) {
    const isVolume = node.level === 'volume';

    if (isVolume) {
      lines.push('');
      lines.push(`### 【${node.title}】`);
      lines.push('');
    } else {
      lines.push('');
      lines.push(`第 ${node.title}`);
      lines.push('-'.repeat(30));
    }

    const blocks = loadBlocks(projectId, node.id);
    const chapterLines: string[] = [];
    for (const block of blocks) {
      const rawContent =
        typeof block.content === 'string'
          ? block.content
          : JSON.stringify(block.content);
      const cleanText = proseText(rawContent);
      if (cleanText) {
        chapterLines.push(`  ${cleanText}\n`);
        totalWords += block.wordCount || cleanText.length;
      }
    }

    if (!isVolume && chapterLines.length === 0) {
      lines.pop();
      lines.pop();
      lines.pop();
      continue;
    }
    lines.push(...chapterLines);
  }

  lines.push('');
  lines.push('='.repeat(48));
  lines.push(`  — 全书完 (共计约 ${totalWords} 字) —`);
  lines.push('='.repeat(48));

  writeFileSync(outputPath, lines.join('\n'), 'utf-8');
  return { success: true, totalWords };
}
