import { workshopTier } from '../../../../crafting-engine/poe2/tier.ts';
import { currencyCategories, currencyIdentity, currencyNames } from '../../../../crafting-engine/poe2/identities.ts';
import { actionIdentity, instill, recombine, reforge, orbName } from '../../../../crafting-engine/poe2/workshop.ts';
import { type Engine, type Item, type Rarity } from '../../../../crafting-engine/poe2/engine.ts';
import type { CraftSession } from '../../../../crafting-engine/poe2/session.ts';
import type { AugmentRecord } from './augments';

export interface SessionState {
  readonly id: string;
  readonly label: string;
  readonly engine: Engine;
  readonly session: CraftSession;
  readonly reference?: Item;
  readonly seed: number;
  readonly initialRarity: Rarity;
}
export const rarityLabel: Record<Rarity, string> = {
  normal: 'Normal', magic: 'Magic', rare: 'Rare', unique: 'Unique',
};
export const groupIcons = {
  Orbs: 'Exalted Orb', Essences: 'Perfect Essence of Haste', Omens: 'Omen of the Blessed',
  Abyss: 'Preserved Collarbone', Quality: "Blacksmith's Whetstone", Augments: 'Desert Rune',
  Artifice: 'Perfect Flux', 'Skill gems': "Perfect Jeweller's Orb", Emotions: 'Liquid Envy',
  Corruption: 'Vaal Orb', Benches: 'bench:recombine', Special: 'Mirror of Kalandra',
};
export type Group = keyof typeof groupIcons;
export const groups = Object.keys(groupIcons) as Group[];
export type LibraryEntry = {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly icon: string | null;
  readonly category: string;
  readonly group: Group;
  readonly tier: string;
  readonly artReason?: string;
  readonly augment?: AugmentRecord;
  readonly search: string;
};
export type Library = {
  readonly rows: readonly LibraryEntry[];
  readonly byId: ReadonlyMap<string, LibraryEntry>;
  readonly get: (key: string) => LibraryEntry | undefined;
};

function groupFor(category: string, name: string): Group {
  if (category === 'Abyssal materials') return 'Abyss';
  if (category === 'Essences' || category === 'Omens') return category;
  if (category === 'Forgemarks' || category === 'Runeforging') return 'Benches';
  if (category === 'Alloys' || category === 'Fluxes' || name === 'Perfect Flux') return 'Artifice';
  if (category === 'Distilled emotions') return 'Emotions';
  if (name.includes('Jeweller') || category === 'Skill gem') return 'Skill gems';
  if (/Vaal|Corrupt|Sacrifice|Infuser|Architect's Orb/.test(name)) return 'Corruption';
  if (category === 'Quality' || category === 'Catalysts') return 'Quality';
  if (category === 'Special crafting' || /Chance|Mirror of Kalandra|Hinekora/.test(name)) return 'Special';
  return 'Orbs';
}
function iconPath(value: unknown, type: 'currency' | 'augment') {
  if (value === null) return null;
  const sub = type === 'currency' ? 'crafting/currency/' : 'augments/art/';
  if (typeof value !== 'string' || !value.startsWith('/poe2/' + sub) ||
      !/^[a-z0-9_-]+\.webp$/i.test(value.slice(('/poe2/' + sub).length)))
    throw new Error('Invalid Workshop artwork path.');
  return value;
}
export function makeLibrary(json: unknown, augments: readonly AugmentRecord[]): Library {
  const value = json as { currencies?: (Omit<LibraryEntry, 'group' | 'tier' | 'search'>)[] };
  if (!Array.isArray(value?.currencies) || value.currencies.length !== currencyNames.size)
    throw new Error('The local currency catalog is incomplete. Check the Workshop rules version.');
  const rows: LibraryEntry[] = value.currencies.map(row => {
    if (currencyNames.get(row.id) !== row.name || currencyCategories.get(row.id) !== row.category ||
        typeof row.description !== 'string') throw new Error('Invalid local currency record.');
    return { ...row, icon: iconPath(row.icon, 'currency'), group: groupFor(row.category, row.name),
      tier: workshopTier(row), search: [row.name, workshopTier(row), row.category, row.description, row.id].join(' ').toLowerCase() };
  });
  for (const a of augments) {
    const description = a.targets.flatMap(t => [t.category, ...t.effects, ...t.bonded]).join(' ');
    rows.push({ id: a.id, name: a.name, category: a.type, group: 'Augments', tier: workshopTier(a),
      icon: iconPath(a.icon, 'augment'), description, augment: a,
      search: [a.name, workshopTier(a), a.id, a.type, description].join(' ').toLowerCase() });
  }
  for (const [id, description] of [
    [reforge, 'Resolve the marked modifier on this item.'],
    [recombine, 'Historical experiment. Select modifiers from two item copies. Both inputs are consumed, including on failure.'],
    [instill, 'Instil a notable on an amulet using three liquid emotions in recipe order.'],
  ]) rows.push({ id, name: orbName(id), description, icon: null, category: 'Bench', group: 'Benches',
    tier: 'Bench', search: (orbName(id) + ' ' + description).toLowerCase() });
  const byId = new Map(rows.map(row => [row.id, row]));
  if (byId.size !== rows.length) throw new Error('Duplicate Workshop identity.');
  return { rows, byId, get: key => byId.get(actionIdentity(key) ?? key) ??
    rows.find(row => row.augment && row.name === key) };
}

export function searchLibrary(library: Library, query: string) {
  const words = query.trim().toLowerCase().split(/\s+/);
  return library.rows.filter(row => words.every(word => row.search.includes(word)));
}

export function initialChoice(session: SessionState) {
  const item = session.session.item;
  if (item.base.itemClass === 'Belt' && item.rarity === 'rare') return currencyIdentity('Preserved Collarbone')!;
  if (item.supportSockets) return currencyIdentity("Lesser Jeweller's Orb")!;
  return actionIdentity(item.rarity === 'normal' ? 'transmutation' : item.rarity === 'magic' ? 'regal' : 'exalted')!;
}
export function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'The crafting action failed.';
}
