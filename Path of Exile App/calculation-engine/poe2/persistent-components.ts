import { persistentStats } from './persistent-stats.generated.ts';

type Row = Record<string, unknown>;
const tables = new Map<string, typeof persistentStats[number]>(persistentStats.map(row => [row.id, row]));
const energy = 'energy_generated_+%';
const raging = 'base_number_of_raging_spirits_allowed';
const solerai = 'base_number_of_spirits_of_solerai_allowed';
const action = 'skill_raging_spirits_max_per_action';
const lifetime = 'base_skill_effect_duration';
const radius = 'skill_raging_spirit_per_x_radius';
const full = 'generic_ongoing_trigger_triggers_at_maximum_energy';
const block = 'cast_on_block_gain_X_centienergy_on_block';
const integer = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
function lines(rows: unknown, stat: string): Row[] {
  return Array.isArray(rows) ? rows.filter(line => Array.isArray(line?.sourceIds) &&
    line.sourceIds.includes(stat)) : [];
}
function magnitude(rows: unknown, stat: string, absent?: number): number | undefined {
  const matches = lines(rows, stat);
  if (!matches.length) return absent;
  const value = (matches[0]!.valuesById as Row | undefined)?.[stat];
  return matches.length === 1 && (matches[0]!.sourceIds as unknown[]).length === 1 && integer(value)
    ? value : undefined;
}

interface Trigger {
  child: string;
  event: string;
  unit: 'block' | 'charm charge';
  free: boolean;
  msPerEnergy: number;
  baseCenti: number;
  qualityCenti: number;
  centiPerEvent: number;
}
export type PersistentComponent = {
  kind: 'energy';
  levelPercent: number;
  qualityPercent: number;
  increased: number;
  trigger?: Trigger;
} | {
  kind: 'population';
  actor: 'Raging Spirit' | 'Spirit of Solerai';
  base: number;
  qualityBonus: number;
  limit: number;
  lifetimeMs: number;
  perCast: number;
  radiusDm: number | undefined;
};

/** Selected component only. Positional data is joined by exact grant, set,
 * definition and level. Never use the name or a missing level as a zero. */
export function persistentComponent(def: Row, set: Row, row: Row, quality: number,
  additional = false): PersistentComponent | undefined {
  if (!integer(quality) || !integer(row.level) || row.level === 0 || typeof set.id !== 'string' ||
      !Array.isArray(def.types) || !def.types.includes('Persistent') ||
      !Array.isArray(set.qualityLines) || !Array.isArray(set.staticLines) || !Array.isArray(row.statLines)) return;
  const table = tables.get(set.id);
  const value = table?.values[row.level - 1];
  if (table && (table.definition !== def.id || value === undefined)) return;
  if (table && value !== undefined) {
    const matches = lines(row.statLines, table.stat);
    if (matches.length !== Number(value > 0) || matches.some(l =>
        (l.sourceIds as unknown[]).length !== 1 || l.text !== (table.stat === energy ?
          value + '% increased Energy gained' : 'Limit ' + value + ' Spirits'))) return;
  }
  const qualityStat = (id: string, extra = false) => {
    const coefficient = magnitude(extra ? set.alternateQualityLines : set.qualityLines, id, 0);
    if (coefficient === undefined || !integer(coefficient * quality)) return;
    return Math.trunc(coefficient * quality / 1000);
  };
  if (table?.stat === energy && value !== undefined && def.types.includes('GeneratesEnergy')) {
    const qualityPercent = qualityStat(energy);
    if (qualityPercent === undefined || (additional && lines(set.alternateQualityLines, energy).length)) return;
    const increased = value + qualityPercent;
    const result: PersistentComponent = { kind: 'energy', levelPercent: value, qualityPercent, increased };
    if ('trigger' in table) {
      const { trigger } = table;
      const baseCenti = magnitude(set.staticLines, trigger.event);
      const qualityCenti = qualityStat(trigger.event);
      const eventGain = ((baseCenti ?? 0) + (qualityCenti ?? 0)) * (100 + increased);
      if (!baseCenti || qualityCenti === undefined || !integer(eventGain) ||
          !def.types.includes('TriggersOtherSkill') || magnitude(set.staticLines, full) !== 1) return;
      result.trigger = { ...trigger, unit: trigger.event === block ? 'block' : 'charm charge',
        baseCenti, qualityCenti, centiPerEvent: eventGain / 100 };
    }
    return result;
  }
  const isRaging = def.id === 'raging_spirits' && set.id === 'RagingSpiritsPlayer' && def.types.includes('CreatesMinion');
  if (!isRaging && table?.stat !== solerai) return;
  const base = isRaging ? magnitude(set.staticLines, raging) : value;
  const qualityBonus = isRaging ? qualityStat(raging) : additional ? qualityStat(solerai, true) : 0;
  const lifetimeMs = magnitude(set.staticLines, lifetime);
  const perCast = magnitude(set.staticLines, action);
  const radiusDm = isRaging ? magnitude(set.staticLines, radius) : undefined;
  if (!base || qualityBonus === undefined || !lifetimeMs || !perCast || (isRaging && !radiusDm)) return;
  return { kind: 'population', actor: isRaging ? 'Raging Spirit' : 'Spirit of Solerai',
    base, qualityBonus, limit: base + qualityBonus, lifetimeMs, perCast, radiusDm };
}

export function componentStat(component: PersistentComponent, id: string, section: string): boolean {
  if (component.kind === 'population') {
    const ragingActor = component.actor === 'Raging Spirit';
    if (section === 'static') return [lifetime, action, ...(ragingActor ? [raging, radius] : [])].includes(id);
    return ragingActor ? section === 'quality' && id === raging :
      (section === 'level' || section === 'alternate-quality') && id === solerai;
  }
  if (section === 'level' || section === 'quality')
    return id === energy || (section === 'quality' && id === component.trigger?.event);
  return section === 'static' && !!component.trigger && [component.trigger.event, full].includes(id);
}

/** A single tier of socketed spells. Count threshold crossings only, starting
 * empty, losing overflow on each crossing. Fractional centienergy rounding and
 * nonintegral thresholds require observation. Never recursively execute casts. */
export function triggerThreshold(component: PersistentComponent, totalCastMs: number,
  events: number, charges = 1) {
  if (component.kind !== 'energy' || !component.trigger || !integer(totalCastMs) || !totalCastMs ||
      !integer(events) || !integer(charges) || charges === 0) return;
  const { unit, msPerEnergy, centiPerEvent } = component.trigger;
  const maximum = totalCastMs / msPerEnergy;
  const gain = centiPerEvent * charges;
  if ((unit === 'block' && charges !== 1) || !integer(maximum) || !integer(gain) ||
      !integer(maximum * 100) || !gain) return;
  const eventsPerTrigger = Math.ceil(maximum * 100 / gain);
  return { maximum, eventsPerTrigger, crossings: Math.floor(events / eventsPerTrigger),
    remaining: (events % eventsPerTrigger) * gain / 100 };
}

/** Simultaneous hit bursts from distinct self-cast Fire projectile spells.
 * The inputs describe casts in the last lifetime, excluding expired summons.
 * Assumes no deaths, replacement effects, duration or limit modifiers. */
export function projectilePopulation(component: PersistentComponent, casts: number, hitsPerCast: number) {
  if (component.kind !== 'population' || !integer(casts) || !integer(hitsPerCast)) return;
  const perCast = Math.min(hitsPerCast, component.perCast);
  if (!integer(perCast * casts)) return;
  return Math.min(component.limit, perCast * casts);
}
