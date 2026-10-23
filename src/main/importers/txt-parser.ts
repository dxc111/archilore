// ============================================================================
// Archilore — TXT 纯文本智能解析引擎 (TXT Novel Parser)
// 支持 UTF-8 / GBK 编码自适应探测、智能分卷分章、排版归一化与前言提取
// ============================================================================

import { readFileSync, statSync } from 'fs';
import { basename } from 'path';
import { extractArchiveCandidates } from '../../shared/manuscript-rules.js';
import type {
  TxtAnalysisResult,
  ParsedVolumePreview,
  ParsedChapterPreview,
} from '@shared/types/import.js';

/**
 * 卷匹配规则：
 * 匹配 "第一卷 卷名"、"第1卷: 卷名"、"Volume 1"、"卷一 少年游" 等
 */
export const VOLUME_REGEX =
  /^\s*(第[一二三四五六七八九十百千万0-9]+卷|Volume\s*\d+|卷[一二三四五六七八九十百千万0-9]+)\s*[:：\s]*(.*)$/i;

/**
 * 章节匹配规则：
 * 匹配 "第一章 标题"、"第10回 标题"、"Chapter 1"、"楔子"、"序章"、"尾声"、"番外" 等
 */
export const CHAPTER_REGEX =
  /^\s*(第[一二三四五六七八九十百千万0-9]+[章节回篇话幕折]|Chapter\s*\d+|[0-9]+[、. ]|楔子|引子|序章|序言|尾声|后记|番外(\s*[0-9一二三四五六七八九十]+)?)\s*[:：\s]*(.*)$/i;

/** 标题行长度上限阈值，超过则判定为正文内容防止误判 */
export const MAX_TITLE_LINE_LENGTH = 50;

/**
 * 计算字数统计：中文字符数 + 英文单词数（与 block-store 保持统一）
 */
export function countWords(text: string): number {
  if (!text) return 0;
  const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const words = (text.replace(/[\u4e00-\u9fff]/g, ' ').match(/\b\w+\b/g) || []).length;
  return chineseChars + words;
}

/**
 * 自适应探测 Buffer 编码并解码为 UTF-8 字符串
 * 优先处理 BOM 头，随后以 strict UTF-8 校验，失败时平滑回退至 GB18030 (覆盖 GBK / GB2312)
 */
export function detectAndDecode(buffer: Buffer): { text: string; encoding: string } {
  // 1. 检查 UTF-8 BOM (0xEF, 0xBB, 0xBF)
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xef &&
    buffer[1] === 0xbb &&
    buffer[2] === 0xbf
  ) {
    const text = new TextDecoder('utf-8').decode(buffer.subarray(3));
    return { text, encoding: 'UTF-8 (BOM)' };
  }

  // 2. 检查 UTF-16 LE BOM (0xFF, 0xFE)
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    const text = new TextDecoder('utf-16le').decode(buffer.subarray(2));
    return { text, encoding: 'UTF-16LE' };
  }

  // 3. 检查 UTF-16 BE BOM (0xFE, 0xFF)
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    const text = new TextDecoder('utf-16be').decode(buffer.subarray(2));
    return { text, encoding: 'UTF-16BE' };
  }

  // 4. 尝试严格 UTF-8 解码
  try {
    const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
    const text = utf8Decoder.decode(buffer);
    return { text, encoding: 'UTF-8' };
  } catch {
    // 5. UTF-8 出现非法序列时，回退到 GB18030 (涵盖 GBK, GB2312)
    try {
      const gbkDecoder = new TextDecoder('gb18030');
      const text = gbkDecoder.decode(buffer);
      return { text, encoding: 'GBK / GB18030' };
    } catch {
      // 保底 UTF-8 宽松解码（忽略损坏字节）
      const fallback = new TextDecoder('utf-8').decode(buffer);
      return { text: fallback, encoding: 'UTF-8 (Lossy)' };
    }
  }
}

/**
 * 将多行纯文本转换为 TipTap 段落 HTML
 */
export function formatLinesToTipTapHtml(lines: string[]): string {
  const paragraphs: string[] = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const safeText = trimmed
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
    paragraphs.push(`<p>${safeText}</p>`);
  }
  return paragraphs.length > 0 ? paragraphs.join('') : '<p></p>';
}

/**
 * 提取章节前段摘要供预览
 */
export function extractPreviewSnippet(lines: string[], maxLength = 240): string {
  const joined = lines
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');
  if (joined.length <= maxLength) return joined;
  return joined.slice(0, maxLength) + '...';
}

interface RawVolume {
  title: string;
  chapters: Array<{
    title: string;
    lines: string[];
  }>;
}

/**
 * 解析纯文本内容为结构化卷章数据
 */
export function parseTxtContent(rawText: string, defaultVolumeTitle = '第一卷 · 正文'): {
  preamble: string;
  volumes: ParsedVolumePreview[];
  totalWordCount: number;
  totalChapters: number;
} {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const allLines = normalized.split('\n');

  const preambleLines: string[] = [];
  const rawVolumes: RawVolume[] = [];

  let currentVolume: RawVolume | null = null;
  let currentChapterTitle: string | null = null;
  let currentChapterLines: string[] = [];
  let hasEncounteredFirstChapterOrVolume = false;

  const flushCurrentChapter = () => {
    if (currentChapterTitle !== null) {
      if (!currentVolume) {
        currentVolume = {
          title: defaultVolumeTitle,
          chapters: [],
        };
        rawVolumes.push(currentVolume);
      }
      currentVolume.chapters.push({
        title: currentChapterTitle,
        lines: currentChapterLines,
      });
      currentChapterTitle = null;
      currentChapterLines = [];
    }
  };

  for (const line of allLines) {
    const trimmed = line.trim();

    // 检查是否为分卷标题（长度需 <= MAX_TITLE_LINE_LENGTH）
    if (trimmed.length > 0 && trimmed.length <= MAX_TITLE_LINE_LENGTH && VOLUME_REGEX.test(trimmed)) {
      flushCurrentChapter();
      hasEncounteredFirstChapterOrVolume = true;
      currentVolume = {
        title: trimmed,
        chapters: [],
      };
      rawVolumes.push(currentVolume);
      continue;
    }

    // 检查是否为分章标题（长度需 <= MAX_TITLE_LINE_LENGTH）
    if (trimmed.length > 0 && trimmed.length <= MAX_TITLE_LINE_LENGTH && CHAPTER_REGEX.test(trimmed)) {
      flushCurrentChapter();
      hasEncounteredFirstChapterOrVolume = true;
      currentChapterTitle = trimmed;
      currentChapterLines = [];
      continue;
    }

    // 正文行或前言行
    if (!hasEncounteredFirstChapterOrVolume) {
      preambleLines.push(line);
    } else {
      currentChapterLines.push(line);
    }
  }

  // 收尾：将最后一个章节落入当前卷
  flushCurrentChapter();

  // 若未匹配到任何卷和章（如纯散文或未分章短篇），保底整篇作为单个章节
  if (rawVolumes.length === 0 || rawVolumes.every((v) => v.chapters.length === 0)) {
    const combinedLines = allLines.filter((l) => l.trim().length > 0);
    const singleChapter: ParsedChapterPreview = {
      title: '正文 · 开篇',
      content: formatLinesToTipTapHtml(combinedLines),
      wordCount: countWords(combinedLines.join('\n')),
      previewSnippet: extractPreviewSnippet(combinedLines),
    };
    return {
      preamble: '',
      volumes: [
        {
          title: defaultVolumeTitle,
          chapters: [singleChapter],
          wordCount: singleChapter.wordCount,
        },
      ],
      totalWordCount: singleChapter.wordCount,
      totalChapters: 1,
    };
  }

  // 组装最终结果
  let totalWords = 0;
  let totalChapters = 0;

  const finalVolumes: ParsedVolumePreview[] = rawVolumes
    .filter((v) => v.chapters.length > 0)
    .map((v) => {
      let volWords = 0;
      const parsedChapters: ParsedChapterPreview[] = v.chapters.map((c) => {
        const textContent = c.lines.join('\n');
        const cWords = countWords(textContent);
        volWords += cWords;
        totalWords += cWords;
        totalChapters += 1;

        return {
          title: c.title,
          content: formatLinesToTipTapHtml(c.lines),
          wordCount: cWords,
          previewSnippet: extractPreviewSnippet(c.lines),
        };
      });

      return {
        title: v.title,
        chapters: parsedChapters,
        wordCount: volWords,
      };
    });

  const cleanPreamble = preambleLines
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');

  return {
    preamble: cleanPreamble,
    volumes: finalVolumes,
    totalWordCount: totalWords,
    totalChapters,
  };
}

/**
 * 解析指定路径的 TXT 文件并生成分析结果摘要
 */
export function analyzeTxtFile(filePath: string): TxtAnalysisResult {
  const fileStat = statSync(filePath);
  const buffer = readFileSync(filePath);
  const { text, encoding } = detectAndDecode(buffer);

  const rawFileName = basename(filePath);
  const suggestedTitle = rawFileName.replace(/\.(txt|text|md|markdown)$/i, '').trim() || '未命名导入作品';

  const { preamble, volumes, totalWordCount, totalChapters } = parseTxtContent(text);
  const sample = volumes
    .flatMap((volume) => volume.chapters.map((chapter) => chapter.content))
    .join('\n')
    .slice(0, 80000);

  return {
    filePath,
    fileName: rawFileName,
    detectedEncoding: encoding,
    fileSizeBytes: fileStat.size,
    suggestedTitle,
    preamble,
    totalWordCount,
    totalChapters,
    totalVolumes: volumes.length,
    volumes,
    candidates: extractArchiveCandidates(sample),
  };
}
