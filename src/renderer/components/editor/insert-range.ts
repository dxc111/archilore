import type { Selection } from '@tiptap/pm/state';

/**
 * 把伴写草稿插回正文时替换的范围。
 * 选区正好覆盖整段（三击选段、或从段首拖到段尾）时替换段落本身，
 * 否则按段落插入会把原段拆开，留下一个空段。
 */
export function insertRange(selection: Selection): { from: number; to: number } {
  const { from, to, $from, $to } = selection;
  if (from === to) return { from, to };
  const startsBlock = $from.parent.isTextblock && $from.parentOffset === 0;
  const endsBlock = $to.parent.isTextblock && $to.parentOffset === $to.parent.content.size;
  if (startsBlock && endsBlock && $from.depth === $to.depth) {
    return { from: $from.before(), to: $to.after() };
  }
  return { from, to };
}
