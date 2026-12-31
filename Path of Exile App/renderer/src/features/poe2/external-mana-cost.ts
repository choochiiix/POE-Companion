import type { Poe2CalculationInput } from '../../../../calculation-engine/poe2/model.ts';

type Row = Record<string, unknown>;
const row = (value: unknown): Row | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;
const costSignal = /cost|efficien|(?:spend|pay|convert|instead of).{0,45}(?:mana|life|energy shield|ward)|(?:mana|life).{0,45}(?:instead|cost)/i;

/**
 * Verify neutrality of adapted external sources for the limited flat-Mana
 * metric. Skill/support effects are checked separately by the selected-cost
 * resolver. Unknown source coverage or unclassified effects fail closed.
 */
export function verifyExternalManaCostEffects(
  build: unknown, input: Pick<Poe2CalculationInput, 'sources' | 'weaponSet'>, itemData?: unknown,
): boolean {
  const b = row(build);
  // A local starter with only a weapon set has no non-weapon equipment property.
  // Missing imported or malformed equipment is still an incomplete source.
  const localWeapons = b && !b.pobSource && !b.guidanceSource && !b.guidance &&
    row(row(b.weaponSets)?.[String(input.weaponSet ?? 1)]);
  const equipment = b?.equipment === undefined && localWeapons ? {} : row(b?.equipment);
  const tree = row(b?.tree);
  if (!b || !equipment || !tree || !Array.isArray(tree.allocatedNodeIds)) return false;
  const set = input.weaponSet ?? 1;
  const expected: string[] = [];
  const bases = row(itemData)?.bases;
  const knownBase = (id: string): boolean => Array.isArray(bases)
    ? bases.some(base => row(base)?.id === id)
    : !!row(row(bases)?.[id]);
  const checkItem = (value: unknown, id: string): boolean => {
    if (value == null) return true;
    const item = row(value);
    if (!item) return false;
    const baseId = item.baseId ?? item.itemId ?? item.id;
    if (typeof baseId !== 'string' || !knownBase(baseId)) return false;
    expected.push(id);
    return true;
  };
  for (const [slot, item] of Object.entries(equipment)) {
    if (slot !== 'main-hand' && slot !== 'off-hand' && !checkItem(item, 'equipment:' + slot)) return false;
  }
  const weapons = row(row(b.weaponSets)?.[String(set)]);
  for (const [slot, item] of Object.entries(weapons ?? equipment)) {
    if ((weapons || slot === 'main-hand' || slot === 'off-hand') &&
        !checkItem(item, 'weapon-set-' + set + ':' + slot)) return false;
  }
  const nodeSets = row(tree.nodeWeaponSets);
  for (const id of tree.allocatedNodeIds) {
    if (typeof id !== 'string') return false;
    const sets = nodeSets?.[id];
    if (sets !== undefined && !Array.isArray(sets)) return false;
    if (Array.isArray(sets) && sets.length && !sets.includes(set)) continue;
    expected.push('passive:' + id);
  }
  const byId = new Map(input.sources.map(source => [source.id, source]));
  if (byId.size !== input.sources.length || expected.some(id => !byId.has(id))) return false;
  for (const source of input.sources) {
    if (source.weaponSet !== undefined && source.weaponSet !== set) continue;
    // Skill sources are validated independently by the selected-cost resolver.
    if (source.kind === 'skill' && !source.id.startsWith('persistent-effects:')) continue;
    if (source.kind === 'equipment' && (!expected.includes(source.id) || !source.equipmentBaseClass)) return false;
    if (source.kind === 'passive' && !expected.includes(source.id)) return false;
    if (source.unsupported?.length) return false;
    if (source.unsupportedIssues?.some(issue => !issue.domains.length ||
      issue.domains.includes('cost') || costSignal.test(issue.effect))) return false;
    if (source.modifiers.some(mod => costSignal.test(mod.id) || costSignal.test(mod.stat))) return false;
  }
  // Pinned campaign rewards only affect attributes, pools and resistances.
  return true;
}



