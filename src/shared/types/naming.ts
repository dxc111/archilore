// ============================================================================
// Archilore — 共享类型：起名 (Naming)
// ============================================================================

export type NamingCategory = 'character' | 'location' | 'technique' | 'artifact' | 'faction';

export interface NamingRequestPayload {
  category: NamingCategory;
  count?: number;
  projectId?: string;
  /** 尚无书时，用系列内已有名字避免重名 */
  seriesId?: string;
  hint?: string;
  genre?: string;
  gender?: 'male' | 'female' | 'neutral' | 'all';
  surname?: string;
  tier?: string;
  element?: string;
  provider?: string;
  modelId?: string;
}

export interface NamingCandidate {
  id: string;
  name: string;
  category: NamingCategory;
  meaning?: string;
  tag?: string;
  detail?: string;
}

export interface NamingResult {
  candidates: NamingCandidate[];
  usedFallback: boolean;
  existingCollisionCount: number;
}
