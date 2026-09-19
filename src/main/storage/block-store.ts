// ============================================================================
// ArchiLore — Block 分块文件存储引擎
// ============================================================================

import { app } from 'electron';
import { join } from 'path';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { createHash } from 'crypto';
import type { ContentBlock } from '@shared/types/index.js';

function getProjectBlocksDir(projectId: string): string {
  const userDataPath = app.getPath('userData');
  const blocksDir = join(userDataPath, 'projects', projectId, 'blocks');
  if (!existsSync(blocksDir)) {
    mkdirSync(blocksDir, { recursive: true });
  }
  return blocksDir;
}

function getNodeBlocksFilePath(projectId: string, nodeId: string): string {
  return join(getProjectBlocksDir(projectId), `${nodeId}.json`);
}

/**
 * 读取大纲节点对应的 ContentBlock 列表
 */
export function loadBlocks(projectId: string, nodeId: string): ContentBlock[] {
  const filePath = getNodeBlocksFilePath(projectId, nodeId);
  if (!existsSync(filePath)) {
    return [];
  }
  try {
    const raw = readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as ContentBlock[];
  } catch (err) {
    console.error(`Failed to read blocks for node ${nodeId}:`, err);
    return [];
  }
}

/**
 * 保存大纲节点对应的 ContentBlock 列表，自动计算哈希与字数
 */
export function saveBlocks(
  projectId: string,
  nodeId: string,
  blocks: ContentBlock[]
): { success: boolean; totalWordCount: number; hash: string } {
  const filePath = getNodeBlocksFilePath(projectId, nodeId);
  let totalWordCount = 0;

  const enrichedBlocks = blocks.map((block, index) => {
    const blockContentStr = JSON.stringify(block.content || '');
    const blockHash = createHash('sha256').update(blockContentStr).digest('hex').slice(0, 16);
    
    // 简易字数统计：中文字符数 + 英文单词数
    const textContent = typeof block.content === 'string' ? block.content : JSON.stringify(block.content);
    const chineseChars = (textContent.match(/[\u4e00-\u9fff]/g) || []).length;
    const words = (textContent.replace(/[\u4e00-\u9fff]/g, ' ').match(/\b\w+\b/g) || []).length;
    const wordCount = chineseChars + words;
    totalWordCount += wordCount;

    return {
      ...block,
      order: index,
      wordCount,
      hash: blockHash,
      updatedAt: new Date().toISOString(),
    };
  });

  const allContentStr = JSON.stringify(enrichedBlocks);
  const overallHash = createHash('sha256').update(allContentStr).digest('hex').slice(0, 16);

  try {
    writeFileSync(filePath, JSON.stringify(enrichedBlocks, null, 2), 'utf-8');
    return { success: true, totalWordCount, hash: overallHash };
  } catch (err) {
    console.error(`Failed to write blocks for node ${nodeId}:`, err);
    return { success: false, totalWordCount: 0, hash: '' };
  }
}
