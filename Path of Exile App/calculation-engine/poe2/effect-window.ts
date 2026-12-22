import { ongoingStats } from './persistent-stats.generated.ts';

type Row = Record<string, unknown>;
const duration = 'base_skill_effect_duration';
const poison = 'active_skill_poison_effect_+%_final';
const cap = 'flameblast_maximum_stages';
const perStage = 'charged_blast_spell_damage_+%_final_per_stack';
const radius = 'vaal_flameblast_radius_+_per_stage';
const spread = 'contagion_spread_magnitude_+%_final';
const maxSpread = 'contagion_maximum_spread_magnitude_+%_final';

export type WindowSource = {
  kind: 'release';
  maxStages: number;
  morePerStage: number;
  radiusDm: number;
  minimum: number;
  maximum: number;
} | {
  kind: 'poison';
  durationMs: number;
  qualityMore: number;
} | {
  kind: 'debuff';
  durationMs: number;
  qualityMs: number;
  chaosPerMinute: number;
  decayPerMinute: number;
  spreadMore: number;
  maximumMore: number;
};

const whole = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
function tuple(rows: Row[], ids: string[]): number[] | undefined {
  const matches = rows.filter(r => Array.isArray(r?.sourceIds) && ids.some(id => (r.sourceIds as unknown[]).includes(id)));
  if (matches.length !== 1 || JSON.stringify(matches[0]!.sourceIds) !== JSON.stringify(ids)) return;
  const values = ids.map(id => (matches[0]!.valuesById as Row | undefined)?.[id]);
  return values.every(whole) ? values : undefined;
}

/** Isolated gem components, before external damage, duration, rate and enemy effects.
 * Distinguish Decay buildup from Chaos damage. Never add either to a spell hit. */
export function windowSource(def: Row, set: Row, level: Row, quality: number): WindowSource | undefined {
  if (!whole(quality) || !whole(level.level) || !level.level || !Array.isArray(def.types) ||
      !Array.isArray(set.staticLines) || !Array.isArray(set.qualityLines) || !Array.isArray(level.statLines)) return;
  const stat = (id: string) => tuple(set.staticLines as Row[], [id])?.[0];
  const qualityValue = (id: string) => {
    const raw = tuple(set.qualityLines as Row[], [id])?.[0];
    return raw !== undefined && whole(raw * quality) ? Math.trunc(raw * quality / 1000) : undefined;
  };
  if (def.id === 'flameblast' && set.id === 'FlameblastPlayer' &&
      ['Spell','Channel','GainsStages','Hit'].every(type => (def.types as unknown[]).includes(type))) {
    const maxStages = stat(cap), morePerStage = stat(perStage), radiusDm = stat(radius);
    const lines = level.statLines.filter(line => Array.isArray(line?.sourceIds) &&
      line.sourceIds.some((id: string) => ['spell_minimum_base_fire_damage','spell_maximum_base_fire_damage'].includes(id)));
    if (lines.length !== 1 || lines[0].sourceIds.join('|') !== 'spell_minimum_base_fire_damage|spell_maximum_base_fire_damage' ||
        !Array.isArray(lines[0].values) || lines[0].values.length !== 2) return;
    const [minimum, maximum] = lines[0].values;
    if (maxStages && morePerStage && radiusDm && whole(minimum) && whole(maximum) && maximum >= minimum)
      return { kind:'release', maxStages, morePerStage, radiusDm, minimum, maximum };
    return;
  }
  if (def.id === 'poison_burst_arrow' && set.id === 'PoisonBurstArrowCloudPlayer' &&
      def.types.includes('Attack') && def.types.includes('Duration')) {
    const durationMs = stat(duration), qualityMore = qualityValue(poison);
    if (durationMs && qualityMore !== undefined && stat('poison_duration_is_skill_duration') === 1 &&
        stat('display_fake_attack_hit_poison') === 1) return { kind:'poison', durationMs, qualityMore };
    return;
  }
  const source = ongoingStats.find(s => s.id === set.id && s.definition === def.id);
  if (!source || !def.types.includes('DamageOverTime') || !def.types.includes('Chaos')) return;
  const values = source.levels[level.level-1];
  if (!values || source.ids.some(id => level.statLines instanceof Array &&
      level.statLines.filter(line => line?.sourceIds?.length === 1 && line.sourceIds[0] === id).length !== 1)) return;
  const [chaosPerMinute, decayPerMinute] = values;
  if (source.id === 'ContagionPlayer') {
    const bonus = tuple(set.staticLines, [spread,maxSpread,'quality_display_contagion_is_gem']);
    const durationMs = stat(duration);
    if (!durationMs || !bonus || bonus[2] !== 1 || !bonus[0] || !bonus[1]) return;
    return { kind:'debuff', durationMs, qualityMs:0, chaosPerMinute, decayPerMinute,
      spreadMore:bonus[0], maximumMore:bonus[1] };
  }
  const time = tuple(set.staticLines,[duration,'quality_display_base_skill_effect_duration_is_gem']);
  const qualityMs = qualityValue(duration);
  if (!time?.[0] || time[1] !== 1 || qualityMs === undefined || !whole(time[0]+qualityMs)) return;
  return { kind:'debuff', durationMs:time[0]+qualityMs, qualityMs, chaosPerMinute, decayPerMinute,
    spreadMore:0, maximumMore:0 };
}

export function windowStat(source: WindowSource, ids: string[], section: string) {
  if (source.kind === 'release') return section === 'static' && ids.length === 1 && [cap,perStage,radius].includes(ids[0]!);
  if (source.kind === 'poison') return ids.length === 1 && (section === 'quality' ? ids[0] === poison :
    section === 'static' && [duration,'poison_duration_is_skill_duration'].includes(ids[0]!));
  if (section === 'level') return ids.length === 1 &&
    ['base_chaos_damage_to_deal_per_minute','base_decay_to_inflict_per_minute'].includes(ids[0]!);
  if (section === 'quality') return !source.spreadMore && ids.length === 1 && ids[0] === duration;
  return section === 'static' && (ids[0] === duration || ids[0] === spread);
}

export function channelRelease(source: WindowSource, stages: number) {
  if (source.kind !== 'release' || !whole(stages) || stages < 1 || stages > source.maxStages) return;
  const more = source.morePerStage * stages;
  if (!whole(more) || !whole(source.radiusDm * stages) || !whole(source.maximum * (100 + more))) return;
  return { radiusMetres:source.radiusDm * stages / 10, more,
    minimum:source.minimum * (100 + more) / 100, maximum:source.maximum * (100 + more) / 100 };
}

/** One target, observed reapplications of one equal-strength non-stacking
 * debuff. Intervals are half-open. No poison stack or refresh rule is inferred. */
export function debuffWindow(source: WindowSource, encounterMs: number, applicationsMs: number[], spreads = 0) {
  if (source.kind !== 'debuff' || !whole(spreads) || (!source.spreadMore && spreads > 0) ||
      !whole(encounterMs) || !encounterMs || !Array.isArray(applicationsMs) ||
      !whole(spreads * source.spreadMore) || !whole(source.durationMs) || !source.durationMs) return;
  let end = 0, activeMs = 0;
  for (const start of [...applicationsMs].sort((a,b) => a-b)) {
    if (!whole(start) || start >= encounterMs || !whole(start + source.durationMs)) return;
    const until = Math.min(encounterMs,start + source.durationMs);
    activeMs += Math.max(0, until - Math.max(end,start));
    end = Math.max(end,until);
  }
  const more = Math.min(source.maximumMore,source.spreadMore * spreads);
  const perSecond = source.chaosPerMinute * (100 + more) / 6000;
  const damage = perSecond * activeMs / 1000;
  if (!Number.isFinite(damage) || !Number.isFinite(perSecond)) return;
  return { more, activeMs, uptime:activeMs/encounterMs, perSecond, damage,
    averagePerSecond:damage * 1000 / encounterMs, baseDecayPerSecond:source.decayPerMinute / 60 };
}

/** An isolated poison requires a known pre-quality magnitude. No hit or
 * chance is fabricated from the cloud's display-only hit description. */
export function singlePoison(source: WindowSource, baseMagnitude: number, observedMs: number) {
  if (source.kind !== 'poison' || !Number.isFinite(baseMagnitude) || baseMagnitude < 0 ||
      !whole(observedMs) || !observedMs || !whole(source.durationMs) || !source.durationMs) return;
  const perSecond = baseMagnitude * (1 + source.qualityMore / 100);
  const activeMs = Math.min(source.durationMs,observedMs);
  const damage = perSecond * activeMs / 1000;
  if (!Number.isFinite(damage)) return;
  return { perSecond, activeMs, damage };
}
