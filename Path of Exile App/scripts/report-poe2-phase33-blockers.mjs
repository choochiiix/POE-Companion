import { readFileSync, writeFileSync } from 'node:fs';
import { skillMechanicProfile } from '../renderer/src/features/poe2/active-mechanic-profile.ts';
import { activeSpellDamage } from '../renderer/src/features/poe2/active-spell-damage.ts';
import { defaultProjectileAttack, isDefaultMeleeStrike } from '../renderer/src/features/poe2/attack-profile.ts';
import { shieldDamageRule } from '../renderer/src/features/poe2/shield-attack-profile.ts';

// Count distinct gems and stat sets separately. A missing metric prerequisite
// can affect many levels of the same set.
const catalog = JSON.parse(readFileSync(new URL('../renderer/public/poe2/skills/data.json', import.meta.url)));
const blockers = new Map();
const profiles = [];
function record(reason, gem, set, level) {
  const entry = blockers.get(reason) ?? { gems: new Set(), sets: new Set(), rows: 0, examples: [] };
  entry.gems.add(gem.id);
  entry.sets.add(JSON.stringify([gem.id, set.id]));
  entry.rows++;
  if (entry.examples.length < 5 && !entry.examples.some(example => example[0] === gem.id && example[1] === set.id))
    entry.examples.push([gem.id, set.id, level.level]);
  blockers.set(reason, entry);
}
for (const gem of catalog.gems.filter(g => g.selectable && g.gemType !== 'support')) {
  const gemProfile = { id: gem.id, name: gem.name, gemType: gem.gemType,
    sourceKind: /^Metadata\/Items\/Gem\/SkillGemPlayerDefault[A-Za-z0-9]+$/.test(gem.id) ? 'innate-default' : 'gem-record',
    sets: [] };
  profiles.push(gemProfile);
  for (const definition of gem.skillDefinitions ?? []) {
    const kind = definition.types?.includes('Attack') ? 'attack' :
      definition.types?.includes('Spell') ? 'spell' : undefined;
    for (const set of definition.statSets ?? []) {
      const variants = new Map();
      const types = definition.types ?? [];
      const damageEvidence = new Set();
      const sourceDamageTypes = new Set();
      const conversions = new Set();
      const sourceLines = [...(set.staticLines ?? []), ...(set.levels ?? []).flatMap(row => row.statLines ?? [])];
      const sourceIds = sourceLines.flatMap(line => line.sourceIds ?? []);
      if ((set.levels ?? []).some(row => Number.isFinite(row.damageMultiplier) || Number.isFinite(row.damageEffectiveness))) damageEvidence.add('weapon-scaling');
      if (sourceIds.some(id => /^spell_(?:minimum|maximum)_base_.*_damage$/.test(id))) damageEvidence.add('spell-base');
      for (const id of sourceIds) {
        const spellRange = /^spell_(?:minimum|maximum)_base_(physical|fire|cold|lightning|chaos)_damage$/.exec(id);
        if (spellRange) sourceDamageTypes.add(spellRange[1]);
        const conversion = /^active_skill_base_(physical|fire|cold|lightning|chaos)_damage_%_to_convert_to_(physical|fire|cold|lightning|chaos)$/.exec(id);
        if (conversion) conversions.add(conversion[1] + '->' + conversion[2]);
      }
      if ((set.levels ?? []).some(row => row.basePhysicalOffHand || row.shieldPhysicalPerInterval)) {
        damageEvidence.add('shield-physical');
        sourceDamageTypes.add('physical');
      }
      if (sourceIds.some(id => /damage_to_deal_per_minute|damage_over_time/.test(id))) damageEvidence.add('damage-over-time');
      if (types.some(type => ['Minion', 'Totem', 'Proxy', 'Trap', 'Mine'].includes(type))) damageEvidence.add('other-actor-or-delivery');
      if (types.includes('Hit')) damageEvidence.add('hit-flag');
      gemProfile.sets.push({ definition: definition.id, set: set.id, kind: kind ?? 'other', types,
        damageEvidence: [...damageEvidence].sort(), sourceDamageTypes: [...sourceDamageTypes].sort(),
        conversions: [...conversions].sort(), variants });
      for (const level of set.levels ?? []) {
      const reasons = [];
      if (!kind) reasons.push('No player attack or spell actor established.');
      if (gem.gemType === 'spirit') reasons.push('Persistent or Spirit skill requires reservation and actor context.');
      const shield = level.shieldPhysicalPerInterval;
      const shieldSourceKnown = !!level.basePhysicalOffHand &&
        Number.isFinite(level.basePhysicalOffHand.min) && Number.isFinite(level.basePhysicalOffHand.max) &&
        !!shield && !!shieldDamageRule(shield.ids ?? [], { min: shield.min, max: shield.max });
      const profile = kind && skillMechanicProfile(definition, set, level, level.level, kind, true, gem.id, shieldSourceKnown);
      if (kind && !profile) reasons.push('Missing mechanic profile.');
      if (profile) {
        reasons.push(...profile.hitReasons.map(reason => 'Hit: ' + reason),
          ...profile.dpsReasons.map(reason => 'DPS: ' + reason));
        const ids = [...(set.staticLines ?? []), ...(level.statLines ?? [])].flatMap(line => line.sourceIds ?? []);
        const types = definition.types ?? [];
        const strike = kind === 'attack' && isDefaultMeleeStrike(gem.id, types, ids, true);
        const shot = kind === 'attack' && defaultProjectileAttack(gem.id, types, ids);
        const damage = kind === 'attack'
          ? Number.isFinite(level.damageMultiplier) || Number.isFinite(level.damageEffectiveness) || strike || shot
          : !activeSpellDamage(level, set).issues.length && Object.keys(activeSpellDamage(level, set).damage).length > 0;
        if (!damage) reasons.push('Missing normalized hit damage source.');
        if (kind === 'attack' && !Number.isFinite(level.additionalAttackTime) && !strike && !shot)
          reasons.push('DPS: Missing additional attack timing.');
        if (kind === 'spell' && !(definition.castTimeMs > 0)) reasons.push('DPS: Missing cast timing.');
        if (kind === 'spell' && !(Number.isFinite(level.baseCritChance) && level.baseCritChance >= 0 && level.baseCritChance <= 100))
          reasons.push('Missing or unresolved spell critical chance.');
      }
      const key = JSON.stringify([...new Set(reasons)].sort());
      const levels = variants.get(key) ?? [];
      levels.push(level.level);
      variants.set(key, levels);
      if (!kind) continue;
      if (!profile) { record('Missing mechanic profile', gem, set, level); continue; }
      for (const reason of profile.hitReasons) record('Hit: ' + reason, gem, set, level);
      for (const reason of profile.dpsReasons) record('DPS: ' + reason, gem, set, level);
      if (kind === 'spell') for (const issue of activeSpellDamage(level, set).issues)
        record('Damage: ' + issue, gem, set, level);
      }
    }
  }
}
if (process.argv.includes('--write-catalog') || process.argv.includes('--check-catalog')) {
  function category(reason) {
    if (/persistent|spirit/i.test(reason)) return 'reservation';
    if (/actor|player hit/i.test(reason)) return 'actor';
    if (/critical chance/i.test(reason)) return 'critical';
    if (/timing|cast time|attack time|cooldown/i.test(reason)) return 'timing';
    if (/damage source|damage range/i.test(reason)) return 'damage-source';
    if (/multiplicity|delivery|projectile|duration|separate spell/i.test(reason)) return 'delivery';
    if (/unreviewed skill flags/i.test(reason)) return 'flags';
    if (/unreviewed active skill effect/i.test(reason)) return 'effect';
    return 'other';
  }
  const rows = [['gem', 'id', 'gemType', 'sets', 'sourceHitSets', 'sourceDpsSets', 'actorsAndDelivery', 'damageEvidence', 'blockerCategories', 'sourceDamageTypes', 'conversions', 'sourceKind']];
  for (const gem of profiles) {
    let hit = 0, dps = 0;
    const categories = new Set();
    const actors = new Set(), evidence = new Set(), damageTypes = new Set(), conversions = new Set();
    for (const set of gem.sets) {
      actors.add(set.kind);
      for (const type of set.types) if (['Minion', 'Totem', 'Proxy', 'Trap', 'Mine', 'Triggered', 'InbuiltTrigger',
        'Projectile', 'Area', 'Duration', 'Cooldown', 'Channel'].includes(type)) actors.add(type);
      for (const value of set.damageEvidence) evidence.add(value);
      for (const value of set.sourceDamageTypes) damageTypes.add(value);
      for (const value of set.conversions) conversions.add(value);
      const variants = [...set.variants.keys()].map(key => JSON.parse(key));
      if (variants.some(reasons => reasons.every(reason => reason.startsWith('DPS:')))) hit++;
      if (variants.some(reasons => reasons.length === 0)) dps++;
      for (const reasons of variants) for (const reason of reasons) categories.add(category(reason));
    }
    rows.push([gem.name, gem.id, gem.gemType, gem.sets.length, hit, dps, [...actors].sort().join(','),
      [...evidence].sort().join(','), [...categories].sort().join(','),
      [...damageTypes].sort().join(','), [...conversions].sort().join(','), gem.sourceKind]);
  }
  const destination = new URL('../calculation-engine/poe2/validation/phase33-active-gem-categories.tsv', import.meta.url);
  const contents = rows.map(row => row.join('\t')).join('\n') + '\n';
  if (process.argv.includes('--check-catalog')) {
    if (readFileSync(destination, 'utf8').replaceAll('\r\n', '\n') !== contents) {
      console.error('Gem category catalog is stale. Run with --write-catalog.');
      process.exit(1);
    }
  } else writeFileSync(destination, contents);
  process.exit(0);
}
if (process.argv.includes('--catalog')) {
  const requested = process.argv.find(arg => arg.startsWith('--gem='))?.slice(6)?.toLowerCase();
  const selected = requested ? profiles.filter(g => g.name.toLowerCase().includes(requested) || g.id.toLowerCase().includes(requested)) : profiles;
  const result = selected.map(g => ({ ...g, sets: g.sets.map(s => ({ ...s,
    variants: [...s.variants].map(([reasons, levels]) => ({ levels, reasons: JSON.parse(reasons) })),
  })) }));
  console.log(JSON.stringify({ scope: 'Source profile screening only. Empty reasons indicate a source candidate, not legal build eligibility. Assumes a compatible weapon or shield where required, quality zero and no supports. Use evaluateBuild for actual eligibility.', gems: result }));
  process.exit(0);
}
console.log(JSON.stringify([...blockers].map(([reason, entry]) => ({
  reason, gems: entry.gems.size, sets: entry.sets.size, rows: entry.rows, examples: entry.examples,
})).sort((a, b) => b.gems - a.gems || b.sets - a.sets), null, 2));
