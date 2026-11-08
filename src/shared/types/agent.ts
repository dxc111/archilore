// ============================================================================
// Archilore — 共享类型：创作辅助
// ============================================================================

export interface WizardOutput {
  projectName: string;
  axioms: Array<{
    title: string;
    content: string;
    category: string;
  }>;
  protagonist: {
    name: string;
    aliases: string[];
    summary: string;
    appearance: string;
    visualAnchorPrompt: string;
    personality: string[];
    backstory: string;
    motivation: string;
    abilities: Array<{ name: string; description: string }>;
  };
  outline: {
    volumeTitle: string;
    chapters: Array<{
      title: string;
      synopsis: string;
    }>;
  };
}

export interface AuditResult {
  passed: boolean;
  violations: AuditViolation[];
}

export interface AuditViolation {
  type: 'axiom' | 'character' | 'geography' | 'timeline' | 'foreshadowing';
  severity: 'error' | 'warning';
  message: string;
  rule: string;
  suggestion: string;
  /** 正文里的原句，点开可定位 */
  quote?: string;
  relatedId?: string;
}
