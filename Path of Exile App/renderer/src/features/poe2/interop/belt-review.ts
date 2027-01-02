import { beltBases } from './belt-bases.generated.ts';
import { activateBeltItem, beltProfile } from '../../../../../calculation-engine/poe2/belt-activation.ts';
import { knownRollTags, pobDisplay } from './pob-rolls.ts';
import { isRecord } from '../character-model.ts';

/** Only use an exact, complete, single-variant Satchel. Partial items stay inspectable. */
export function satchelEffects(belt: Record<string, unknown>) {
  if (belt.name !== "Shavronne's Satchel" || belt.variant !== 'Catalog unique' ||
      !isRecord(belt.pobReference)) return;
  const { implicit, explicit } = belt.pobReference;
  if (!Array.isArray(implicit) || !Array.isArray(explicit) || implicit.length !== 2 ||
      ![...implicit, ...explicit].every(s => typeof s === 'string' && knownRollTags(s))) return;
  const rows = [...implicit, ...explicit].map(s => s.replace(/^\{tags:[^{}]+\}/, ''));
  if (rows.at(-1) === 'Corrupted') rows.pop();
  if (rows.length !== 6 || rows[0] !== 'Has ' + belt.charmSlots + ' Charm Slots' ||
      rows[5] !== 'Life Recovery from Flasks also applies to Energy Shield') return;
  const templates = ['Flasks gain (0.25-0.33) charges per Second', '(20-30)% reduced Flask Life Recovery rate',
    '+(20-30) to Intelligence', '(20-30)% increased Flask Charges gained'];
  if (!templates.every((template, i) => rows[i + 1].replace(/^\{range:(?:0(?:\.\d+)?|1(?:\.0+)?)\}/, '') === template &&
      rows[i + 1].startsWith('{range:'))) return;
  return { chargesPerSecond: parseFloat(pobDisplay(rows[1]).slice('Flasks gain '.length)),
    increasedCharges: parseInt(pobDisplay(rows[4]), 10), reducedLifeRate: parseInt(pobDisplay(rows[2]), 10),
    lifeAlsoAppliesToES: true };
}

function resolveProfile(base: typeof beltBases[number], lines: string[], marker: number) {
  const properties = lines.slice(0, marker);
  const qualityRows = properties.filter(l => l.startsWith('Quality:'));
  const quality = qualityRows.length ? Number(/^Quality: (\d+)$/.exec(qualityRows[0])?.[1]) : 0;
  if (qualityRows.length > 1 || !Number.isInteger(quality) || quality < 0 || quality > 30) return;
  const source = lines.slice(marker + 1);
  if (!source.every(knownRollTags)) return;
  const effects = source.map(pobDisplay);
  if (effects.at(-1) === 'Corrupted') effects.pop();
  const [first, second, third] = effects;
  const unique = lines[0] === 'Rarity: UNIQUE' && !properties.some(l => l.startsWith('Variant:'));
  const magic = lines[0] === 'Rarity: MAGIC';
  const charm = lines[marker] === 'Implicits: 1' && effects.length === 3;
  const flask = lines[marker] === 'Implicits: 0';
  if (charm && unique && lines[1] === 'Breath of the Mountains' && base.name === 'Sapphire Charm' &&
      first === 'Used when you take Cold damage from a Hit' && /^1[0-5]% reduced Charges per use$/.test(second) &&
      third === 'Grants a Power Charge on use')
    return beltProfile(base, quality, 'cold-hit', {reducedCost: parseInt(second, 10), grantsPowerCharge: true});
  if (charm && magic && base.name === 'Thawing Charm' && first === 'Used when you become Frozen' &&
      /^(2[6-9]|30)% increased Duration$/.test(second) && /^(2[3-9]|30)% increased maximum Charges$/.test(third))
    return beltProfile(base, quality, 'frozen', {increasedDuration: parseInt(second, 10), increasedCapacity: parseInt(third, 10)});
  if (flask && magic && base.name === 'Ultimate Life Flask' && effects.length === 3 &&
      first === '50% reduced Amount Recovered' && second === 'Instant Recovery' && /^2[7-9]% reduced Charges per use$/.test(third))
    return beltProfile(base, quality, 'manual', {instant: true, reducedRecovery: 50, reducedCost: parseInt(third, 10)});
  if (flask && unique && lines[1] === "Lavianga's Spirits" && base.name === 'Gargantuan Mana Flask' &&
      effects.length === 2 && first === 'This Flask cannot be Used but applies its Effect constantly' &&
      /^(7[0-9]|80)% reduced Amount Recovered$/.test(second))
    return beltProfile(base, quality, 'constant', {reducedRecovery: parseInt(second, 10)});
}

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
  if (typeof row.slot !== 'string' || !(row.kind === 'charm' ? /^Charm [1-6]$/ : /^Flask [12]$/).test(row.slot))
    return { reason: 'Invalid belt slot.', details };
  const unavailable = row.kind === 'charm' && Number(String(row.slot).split(' ')[1]) > capacity;
  const profile = resolveProfile(base, lines, marker);
  if (profile && !disabled && !unavailable) {
    const interaction = row.kind === 'flask' ? satchelEffects(belt) : undefined;
    if (interaction) profile.belt = interaction;
    const event = activateBeltItem(profile, profile.event, profile.capacity);
    if (event.active) {
      const trigger = {manual: 'Manual use', constant: 'Constant effect, cannot be used',
        'cold-hit': 'Cold damage from a Hit', frozen: 'Becoming Frozen'}[profile.event];
      const local = [
        profile.cost ? 'One activation at full charges uses ' + profile.cost + ' of ' + profile.capacity +
          ' charges, leaving ' + event.remaining + '.' : 'Consumes no charges.',
        event.duration ? 'Local duration ' + event.duration + ' s.' : 'Instant recovery.',
        ...(event.recovery ? ['Local recovery ' + event.recovery.amount + ' ' + event.recovery.pool + '.'] : []),
        ...(event.energyShieldRecovery ? ['Also recovers ' + event.energyShieldRecovery + ' Energy Shield before character limits.'] : []),
        ...(interaction && profile.event === 'manual' ? [
          'Flask gains ' + interaction.chargesPerSecond + ' charges per second with ' + interaction.increasedCharges + '% increased charges gained.',
          interaction.reducedLifeRate + '% reduced Life recovery rate. Instant recovery has no duration to scale.',
        ] : []),
        ...(event.powerChargesGranted ? ['Grants one Power Charge on activation.'] : []),
      ];
      return { profile, reason: 'Assigned. ' + trigger + (interaction ? '. Includes verified Satchel effects. Character limits excluded.' :
          '. Local values exclude character and belt effects.') + ' No uptime assumed.',
        details: [...local, ...details] };
    }
  }
  const reason = unavailable ? 'Inactive. Belt capacity is insufficient or unverified.' :
    disabled ? 'Disabled in the source scenario.' :
    'Assigned. Trigger, uptime and recovery interactions remain unverified.';
  const recovery = base.life ? base.life + ' Life' : base.mana ? base.mana + ' Mana' : '';
  const summary = [base.name, 'Base charges ' + base.cost + ' of ' + base.charges + ' per use',
    recovery, 'Base duration ' + base.duration + ' s'].filter(Boolean).join(' · ');
  return { reason, details: [summary, ...details] };
}
