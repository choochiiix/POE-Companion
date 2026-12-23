import {
  affixLimit, affixCount, eligibleMods, modifierFamily, modifierGroups, modifierLevel,
  mutationBlock, validateItem, type Engine, type Item, type ModRecord,
} from './engine.ts';
import { previewWorkshop, workshopBranches, type Armed } from './workshop.ts';

export interface InspectedMod {
  readonly mod: ModRecord;
  readonly level: number;
  readonly levelLabel: string;
  readonly source: string;
  readonly family: string;
  readonly tier: string;
  readonly blocked: string | null;
}

type Description = Omit<InspectedMod, 'blocked'>;
const descriptions = new WeakMap<Engine, ReadonlyMap<string, Description>>();

function sourceName(mod: ModRecord, natural: ReadonlySet<string>): string {
  if (mod.sourceRecord.influenceRune) return 'Warping Rune · ' + mod.sourceRecord.influenceName;
  if (natural.has(mod.id)) return 'Natural';
  if (mod.domain === 'desecrated') return 'Abyss';
  if (mod.domain === 'emotion') return 'Emotion';
  if (mod.sourceRecord.mechanic === 'bloodforged') return 'Bloodforged';
  if (mod.sourceRecord.mechanic === 'corruption') return 'Corruption';
  if (mod.id.startsWith('Converted')) return 'Conversion Rune';
  if (mod.id.startsWith('Alloy')) return 'Alloy';
  return 'Essence';
}

function describe(engine: Engine, mod: ModRecord, source: string): Description {
  const level = modifierLevel(engine, mod);
  const levelLabel = source === 'Essence' && mod.id !== 'CriticalMultiplier4'
    ? 'Mod level ' + level + ' · forced' : source === 'Emotion' ? 'Jewel-specific' : 'iLvl ' + level;
  return { mod, source, level, levelLabel, family: modifierFamily(engine, mod),
    tier: mod.tier && /^\d+$/.test(mod.tier) ? 'T' + mod.tier : '—' };
}

/** Cache only fixed base metadata. Availability and blockers are rebuilt from the staged item. */
function baseDescriptions(engine: Engine): ReadonlyMap<string, Description> {
  const cached = descriptions.get(engine);
  if (cached) return cached;
  const natural = new Set(engine.base.modPool);
  const rows = new Map<string, Description>();
  const groups = new Map<string, Description[]>();
  for (const mod of engine.byId.values()) {
    const row = describe(engine, mod, sourceName(mod, natural));
    const key = [row.source, mod.affixType, row.family].join('/');
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
    rows.set(mod.id, row);
  }
  for (const group of groups.values()) {
    const levels = [...new Set(group.map(row => row.level))].sort((a, b) => b - a);
    // Rank the full base pool before eligibility filters. A lower item level cannot promote a roll.
    if (levels.length < 2 && group[0]?.source !== 'Natural') continue;
    const index = new Map(levels.map((level, i) => [level, i + 1]));
    for (const row of group) if (row.tier === '—')
      rows.set(row.mod.id, { ...row, tier: 'T' + index.get(row.level) });
  }
  descriptions.set(engine, rows);
  return rows;
}

export function tierLabel(engine: Engine, mod: ModRecord): string {
  return baseDescriptions(engine).get(mod.id)?.tier ?? '—';
}

export function modifierLevelLabel(engine: Engine, mod: ModRecord): string {
  return baseDescriptions(engine).get(mod.id)?.levelLabel ?? 'iLvl ' + modifierLevel(engine, mod);
}

/** Describe a possible roll. No stored offer, RNG or active Omen is read or altered by the view. */
export function inspectPool(engine: Engine, item: Item, key: string, omens: Armed, index = 0) {
  const invalid = validateItem(engine, item);
  const branches = invalid ? [] : workshopBranches(engine, item, key, omens);
  const branch = branches[index] ?? branches[0];
  const current: Item = item.rarity === 'normal' ? { ...item, rarity: 'magic' } : item;
  const staged = branch?.staged ?? { ...current,
    modifiers: current.modifiers.filter(row => row !== branch?.removed) };
  const action = branch || invalid ? null : previewWorkshop(engine, item, key, omens);
  const locked = invalid ?? (!branch ? mutationBlock(item) : null);
  const choices = branch?.mods ?? (locked ? [] : eligibleMods(engine, staged).map(row => row.mod));
  const available = new Set(choices.map(mod => mod.id));
  const groups = new Set(staged.modifiers.flatMap(row => {
    const mod = engine.byId.get(row.id);
    return mod ? modifierGroups(engine, mod) : [];
  }));
  const blocked = ({ mod, level, source }: Description) => {
    if (locked) return locked;
    if (available.has(mod.id)) return null;
    if (source === 'Essence' || source === 'Emotion' || source === 'Conversion Rune')
      return 'Requires its specific ' + source + ' effect';
    if (level > item.itemLevel) return 'Requires item level ' + level;
    if (branch?.side && branch.side !== mod.affixType) return 'Opposite side to the reserved slot';
    if (modifierGroups(engine, mod).some(g => groups.has(g))) return 'Conflicting modifier family';
    if ((mod.affixType === 'prefix' || mod.affixType === 'suffix') &&
        affixCount(engine, staged, mod.affixType) >= affixLimit(staged, mod.affixType))
      return 'No open ' + mod.affixType + ' slot';
    if (mod.sourceRecord.influenceRune && !item.sockets.some(s => s?.id === mod.sourceRecord.influenceRune))
      return 'Requires ' + mod.sourceRecord.influenceName;
    if (source !== 'Natural' && !mod.sourceRecord.influenceRune) return 'Requires its specific ' + source + ' effect';
    return 'Excluded by this action, tier, tag or Omen';
  };
  const records = baseDescriptions(engine);
  const rows: InspectedMod[] = [...records.values()].map(row => ({ ...row, blocked: blocked(row) }));
  for (const mod of choices) if (!records.has(mod.id))
    rows.push({ ...describe(engine, mod, sourceName(mod, new Set())), blocked: null });
  const label = branch?.label ?? (item.rarity === 'normal'
    ? 'Natural pool after upgrading to Magic' : 'Natural pool on the current item');
  return { branches, rows, label, notice: invalid ?? action?.reason ?? null };
}
