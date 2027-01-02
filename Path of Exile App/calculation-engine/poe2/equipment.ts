import type { Poe2DamageRange, Poe2DamageType, Poe2Modifier, Poe2Pool } from './model.ts';
import { poe2DamageTypes } from './model.ts';
import { mapAddedDamageStats, mapLocalAddedDamageStats } from './added-damage-mapping.ts';

export type Poe2EquipmentSlot = 'main-hand' | 'off-hand' | string;

/** Canonical item properties after item-local rolls, before character modifiers. */
export interface Poe2ResolvedItem {
  readonly sourceId: string;
  readonly itemId?: string;
  readonly baseId?: string;
  readonly slot: Poe2EquipmentSlot;
  readonly weaponSet?: number;
  readonly properties: Partial<Record<Poe2Pool, number>>;
  readonly damage: Partial<Record<Poe2DamageType, Poe2DamageRange>>;
  readonly damageIssues?: readonly string[];
  readonly attackTimeSeconds?: number;
  readonly criticalChancePercent?: number;
  readonly accuracy?: number;
  /** Exact active skills granted by recognized pinned item display lines. */
  readonly grantedSkillIds: readonly string[];
  readonly modifiers: readonly Poe2Modifier[];
  readonly diagnostics: readonly string[];
}

export interface Poe2EquipmentInput {
  readonly sourceId: string;
  readonly slot: Poe2EquipmentSlot;
  readonly weaponSet?: number;
  readonly itemId?: string;
  readonly baseId?: string;
  readonly alreadyRolled?: boolean;
  /** Ordinary base-item quality, in percentage points. Excludes alternate quality. */
  readonly quality?: number;
  readonly baseStats?: Readonly<Record<string, unknown>>;
  readonly modifiers?: readonly Poe2Modifier[];
  readonly implicit?: readonly Poe2ItemModifierLine[];
  readonly explicit?: readonly Poe2ItemModifierLine[];
}

export interface Poe2ItemModifierLine {
  readonly id?: string;
  readonly text: string;
  readonly stats?: readonly { readonly id: string; readonly value: number }[];
}

const exactEquipmentGrants = new Map([
  // The earlier normalized catalog carried the raw statless display ID as
  // both id and text. Both forms refer to the same archived implicit.
  ['SpearImplicitDisplaySpearThrow1\u0000SpearImplicitDisplaySpearThrow1',
    'Metadata/Items/Gem/SkillGemPlayerDefaultSpearThrow'],
  ['SpearImplicitDisplaySpearThrow1\u0000Grants Skill: Spear Throw',
    'Metadata/Items/Gem/SkillGemPlayerDefaultSpearThrow'],
]);

/** Resolves only item grants with an exact pinned source ID and display line. */
export function resolvePoe2ItemGrantedSkills(lines: readonly Poe2ItemModifierLine[] | undefined): readonly string[] {
  if (!lines) return [];
  return [...new Set(lines.flatMap(line => {
    if (line.stats?.length) return [];
    const grant = exactEquipmentGrants.get(`${line.id ?? ''}\u0000${line.text}`);
    return grant ? [grant] : [];
  }))];
}

const poolKeys: readonly Poe2Pool[] = ['armour', 'evasion', 'energyShield', 'ward', 'spirit'];
const damageWords: Record<Poe2DamageType, string> = {
  physical: 'physical', fire: 'fire', cold: 'cold', lightning: 'lightning', chaos: 'chaos',
};

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function sourceId(line: Poe2ItemModifierLine, index: number): string {
  return line.id?.trim() || `text-line-${index}`;
}

/** Applies explicit numeric local item modifiers exactly once to an unrolled base. */
export function resolvePoe2Item(input: Poe2EquipmentInput): Poe2ResolvedItem {
  if (!input.sourceId || (input.weaponSet !== undefined && ![1, 2, 3].includes(input.weaponSet))) {
    throw new TypeError('PoE2 equipment requires a source ID and valid weapon set');
  }
  if (input.quality !== undefined && (!Number.isFinite(input.quality) || input.quality < 0 || input.quality > 100)) {
    throw new RangeError('PoE2 item quality must be between 0 and 100');
  }
  const qualityScale = 1 + (input.quality ?? 0) / 100;
  const diagnostics: string[] = [];
  const modifiers = [...(input.modifiers ?? [])];
  const damageAdds: Partial<Record<Poe2DamageType, { min: number; max: number }>> = {};
  const invalidAdds = new Set<Poe2DamageType>();
  const lineRows = [...(input.implicit ?? []), ...(input.explicit ?? [])];
  const grantedSkillIds = resolvePoe2ItemGrantedSkills(lineRows);
  for (const [index, line] of lineRows.entries()) {
    const stats = line.stats ?? [];
    const added = mapLocalAddedDamageStats(stats);
    const globalAdded = mapAddedDamageStats(stats, `${input.sourceId}:${sourceId(line, index)}:${index}`);
    modifiers.push(...globalAdded.modifiers);
    for (const type of poe2DamageTypes) {
      const range = added.ranges[type];
      if (range) {
        const bounds = damageAdds[type] ??= { min: 0, max: 0 };
        bounds.min += range.min;
        bounds.max += range.max;
      }
    }
    for (const [statIndex, stat] of stats.entries()) {
      if (added.consumed.includes(statIndex) || globalAdded.consumed.includes(statIndex)) continue;
      const endpoint = /^local_(?:minimum|maximum)_added_(physical|fire|cold|lightning|chaos)_damage$/.exec(stat.id);
      if (endpoint) {
        invalidAdds.add(endpoint[1] as Poe2DamageType);
        continue;
      }
      if (!Number.isFinite(stat.value)) {
        diagnostics.push(`${sourceId(line, index)}: invalid item stat ${stat.id}`);
        continue;
      }
      const combinedDefence = stat.id.match(/^local_(armour|evasion|energy_shield)(?:_and_(armour|evasion|energy_shield|stun_threshold))+(?:_rating)?_\+%$/);
      if (combinedDefence) {
        const names = [...stat.id.matchAll(/armour|evasion|energy_shield/g)].map(match => match[0]!);
        for (const name of new Set(names)) {
          const pool = (name === 'energy_shield' ? 'energyShield' : name) as Poe2Pool;
          if (finite(input.baseStats?.[pool]) === undefined) continue;
          modifiers.push({ id: `${sourceId(line, index)}:${stat.id}:${index}:${pool}`, stat: pool,
            kind: 'INC', value: stat.value, scope: 'local' });
        }
        if (stat.id.includes('stun_threshold')) diagnostics.push(`${sourceId(line, index)}: unsupported stun threshold`);
        continue;
      }
      const mapped = mapStatId(stat.id);
      if (!mapped) {
        diagnostics.push(`${sourceId(line, index)}: unsupported item stat ${stat.id}`);
        continue;
      }
      modifiers.push({ id: `${sourceId(line, index)}:${stat.id}:${index}:${statIndex}`, stat: mapped.stat,
        kind: mapped.kind, value: stat.id === 'local_critical_strike_chance' ? stat.value / 100 : stat.value,
        scope: mapped.global ? 'global' : 'local' });
    }
    if (!(line.stats?.length) && line.text.trim()) {
      const flat = line.text.match(/^Adds (\d+) to (\d+) (Physical|Fire|Cold|Lightning|Chaos) Damage$/i);
      if (flat) {
        const typeName = flat[3]?.toLowerCase();
        if (!typeName) continue;
        const type = typeName as Poe2DamageType;
        if (Number(flat[1]) > Number(flat[2])) invalidAdds.add(type);
        const bounds = damageAdds[type] ??= { min: 0, max: 0 };
        bounds.min += Number(flat[1] ?? 0);
        bounds.max += Number(flat[2] ?? 0);
        continue;
      }
      const parsed = parseConservativeLine(line.text, `${sourceId(line, index)}:${index}`);
      if (parsed.length) modifiers.push(...parsed);
      else if (/\b(armou?r|evasion|energy shield|physical damage|attack time|critical (?:strike|hit) chance)\b/i.test(line.text)) {
        diagnostics.push(`${sourceId(line, index)}: item wording is not mapped to an exact numeric property`);
      }
    }
  }
  const stats = input.baseStats ?? {};
  const properties: Partial<Record<Poe2Pool, number>> = {};
  for (const pool of poolKeys) {
    const base = finite(stats[pool]);
    const local = modifiers.filter(modifier => modifier.stat === pool && modifier.scope !== 'global');
    if (base === undefined) {
      if (local.length) diagnostics.push(`No catalogue ${pool} base for ${input.sourceId}; local scaling is unavailable.`);
      continue;
    }
    // Item-local ratings and capacity are integer properties before character aggregation.
    const scale = pool === 'spirit' ? 1 : qualityScale;
    properties[pool] = input.alreadyRolled ? base : Math.round(applyLocalModifiers(base, local) * scale);
  }

  const damage: Partial<Record<Poe2DamageType, Poe2DamageRange>> = {};
  const damageIssues: string[] = [];
  for (const type of poe2DamageTypes) {
    if (invalidAdds.has(type) && !input.alreadyRolled) {
      damageIssues.push(`${input.sourceId}: invalid local added ${type} damage range.`);
      continue;
    }
    const minKey = `${type}DamageMin`;
    const maxKey = `${type}DamageMax`;
    const supplied = Object.hasOwn(stats, minKey) || Object.hasOwn(stats, maxKey);
    // Only an absent base can start at zero for local added damage.
    const min = supplied ? finite(stats[minKey]) : 0;
    const max = supplied ? finite(stats[maxKey]) : 0;
    if (min === undefined || max === undefined || min < 0 || max < min) {
      damageIssues.push(`${input.sourceId}: ${type} damage requires finite endpoints with 0 <= minimum <= maximum.`);
      continue;
    }
    const local = modifiers.filter(modifier => modifier.stat === `${type}Damage` && modifier.scope !== 'global');
    const flat = local.filter(modifier => modifier.kind === 'BASE').reduce((sum, modifier) => sum + modifier.value, 0);
    const inc = local.filter(modifier => modifier.kind === 'INC').reduce((sum, modifier) => sum + modifier.value, 0);
    const more = local.filter(modifier => modifier.kind === 'MORE').reduce((product, modifier) => product * (1 + modifier.value / 100), 1);
    const added = input.alreadyRolled ? { min: 0, max: 0 } : damageAdds[type] ?? { min: 0, max: 0 };
    if (!supplied && (input.alreadyRolled || (flat === 0 && added.min === 0 && added.max === 0))) continue;
    const scale = input.alreadyRolled ? 1 : (1 + inc / 100) * more * (type === 'physical' ? qualityScale : 1);
    const rolledMin = (min + (input.alreadyRolled ? 0 : flat) + added.min) * scale;
    const rolledMax = (max + (input.alreadyRolled ? 0 : flat) + added.max) * scale;
    if (!Number.isFinite(rolledMin) || !Number.isFinite(rolledMax) || rolledMax < rolledMin) {
      damageIssues.push(`${input.sourceId}: invalid ${type} damage after local modifiers.`);
      continue;
    }
    // Item-local weapon ranges are integer rolls before skill effectiveness and
    // character-wide damage modifiers are applied by the offence stage.
    damage[type] = { min: Math.max(0, input.alreadyRolled ? rolledMin : Math.round(rolledMin)),
      max: Math.max(0, input.alreadyRolled ? rolledMax : Math.round(rolledMax)) };
  }

  const attackTime = finite(stats.attackTimeSeconds);
  const attackTimeMs = finite(stats.attackTimeMs);
  const baseAttackTime = attackTime !== undefined && attackTime > 0 ? attackTime
    : attackTimeMs !== undefined && attackTimeMs > 0 ? attackTimeMs / 1000 : undefined;
  const localFor = (stat: Poe2Modifier['stat']) =>
    modifiers.filter(modifier => modifier.stat === stat && modifier.scope !== 'global');
  const speed = applyLocalModifiers(1, localFor('attackSpeed'));
  const rate = baseAttackTime === undefined ? undefined
    : input.alreadyRolled ? 1 / baseAttackTime
    : Math.round(Math.round(100 / baseAttackTime) * speed) / 100;
  const attackTimeSeconds = rate !== undefined && rate > 0 ? 1 / rate : undefined;
  const baseCrit = finite(stats.baseCritChancePercent);
  const criticalChancePercent = baseCrit === undefined ? undefined
    : input.alreadyRolled ? baseCrit : applyLocalModifiers(baseCrit, localFor('critChance'));
  const baseAccuracy = finite(stats.accuracy);
  const accuracyMods = localFor('accuracy');
  const flatAccuracy = accuracyMods.filter(modifier => modifier.kind === 'BASE')
    .reduce((sum, modifier) => sum + modifier.value, 0);
  const accuracy = baseAccuracy === undefined
    ? (!input.alreadyRolled && flatAccuracy ? applyLocalModifiers(0, accuracyMods) : undefined)
    : input.alreadyRolled ? baseAccuracy : applyLocalModifiers(baseAccuracy, accuracyMods);
  return { sourceId: input.sourceId, ...(input.itemId ? { itemId: input.itemId } : {}),
    ...(input.baseId ? { baseId: input.baseId } : {}), slot: input.slot,
    ...(input.weaponSet !== undefined ? { weaponSet: input.weaponSet } : {}), properties, damage,
    ...(attackTimeSeconds !== undefined ? { attackTimeSeconds } : {}),
    ...(criticalChancePercent !== undefined ? { criticalChancePercent } : {}),
    ...(accuracy !== undefined ? { accuracy } : {}), grantedSkillIds, modifiers,
    ...(damageIssues.length ? { damageIssues } : {}), diagnostics: [...diagnostics, ...damageIssues] };
}

export function applyLocalModifiers(base: number, modifiers: readonly Poe2Modifier[]): number {
  const flat = modifiers.filter(modifier => modifier.kind === 'BASE').reduce((sum, modifier) => sum + modifier.value, 0);
  const inc = modifiers.filter(modifier => modifier.kind === 'INC').reduce((sum, modifier) => sum + modifier.value, 0);
  const more = modifiers.filter(modifier => modifier.kind === 'MORE').reduce((product, modifier) => product * (1 + modifier.value / 100), 1);
  const result = (base + flat) * (1 + inc / 100) * more;
  if (!Number.isFinite(result)) throw new RangeError('PoE2 item property overflow');
  return Math.max(0, result);
}

function mapStatId(id: string): { stat: Poe2Modifier['stat']; kind: Poe2Modifier['kind']; global?: boolean } | undefined {
  const damageIncrease = id.match(/^local_(physical|fire|cold|lightning|chaos)_damage_\+%$/);
  if (damageIncrease) return { stat: `${damageIncrease[1]}Damage` as Poe2Modifier['stat'], kind: 'INC' };
  const numeric: Record<string, { stat: Poe2Modifier['stat']; kind: Poe2Modifier['kind']; global?: boolean }> = {
    'local_physical_damage_+%': { stat: 'physicalDamage', kind: 'INC' },
    'local_attack_speed_+%': { stat: 'attackSpeed', kind: 'INC' },
    'local_armour_+%': { stat: 'armour', kind: 'INC' },
    'local_physical_damage_reduction_rating_+%': { stat: 'armour', kind: 'INC' },
    local_base_physical_damage_reduction_rating: { stat: 'armour', kind: 'BASE' },
    local_base_evasion_rating: { stat: 'evasion', kind: 'BASE' },
    local_energy_shield: { stat: 'energyShield', kind: 'BASE' },
    'local_evasion_rating_+%': { stat: 'evasion', kind: 'INC' },
    'local_energy_shield_+%': { stat: 'energyShield', kind: 'INC' },
    'local_ward_+%': { stat: 'ward', kind: 'INC' },
    'local_spirit_+%': { stat: 'spirit', kind: 'INC' },
    'base_spirit': { stat: 'spirit', kind: 'BASE', global: true },
    'spirit_+%': { stat: 'spirit', kind: 'INC', global: true },
    'local_accuracy_rating_+%': { stat: 'accuracy', kind: 'INC' },
    local_accuracy_rating: { stat: 'accuracy', kind: 'BASE' },
    'local_critical_strike_chance_+%': { stat: 'critChance', kind: 'INC' },
    local_critical_strike_chance: { stat: 'critChance', kind: 'BASE' },
    additional_strength: { stat: 'strength', kind: 'BASE', global: true },
    additional_dexterity: { stat: 'dexterity', kind: 'BASE', global: true },
    additional_intelligence: { stat: 'intelligence', kind: 'BASE', global: true },
  };
  return numeric[id];
}

function parseConservativeLine(text: string, id: string): Poe2Modifier[] {
  const increased = text.match(/^(\d+)% increased (Physical|Fire|Cold|Lightning|Chaos) Damage$/i);
  const typeName = increased?.[2]?.toLowerCase();
  if (typeName) return [{ id, stat: `${typeName}Damage` as Poe2Modifier['stat'], kind: 'INC',
    value: Number(increased?.[1] ?? 0), scope: 'local' }];
  const localPoolIncrease = text.match(/^(\d+(?:\.\d+)?)% increased (Armour|Armor|Evasion(?: Rating)?|Energy Shield|Spirit)$/i);
  if (localPoolIncrease) {
    const property = localPoolIncrease[2]!.toLowerCase();
    const stat = property.includes('armour') || property === 'armor' ? 'armour'
      : property.startsWith('evasion') ? 'evasion'
      : property === 'spirit' ? 'spirit' : 'energyShield';
    return [{ id, stat, kind: 'INC', value: Number(localPoolIncrease[1]), scope: 'local' }];
  }
  const localIncrease = text.match(/^(\d+(?:\.\d+)?)% increased (Attack Speed|Critical Hit Chance|Critical Strike Chance|Accuracy Rating)$/i);
  if (localIncrease) {
    const stat = /attack speed/i.test(localIncrease[2]!) ? 'attackSpeed'
      : /accuracy/i.test(localIncrease[2]!) ? 'accuracy' : 'critChance';
    return [{ id, stat, kind: 'INC', value: Number(localIncrease[1]), scope: 'local' }];
  }
  const localAccuracy = text.match(/^\+(\d+(?:\.\d+)?) to Accuracy Rating$/i);
  if (localAccuracy) return [{ id, stat: 'accuracy', kind: 'BASE', value: Number(localAccuracy[1]), scope: 'local' }];
  return [];
}

/** Fists of Stone uses completed pairs of player levels. Ordinary quality is applied later. */
export function handWrapsBase(level: number) {
  if (!Number.isInteger(level) || level < 1 || level > 100) return;
  const pairs = Math.floor(level / 2);
  return { evasion: 3 * pairs, energy_shield: pairs };
}
