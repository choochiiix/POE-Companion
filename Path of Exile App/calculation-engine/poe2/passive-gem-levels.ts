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
}

/** Resolve direct allocated lines only. Variant and mastery effects require their own selected records. */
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
