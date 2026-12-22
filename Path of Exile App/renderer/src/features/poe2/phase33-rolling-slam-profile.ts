type Row = Record<string, unknown>;
export interface RollingSlamPart { setId: string; uses: number; hits: number; damageMore?: number }

/** The two impacts share one activation. Heavy Stun is sampled before the
 * second impact because the first impact can change the target state. */
export function rollingSlamSequence(definition: Row, level: number, bothImpacts: unknown,
  secondHeavyStunned: unknown, singleWeapon: boolean | undefined): RollingSlamPart[] | undefined {
  if (definition.id !== 'rolling_slam' ||
      definition.description !== 'Slam the ground to Stun enemies and knock them away, then continue forward and perform a devastating second Slam.' ||
      bothImpacts !== true || typeof secondHeavyStunned !== 'boolean' || singleWeapon !== true ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 3) return undefined;
  const flags = ['Attack','Hit','Melee','Slam','Area','Totemable'];
  if (!Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(type => (definition.types as string[]).includes(type))) return undefined;
  const parts = ['RollingSlamFirstSlamPlayer','RollingSlamSecondSlamPlayer'];
  const rows = parts.map(id => {
    const set = (definition.statSets as Row[]).find(set => set.id === id);
    const row = Array.isArray(set?.levels) ? set.levels.find(row => row.level === level) : undefined;
    return { set, row };
  });
  const [first, second] = rows;
  if (!first?.row || !second?.row || !first.set || !second.set ||
      first.row.additionalAttackTime !== second.row.additionalAttackTime ||
      first.row.attackSpeedModifier !== second.row.attackSpeedModifier ||
      typeof first.row.damageMultiplier !== 'number' || typeof second.row.damageMultiplier !== 'number') return undefined;
  const known = ['active_skill_base_area_of_effect_radius','active_skill_base_secondary_area_of_effect_radius',
    'active_skill_hit_damage_stun_multiplier_+%_final','display_skill_hits_with_both_weapons_when_dual_wielding',
    'active_skill_damage_+%_final_while_dual_wielding','active_skill_damage_+%_final_against_heavy_stunned_enemies'];
  const lines = rows.flatMap(({set,row}) => [...(Array.isArray(set?.staticLines) ? set.staticLines : []),
    ...(Array.isArray(row?.statLines) ? row.statLines : [])]);
  if (!lines.every(line => Array.isArray(line.sourceIds) && line.sourceIds.length &&
      line.sourceIds.every((id: string) => known.includes(id)))) return undefined;
  const id = 'active_skill_damage_+%_final_against_heavy_stunned_enemies';
  const bonus = lines.find(line => line.sourceIds?.length === 1 && line.sourceIds[0] === id)?.valuesById?.[id];
  if (typeof bonus !== 'number' || !Number.isFinite(bonus) || bonus < 0) return undefined;
  return [{ setId: parts[0]!, uses: 1, hits: 1 }, { setId: parts[1]!, uses: 1, hits: 1, damageMore: secondHeavyStunned ? bonus : 0 }];
}
