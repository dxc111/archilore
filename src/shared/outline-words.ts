export interface WordCountNode {
  wordCount?: number;
  children?: WordCountNode[];
}

/** 节点自己的正文，再加上全部下层节点。 */
export function subtreeWordCount(node: WordCountNode): number {
  const own = node.wordCount || 0;
  const nested = node.children?.reduce((sum, child) => sum + subtreeWordCount(child), 0) ?? 0;
  return own + nested;
}
