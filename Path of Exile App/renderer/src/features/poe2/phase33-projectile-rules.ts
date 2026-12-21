type Row = Record<string, unknown>;
const row = (value: unknown): Row | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;

const reviewed = new Map([
  ['essence_drain', {
    description: 'Fire a Projectile that applies a powerful Chaos damage over time debuff to enemies it hits.',
    setId: 'EssenceDrainPlayer', element: 'chaos',
    flags: ['Spell','Projectile','ProjectilesFromUser','Duration','Totemable','Multicastable','DamageOverTime',
      'Chaos','Hit','Triggerable','Unleashable','UsableWhileMoving','AppliesDecay'],
    utility: [] as string[],
  }],
  ['frost_bolt', {
    description: 'Fire a slow-moving Piercing Projectile that is effective at Chilling enemies and explodes on colliding with terrain.',
    setId: 'FrostboltPlayer', element: 'cold',
    flags: ['Spell','Projectile','ProjectilesFromUser','Hit','Totemable','Multicastable','Cold','Triggerable',
      'Unleashable','Area','UsableWhileMoving'],
    utility: ['always_pierce','active_skill_chill_effect_+%_final'],
  }],
]);

/**
 * Verify the direct projectile hit only. Essence Drain's debuff and Frostbolt's
 * terrain explosion require separate calculations and do not establish DPS.
 */
export function reviewedPrimaryProjectileHit(definition: Row, selected: Row, level: Row): boolean {
  const rule = reviewed.get(String(definition.id));
  if (!rule || definition.description !== rule.description || selected.id !== rule.setId ||
      selected.label !== 'Projectile · Projectile') return false;
  const flags = Array.isArray(definition.types) ? definition.types : [];
  if (flags.length !== rule.flags.length || !rule.flags.every(flag => flags.includes(flag))) return false;
  const sets = Array.isArray(definition.statSets) ? definition.statSets.map(row) : [];
  if (sets.length !== 2 || sets.filter(set => set?.id === selected.id).length !== 1) return false;
  const levels = Array.isArray(selected.levels) ? selected.levels.map(row) : [];
  const matching = levels.filter(entry => entry?.level === level.level);
  if (matching.length !== 1) return false;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(matching[0]?.statLines) ? matching[0].statLines : [])];
  const ids = lines.flatMap(line => {
    const source = row(line)?.sourceIds;
    return Array.isArray(source) && source.length ? source : [undefined];
  });
  const minimum = 'spell_minimum_base_' + rule.element + '_damage';
  const maximum = 'spell_maximum_base_' + rule.element + '_damage';
  return ids.filter(id => id === minimum).length === 1 && ids.filter(id => id === maximum).length === 1 &&
    ids.every(id => id === minimum || id === maximum || rule.utility.includes(String(id))) &&
    rule.utility.every(id => ids.filter(value => value === id).length === 1);
}
