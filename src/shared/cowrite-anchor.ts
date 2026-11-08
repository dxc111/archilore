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

const MODES = ['chat', 'draft', 'rewrite', 'plan', 'brainstorm', 'ask', 'check'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * 读回作者消息上记下的这一轮材料（后端写在 metadata.request），
 * 供“换一种写法”从同一处按原样重发：模式、选段、光标、附加设定。
 */
export function storedRequestContext(metadata: unknown): CowriteRequestContext | undefined {
  let raw: unknown = metadata;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return undefined;
    }
  }
  if (!isRecord(raw) || !isRecord(raw.request)) return undefined;
  const asked = raw.request;
  const context: CowriteRequestContext = {};
  const mode = MODES.find((m) => m === asked.mode);
  if (mode) context.mode = mode;
  if (isRecord(asked.selection) && typeof asked.selection.text === 'string' && asked.selection.text.trim()) {
    context.selection = { text: asked.selection.text };
  }
  const cursor = asked.cursor;
  if (isRecord(cursor) && typeof cursor.nodeId === 'string' && typeof cursor.offset === 'number') {
    context.cursor = {
      nodeId: cursor.nodeId,
      offset: cursor.offset,
      quoteBefore: typeof cursor.quoteBefore === 'string' ? cursor.quoteBefore : '',
    };
  }
  if (Array.isArray(asked.attachedLoreIds)) {
    const ids = asked.attachedLoreIds.filter((id): id is string => typeof id === 'string');
    if (ids.length > 0) context.attachedLoreIds = ids;
  }
  return context;
}
