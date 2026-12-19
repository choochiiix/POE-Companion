import type { Poe2DamageRange, Poe2DamageType, Poe2Modifier, Poe2Pool } from './model.ts';
import { poe2DamageTypes } from './model.ts';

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
  readonly attackTimeSeconds?: number;
  readonly criticalChancePercent?: number;
  readonly accuracy?: number;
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

const poolKeys: readonly Poe2Pool[] = ['armour', 'evasion', 'energyShield'];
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
  const diagnostics: string[] = [];
  const modifiers = [...(input.modifiers ?? [])].filter(modifier => modifier.scope !== 'global');
  const damageAdds: Partial<Record<Poe2DamageType, { min: number; max: number }>> = {};
  const lineRows = [...(input.implicit ?? []), ...(input.explicit ?? [])];
  for (const [index, line] of lineRows.entries()) {
    for (const stat of line.stats ?? []) {
      const damageAdd = stat.id.match(/^local_(minimum|maximum)_added_(physical|fire|cold|lightning|chaos)_damage$/);
      if (damageAdd) {
        const type = damageAdd[2] as Poe2DamageType;
        const bounds = damageAdds[type] ??= { min: 0, max: 0 };
        bounds[damageAdd[1] === 'minimum' ? 'min' : 'max'] += stat.value;
        continue;
      }
      const combinedDefence = stat.id.match(/^local_(armour|evasion)(?:_and_(armour|evasion|energy_shield))+(?:_rating)?_\+%$/);
      if (combinedDefence) {
        const names = [...stat.id.matchAll(/armour|evasion|energy_shield/g)].map(match => match[0]!);
        for (const name of new Set(names)) {
          const pool = (name === 'energy_shield' ? 'energyShield' : name) as Poe2Pool;
          modifiers.push({ id: `${sourceId(line, index)}:${stat.id}:${pool}`, stat: pool,
            kind: 'INC', value: stat.value, scope: 'local' });
        }
        continue;
      }
      const mapped = mapStatId(stat.id);
      if (!mapped) {
        diagnostics.push(`${sourceId(line, index)}: unsupported item stat ${stat.id}`);
        continue;
      }
      modifiers.push({ id: `${sourceId(line, index)}:${stat.id}:${index}`, stat: mapped.stat,
        kind: mapped.kind, value: stat.value, scope: mapped.global ? 'global' : 'local' });
    }
    if (!(line.stats?.length) && line.text.trim()) {
      const flat = line.text.match(/^Adds (\d+) to (\d+) (Physical|Fire|Cold|Lightning|Chaos) Damage$/i);
      if (flat) {
        const typeName = flat[3]?.toLowerCase();
        if (!typeName) continue;
        const type = typeName as Poe2DamageType;
        const bounds = damageAdds[type] ??= { min: 0, max: 0 };
        bounds.min += Number(flat[1] ?? 0);
        bounds.max += Number(flat[2] ?? 0);
        continue;
      }
      const parsed = parseConservativeLine(line.text, `${sourceId(line, index)}:${index}`);
      if (parsed.length) modifiers.push(...parsed);
      else if (/\b(armou?r|evasion|energy shield|physical damage|attack time|critical strike chance)\b/i.test(line.text)) {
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
    properties[pool] = input.alreadyRolled ? base : applyLocalModifiers(base, local);
  }

  const damage: Partial<Record<Poe2DamageType, Poe2DamageRange>> = {};
  for (const type of poe2DamageTypes) {
    const min = finite(stats[`${type}DamageMin`]);
    const max = finite(stats[`${type}DamageMax`]);
    if (min === undefined || max === undefined || max < min) continue;
    const local = modifiers.filter(modifier => modifier.stat === `${type}Damage` && modifier.scope !== 'global');
    const flat = local.filter(modifier => modifier.kind === 'BASE').reduce((sum, modifier) => sum + modifier.value, 0);
    const inc = local.filter(modifier => modifier.kind === 'INC').reduce((sum, modifier) => sum + modifier.value, 0);
    const more = local.filter(modifier => modifier.kind === 'MORE').reduce((product, modifier) => product * (1 + modifier.value / 100), 1);
    const scale = input.alreadyRolled ? 1 : (1 + inc / 100) * more;
    const added = input.alreadyRolled ? { min: 0, max: 0 } : damageAdds[type] ?? { min: 0, max: 0 };
    damage[type] = { min: Math.max(0, (min + flat + added.min) * scale),
      max: Math.max(0, (max + flat + added.max) * scale) };
  }

  const attackTime = finite(stats.attackTimeSeconds);
  const attackTimeMs = finite(stats.attackTimeMs);
  const attackTimeSeconds = attackTime !== undefined && attackTime > 0 ? attackTime
    : attackTimeMs !== undefined && attackTimeMs > 0 ? attackTimeMs / 1000 : undefined;
  const criticalChancePercent = finite(stats.baseCritChancePercent);
  const accuracy = finite(stats.accuracy);
  return { sourceId: input.sourceId, ...(input.itemId ? { itemId: input.itemId } : {}),
    ...(input.baseId ? { baseId: input.baseId } : {}), slot: input.slot,
    ...(input.weaponSet !== undefined ? { weaponSet: input.weaponSet } : {}), properties, damage,
    ...(attackTimeSeconds !== undefined ? { attackTimeSeconds } : {}),
    ...(criticalChancePercent !== undefined ? { criticalChancePercent } : {}),
    ...(accuracy !== undefined ? { accuracy } : {}), modifiers, diagnostics };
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
    'local_evasion_rating_+%': { stat: 'evasion', kind: 'INC' },
    'local_energy_shield_+%': { stat: 'energyShield', kind: 'INC' },
    'local_accuracy_rating_+%': { stat: 'accuracy', kind: 'INC' },
    local_accuracy_rating: { stat: 'accuracy', kind: 'BASE' },
    'local_critical_strike_chance_+%': { stat: 'critChance', kind: 'INC' },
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
  return [];
}
