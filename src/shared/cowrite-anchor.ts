import type { CowriteRequestContext } from './types/index.js';

/** 光标前带给后端的引文长度，用于在已保存正文里重新找到光标。 */
const QUOTE_CHARS = 32;
/** 稿纸原文窗口：保存失败或对不上时，后端用这段文字。 */
const FALLBACK_BEFORE = 4000;
const FALLBACK_AFTER = 1000;

/**
 * 由稿纸上光标前后的纯文本生成伴写请求的结构化材料。
 * 文本口径与后端 `prose_text` 一致：段落之间是一个空行，偏移为 UTF-16。
 */
export function cowriteAnchor(
  nodeId: string,
  before: string,
  after: string,
  selected: string,
  withSelection: boolean
): CowriteRequestContext {
  const context: CowriteRequestContext = {
    cursor: { nodeId, offset: before.length, quoteBefore: before.slice(-QUOTE_CHARS) },
    fallbackWindow: { before: before.slice(-FALLBACK_BEFORE), after: after.slice(0, FALLBACK_AFTER) },
  };
  if (withSelection && selected.trim()) {
    context.selection = { text: selected };
  }
  return context;
}
