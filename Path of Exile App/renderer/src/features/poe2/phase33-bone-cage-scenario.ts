type Row = Record<string, unknown>;
const record = (value: unknown): Row | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;

/** A single spike is touched per cast. Each touched spike is destroyed and
 * recasting destroys the old ring. Pin threshold and cage duration do not
 * change the physical damage of that contact.
 */
export function reviewedSingleSpikeBoneCage(
  definition: Row, selected: Row, level: Row, singleSpikePerCast: unknown,
): boolean {
  if (singleSpikePerCast !== true || definition.id !== 'bone_cage' ||
      selected.id !== 'BoneCagePlayer' || definition.castTimeMs !== 1000 ||
      definition.description !== 'Raise a ring of bone spikes around you. The spikes are destroyed when enemies touch them, damaging and Pinning those enemies. Raising a new ring of spikes destroys the previous one.' ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 1 ||
      record(definition.statSets[0])?.id !== selected.id || !Array.isArray(selected.levels)) return false;
  const flags = ['Spell','Duration','Area','Physical','Unleashable','Nova','UsableWhileMoving',
    'Hit','Triggerable','Cascadable','Necrotic','Totemable','Bone'];
  if (!Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(flag => (definition.types as unknown[]).includes(flag))) return false;
  const rows = selected.levels.map(record).filter(row => row?.level === level.level);
  if (!Number.isInteger(level.level) || rows.length !== 1) return false;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(rows[0]?.statLines) ? rows[0].statLines : [])];
  if (lines.some(line => !Array.isArray(record(line)?.sourceIds))) return false;
  const ids = lines.flatMap(line => record(line)!.sourceIds as unknown[]);
  const expected = ['active_skill_base_area_of_effect_radius','active_skill_base_secondary_area_of_effect_radius',
    'active_skill_pins_as_though_dealt_damage_+%_final','quality_display_active_skill_pins_as_though_dealt_damage_+%_final_is_gem',
    'base_all_damage_can_pin','base_skill_effect_duration','spell_minimum_base_physical_damage','spell_maximum_base_physical_damage'];
  if (ids.length !== expected.length || !expected.every(id => ids.includes(id))) return false;
  const quality = Array.isArray(selected.qualityLines) ? selected.qualityLines : [];
  const line = record(quality[0]);
  return quality.length === 1 && Array.isArray(line?.sourceIds) && line.sourceIds.length === 1 &&
    line.sourceIds[0] === 'active_skill_pins_as_though_dealt_damage_+%_final' &&
    line.text === 'Pins Enemies as though dealing +{active_skill_pins_as_though_dealt_damage_+%_final}% more Damage' &&
    Number.isSafeInteger(record(line.valuesById)?.['active_skill_pins_as_though_dealt_damage_+%_final']);
}
