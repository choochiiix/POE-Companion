type Property = { label: string; value: string };

// Card typography only. Keep the original line in evidence, stored items and exports.
export function displayModifier(text: string) {
  return text.replace(/\bmaximum (?=Life\b|Mana\b|Energy Shield\b)/g, 'Maximum ');
}

// The pinned item catalog stores attack time in ms and movement speed in hundredths
// (scripts/poe2-items.mjs). Shortbow's 500 crit corresponds to the 5.00% item line.
// These are display units for base properties, not a calculation of final local mods.
export function itemProperties(stats: Record<string, unknown>): Property[] {
  const rows: Property[] = [];
  const add = (label: string, value: string) => rows.push({ label, value });
  const number = (key: string) => {
    const value = stats[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  };
  const low = number('physical_damage_min');
  const high = number('physical_damage_max');
  if (low !== undefined && high !== undefined) add('Physical Damage', low + '–' + high);
  const critical = number('critical_strike_chance');
  if (critical !== undefined) add('Critical Hit Chance', (critical / 100).toFixed(2) + '%');
  const time = number('attack_time');
  if (time !== undefined && time > 0) add('Attacks per Second', (1000 / time).toFixed(2));
  for (const [key, label] of Object.entries({
    armour: 'Armour', evasion: 'Evasion Rating', energy_shield: 'Energy Shield',
    ward: 'Ward', block: 'Block Chance', movement_speed: 'Movement Speed',
  })) {
    const value = number(key);
    if (value === undefined || value === 0) continue;
    if (key === 'movement_speed') add(label, value / 100 + '%');
    else add(label, String(value) + (key === 'block' ? '%' : ''));
  }
  return rows;
}

export function itemRequirements(requirements: Record<string, unknown>) {
  const parts: string[] = [];
  for (const [key, label] of Object.entries({
    level: 'Level', strength: 'Str', dexterity: 'Dex', intelligence: 'Int',
  })) {
    const value = requirements[key];
    if (typeof value === 'number' && value > 0)
      parts.push(key === 'level' ? 'Level ' + value : value + ' ' + label);
  }
  return parts.join(', ');
}

// Some source lines express a single permyriad roll as a percentage. Only
// translate when both endpoints confirm the scale and the placeholder is unique.
export function percentRoll(text: string, stats: readonly {
  id: string; min: number | null; max: number | null;
}[], value: unknown) {
  const [stat] = stats;
  if (stats.length !== 1 || !stat.id.endsWith('_permyriad') ||
      stat.min === null || stat.max === null || typeof value !== 'number') return;
  const matches = [...text.matchAll(/\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)%/g)];
  if (matches.length === 1 && Number(matches[0][1]) === stat.min / 100 &&
      Number(matches[0][2]) === stat.max / 100)
    return text.replace(matches[0][0], value / 100 + '%');
}
