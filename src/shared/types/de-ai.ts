// ============================================================================
// Archilore — 内置网文专属工具箱：「去 AI 味道」与动作化润色类型定义 (de-ai.ts)
// ============================================================================

export type DeAiIssueCategory =
  | 'cliche'           // 机械套话/虚假修饰 (嘴角玩味弧度、空气弥漫压抑)
  | 'moralizing'       // 段末作文式升华结语 (为日后风云揭开序幕)
  | 'show_dont_tell'   // 抽象概括缺乏白描 (感到极致的愤怒 -> 咬紧后槽牙)
  | 'discursive'       // 说明文议论文口吻 (值得一提的是、不难看出)
  | 'over_adorned';    // 滥用玄幻发光/虚浮特效 (周身环绕淡淡金光)

export interface DeAiIssue {
  id: string;
  category: DeAiIssueCategory;
  matchedText: string;
  index: number;
  length: number;
  explanation: string;
  suggestion: string;
}

export interface DeAiLintResult {
  totalIssues: number;
  aiTasteScore: number; // 0 ~ 100，越低越自然，越高表示 AI 味道越浓
  issues: DeAiIssue[];
  summary: string;
}

export type DeAiPolishStyle =
  | 'show_dont_tell'    // 强化动作生理白描 (Show, Don't Tell)
  | 'pacing_speedup'    // 网文短句提速重构 (短促有力，击碎冗长排比)
  | 'pure_de_ai';       // 纯净除味 (剔除套话与升华总结，保留原意)

export interface DeAiRewriteOptions {
  projectId: string;
  text: string;
  style: DeAiPolishStyle;
  customInstruction?: string;
  provider?: string;
  modelId?: string;
}

export interface DeAiRewriteResult {
  originalText: string;
  polishedText: string;
  style: DeAiPolishStyle;
  changesSummary: string[];
}
