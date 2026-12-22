import { resolveIceNovaChilledQuality } from '../renderer/src/features/poe2/phase33-active-quality-rules.ts';
import { reviewedHexblastHit } from '../renderer/src/features/poe2/phase33-hexblast-scenario.ts';
import { resolveConditionalSupportState } from '../renderer/src/features/poe2/phase33-conditional-support-state.ts';
import { resolveAdditionalActiveQuality, resolveAdditionalReservationQuality } from '../renderer/src/features/poe2/phase33-additional-quality.ts';
import { resolveFullLifeSupportAlwaysHit } from '../renderer/src/features/poe2/phase33-full-life-accuracy.ts';
import { resolveExciseLine } from '../renderer/src/features/poe2/phase33-excise-support.ts';
import { resolveConstellationSupport } from '../renderer/src/features/poe2/phase33-constellation-support.ts';
import { resolvePoisonCountSupportDamage, resolveStationarySupportDamage } from '../renderer/src/features/poe2/phase33-poison-count-support.ts';
import { resolveConditionalSupportGain } from '../renderer/src/features/poe2/phase33-conditional-gain.ts';
import { resolveAilmentCountDamage } from '../renderer/src/features/poe2/phase33-ailment-count-damage.ts';
import { resolveProjectileEventSupport } from '../renderer/src/features/poe2/phase33-projectile-event-support.ts';
import { resolveCorpseConditionalDamage, isProfanityCorpseConsumption } from '../renderer/src/features/poe2/phase33-corpse-conditional-damage.ts';
import { isReviewedSupportNonHitClause } from '../renderer/src/features/poe2/phase33-support-non-hit-clauses.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import { qualityOutsideHitAndReservation } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { resolveSupportEffect } from '../renderer/src/features/poe2/support-effects.ts';
import { isNonHitSupportEffect, resolveSupportDamageEffect, resolveSupportGainEffect } from '../renderer/src/features/poe2/support-damage-effects.ts';
import { resolveConditionalSupportedGemLevelBonus, resolveQualityHitEffect, resolveQualityReservationEfficiency, resolveSupportedGemLevelBonus,
  resolveSupportedGemQualityBonus } from '../renderer/src/features/poe2/support-quality-effects.ts';
import { activeSpellDamage } from '../renderer/src/features/poe2/active-spell-damage.ts';
import { independentActiveHitEffects, skillMechanicProfile } from '../renderer/src/features/poe2/active-mechanic-profile.ts';
import { selectedPhysicalConversions } from '../renderer/src/features/poe2/attack-profile.ts';
import { createFamilyInventory } from './poe2-phase33-evidence.mjs';
import { isActiveQualityHitNeutral, resolveActiveQualityGainAsClauses } from '../renderer/src/features/poe2/phase33-active-quality-rules.ts';
import { resolvePhase33SupportDamage } from '../renderer/src/features/poe2/phase33-support-damage-rules.ts';
import { resolveSupportCriticalProhibition } from '../renderer/src/features/poe2/phase33-support-speed-rules.ts';
import { resolveTypedSupportedGemLevel, resolveSupportedCostEffect, resolveConditionalSupportedCostEffect } from '../renderer/src/features/poe2/phase33-support-utility-rules.ts';
import { resolveExtraSupportDamage } from '../renderer/src/features/poe2/phase33-support-extra-rules.ts';
import { resolveConditionalDeliveryDamage } from '../renderer/src/features/poe2/phase33-conditional-delivery-rules.ts';
import { resolveBlindedSupportCritical } from '../renderer/src/features/poe2/phase33-blinded-critical-support.ts';
import { resolveAssaultSupportDamage } from '../renderer/src/features/poe2/phase33-assault-support.ts';
import { resolveResourceConditionalDamage, isRetaliateStunOnly } from '../renderer/src/features/poe2/phase33-resource-conditional-damage.ts';
import { resolveCloseCombat } from '../renderer/src/features/poe2/phase33-close-combat-rules.ts';
import { resolveConditionalSupportSpeedRule } from '../renderer/src/features/poe2/phase33-support-speed-rules.ts';
import { resolveCriticalSupportContext } from '../renderer/src/features/poe2/phase33-critical-context.ts';
import { resolveBallisticsLine } from '../renderer/src/features/poe2/phase33-support-projectile-rules.ts';
import { isPostHitRageLoss } from '../renderer/src/features/poe2/phase33-resource-effects.ts';
import { resolveConditionalHitSupport } from '../renderer/src/features/poe2/phase33-conditional-hit-support.ts';
import { activeMeleeDisposition } from './poe2-phase33-active-dispositions.mjs';
import { classifySourceNoop } from './poe2-phase33-source-dispositions.mjs';
import { isDeferredSupportChildDefinition } from '../renderer/src/features/poe2/phase33-support-child-actor.ts';
import { legalSkillScenarios } from './poe2-phase33-legal-contexts.mjs';
import { readHitTerm } from '../calculation-engine/poe2/conditional-hit.ts';
import { componentTiming } from '../calculation-engine/poe2/delivery.ts';
import { actionLimits } from '../calculation-engine/poe2/action-limits.ts';
import { armourBreakId, breakOnHit, breakSupport } from '../calculation-engine/poe2/armour-break.ts';
import { windowSource, windowStat } from '../calculation-engine/poe2/effect-window.ts';
import { persistentComponent, componentStat } from '../calculation-engine/poe2/persistent-components.ts';
import { nonCalculationReason } from '../calculation-engine/poe2/components/restrictions.ts';
import { sourcesAt, componentWitness } from './poe2-component-witness.mjs';

if (process.argv.includes('--write-worklist') || process.argv.includes('--check-worklist'))
  process.argv.push('--worklist-summary');

const catalog = JSON.parse(readFileSync(new URL('../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
const summary = process.argv.includes('--summary');
const counts = {};
const components = [];
const families = createFamilyInventory();
const worklist = new Map();
const compactWorklist = new Map();
// Retain exact source positions even after a rule leaves the compact worklist.
const exportMembers = process.argv.includes('--phase34-members');
const members = new Map();
const reviewedDeliveryIds = {
  bone_blast: ['base_skill_effect_duration'],
  blade_conduit: ['base_skill_effect_duration', 'display_skill_hits_with_both_weapons_when_dual_wielding'],
  his_foul_emergence: ['base_skill_effect_duration'],
  phantasmal_arrow: ['base_skill_effect_duration', 'active_skill_ignite_proliferation_radius'],
  stormcaller_arrow: ['base_skill_effect_duration', 'active_skill_shock_as_though_damage_+%_final'],
  spark: ['base_skill_effect_duration', 'base_number_of_projectiles', 'spark_min_time_between_target_clearing_ms'],
};
function reviewedDelivery(gem, definition, set, level, line, kind) {
  if (gem.gemType !== 'active' || line.sourceIds?.length !== 1 ||
      !reviewedDeliveryIds[definition.id]?.includes(line.sourceIds[0])) return false;
  const scenario = legalSkillScenarios(gem, definition, set)[0];
  const profile = skillMechanicProfile(definition, set, level, level.level, kind, true, gem.id, false,
    { ...scenario, skillQuality: 0 });
  return profile && !profile.hitReasons.length && !profile.dpsReasons.length;
}
function objectiveCandidates(ids = []) {
  const result = new Set();
  for (const id of ids) {
    if (/spirit|reservation/i.test(id)) result.add('reservation');
    else if (/critical|crit_chance/i.test(id)) result.add('critical / hit expectation');
    else if (/attack_speed|cast_speed|skill_speed|action_speed/i.test(id)) result.add('rate / DPS');
    else if (/accuracy|always_hit|evad/i.test(id)) result.add('hit chance / DPS');
    else if (/damage|penetrat|convert/i.test(id)) result.add('damage / dependent DPS');
    else if (/duration|projectile|chain|pierce|detonation/i.test(id)) result.add('delivery / context');
    else result.add('scope requires review');
  }
  if (!result.size) result.add('scope requires review');
  return result;
}
function add(parts, disposition, details) {
  counts[disposition] = (counts[disposition] ?? 0) + 1;
  if (exportMembers) {
    const [gem, definition, set, level, section, index] = parts;
    const key = JSON.stringify([gem, definition, set, section, index, details.sourceIds ?? [],
      details.text?.replace(/[-+]?\d+(?:\.\d+)?/g, '#'), disposition,
      ...(process.argv.includes('--lineage') ? [details.before ?? disposition] : [])]);
    if (!members.has(key)) members.set(key, []);
    members.get(key).push(level);
    return;
  }
  if (process.argv.includes('--families') || process.argv.includes('--worklist') || process.argv.includes('--worklist-summary')) {
    const text = details.text?.replace(/[-+]?\d+(?:\.\d+)?/g, '#');
    const invalid = details.sourceIds && (!details.sourceIds.length ||
      details.sourceIds.some(id => typeof id !== 'string' || !id) ||
      details.sourceIds.some(id => details.valuesById?.[id] !== undefined &&
        !Number.isFinite(details.valuesById[id])));
    const key = ['skill', details.gemType, parts[4], disposition, details.sourceIds, text];
    if (process.argv.includes('--worklist-summary') &&
        /unreviewed|missing-|alternate-quality-unresolved|deferred-conversion-candidate|delivery-context|dps-unresolved/.test(disposition)) {
      const id = JSON.stringify(key);
      const family = compactWorklist.get(id) ?? { key, members: 0, sourceIds: details.sourceIds ?? [],
        representativeText: details.text ?? null, selectedSets: new Set(), objectives: new Set() };
      family.members++;
      family.selectedSets.add(JSON.stringify(parts.slice(0, 3)));
      for (const objective of objectiveCandidates(details.sourceIds)) family.objectives.add(objective);
      compactWorklist.set(id, family);
    }
    if (process.argv.includes('--worklist')) {
      const id = JSON.stringify(key);
      const family = worklist.get(id) ?? { key, members: [], sourceText: details.text ?? null };
      family.members.push({ identity: parts, ...(details.valuesById ? { valuesById: details.valuesById } : {}) });
      worklist.set(id, family);
    }
    families.add(key,
      parts, [...(invalid ? ['Invalid source identity or value'] : []),
        ...(/^(?:unreviewed|missing-)/.test(disposition) ? ['Unresolved source semantics'] : []),
        ...(disposition.endsWith('dps-unresolved') ? ['Unresolved whole-skill DPS'] : [])]);
  } else if (!summary) components.push({ id: JSON.stringify(parts), disposition, ...details });
}
for (const gem of catalog.gems.filter(gem => gem.selectable)) {
  if (!gem.skillDefinitions?.length) add([gem.id, 'definitions'], 'missing-definition', { gemType: gem.gemType });
  for (const definition of gem.skillDefinitions ?? []) {
    if (!definition.statSets?.length) add([gem.id, definition.id, 'stat-sets'], 'missing-stat-set', { gemType: gem.gemType });
    for (const set of definition.statSets ?? []) {
      if (!set.levels?.length) add([gem.id, definition.id, set.id, 'levels'], 'missing-levels', { gemType: gem.gemType });
      for (const level of set.levels ?? []) {
        const identity = [gem.id, definition.id, set.id, level.level];
        let positions;
        const persistent = persistentComponent(definition, set, level, 20, true);
        const window = gem.gemType === 'active' && windowSource(definition, set, level, 20);
        const limits = gem.gemType === 'active' ? actionLimits(set, level) : [];
        const armourBreak = gem.gemType === 'active' && breakOnHit(definition, set, level, 20);
        const kind = definition.types?.includes('Attack') ? 'attack' : 'spell';
        const conversion = gem.gemType === 'active' && kind === 'attack'
          ? selectedPhysicalConversions([...(set.staticLines ?? []), ...(level.statLines ?? [])]) : undefined;
        for (const [section, lines] of [
          ['static', set.staticLines], ['level', level.statLines],
          ['quality', set.qualityLines], ['alternate-quality', set.alternateQualityLines],
        ]) {
          for (const [index, line] of (lines ?? []).entries()) {
            const ids = line.sourceIds ?? [];
            let disposition = classifySourceNoop(line) ?? 'unreviewed';
            if (disposition === 'source-noop') { /* exact pinned display sentinel */ }
            else if (!ids.length) disposition = 'missing-source-identity';
            else if (window && windowStat(window, ids, section)) disposition = 'supported-' + window.kind + '-window';
            else if (persistent && ids.length === 1 && componentStat(persistent, ids[0], section))
              disposition = 'supported-' + persistent.kind + '-component';
            else if (gem.gemType === 'support' && isDeferredSupportChildDefinition(definition))
              disposition = 'deferred-support-child-actor';
            else if (armourBreak && ids.length === 1 && ((section === 'level' && ids[0] === armourBreakId) ||
                (section === 'quality' && ids[0] === armourBreak.qualityId))) disposition = 'supported-armour-break';
            else if (gem.gemType === 'support' && section === 'static' && breakSupport(line) !== undefined)
              disposition = 'supported-armour-break-support';
            else if (gem.gemType === 'active' && definition.types?.includes('Hit') && readHitTerm(line, section))
              disposition = 'supported-conditional-hit-context';
            else if (gem.gemType === 'active' && ids.length === 1 && section !== 'alternate-quality' &&
                componentTiming(set, level, 20).some(term => term.id === ids[0] &&
                  (term.quality !== undefined) === (section === 'quality')))
              disposition = 'supported-component-timing';
            else if ((section === 'static' || section === 'level') && reviewedDelivery(gem, definition, set, level, line, kind))
              disposition = 'supported-delivery-context';
            else if (conversion && (section === 'static' || section === 'level') && ids.length === 1 &&
                conversion.some(part => ids[0] === `active_skill_base_physical_damage_%_to_convert_to_${part.destination}`))
              disposition = 'supported-attack-conversion-context';
            else if (gem.gemType === 'active' && independentActiveHitEffects(ids))
              disposition = 'outside-hit-magnitude';
            else if (gem.gemType === 'active' && kind === 'attack' &&
                section !== 'quality' && section !== 'alternate-quality' && ids.length === 1 &&
                ids[0] === 'global_always_hit' && line.valuesById?.global_always_hit === 1)
              disposition = 'supported-attack-accuracy-context';
            else if ((section === 'static' || section === 'level') &&
                activeMeleeDisposition(gem, definition, set, level, line))
              disposition = activeMeleeDisposition(gem, definition, set, level, line);
            else if (section === 'static' && limits.some(limit => limit.index === index))
              disposition = 'supported-action-limit';
            else if (section === 'alternate-quality') {
              const types = definition.types ?? [];
              const persistent = types.some(type => ['Persistent','HasReservation','OngoingSkill','ReserveInAllSets'].includes(type));
              if (persistent && resolveAdditionalReservationQuality([line], 10).unresolved === 0)
                disposition = 'supported-alternate-reservation-quality-context';
              else if (gem.gemType === 'active' && types.includes('Hit') && !persistent &&
                  resolveAdditionalActiveQuality([line], 10, { skillId: gem.id, targetOnFullLife: true }).unresolved === 0)
                disposition = 'supported-alternate-hit-quality-context';
              else disposition = 'alternate-quality-unresolved';
            }
            else if (section === 'quality' && gem.id === 'Metadata/Items/Gems/SkillGemIceNova' &&
                ['IceNovaPlayer', 'IceNovaPlayerOnFrostbolt', 'IceNovaColdInfusedPlayer'].includes(set.id) &&
                resolveIceNovaChilledQuality(line, 10, true) !== undefined)
              disposition = 'supported-hit-quality-context';
            else if (section === 'quality' && gem.id === 'Metadata/Items/Gems/SkillGemHexblast' &&
                reviewedHexblastHit(definition, set, level, { isolatedTarget: true, curseReappliedEachUse: true,
                  curseExpiredFraction: 0.5, quality: 10 }))
              disposition = 'supported-hit-quality-context';
            else if (section === 'quality' && resolveQualityReservationEfficiency(line, 10) !== undefined)
              disposition = 'supported-reservation-quality-context';
            else if (section === 'quality' && gem.gemType === 'active' && resolveQualityHitEffect(line, 10))
              disposition = 'supported-hit-quality-context';
            else if (section === 'quality' && gem.gemType === 'active' && resolveActiveQualityGainAsClauses(line, 10))
              disposition = 'supported-gain-quality-context';
            else if (section === 'quality' && gem.gemType === 'active' && isActiveQualityHitNeutral(line))
              disposition = 'quality-outside-hit-and-reservation';
            else if (ids.every(id => /^(?:.*_to_convert_to_|.*_damage_%_to_gain_as_|.*_damage_%_to_convert_to_)/.test(id)) &&
                !(gem.gemType === 'support' && resolveSupportGainEffect(line, gem.id)?.kind === 'gain'))
              disposition = 'deferred-conversion-candidate';
            else if (ids.every(id => /^(?:base_skill_effect_duration|base_number_of_projectiles|number_of_chains|always_pierce)$/.test(id)))
              disposition = 'delivery-context';
            else if (section === 'quality' && qualityOutsideHitAndReservation({ qualityLines: [line] }))
              disposition = 'quality-outside-hit-and-reservation';
            else if (section !== 'quality' && gem.gemType === 'support') {
              const combat = { enemyBleeding: true, playerOnLowLife: true, enemyOnLowLife: true,
                enemyBlinded: true, enemyImmobilised: true, enemyWithinTwoMetres: true, empowered: true,
                atMaximumRage: false, rage: 50, consumedPowerCharge: true, usedManaFlaskInPast8Seconds: true,
                projectileAttackHitPast8s: true, projectileAttackHitRecently: true,
                meleeHitPast8s: true, meleeHitRecently: true, enemyIsolated: true };
              const playerTypes = ['Attack','Hit','Melee'];
              const projectileTypes = ['Attack','Hit','Projectile','ProjectilesFromUser'];
              const excise = resolveExciseLine(line, gem.id);
              const constellation = resolveConstellationSupport(line, gem.id, {
                playerHit: true, nonInstantCooldownSkill: true, distinctCooldownSkillsInPast8Seconds: 3 });
              const extraContext = { ...combat, enemyPoisonStacks: 3, stationaryMs: 2500, corpsesConsumedOnUse: 1 };
              const supportState = [playerTypes, projectileTypes, ['Spell','Hit','Projectile']].map(types =>
                resolveConditionalSupportState(line, gem.id, types, { ...extraContext, targetFrozen: true,
                  targetArmourFullyBroken: true, distinctSpellsCastInPast8Seconds: 3, secondsSinceDodgeOrTravel: 5, secondsSinceLastSupportedCritical: 5, hasAnyCharge: true, comboBeforeUse: 10 }))
                .find(effect => effect !== undefined);
              const conditional = resolvePoisonCountSupportDamage(line, gem.id, 3, true) ??
                resolveStationarySupportDamage(line, gem.id, 2500, true) ??
                resolveConditionalSupportGain(line, gem.id, playerTypes, extraContext) ??
                resolveConditionalSupportGain(line, gem.id, projectileTypes, extraContext) ??
                resolveAilmentCountDamage(line, gem.id, playerTypes, { enemyElementalAilmentCount: 1 }) ??
                resolveProjectileEventSupport(line, gem.id, projectileTypes, { priorChains: 1, priorPierces: 1, forked: true }) ??
                resolveCorpseConditionalDamage(line, gem.id, playerTypes, extraContext) ??
                resolveCorpseConditionalDamage(line, gem.id, ['Spell','Hit'], extraContext) ??
                resolveExtraSupportDamage(line, gem.id, ['Attack','Hit','Melee'], combat) ??
                resolveConditionalDeliveryDamage(line, gem.id, ['Attack','Hit','Melee'], combat) ??
                resolveConditionalDeliveryDamage(line, gem.id, ['Attack','Hit','Projectile'], combat) ??
                resolveBlindedSupportCritical(line, gem.id, ['Attack','Hit'], true) ??
                resolveConditionalSupportSpeedRule(line, gem.id, combat) ?? resolveCriticalSupportContext(line, gem.id, combat) ??
                resolveResourceConditionalDamage(line, gem.id, ['Attack','Spell'], { currentMana: 95, maximumMana: 100, stunBuildup: 1 }) ??
                resolveCloseCombat(line, gem.id, ['Attack','Hit'], 2) ??
                resolveConditionalHitSupport(line, gem.id, ['Attack','Spell','Hit','Melee'],
                  { enemyIsolated: true, elementalAilmentCount: 1, currentMana: 95, maximumMana: 100 }) ??
                resolveAssaultSupportDamage(line, gem.id, 'melee', { projectileAttackHitInPast4Seconds: true,
                  projectileAttackHitInPast8Seconds: true, meleeHitInPast4Seconds: true, meleeHitInPast8Seconds: true });
              const mapped = resolveSupportEffect(line, gem.id) ??
                resolveSupportDamageEffect(line, gem.id, ['Attack', 'Melee', 'Area']) ??
                resolvePhase33SupportDamage(line, gem.id, 1, ['Attack', 'Melee', 'Area', 'Offering']) ??
                resolveSupportCriticalProhibition(line, gem.id) ?? conditional ??
                resolveSupportedCostEffect(line) ?? resolveConditionalSupportedCostEffect(line, { usedWhileEmpowered: true, usedManaFlaskInPast8Seconds: true });
              const gain = resolveSupportGainEffect(line, gem.id);
              disposition = resolveSupportedGemLevelBonus(line) !== undefined || resolveSupportedGemQualityBonus(line) !== undefined ||
                resolveTypedSupportedGemLevel(line, ['Fire', 'Cold', 'Lightning', 'Physical', 'Chaos', 'Minion']) !== undefined
                ? 'supported-gem-bonus-context' : isPostHitRageLoss(line) ? 'supported-hit-context-dps-unresolved'
                : supportState?.dpsReason ? 'supported-hit-context-dps-unresolved'
                : supportState ? 'supported-support-context'
                : excise?.kind === 'cooldown' || constellation && constellation.kind !== 'hit' ||
                    isProfanityCorpseConsumption(line) ? 'supported-hit-context-dps-unresolved'
                : excise?.kind === 'modifier' || constellation?.kind === 'hit' ||
                    resolveFullLifeSupportAlwaysHit(line, playerTypes, true) !== undefined ? 'supported-support-context'
                : isNonHitSupportEffect(line) || isRetaliateStunOnly(line) ||
                    isReviewedSupportNonHitClause(line, playerTypes) || isReviewedSupportNonHitClause(line, projectileTypes)
                    ? 'outside-hit-magnitude'
                : gain && (gain.kind === 'gain' || gain.type !== 'physical') ? 'supported-gain-or-penetration-context'
                : mapped !== undefined || (gem.name === 'Ballistics' && resolveBallisticsLine(line, gem.id) !== undefined)
                  ? 'supported-support-context' : 'unreviewed-support';
            } else if (section === 'level' && gem.gemType === 'active' && kind === 'spell' &&
                ids.every(id => /^spell_(?:minimum|maximum)_base_(?:physical|fire|cold|lightning|chaos)_damage$/.test(id))) {
              const resolved = activeSpellDamage(level, set);
              disposition = !resolved.issues.length && Object.keys(resolved.damage).length
                ? 'supported-spell-level-context' : 'missing-spell-range';
            }
            const before = disposition;
            if (disposition === 'unreviewed-support' && section === 'static' &&
                [0, 1, 2].some(n => (resolveConditionalSupportedGemLevelBonus(line, n) ?? 0) > 0))
              disposition = 'supported-conditional-gem-level';
            // An isolated formula can establish component semantics. It cannot
            // discharge an existing unresolved whole-skill DPS or delivery guard.
            if (['unreviewed','unreviewed-support','alternate-quality-unresolved',
                'deferred-conversion-candidate'].includes(disposition)) {
              positions ??= sourcesAt(gem, definition, set, level);
              const source = positions.get(section + '/' + index);
              if (!source || source.ids.join('\n') !== ids.join('\n')) throw new Error('Component coordinate mismatch');
              const witness = componentWitness(source);
              if (witness) disposition = 'supported-component-' + witness.domain + '-scenario';
              else if (nonCalculationReason(source)) disposition = 'proven-display-only';
            }
            add([...identity, section, index], disposition, { gemType: gem.gemType, sourceIds: ids,
              text: line.text, valuesById: line.valuesById, ...(exportMembers ? { before } : {}) });
          }
        }
        add([...identity, 'reservation'], Number.isFinite(level.reservations?.spirit)
          ? 'explicit-spirit-cost' : 'no-explicit-spirit-cost', { costs: level.costs, reservations: level.reservations });
      }
    }
  }
}
const output = JSON.stringify({ schemaVersion: 1, counts,
  ...(exportMembers ? { members: [...members].map(([key, levels]) => [...JSON.parse(key), levels]) } : {}),
  ...(process.argv.includes('--worklist-summary') ? { sourceCommit: catalog.sourceCommit,
    worklist: [...compactWorklist.values()].sort((a,b) => JSON.stringify(a.key).localeCompare(JSON.stringify(b.key)))
      .map(f => ({ ...f, selectedSets: [...f.selectedSets].map(s => JSON.parse(s)).sort(),
        objectives: [...f.objectives] })) } : {}),
  ...(process.argv.includes('--worklist') ? { worklist: [...worklist.values()].sort((a,b) => JSON.stringify(a.key).localeCompare(JSON.stringify(b.key))) } : {}),
  ...(process.argv.includes('--families') ? { familyInventory: families.result() } : {}),
  limitations: ['Mappings require selected skill, delivery and source context; unresolved lines remain open.',
    'Absent Spirit cost may mean a non-reserving skill or missing source data.',
    'Quality and alternate quality require separate applicability and numerical evidence.'],
  ...(!summary && !process.argv.includes('--families') && !process.argv.includes('--worklist') &&
    !process.argv.includes('--worklist-summary') ? { components } : {}) }, null, 2);
const worklistPath = new URL('../calculation-engine/poe2/validation/phase33-skill-worklist.json', import.meta.url);
if (process.argv.includes('--write-worklist')) writeFileSync(worklistPath, output + '\n');
else if (process.argv.includes('--check-worklist')) {
  if (readFileSync(worklistPath, 'utf8') !== output + '\n') throw new Error('Skill worklist is stale.');
} else console.log(output);
