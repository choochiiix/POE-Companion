import { handClass, restrictionFit } from '../../../../../../calculation-engine/poe2/discovery/weapons.ts';
import { plainLine, profile, type Profile, type ResearchSource } from '../../../../../../calculation-engine/poe2/discovery/link-signals.ts';
import type { ItemRecord, Poe2ReferenceData, SkillRecord, TreeNode } from '../../theory-data.ts';
import { playable } from './eligible.ts';
import { earlyNotes } from './notes-early.ts';
import { middleNotes } from './notes-middle.ts';
import { lateNotes } from './notes-late.ts';
import type { UniqueNote } from './note-types.ts';

const notes: Record<string, UniqueNote> = { ...earlyNotes, ...middleNotes, ...lateNotes };

export function researchNote(item: ItemRecord) {
  return !item.explicit?.length && !item.implicit?.length && Object.hasOwn(notes, item.name)
    ? notes[item.name] : undefined;
}

export { playable };

type Loadout = { main: string; off: string };
const oneHanded = ['One Hand Sword', 'One Hand Mace', 'Dagger', 'Wand', 'Sceptre', 'Spear', 'Flail', 'Unarmed'];
const shields = ['TowerShield', 'CrestShield', 'Targe', 'Buckler'];
const twoHanded = ['Two Hand Sword', 'Two Hand Mace', 'Warstaff', 'Bow', 'Crossbow', 'Talisman', 'Staff'];
const loadouts: Loadout[] = [
  ...oneHanded.flatMap(main => [...shields, 'Focus', 'Sceptre', ''].map(off => ({ main, off }))),
  ...['One Hand Sword', 'Dagger', 'One Hand Mace', 'Spear'].map(main => ({ main, off: main })),
  ...twoHanded.map(main => ({ main, off: main === 'Bow' ? 'Quiver' : '' })),
];
const exclusiveSlots = new Set(['helmet', 'body-armour', 'gloves', 'boots', 'amulet', 'belt']);
const equipmentBlocks: Record<string, RegExp> = {
  'Body Armour': /\b(?:cannot|can't|unable to) (?:wear|equip|use) (?:any )?(?:body armour|body armor|chest armour|chest armor)\b/i,
  Shield: /\b(?:cannot|can't|unable to) (?:wear|equip|use) (?:any )?shields?\b(?!\s+skills?\b)/i,
};

export type RecordProfile = Profile & {
  skill?: SkillRecord;
  item?: ItemRecord;
  node?: TreeNode;
  note?: UniqueNote;
  slots?: string[];
  hands?: Set<Loadout>;
  emptyHands?: boolean;
  availability?: string;
  providers?: RecordProfile[];
};

function itemProfile(item: ItemRecord): RecordProfile {
  const note = researchNote(item);
  const mods = [...item.implicit ?? [], ...item.explicit ?? []].map(mod => plainLine(mod.text ?? ''));
  const lines = [...new Set(note?.lines ?? mods)].filter(line =>
    !!line && !/^(?:implicits?:|requires level|[\w]+Implicit\w*\d+$|corrupted$)/i.test(line));
  const slots = Array.isArray(item.allowedSlots) ? item.allowedSlots : [];
  const equipment = note?.weapon ?? handClass(item.itemClass ?? '', item.tags);
  const type = equipment === 'Warstaff' ? 'Quarterstaff' : equipment;
  const base = profile({ kind: 'unique', name: item.name, id: item.id, equipment: type, lines });
  // The item export prefixes the crossbow skill's display name with its action.
  // Keep the skill distinct from the unrelated unique sword named Requiem.
  if (equipment === 'Crossbow' && base.grants.includes('Compose Requiem')) base.grants.push('Requiem');
  if (base.grants.includes('Skeletal Warrior Minion')) base.grants.push('Skeletal Warrior');
  for (const grant of note?.grants ?? []) {
    if (!base.grants.includes(grant)) base.grants.push(grant);
    if (!base.lines.some(text => text.includes(grant))) base.lines.push('Grants ' + grant + '.');
  }
  let hands: Set<Loadout> | undefined;
  if (slots.some(slot => slot === 'main-hand' || slot === 'off-hand')) {
    const fits = (hand: string) => {
      if (equipment === 'Shield') {
        if (!shields.includes(hand)) return false;
        if (item.tags?.includes('buckler')) return hand === 'Buckler';
        if (item.tags?.includes('targe')) return hand === 'Targe';
        return hand !== 'Buckler' && hand !== 'Targe';
      }
      if (equipment === 'Sword' || equipment === 'Mace') return hand.endsWith(' ' + equipment);
      return hand === equipment;
    };
    hands = new Set(loadouts.filter(hand => slots.includes('main-hand') && fits(hand.main)
      || slots.includes('off-hand') && fits(hand.off)));
  }
  return { ...base, item, note, slots, hands };
}

function skillProfile(skill: SkillRecord): RecordProfile {
  const primary = skill.skillDefinitions.find(row => row.primary) ?? skill.skillDefinitions[0];
  const requirements = [...new Set([
    ...skill.card?.weapons?.split(',') ?? [], ...skill.weaponTypes, ...primary?.weaponRestrictions ?? [],
  ].map(s => s.trim()).filter(Boolean))];
  const tags = skill.tagLabels.filter(t => !/^(?:strength|dexterity|intelligence|grants active skill)$/i.test(t));
  if (primary?.types.includes('Hit') && !tags.includes('Hit')) tags.push('Hit');
  if (primary?.types.includes('HasReservation') && !tags.includes('Persistent')) tags.push('Persistent');
  const lines = [...new Set([
    ...primary?.statSets.flatMap(set => [...set.staticLines ?? [], ...set.levels[0]?.statLines ?? []].map(l => l.text)) ?? [],
    skill.description, primary?.description ?? '',
  ].filter(Boolean).map(plainLine))];
  const base = profile({ kind: 'skill', id: skill.id, name: skill.name, cuttable: !!skill.craftingLevel, requirements, tags, lines });
  const hands = requirements.length ? new Set(loadouts.filter(({ main, off }) =>
    restrictionFit(requirements, main, off, true) === 'yes')) : undefined;
  return { ...base, skill, hands };
}

function treeProfiles(data: Poe2ReferenceData) {
  const rows: RecordProfile[] = [];
  for (const node of Object.values(data.tree?.nodes ?? {})) {
    if (!node.name || !node.stats?.length || !(node.isNotable || node.isKeystone) || node.isAscendancyStart || node.isMastery) continue;
    if (node.ascendancyId && !node.ascendancyName) continue;
    const kind = node.ascendancyName ? 'ascendancy' : 'notable';
    const lines = node.stats.map(plainLine).filter(Boolean);
    const record: ResearchSource = { kind, id: node.id, name: node.name, lines, ascendancy: node.ascendancyName };
    rows.push({ ...profile(record), node });
  }
  return rows;
}

// Keep the equip test independent of the active character. It answers whether the two
// research pieces could coexist in an ordinary set, including a bow with its quiver.
export function compatible(a: RecordProfile, b: RecordProfile) {
  if (a.kind === b.kind && (a.id === b.id || a.name === b.name)) return false;
  if (a.item && b.item && a.slots?.length === 1 && b.slots?.length === 1 &&
      a.slots[0] === b.slots[0] && a.slots[0] !== 'jewel') return false;
  // Only these item slots have a single character-wide occupant. Rings and jewels
  // intentionally remain shareable, and hand slots are handled by loadouts below.
  if (a.item && b.item && a.slots?.some(slot => exclusiveSlots.has(slot) && b.slots?.includes(slot))) return false;
  if (a.item && b.item && a.equipment === 'Ring' && b.equipment === 'Ring' &&
      [...a.lines, ...b.lines].some(line => /can(?:not|'t) use other rings/i.test(line))) return false;
  if (a.conversions && b.conversions) {
    for (const [type, output] of a.conversions) {
      const alternate = b.conversions.get(type);
      if (alternate && alternate !== output) return false;
    }
  }
  if (a.hands && b.hands && ![...a.hands].some(set => b.hands!.has(set) &&
      (!a.item || !b.item || a.equipment !== b.equipment || set.main === set.off && set.main !== 'Sceptre'))) return false;
  if (a.tags?.includes('Ammunition') && b.lines.some(line => /cannot load or fire ammunition/i.test(line)) ||
      b.tags?.includes('Ammunition') && a.lines.some(line => /cannot load or fire ammunition/i.test(line))) return false;
  // A weapon cannot satisfy an effect that explicitly requires both hands empty.
  if (a.item && a.hands && b.emptyHands || b.item && b.hands && a.emptyHands) return false;
  if (a.providers?.length && !a.providers.some(row => row === b || compatible(row, b))) return false;
  if (b.providers?.length && !b.providers.some(row => row === a || compatible(row, a))) return false;
  if (a.item && b.item && (a.lines.includes('Historic') && b.lines.includes('Historic'))) return false;
  if (a.ascendancy && b.ascendancy && a.ascendancy !== b.ascendancy) return false;
  if (a.ascendancy === 'Smith of Kitava' && b.equipment === 'Body Armour' ||
      b.ascendancy === 'Smith of Kitava' && a.equipment === 'Body Armour') return false;
  // Some source rows describe equipment that a character cannot use at all.
  // Keep this text check limited to explicit prohibitions, never ordinary
  // weapon requirements or conditional restrictions.
  const forbidsEquipment = (source: RecordProfile, equipment?: string) =>
    equipment ? equipmentBlocks[equipment]?.test(source.lines.join(' ')) ?? false : false;
  if (a.item && forbidsEquipment(b, a.equipment) || b.item && forbidsEquipment(a, b.equipment)) return false;
  if (a.blocks.has('Evasion') && b.signals.has('Evasion') || b.blocks.has('Evasion') && a.signals.has('Evasion')) return false;
  return true;
}

// Pairwise compatibility alone can choose a different weapon or grant source
// for every edge. A chain has to fit one concrete set across all its pieces.
export function compatibleSet(...pieces: RecordProfile[]) {
  function fits(rows: RecordProfile[], remaining: RecordProfile[]): boolean {
    const [row, ...rest] = remaining;
    if (!row) return true;
    if (rows.includes(row)) return fits(rows, rest);
    if (!rows.every(other => compatible(other, row))) return false;
    if (row.hands && ![...row.hands].some(hand => rows.every(other => !other.hands || other.hands.has(hand)))) return false;
    if (row.item && row.equipment === 'Ring' && rows.filter(other => other.equipment === 'Ring').length >= 2) return false;
    const next = [...rows, row];
    if (!row.providers?.length) return fits(next, rest);
    return row.providers.some(provider => fits(next, [provider, ...rest]));
  }
  return fits([], pieces);
}

export type ResearchIndex = {
  records: Map<string, RecordProfile>;
  byTopic: Map<string, RecordProfile[]>;
  byName: Map<string, RecordProfile[]>;
  grants: Map<string, RecordProfile[]>;
};

const cache = new WeakMap<Poe2ReferenceData, ResearchIndex>();
export function researchIndex(data: Poe2ReferenceData): ResearchIndex {
  const existing = cache.get(data);
  if (existing) return existing;
  const records = new Map<string, RecordProfile>();
  const byTopic = new Map<string, RecordProfile[]>();
  const byName = new Map<string, RecordProfile[]>();
  const grants = new Map<string, RecordProfile[]>();
  function add(map: Map<string, RecordProfile[]>, key: string, row: RecordProfile) {
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(row);
  }
  for (const row of [
    ...(data.catalog?.uniques ?? []).map(itemProfile),
    ...(data.skills?.gems ?? []).filter(playable).map(skillProfile),
    ...treeProfiles(data),
  ]) {
    row.emptyHands = row.lines.some(line => /both (?:of )?your hand slots are empty/i.test(line));
    records.set(row.kind + ':' + row.id, row);
    add(byName, row.name, row);
    for (const key of row.signals.keys()) add(byTopic, key, row);
    for (const name of row.grants) add(grants, name, row);
  }
  // Names shared across variants are not sufficient evidence that the item
  // supplies that exact grant. Keep them distinct and show the source caveat.
  for (const row of records.values()) {
    if (!row.skill || row.skill.craftingLevel) continue;
    const variants = byName.get(row.name)?.filter(candidate => candidate.skill && !candidate.skill.craftingLevel) ?? [];
    row.providers = grants.get(row.name)?.filter(source => {
      if (source.skill || !compatible(source, row)) return false;
      // A name shared by multiple special grants needs more evidence. The
      // weapon requirement or an explicit trigger can disambiguate variants.
      const eligible = variants.filter(other => other === row ||
        compatible(source, { ...other, providers: undefined }));
      if (eligible.length === 1) return true;
      const triggered = source.lines.some(line => /\btrigger\b/i.test(line) && line.includes(row.name));
      const scoped = eligible.filter(other => !!other.tags?.includes('Trigger') === triggered);
      return scoped.length === 1 && scoped[0] === row;
    });
    const owners = row.providers?.slice(0, 3).map(source => source.name +
      (source.ascendancy ? ' (' + source.ascendancy + ')' : ''));
    row.availability = owners?.length
      ? 'Sources of ' + row.name + ' include ' + owners.join(', ') + '.'
      : 'Check how to obtain this version of ' + row.name + '. Its exact source is unconfirmed.';
  }
  const result = { records, byTopic, byName, grants };
  cache.set(data, result);
  return result;
}
