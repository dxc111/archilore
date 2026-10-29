import type { Axiom, L0AxiomContext } from '@shared/types/index.js';

/**
 * 固定格式序列化公理，便于同一宇宙的提示前缀保持稳定。
 */
export function serializeAxioms(axioms: Axiom[], projectName: string): L0AxiomContext {
  const enabledAxioms = axioms
    .filter((axiom) => axiom.enabled)
    .map((axiom) => ({
      title: axiom.title,
      content: axiom.content,
      category: axiom.category,
      scope: axiom.scope,
    }));

  const serialized = [
    `[WORLD_AXIOMS: ${projectName}]`,
    '// 以下公理为世界运行之最高绝对法则，任何情节、魔法/科技与人物言行绝不可逾越：',
    ...enabledAxioms.map(
      (axiom, index) =>
        `${index + 1}. [${axiom.scope === 'universe' ? '🌌 宇宙母体公理' : '📖 本篇专有公理'} · ${axiom.category}] ${axiom.title}: ${axiom.content}`
    ),
    '[/WORLD_AXIOMS]',
  ].join('\n');

  return {
    projectName,
    template: 'novel',
    axioms: enabledAxioms,
    serialized,
  };
}
