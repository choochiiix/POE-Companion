import { getAugmentSpecialRule } from './augment-special.ts';
import { AUGMENT_RULES } from './augment-rules.ts';
import type { Augment, BaseRecord, Item } from './engine.ts';

export interface AugmentRule {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly coreTier?: number;
  readonly excludedUniqueIds?: readonly string[];
  readonly targets: readonly { readonly category: string; readonly effects: readonly string[]; readonly bonded: readonly string[] }[];
  readonly limit?: string;
  readonly level?: number;
  readonly icon: string | null;
}

export function canonicalAugment(rawId: string): AugmentRule | undefined {
  return typeof rawId === 'string' && Object.hasOwn(AUGMENT_RULES, rawId) ? AUGMENT_RULES[rawId] : undefined;
}

export function canonicalAugmentLimitConflict(rawId: string, otherIds: readonly string[]): boolean {
  const rule = canonicalAugment(rawId);
  if (!rule?.limit) return false;
  return otherIds.some((otherId) => {
    const other = canonicalAugment(otherId);
    return rule.limit === '1' ? otherId === rawId : other?.limit === rule.limit;
  });
}

const classesByCategory: Readonly<Record<string, readonly string[]>> = {
  Armour: ['Focus', 'Body Armour', 'Helmet', 'Boots', 'Gloves', 'Buckler', 'CrestShield', 'Targe', 'TowerShield'],
  'Body Armour': ['Body Armour'], Boots: ['Boots'], Helmet: ['Helmet'], Gloves: ['Gloves'],
  Shield: ['Buckler', 'CrestShield', 'Targe', 'TowerShield'], Buckler: ['Buckler'],
  'Buckler or Targe': ['Buckler', 'Targe'], 'Non-parrying Shields': ['CrestShield', 'TowerShield'],
  'Martial Weapon': ['TrapTool', 'Bow', 'Claw', 'Crossbow', 'Dagger', 'Flail', 'One Hand Axe', 'One Hand Mace',
    'One Hand Sword', 'Spear', 'Talisman', 'Two Hand Axe', 'Two Hand Mace', 'Two Hand Sword', 'Warstaff'],
  'Wand or Staff': ['Wand', 'Staff'],
  'Martial Weapon Wand or Staff': ['TrapTool', 'Bow', 'Claw', 'Crossbow', 'Dagger', 'Flail', 'One Hand Axe',
    'One Hand Mace', 'One Hand Sword', 'Spear', 'Talisman', 'Two Hand Axe', 'Two Hand Mace',
    'Two Hand Sword', 'Warstaff', 'Wand', 'Staff'],
  'Martial Or Caster Weapon': ['TrapTool', 'Bow', 'Claw', 'Crossbow', 'Dagger', 'Flail', 'One Hand Axe',
    'One Hand Mace', 'One Hand Sword', 'Spear', 'Talisman', 'Two Hand Axe', 'Two Hand Mace',
    'Two Hand Sword', 'Warstaff', 'Wand', 'Staff', 'Sceptre'],
  'Caster Weapon': ['Wand', 'Staff', 'Sceptre'], Sceptre: ['Sceptre'],
  Bow: ['Bow'], Crossbow: ['Crossbow'], 'Crossbow Bow or Spear': ['Crossbow', 'Bow', 'Spear'],
  Talisman: ['Talisman'], 'Maces or Talisman': ['One Hand Mace', 'Two Hand Mace', 'Talisman'],
  'One Hand Mace or Quarterstaff': ['One Hand Mace', 'Warstaff'],
  'Quarterstaff or Spear': ['Warstaff', 'Spear'], Quarterstaff: ['Warstaff'], Trap: ['TrapTool'],
  Dagger: ['Dagger'], Sword: ['One Hand Sword', 'Two Hand Sword'],
  'One Hand Sword': ['One Hand Sword'], 'Two Hand Sword': ['Two Hand Sword'],
  'Two Hand Mace': ['Two Hand Mace'], 'One Hand Mace': ['One Hand Mace'], Spear: ['Spear'],
  Staff: ['Staff'], Wand: ['Wand'], Focus: ['Focus'],
};
const socketableClasses = new Set([
  ...classesByCategory.Armour!, ...classesByCategory['Martial Weapon']!, 'Wand', 'Staff', 'Sceptre',
]);

export function augmentCategoryMatches(category: string, itemClass: string, tags: readonly string[] = []): boolean {
  if (category === 'All') return socketableClasses.has(itemClass);
  if (category === 'Armour') return classesByCategory.Armour!.includes(itemClass) || tags.includes('armour');
  return classesByCategory[category]?.includes(itemClass) ?? false;
}

// These jewellery bases have one native socket. Only Augment effect selection
// sees the armour class. All crafting, stat and equipment checks keep the real class.
const jewellerySockets: ReadonlyMap<string, readonly [string, string, string]> = new Map([
  ['Metadata/Items/Amulets/FourAmuletB2', ['Amulet', 'AmuletImplicitHelmetSocket1', 'Helmet']],
  ['Metadata/Items/Rings/FourRingB6', ['Ring', 'RingImplicitGloveSocket', 'Gloves']],
  ['Metadata/Items/Belts/FourBeltB1', ['Belt', 'BeltImplicitBootsSocket1', 'Boots']],
]);

export function socketTargetClass(base: BaseRecord): string {
  const rule = jewellerySockets.get(base.id);
  return rule && base.itemClass === rule[0] && base.implicit.some(line => line.id === rule[1])
    ? rule[2] : base.itemClass;
}

export function matchesSocketTarget(category: string, base: BaseRecord): boolean {
  return augmentCategoryMatches(category, socketTargetClass(base), base.tags);
}

export function socketEffectProblem(base: BaseRecord, id: string): string | undefined {
  if (socketTargetClass(base) === base.itemClass) return;
  const kind = getAugmentSpecialRule(id)?.kind;
  if (kind === 'modifier-pool-expansion')
    return 'This jewellery socket grants armour bonuses, but has no verified influence modifier pool.';
  if (kind === 'jewel-socket-creation')
    return 'Converting this jewellery socket to a Jewel socket is unverified.';
}

export function nativeSockets(base: BaseRecord): number {
  if (socketTargetClass(base) !== base.itemClass) return 1;
  for (const line of base.implicit) {
    for (const stat of line.stats) {
      if (stat.id === 'local_has_X_sockets' && stat.min !== null && stat.min === stat.max)
        return stat.min;
    }
  }
  return 0;
}

function declaredSockets(item: Item): number | undefined {
  if (item.rarity !== 'unique') return undefined;
  if (item.special?.uniqueModifiers?.some(line => /^Has \d+ Jewel Sockets?$/.test(line))) return 0;
  const count = item.special?.uniqueModifiers?.find(line => /^Has [1-6] (?:Augment )?Sockets?$/.test(line));
  return count ? Number(count.split(' ')[1]) : undefined;
}

export function minimumSockets(item: Item): number {
  return item.socketTopology ? 0 : declaredSockets(item) ?? nativeSockets(item.base);
}

function allowed(rule: AugmentRule, item: Item): boolean {
  return rule.targets.some(({ category }) => matchesSocketTarget(category, item.base));
}

function effectsForTarget(rule: AugmentRule, item: Item): readonly string[] {
  return [...new Set(rule.targets.filter(({ category }) => matchesSocketTarget(category, item.base))
    .flatMap(({ effects }) => effects))];
}

/** Bonded effects require an external condition and are never plain socket bonuses. */
export function canonicalBondedEffects(item: Item, id: string): readonly string[] {
  const rule = canonicalAugment(id);
  if (!rule) return [];
  return [...new Set(rule.targets.filter(t => matchesSocketTarget(t.category, item.base))
    .flatMap(t => t.bonded))];
}

export function canonicalSocketCap(item: Item): number {
  if (item.socketTopology) return 0;
  const declared = declaredSockets(item);
  if (declared !== undefined) return declared;
  const fixed = nativeSockets(item.base);
  const extra = Number(!!item.special?.corrupted && item.corruption?.outcome === 'socket');
  if (fixed) return fixed + (socketTargetClass(item.base) === item.base.itemClass ? extra : 0);
  const cls = item.base.itemClass.toLowerCase();
  const category = item.base.category.toLowerCase();
  if (/quiver|ring|amulet|belt|flask|charm|waystone|jewel/.test(cls) || /jewellery|jewelry/.test(category)) return 0;
  const armour = /body armour|chest|helmet|gloves|boots|shield|armour|focus|buckler|targe/.test(cls) || item.base.tags.includes('armour');
  const weapon = /bow|claw|crossbow|dagger|flail|axe|mace|sword|spear|talisman|warstaff|wand|staff|sceptre|traptool/.test(cls);
  if (!armour && !weapon) return 0;
  const twoHanded = /two.?hand|quarterstaff|warstaff|staff|bow|crossbow|traptool/.test(cls) || item.base.tags.includes('twohand');
  const baseBonus = item.base.implicit.reduce((sum, line) => sum + line.stats.reduce((lineSum, stat) =>
    /max_sockets/i.test(stat.id) && stat.min !== null ? lineSum + stat.min : lineSum, 0), 0);
  const ordinary = Math.min(3, (twoHanded || /body armour|chest/.test(cls) ? 2 : 1) + Math.max(0, Math.floor(baseBonus)));
  return ordinary + extra;
}

export function validateCanonicalAugmentTarget(item: Item, index: number, rawId: string):
  { readonly ok: true; readonly augment: Augment } | { readonly ok: false; readonly reason: string } {
  const rule = canonicalAugment(rawId);
  if (!rule) return { ok: false, reason: 'Unknown augment ID.' };
  const problem = socketEffectProblem(item.base, rawId);
  if (problem) return { ok: false, reason: problem };
  if (item.special?.uniqueId && rule.excludedUniqueIds?.includes(item.special.uniqueId))
    return { ok: false, reason: 'A Legacy Rune cannot be returned to its source Unique.' };
  if (!Number.isSafeInteger(index) || index < 0 || index >= item.sockets.length)
    return { ok: false, reason: 'Choose an existing Augment socket.' };
  const cap = canonicalSocketCap(item);
  if (cap === 0) return { ok: false, reason: 'This item class cannot take Augment sockets.' };
  if (index >= cap) return { ok: false, reason: 'This socket exceeds the item class socket limit.' };
  const special = getAugmentSpecialRule(rawId);
  if (special?.kind === 'modifier-conversion' && item.rarity !== 'rare')
    return { ok: false, reason: 'Aldur conversion Runes require a Rare weapon.' };
  if (special?.placement === 'blocked') return { ok: false, reason: special.reason! };
  if (special?.placement === 'transform')
    return { ok: false, reason: 'This Augment is consumed by a socket transformation.' };
  const existing = item.sockets[index];
  if (existing?.id === rawId) return { ok: false, reason: 'That augment is already in this socket.' };
  if (existing?.socketBound) return { ok: false, reason: 'That socket contains a socket-bound Augment.' };
  if (!allowed(rule, item)) return { ok: false, reason: `This augment does not target ${item.base.itemClass}.` };
  const otherIds = item.sockets.flatMap((socket, socketIndex) => socket && socketIndex !== index ? [socket.id] : []);
  if (canonicalAugmentLimitConflict(rule.id, otherIds))
    return { ok: false, reason: `Conflicts with the existing ${rule.limit} limit.` };
  return { ok: true, augment: Object.freeze({ id: rule.id, name: rule.name, effects: effectsForTarget(rule, item),
    icon: rule.icon, ...(special?.socketBound && { socketBound: true }), ...(rule.limit ? { limit: rule.limit } : {}), ...(rule.level ? { level: rule.level } : {}) }) };
}

export function socketCanonicalAugment(item: Item, index: number, rawId: string): Item {
  const special = getAugmentSpecialRule(rawId);
  if (special?.kind === 'modifier-conversion')
    throw Error('Converting modifiers requires the Workshop engine and a verified mapping.');
  if (special?.disallowCorruptedOrSanctified && (item.special?.corrupted || item.special?.sanctified))
    throw Error('This Augment cannot be socketed into a Corrupted or Sanctified item.');
  const result = validateCanonicalAugmentTarget(item, index, rawId);
  if (!result.ok) throw new Error(result.reason);
  const sockets = [...item.sockets];
  sockets[index] = result.augment;
  return Object.freeze({ ...item, sockets: Object.freeze(sockets) });
}
