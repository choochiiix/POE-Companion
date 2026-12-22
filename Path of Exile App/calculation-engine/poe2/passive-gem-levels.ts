type Row = Record<string, unknown>;

function row(value: unknown): Row | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Row : undefined;
}

/** Direct passive text corresponding to PoB2 GemProperty level keyword modifiers. */
export function parsePassiveGemLevelLine(text: string): { value: number; tag: string } | undefined {
  const plain = text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, key: string, display?: string) => display ?? key);
  const match = /^\+(\d+) to Level of all (Cold|Chaos|Fire|Lightning|Physical|Trap) Skills$/.exec(plain.trim());
  if (!match) return undefined;
  const value = Number(match[1]);
  return Number.isSafeInteger(value) && value > 0 ? { value, tag: match[2]!.toLowerCase() } : undefined;
}

export interface PassiveGemLevelsInput {
  readonly tree: unknown;
  readonly treeData: unknown;
  readonly className: string;
  readonly weaponSet: number;
  /** Actual gem tags, as supplied by the pinned gem catalog. */
  readonly gemTags?: readonly string[];
  readonly requirementWeights?: Row;
}

const implantedRequirements = [
  [32952, 'strength', '+2 to Level of all Skills with a [Strength] requirement'],
  [63259, 'dexterity', '+2 to Level of all Skills with a [Dexterity] requirement'],
  [37397, 'intelligence', '+2 to Level of all Skills with an [Intelligence] requirement'],
] as const;

/** A choice applies once even to a hybrid gem. Check the source and selected
 * effect as a pair. A tag or a socket colour cannot establish a requirement. */
export function implantedRequirement(node: Row, selected: unknown) {
  if (node.sourceId !== 'AscendancyMercenary3Notable2' || node.ascendancyId !== 'Mercenary3' ||
      node.isMultipleChoiceVariant !== true || !Array.isArray(node.variantEffects)) return;
  const effects = node.variantEffects.filter(item => row(item)?.effectId === selected);
  const stats = row(effects[0])?.stats;
  if (effects.length !== 1 || !Array.isArray(stats) || stats.length !== 1) return;
  return implantedRequirements.find(([id,,text]) => selected === id && stats[0] === text)?.[1];
}

/** Resolve direct allocated lines and verified choices before looking up the effective level. */
export function resolvePassiveGemLevels(input: PassiveGemLevelsInput): {
  bonus: number;
  known: boolean;
  handled: { nodeId: string; lineIndex: number }[];
} {
  const tree = row(input.tree);
  const data = row(input.treeData);
  const nodes = row(data?.nodes);
  const overrides = row(row(data?.classNodeOverrides ?? data?.classOverrides)?.[input.className]);
  const sets = row(tree?.nodeWeaponSets);
  const allocated = Array.isArray(tree?.allocatedNodeIds) ? tree.allocatedNodeIds : [];
  const tags = input.gemTags && input.gemTags.every(tag => typeof tag === 'string')
    ? new Set(input.gemTags.map(tag => tag.toLowerCase())) : undefined;
  let bonus = 0;
  let known = true;
  const handled: { nodeId: string; lineIndex: number }[] = [];
  for (const id of new Set(allocated)) {
    if (typeof id !== 'string') continue;
    const assigned = sets?.[id];
    if (Array.isArray(assigned) && assigned.length && !assigned.includes(input.weaponSet)) continue;
    const node = { ...row(nodes?.[id]), ...row(overrides?.[id]) };
    if (id === '60287') {
      const requirement = implantedRequirement(node, row(tree?.variantSelections)?.[id]);
      const weight = requirement ? input.requirementWeights?.[requirement] : undefined;
      if (input.className !== 'Mercenary' || !['Gemling Legionnaire','Mercenary3'].includes(String(tree?.ascendancy)) ||
          typeof weight !== 'number' || !Number.isSafeInteger(weight) || weight < 0 || weight > 100) known = false;
      else if (weight > 0) bonus += 2;
    }
    if (!Array.isArray(node.stats)) continue;
    for (const [lineIndex, text] of node.stats.entries()) {
      if (typeof text !== 'string') continue;
      const effect = parsePassiveGemLevelLine(text);
      if (!effect) continue;
      handled.push({ nodeId: id, lineIndex });
      if (!tags) known = false;
      else if (tags.has(effect.tag)) bonus += effect.value;
    }
  }
  return { bonus, known, handled };
}
