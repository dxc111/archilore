// ============================================================================
// ArchiLore — TXT 纯文本导出引擎
// ============================================================================

import { writeFileSync } from 'fs';
import { getDatabase } from '../storage/database.js';
import { loadBlocks } from '../storage/block-store.js';
import type { OutlineNode } from '@shared/types/index.js';

export interface TxtExportOptions {
  projectId: string;
  outputPath: string;
  includeAxioms?: boolean;
  includeCharacters?: boolean;
}

export function exportToTxt(options: TxtExportOptions): { success: boolean; totalWords: number } {
  const db = getDatabase();
  const { projectId, outputPath, includeAxioms = true, includeCharacters = true } = options;

  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as
    | { name: string; description: string }
    | undefined;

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
    const characters = db
      .prepare('SELECT name, role, summary FROM characters WHERE project_id = ?')
      .all(projectId) as Array<{ name: string; role: string; summary: string }>;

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
    const axioms = db
      .prepare('SELECT title, content, category FROM axioms WHERE project_id = ? AND enabled = 1')
      .all(projectId) as Array<{ title: string; content: string; category: string }>;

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
  const nodes = db
    .prepare('SELECT * FROM outline_nodes WHERE project_id = ? ORDER BY sort_order ASC')
    .all(projectId) as OutlineNode[];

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
    for (const block of blocks) {
      const rawContent =
        typeof block.content === 'string'
          ? block.content
          : JSON.stringify(block.content);

      // 去除 HTML 标签提取纯文本
      const cleanText = rawContent
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .trim();

      if (cleanText) {
        lines.push(`  ${cleanText}\n`);
        totalWords += block.wordCount || cleanText.length;
      }
    }
  }

  lines.push('');
  lines.push('='.repeat(48));
  lines.push(`  — 全书完 (共计约 ${totalWords} 字) —`);
  lines.push('='.repeat(48));

  writeFileSync(outputPath, lines.join('\n'), 'utf-8');
  return { success: true, totalWords };
}
