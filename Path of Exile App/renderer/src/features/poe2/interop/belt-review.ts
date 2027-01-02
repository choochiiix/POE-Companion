import { beltBases } from './belt-bases.generated.ts';
import { pobDisplay } from './pob-rolls.ts';
import { isRecord } from '../character-model.ts';

/** Source activation flags describe a scenario. Equipping a flask never implies uptime. */
export function beltReview(row: Record<string, unknown>, equipment: unknown) {
  const raw = typeof row.raw === 'string' ? row.raw : '';
  const lines = raw.trim().split(/\r?\n/);
  const name = /^Rarity: (UNIQUE|RARE)$/i.test(lines[0]) ? lines[2] : lines[1];
  const matches = beltBases.filter(base => base.kind === row.kind &&
    (base.name === name || (/^Rarity: MAGIC$/i.test(lines[0]) && (' ' + name + ' ').includes(' ' + base.name + ' '))));
  const marker = lines.findIndex(line => /^Implicits: \d+$/.test(line));
  const details = marker < 0 ? [] : lines.slice(marker + 1).map(pobDisplay);
  if (matches.length !== 1 || marker < 0) return { reason: 'Unverified base or missing properties.', details };
  const [base] = matches;
  const belt = isRecord(equipment) && isRecord(equipment.belt) ? equipment.belt : {};
  const capacity = typeof belt.charmSlots === 'number' && Number.isInteger(belt.charmSlots) &&
    belt.charmSlots >= 0 && belt.charmSlots <= 6 ? belt.charmSlots : 0;
  const disabled = row.enabled === false;
  const unavailable = row.kind === 'charm' && Number(String(row.slot).split(' ')[1]) > capacity;
  const reason = unavailable ? 'Inactive. Belt capacity is insufficient or unverified.' :
    disabled ? 'Disabled in the source scenario.' :
    'Assigned. Trigger, uptime and recovery interactions remain unverified.';
  const recovery = base.life ? base.life + ' Life' : base.mana ? base.mana + ' Mana' : '';
  const summary = [base.name, 'Base charges ' + base.cost + ' of ' + base.charges + ' per use',
    recovery, 'Base duration ' + base.duration + ' s'].filter(Boolean).join(' · ');
  return { reason, details: [summary, ...details] };
}
