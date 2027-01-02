import type { ApplyResult, Engine, Item, ModRecord, Rng } from './engine.ts';

// Names and classes: RePoE PoE2 base_items.json at the project's pinned revision.
// Mechanics: https://www.poe2wiki.net/wiki/Quality and https://poe2db.tw/us/Quality
const catalystTags: Readonly<Record<string, readonly string[]>> = {
  'Flesh Catalyst': ['life'],
  'Neural Catalyst': ['mana'],
  'Carapace Catalyst': ['defences', 'armour', 'evasion', 'energy_shield'],
  "Uul-Netol's Catalyst": ['physical'],
  "Xoph's Catalyst": ['fire'],
  "Tul's Catalyst": ['cold'],
  "Esh's Catalyst": ['lightning'],
  "Chayula's Catalyst": ['chaos'],
  'Reaver Catalyst': ['attack'],
  'Sibilant Catalyst': ['caster'],
  'Skittering Catalyst': ['speed'],
  'Adaptive Catalyst': ['attribute'],
  'Necrotic Catalyst': ['minion'],
};
const martialQualityName = "Blacksmith's Whetstone";
const casterQualityName = "Arcanist's Etcher";
const armourQualityName = "Armourer's Scrap";
const flaskQualityName = "Glassblower's Bauble";
const gemQualityName = "Gemcutter's Prism";
const standardNames = [martialQualityName, casterQualityName, armourQualityName, flaskQualityName, gemQualityName];
const catalystNames = Object.keys(catalystTags);
const refinedNames = catalystNames.map((name) => `Refined ${name}`);

/** Equipment currencies supported by this equipment crafting engine. */
export const qualityNames: string[] = [...standardNames, ...catalystNames, ...refinedNames];

const martial = new Set([
  'one hand axe', 'two hand axe', 'bow', 'claw', 'crossbow', 'dagger', 'flail',
  'one hand mace', 'two hand mace', 'warstaff', 'spear', 'one hand sword',
  'two hand sword', 'talisman', 'traptool',
]);
const caster = new Set(['wand', 'staff', 'sceptre']);
const armour = new Set([
  'body armour', 'helmet', 'gloves', 'boots', 'shield', 'towershield',
  'targe', 'crestshield', 'buckler', 'focus',
]);

function itemClass(item: Pick<Item, 'base'>): string {
  return item.base.itemClass.toLowerCase().replace(/[_-]/g, ' ').trim();
}

/** Ordinary equipment quality has one currency per class. Never infer a catalyst. */
export function equipmentQualityCurrency(base: Item['base']): string | undefined {
  const cls = itemClass({ base });
  if (martial.has(cls)) return martialQualityName;
  if (caster.has(cls)) return casterQualityName;
  if (armour.has(cls)) return armourQualityName;
  return undefined;
}

function isCatalyst(name: string): boolean {
  return catalystNames.includes(name) || refinedNames.includes(name);
}

function catalystTagList(name: string): readonly string[] {
  return catalystTags[name.replace(/^Refined /, '')] ?? [];
}

export function qualityCap(item: Item): number {
  if (item.base.itemClass === 'One Hand Mace' && item.sockets?.some(
      s => s?.id === 'Metadata/Items/SoulCores/RuneOlrothsLegacySerlesGrit')) return 40;
  const additional = item.fracturedId === 'EssenceBreach' && item.modifiers?.some(m =>
    m.id === 'EssenceBreach' && m.origin === 'essence' &&
    m.sourceId === 'Metadata/Items/Currency/CurrencyCorruptedEssenceBreach') ? 20 : 0;
  const ordinary = item.base.implicit.find(line => line.stats.some(s => s.id === 'local_maximum_quality_+'));
  const stat = ordinary?.stats.find(s => s.id === 'local_maximum_quality_+');
  // Legacy base records without a source link carried only the Breach base name.
  const legacy = !item.base.source.recordId && itemClass(item) === 'ring'
    ? item.base.name === 'Refined Breach Ring' ? 25 : item.base.name === 'Breach Ring' ? 20 : 0 : 0;
  const amount = stat && stat.min === stat.max ? stat.min : legacy;
  return 20 + (amount ?? 0) + additional;
}

/** Returns null when the currency can be applied. */
export function canApplyQuality(_engine: Engine, item: Item, name: string): string | null {
  if (!qualityNames.includes(name)) return 'Unknown quality currency.';
  const cls = itemClass(item);
  const eligible =
    name === equipmentQualityCurrency(item.base) ||
    (name === flaskQualityName && (cls === 'lifeflask' || cls === 'manaflask')) ||
    (name === gemQualityName && (cls === 'active skill gem' || cls === 'meta skill gem') &&
      item.base.id.startsWith('Metadata/Items/Gems/') && !item.base.id.includes('Ascendancy')) ||
    (catalystNames.includes(name) && (cls === 'ring' || cls === 'amulet')) ||
    (refinedNames.includes(name) && cls === 'jewel');
  if (!eligible) return 'This currency cannot be used on this item class.';
  const sameType = item.qualityType === name || (!item.qualityType && standardNames.includes(name));
  if (sameType && (item.quality ?? 0) >= qualityCap(item))
    return 'This item has reached its maximum quality.';
  return null;
}

export function applyQuality(engine: Engine, item: Item, name: string, _rng: Rng): ApplyResult {
  const reason = canApplyQuality(engine, item, name);
  if (reason) return { ok: false, reason };
  // Gemcutter's Prism adds five points per use in PoE2 0.1.0c onward. Other
  // equipment quality gains vary by item level, so retain the conservative 1-point model.
  const previous = item.qualityType === name || (!item.qualityType && standardNames.includes(name))
    ? (item.quality ?? 0) : 0;
  const gain = name === gemQualityName ? 5 : 1;
  const quality = Math.min(qualityCap(item), previous + gain);
  return { ok: true, item: Object.freeze({ ...item, quality, qualityType: name }) };
}

/** Multiplier for a modifier carrying the catalyst's source tags. */
export function qualityMultiplier(item: Item, mod: Pick<ModRecord, 'tags'>): number {
  const name = item.qualityType ?? '';
  if (!isCatalyst(name) || !catalystTagList(name).some((tag) => mod.tags.includes(tag))) return 1;
  return 1 + (item.quality ?? 0) / 100;
}

/** Return displayed numeric values without changing the underlying rolls. */
export function scaleQualityValues(
  item: Item,
  mod: Pick<ModRecord, 'tags'>,
  values: Readonly<Record<string, number>>,
): Readonly<Record<string, number>> {
  const multiplier = qualityMultiplier(item, mod);
  if (multiplier === 1) return values;
  return Object.fromEntries(Object.entries(values).map(([id, value]) => [
    id, Math.trunc((value * Math.round(multiplier * 100)) / 100),
  ]));
}

/** Apply to martial physical damage or armour defences after other modifiers.
 * Caster weapons pass quality to their inherent skill instead.
 */
export function qualityBaseMultiplier(item: Item): number {
  const cls = itemClass(item);
  if (!martial.has(cls) && !armour.has(cls)) return 1;
  return 1 + (item.quality ?? 0) / 100;
}
