import { readFileSync } from 'node:fs';
import { skillMechanicProfile } from '../renderer/src/features/poe2/active-mechanic-profile.ts';
import { activeSpellDamage } from '../renderer/src/features/poe2/active-spell-damage.ts';
import { defaultProjectileAttack, isDefaultMeleeStrike } from '../renderer/src/features/poe2/attack-profile.ts';
import { resolveSupportEffect } from '../renderer/src/features/poe2/support-effects.ts';
import { isNonHitSupportEffect, resolveSupportDamageEffect } from '../renderer/src/features/poe2/support-damage-effects.ts';
import { resolveQualityHitEffect, resolveQualityReservationEfficiency, resolveSupportedGemLevelBonus, resolveSupportedGemQualityBonus } from '../renderer/src/features/poe2/support-quality-effects.ts';
import { resolvePoe2SpiritSupportLines } from '../calculation-engine/poe2/spirit-reservation.ts';

const catalog = JSON.parse(readFileSync(new URL('../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
const counts = {};
const examples = {};
const distinct = {};
const add = (key, identity) => {
  counts[key] = (counts[key] ?? 0) + 1;
  if (identity) (examples[key] ??= []).length < 8 && examples[key].push(identity);
  if (identity) (distinct[key] ??= new Set()).add(identity[0]);
};
for (const gem of catalog.gems.filter(g => g.selectable)) {
  add('selectable.' + gem.gemType);
  for (const definition of gem.skillDefinitions ?? []) for (const set of definition.statSets ?? []) {
    add('statSets.' + gem.gemType);
    const capabilities = new Set();
    for (const level of set.levels ?? []) {
      add('levels.' + gem.gemType);
      const lines = [...(set.staticLines ?? []), ...(level.statLines ?? [])];
      if (Number.isFinite(level.reservations?.spirit)) {
        add('spirit.explicitLevels');
        capabilities.add('spirit.explicitSets');
      }
      if (gem.gemType === 'support') {
        const spirit = resolvePoe2SpiritSupportLines(lines);
        if (spirit.lifePercentPerSpirit !== undefined) capabilities.add('spirit.conversionSupports');
        const resolved = lines.map(line => resolveSupportEffect(line, 'audit') ??
          resolveSupportDamageEffect(line, 'audit', ['Attack', 'Melee', 'Hit']) ??
          (isNonHitSupportEffect(line) || resolveSupportedGemLevelBonus(line) !== undefined ||
            resolveSupportedGemQualityBonus(line) !== undefined ||
            resolveQualityReservationEfficiency(line, 20) !== undefined ? [] : undefined));
        if (lines.length && resolved.every(effect => effect !== undefined))
          capabilities.add('support.mappedSets');
        continue;
      }
      if (gem.gemType !== 'active') continue;
      if ((set.qualityLines ?? []).some(line => resolveQualityHitEffect(line, 20))) capabilities.add('active.qualityHitSets');
      const types = definition.types ?? [];
      const kind = types.includes('Attack') ? 'attack' : types.includes('Spell') ? 'spell' : undefined;
      if (!kind) continue;
      const profile = skillMechanicProfile(definition, set, level, level.level, kind, true, gem.id);
      const ids = lines.flatMap(line => line.sourceIds ?? []);
      const defaultStrike = isDefaultMeleeStrike(gem.id, types, ids, true);
      const defaultProjectile = defaultProjectileAttack(gem.id, types, ids);
      const spell = activeSpellDamage(level, set);
      const damage = kind === 'attack'
        ? Number.isFinite(level.damageMultiplier) || Number.isFinite(level.damageEffectiveness) || defaultStrike || !!defaultProjectile
        : !spell.issues.length && Object.keys(spell.damage).length > 0;
      const timing = kind === 'attack' ? Number.isFinite(level.additionalAttackTime) || defaultStrike || !!defaultProjectile
        : Number.isFinite(definition.castTimeMs) && definition.castTimeMs > 0;
      if (damage && profile && !profile.hitReasons.length) {
        capabilities.add('active.' + kind + '.hitSets');
        if (timing) capabilities.add('active.' + kind + '.rateSets');
        if (timing && !profile.dpsReasons.length) capabilities.add('active.' + kind + '.dpsSets');
      }
    }
    for (const capability of capabilities) add(capability, [gem.id, definition.id, set.id]);
  }
}
console.log(JSON.stringify({ counts, distinctGems: Object.fromEntries(Object.entries(distinct).map(([key, value]) => [key, value.size])), examples, scope: 'Source profile capabilities at quality zero with a single weapon. Support completeness is for the sampled Attack/Melee/Hit context, including independently classified non-hit effects and bonuses. Build legality, selected supports and encounter validity require evaluateBuild.' }));
