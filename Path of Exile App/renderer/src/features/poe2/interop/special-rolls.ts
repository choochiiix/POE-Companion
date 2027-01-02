import { abyssSuffixes, importMods } from './import-mods.generated.ts';
import { knownRollTags, pobDisplay } from './pob-rolls.ts';

export function customSuffix(properties: string[], explicit: string[], itemClass: string, level: number) {
  const custom = explicit.filter(line => line.includes('{custom}'));
  if (custom.length !== 1 || properties.filter(line => line === 'Suffix: None').length !== 1) return;
  const match = /^\{tags:([\w,]+)\}\{suffix\}\{desecrated\}\{custom\}\{range:(0(?:\.\d+)?|1(?:\.0+)?)\}(.+)$/.exec(custom[0]);
  if (!match) return;
  const candidates = abyssSuffixes.filter(def => def.itemClass === itemClass && level >= def.level &&
    def.tags.join(',') === match[1] && !properties.some(line => line.endsWith(def.id)));
  if (candidates.length !== 1) return;
  const { id, stat } = candidates[0];
  const range = '(' + stat.min + '-' + stat.max + ')';
  const template = stat.id === 'additional_combo_gain_chance_%'
    ? range + '% chance to build an additional Combo on Hit'
    : '+' + range + '% to Fire and Chaos Resistances';
  if (match[3] !== template) return;
  const value = Math.round(stat.min + Number(match[2]) * (stat.max - stat.min));
  return { id, text: pobDisplay(custom[0]), origin: 'desecrated', affixType: 'suffix',
    desecrated: true, inferred: true, stats: [{id: stat.id, min: value, max: value}] };
}

const wording: Record<string, (value: number) => string> = {
  'attack_skill_gem_level_+': n => '+' + n + ' to Level of all Attack Skills',
  'melee_skill_gem_level_+': n => '+' + n + ' to Level of all Melee Skills',
  'all_skill_gem_quality_+': n => '+' + n + '% to Quality of all Skills',
  'non_skill_base_all_damage_%_to_gain_as_cold_with_attacks': n => 'Attacks Gain ' + n + '% of Damage as Extra Cold Damage',
  'non_skill_base_all_damage_%_to_gain_as_physical_with_attacks': n => 'Attacks Gain ' + n + '% of Damage as Extra Physical Damage',
  'hand_wraps_evasion_rating_and_energy_shield_+%_final': n => n + '% more Global Evasion Rating and Energy Shield',
  'additional_base_critical_strike_chance': n => '+' + (Math.round(n / 10) / 10) + '% to Critical Hit Chance',
  'chance_to_fire_1_additional_projectile_%_with_rollover': n => '+' + n + '% Surpassing chance to fire an additional Projectile',
};

/** Match both the declared stat and its exported line. A transformed name is not a stat. */
export function specialRolls(properties: string[], explicit: string[], base: string, level: number) {
  // A custom or desecrated line can share wording with a named modifier without
  // being evidence of that modifier's identity.
  const lines = explicit.map(line => knownRollTags(line) && !/\{(?:custom|desecrated)\}/.test(line)
    ? pobDisplay(line) : null);
  const results: Array<{ id: string; effects: Array<{ id: string; value: number; text: string }> }> = [];
  for (const property of properties) {
    const match = /^(Prefix|Suffix): (\{crafted\})?(?:\{range:([^}]+)\})?(\w+)$/.exec(property);
    if (!match || !Object.hasOwn(importMods, match[4])) continue;
    const id = match[4], def = importMods[id];
    if (id.startsWith('Jewel')) continue;
    const transformed = id.startsWith('HandWraps');
    if (transformed ? base !== 'Fists of Stone' : base !== 'Sinister Quarterstaff' || !match[2]) continue;
    if (def.side !== match[1].toLowerCase() || level < def.level || results.some(row => row.id === id)) continue;
    const ranges = match[3]?.split(',') ?? [];
    const variableCount = def.stats.filter(stat => stat.min !== stat.max).length;
    // A range belongs to a variable stat. Fixed-only exports may carry one
    // redundant fraction, as in the ordinary named-roll importer.
    if (ranges.length !== variableCount && !(variableCount === 0 && ranges.length === 1 &&
        /^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(ranges[0]))) continue;
    let cursor = 0;
    const effects = def.stats.flatMap(stat => {
      const f = stat.min === stat.max ? '0' : ranges[cursor++];
      if (!/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(f) || !wording[stat.id]) return [];
      const value = Math.round(stat.min + Number(f) * (stat.max - stat.min));
      const text = wording[stat.id](value);
      const matches = lines.filter((line, i) => line === text && explicit[i].includes('{' + def.side + '}') &&
        (transformed || explicit[i].includes('{crafted}')));
      return matches.length === 1 ? [{ id: stat.id, value, text }] : [];
    });
    if (effects.length === def.stats.length) results.push({ id, effects });
  }
  return results;
}
