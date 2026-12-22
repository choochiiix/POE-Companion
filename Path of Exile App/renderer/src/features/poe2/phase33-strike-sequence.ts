import { selectedIntrinsicPhysicalConversion } from './attack-profile.ts';
import { selectedSupplementaryAttackSpeed } from './selected-attack-speed.ts';
type Row = Record<string, unknown>;
interface SequencePart { setId: string; uses: number; hits: number }

const sequences: Record<string, { description: string; flags: string[]; parts: SequencePart[] }> = {
  ice_strike: {
    description: 'Perform a fast icy Strike. Using this Attack three times in quick succession causes a final strike that is slower and more powerful.',
    flags: ['Attack','Hit','Melee','Strike','Area','Cold','PerformsFinalStrike','AttackInPlace'],
    parts: [{ setId: 'IceStrikePlayer', uses: 2, hits: 1 }, { setId: 'IceStrikeThirdAttackPlayer', uses: 1, hits: 1 }],
  },
  tempest_flurry: {
    description: 'Perform a series of aggressive Strikes. When used in quick succession, the third use Strikes three times, and the fourth use performs a Final Strike that calls down a powerful Shocking bolt.',
    flags: ['Attack','Hit','Strike','Melee','Lightning','Area','PerformsFinalStrike'],
    parts: [{ setId: 'TempestFlurryPlayer', uses: 2, hits: 1 },
      { setId: 'TempestFlurryPlayerThirdStrike', uses: 1, hits: 3 },
      { setId: 'TempestFlurryPlayerFinalStrike', uses: 1, hits: 1 }],
  },
};

/** The sequence, multiplicities and separate stat sets come from the
 * description and pinned level rows. The caller supplies the actual
 * repeated full-combo encounter and calculates each step independently. */
export function reviewedStrikeSequence(definition: Row, level: number, completeCombo: unknown,
  singleWeapon: boolean | undefined): SequencePart[] | undefined {
  const sequence = typeof definition.id === 'string' ? sequences[definition.id] : undefined;
  if (!sequence || completeCombo !== true || singleWeapon !== true || definition.description !== sequence.description ||
      !Array.isArray(definition.types) || definition.types.length !== sequence.flags.length ||
      !sequence.flags.every(flag => (definition.types as string[]).includes(flag)) ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== sequence.parts.length) return undefined;
  const combatEffects = new Set(['active_skill_base_physical_damage_%_to_convert_to_cold',
    'active_skill_base_physical_damage_%_to_convert_to_lightning','melee_range_+',
    'supplementary_stat_container_attack_speed_+%_final','active_skill_shock_chance_+%_final','shock_effect_+%']);
  for (const part of sequence.parts) {
    const matches = (definition.statSets as Row[]).filter(set => set.id === part.setId);
    const set = matches[0];
    if (matches.length !== 1 || !set || !Array.isArray(set.levels)) return undefined;
    const rows = (set.levels as Row[]).filter(row => row.level === level);
    const row = rows[0];
    if (rows.length !== 1 || !row || typeof row.damageMultiplier !== 'number' || row.damageMultiplier <= 0 ||
        typeof row.additionalAttackTime !== 'number' || !Array.isArray(row.statLines) || !Array.isArray(set.staticLines))
      return undefined;
    const lines = [...set.staticLines, ...row.statLines];
    if (!selectedIntrinsicPhysicalConversion(lines) || selectedSupplementaryAttackSpeed(set, row) === null) return undefined;
    if (!lines.every(line => Array.isArray(line.sourceIds) && line.sourceIds.length > 0 &&
        line.sourceIds.every((id: string) => combatEffects.has(id)))) return undefined;
  }
  return sequence.parts;
}

/** The initial arrow and the subsequent impact share a single firing action.
 * Their damage and conversion are distinct. With every arrow and delayed
 * impact hitting the sole target, the fixed delay shifts impacts in time and
 * does not change their long-run frequency. */
export function reviewedDelayedArrowSequence(definition: Row, level: number, bothHits: unknown,
  isolated: unknown, targetShocked: unknown, singleWeapon: boolean | undefined): SequencePart[] | undefined {
  const definitions: Record<string, { sets: string[]; element: string }> = {
    phantasmal_arrow: { sets: ['PhantasmalArrowPlayer', 'PhantasmalArrowExplosionPlayer'], element: 'fire' },
    stormcaller_arrow: { sets: ['StormcallerArrowPlayer', 'StormcallerArrowBoltPlayer'], element: 'lightning' },
  };
  const source = typeof definition.id === 'string' ? definitions[definition.id] : undefined;
  if (!source || bothHits !== true || isolated !== true || singleWeapon !== true ||
      (source.element === 'lightning' && targetShocked !== false) || !Array.isArray(definition.statSets) ||
      definition.statSets.length !== 2 || !Array.isArray(definition.types)) return undefined;
  const flags = ['Attack', 'Hit', 'RangedAttack', 'Projectile', 'Barrageable', 'Duration',
    'UsableWhileMoving', 'CanBecomeArrowRain', 'Area', 'Bow', 'Fire', 'Lightning', 'MirageArcherCanUse'];
  if (!['Attack', 'Hit', 'Projectile', 'Duration', 'Bow'].every(flag => (definition.types as string[]).includes(flag)) ||
      !definition.types.every(flag => typeof flag === 'string' && flags.includes(flag))) return undefined;
  const conversion = `active_skill_base_physical_damage_%_to_convert_to_${source.element}`;
  const allowed = [conversion, 'base_skill_effect_duration', 'active_skill_base_area_of_effect_radius',
    'active_skill_base_secondary_area_of_effect_radius', 'active_skill_ignite_chance_+%_final',
    'active_skill_ignite_proliferation_radius', 'active_skill_shock_as_though_damage_+%_final',
    'active_skill_shock_chance_+%_final'];
  const steps = source.sets.map(id => {
    const set = (definition.statSets as Row[]).find(candidate => candidate.id === id);
    const row = Array.isArray(set?.levels) ? (set.levels as Row[]).find(candidate => candidate.level === level) : undefined;
    if (!set || !row || typeof row.damageMultiplier !== 'number' || row.damageMultiplier <= 0 ||
        typeof row.attackSpeedModifier !== 'number' || typeof row.additionalAttackTime !== 'number' ||
        !Array.isArray(set.staticLines) || !Array.isArray(row.statLines)) return undefined;
    const lines = [...set.staticLines, ...row.statLines];
    const ids = lines.flatMap(line => Array.isArray(line.sourceIds) ? line.sourceIds : []);
    const duration = lines.find(line => line.sourceIds?.length === 1 && line.sourceIds[0] === 'base_skill_effect_duration');
    if (!ids.includes(conversion) || !ids.every(id => allowed.includes(id)) ||
        lines.some(line => !Array.isArray(line.sourceIds) || !line.sourceIds.length) ||
        typeof duration?.valuesById?.base_skill_effect_duration !== 'number' ||
        duration.valuesById.base_skill_effect_duration <= 0 || !selectedIntrinsicPhysicalConversion(lines)) return undefined;
    return { id, attackTime: row.additionalAttackTime, speed: row.attackSpeedModifier,
      duration: duration.valuesById.base_skill_effect_duration };
  });
  const [initial, delayed] = steps;
  if (!initial || !delayed || initial.attackTime !== delayed.attackTime || initial.speed !== delayed.speed ||
      initial.duration !== delayed.duration) return undefined;
  return source.sets.map(setId => ({ setId, uses: 1, hits: 1 }));
}
