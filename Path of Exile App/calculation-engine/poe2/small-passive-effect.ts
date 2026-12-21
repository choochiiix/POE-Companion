import type { Poe2Modifier } from './model.ts';

type Row = Record<string, unknown>;
function row(value: unknown): Row | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;
}

/** PoB2 SmallPassiveSkillEffect is an additive INC, summed before scaling nodes. */
export function parseSmallPassiveSkillEffect(text: string): number | undefined {
  const plain = text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, key: string, display?: string) => display ?? key);
  const match = /^(\d+(?:\.\d+)?)% increased effect of Small Passive Skills$/i.exec(plain.trim());
  return match && Number.isFinite(Number(match[1])) ? Number(match[1]) : undefined;
}

export function resolveSmallPassiveSkillEffect(input: {
  tree: unknown; treeData: unknown; className: string; weaponSet: number;
}): number {
  const tree = row(input.tree);
  const data = row(input.treeData);
  const nodes = row(data?.nodes);
  const overrides = row(row(data?.classNodeOverrides ?? data?.classOverrides)?.[input.className]);
  const sets = row(tree?.nodeWeaponSets);
  const allocated = Array.isArray(tree?.allocatedNodeIds) ? tree.allocatedNodeIds : [];
  let total = 0;
  for (const id of new Set(allocated)) {
    if (typeof id !== 'string') continue;
    const assigned = sets?.[id];
    if (Array.isArray(assigned) && assigned.length && !assigned.includes(input.weaponSet)) continue;
    const node = { ...row(nodes?.[id]), ...row(overrides?.[id]) };
    if (Array.isArray(node.stats)) for (const text of node.stats) {
      if (typeof text === 'string') total += parseSmallPassiveSkillEffect(text) ?? 0;
    }
  }
  return total;
}

/** Only ordinary non-attribute, non-ascendancy nodes receive global scaling. */
export function isSmallPassiveForEffect(node: unknown): boolean {
  const value = row(node);
  return value?.type === 'small' && !value.isGenericAttribute && !value.ascendancyName && !value.ascendancyId;
}

/** ModStore:ScaleAddMod truncates ordinary values after rounding to two decimals.
 * CritChance BASE has two-digit precision; fractional source values use one digit.
 */
export function scaleSmallPassiveModifier(mod: Poe2Modifier, increased: number): Poe2Modifier {
  if (!(increased > 0)) return mod;
  const scale = 1 + increased / 100;
  const scaled = (value: number, precision?: number): number => {
    const digits = precision ?? (Number.isInteger(value) ? undefined : 1);
    if (digits !== undefined) {
      const power = 10 ** digits;
      return Math.floor(value * scale * power + 1e-9) / power;
    }
    const product = value * scale;
    return Math.trunc(Math.sign(product) * Math.round(Math.abs(product) * 100 + 1e-9) / 100);
  };
  return { ...mod, value: scaled(mod.value, mod.stat === 'critChance' && mod.kind === 'BASE' ? 2 : undefined),
    ...(mod.damageRange ? { damageRange: {
      min: scaled(mod.damageRange.min), max: scaled(mod.damageRange.max),
    } } : {}) };
}
