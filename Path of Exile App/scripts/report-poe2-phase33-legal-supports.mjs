import { readFileSync, readdirSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
import { supportCompatibility } from '../renderer/src/features/poe2/skills-model.ts';
import { selectedSupportCompatibility } from '../renderer/src/features/poe2/phase33-support-compatibility.ts';
import { resolvePhase33SupportDamage } from '../renderer/src/features/poe2/phase33-support-damage-rules.ts';
import { resolveSupportCriticalProhibition } from '../renderer/src/features/poe2/phase33-support-speed-rules.ts';
import { resolveTypedSupportedGemLevel } from '../renderer/src/features/poe2/phase33-support-utility-rules.ts';
import { legalPoe2Contexts } from './poe2-phase33-legal-contexts.mjs';
import { reviewedSupportLine } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { resolveSupportEffect } from '../renderer/src/features/poe2/support-effects.ts';
import { resolveSupportDamageEffect, resolveSupportGainEffect } from '../renderer/src/features/poe2/support-damage-effects.ts';
import { resolveConditionalSupportedGemLevelBonus, resolveSupportedGemQualityBonus,
  resolveQualityReservationEfficiency } from '../renderer/src/features/poe2/support-quality-effects.ts';
import { resolveExtraSupportDamage } from '../renderer/src/features/poe2/phase33-support-extra-rules.ts';
import { resolveConditionalDeliveryDamage } from '../renderer/src/features/poe2/phase33-conditional-delivery-rules.ts';
import { resolveBlindedSupportCritical } from '../renderer/src/features/poe2/phase33-blinded-critical-support.ts';
import { resolveConditionalSupportSpeedRule } from '../renderer/src/features/poe2/phase33-support-speed-rules.ts';
import { resolveCriticalSupportContext } from '../renderer/src/features/poe2/phase33-critical-context.ts';
import { resolveAssaultSupportDamage } from '../renderer/src/features/poe2/phase33-assault-support.ts';
import { resolveResourceConditionalDamage } from '../renderer/src/features/poe2/phase33-resource-conditional-damage.ts';
import { resolveCloseCombat } from '../renderer/src/features/poe2/phase33-close-combat-rules.ts';
import { resolveConditionalHitSupport } from '../renderer/src/features/poe2/phase33-conditional-hit-support.ts';
import { resolvePoisonCountSupportDamage, resolveStationarySupportDamage } from '../renderer/src/features/poe2/phase33-poison-count-support.ts';
import { resolveAilmentCountDamage } from '../renderer/src/features/poe2/phase33-ailment-count-damage.ts';
import { resolveProjectileEventSupport } from '../renderer/src/features/poe2/phase33-projectile-event-support.ts';
import { resolveConditionalSupportGain } from '../renderer/src/features/poe2/phase33-conditional-gain.ts';
import { isProfanityCorpseConsumption, resolveCorpseConditionalDamage } from '../renderer/src/features/poe2/phase33-corpse-conditional-damage.ts';
import { isReviewedSupportNonHitClause } from '../renderer/src/features/poe2/phase33-support-non-hit-clauses.ts';

// Explicit, independently selectable conditions for a legal support witness.
const combat = { usedManaFlaskInPast8Seconds: true, consumedPowerCharge: true,
  enemyBlinded: true, enemyIgnited: true, enemyImmobilised: true, enemyWithinTwoMetres: true,
  empowered: true, atMaximumRage: false, rage: 50, enemyBleeding: true,
  playerOnLowLife: true, enemyOnLowLife: true, projectileAttackHitPast8s: true,
  projectileAttackHitRecently: true, meleeHitPast8s: true, meleeHitRecently: true, enemyIsolated: true,
  manaPercent: 95, stunBuildup: 1, elementalAilmentCount: 1,
  priorChains: 1, priorPierces: 1, projectileForked: true,
  enemyPoisonStacks: 3, stationaryMs: 2500, corpsesConsumedOnUse: 1 };

const read = url => JSON.parse(readFileSync(url, 'utf8'));
const data = Object.fromEntries([
  ['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json'],
].map(([key, path]) => [key, read(new URL('../renderer/public/poe2/' + path, import.meta.url))]));
const ref = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const gems = new Map(data.skills.gems.map(g => [g.id, g]));
const contexts = [];
const seenContexts = new Set();
for (const file of readdirSync(ref).filter(f => /^phase33-.*-inputs\.json$/.test(f)).sort()) {
  for (const fixture of read(new URL(file, ref)).fixtures ?? []) {
    if (!fixture.companionBuild) continue;
    const build = structuredClone(fixture.companionBuild);
    const group = build.poe2Skills?.find(g => g.selected && g.enabled !== false);
    if (!group || !gems.has(group.skillId)) continue;
    const identity = JSON.stringify([group.skillId, group.skillDefinitionId, group.statSetId, group.level]);
    if (seenContexts.has(identity)) continue;
    seenContexts.add(identity);
    group.supports = [];
    group.supportMetadata = {};
    const evaluation = evaluateBuild(build, data);
    const metric = ['offence.dps', 'offence.averageHit'].find(path =>
      evaluateBuildMetricEligibility(evaluation, path).status === 'eligible');
    if (metric) contexts.push({ build, group, metric, baseline: evaluation.result.offence });
  }
}
const spiritInputs = read(new URL('phase33-spirit-reservation-inputs.json', ref));
for (const fixture of spiritInputs.fixtures) {
  const build = fixture.companionBuild;
  for (const group of build?.poe2Skills ?? []) {
    if (!gems.has(group.skillId) || gems.get(group.skillId).gemType !== 'spirit' || group.enabled === false) continue;
    const copy = structuredClone(build);
    const target = copy.poe2Skills.find(g => g.groupId === group.groupId);
    target.supports = [];
    target.supportMetadata = {};
    const evaluation = evaluateBuild(copy, data);
    if (evaluateBuildMetricEligibility(evaluation, 'reservation.used').status === 'eligible')
      contexts.push({ build: copy, group: target, metric: 'reservation.used', baseline: evaluation.result.reservation });
  }
}
function metricValue(evaluation, metric) {
  if (metric === 'reservation.used') return evaluation.result.reservation.used.value;
  return metric === 'offence.dps' ? evaluation.result.offence?.dps : evaluation.result.offence?.averageHit;
}
const positiveSupportProfiles = [];
const unproven = [];
const generated = legalPoe2Contexts(data);
let exhausted = false;
function* availableContexts() {
  yield* contexts;
  while (!exhausted) {
    const next = generated.next();
    if (next.done) { exhausted = true; break; }
    contexts.push(next.value);
    yield next.value;
  }
}
for (const support of data.skills.gems.filter(g => g.selectable && g.gemType === 'support')) {
  const definition = support.skillDefinitions?.find(d => d.supportRules);
  // A link can only change a measured metric through a runtime-recognized
  // effect. Retain reservation text for the separate reservation resolver.
  const lines = (definition?.statSets ?? []).flatMap(set => [
    ...(set.staticLines ?? []), ...(set.levels ?? []).flatMap(level => level.statLines ?? []),
    ...(set.qualityLines ?? []),
  ]);
  const hasCandidate = lines.some(line => reviewedSupportLine(line) ||
    resolveSupportEffect(line, support.id, 1) !== undefined ||
    resolveSupportDamageEffect(line, support.id, ['Attack', 'Spell', 'Melee', 'Area', 'Projectile']) !== undefined ||
    resolvePhase33SupportDamage(line, support.id, 1, ['Attack', 'Melee', 'Area', 'Offering']) !== undefined ||
    resolveSupportCriticalProhibition(line, support.id) !== undefined ||
    resolveTypedSupportedGemLevel(line, ['Fire', 'Cold', 'Lightning', 'Physical', 'Chaos', 'Minion']) !== undefined ||
    resolveSupportGainEffect(line, support.id) !== undefined ||
    resolveConditionalSupportedGemLevelBonus(line, 0) !== undefined ||
    resolveSupportedGemQualityBonus(line) !== undefined ||
    [['Attack', 'Hit', 'Melee', 'Strike'], ['Attack', 'Hit', 'Projectile', 'ProjectilesFromUser'], ['Spell', 'Hit']].some(types =>
      resolveExtraSupportDamage(line, support.id, types, combat) !== undefined ||
      resolveConditionalDeliveryDamage(line, support.id, types, combat) !== undefined ||
      resolveBlindedSupportCritical(line, support.id, types, true) !== undefined ||
      resolveConditionalSupportGain(line, support.id, types, combat) !== undefined ||
      resolveAilmentCountDamage(line, support.id, types, { enemyElementalAilmentCount: combat.elementalAilmentCount }) !== undefined ||
      resolveProjectileEventSupport(line, support.id, types, { priorChains: combat.priorChains,
        priorPierces: combat.priorPierces, forked: combat.projectileForked }) !== undefined ||
      resolveCorpseConditionalDamage(line, support.id, types, combat) !== undefined ||
      isReviewedSupportNonHitClause(line, types)) ||
    isProfanityCorpseConsumption(line) ||
    resolvePoisonCountSupportDamage(line, support.id, combat.enemyPoisonStacks, true) !== undefined ||
    resolveStationarySupportDamage(line, support.id, combat.stationaryMs, true) !== undefined ||
    resolveConditionalSupportSpeedRule(line, support.id, combat) !== undefined ||
    resolveCriticalSupportContext(line, support.id, combat) !== undefined ||
    resolveResourceConditionalDamage(line, support.id, ['Spell', 'Attack'], { currentMana: 95, maximumMana: 100, stunBuildup: 1 }) !== undefined ||
    resolveCloseCombat(line, support.id, ['Attack', 'Hit'], 2) !== undefined ||
    resolveConditionalHitSupport(line, support.id, ['Attack', 'Spell', 'Hit', 'Melee'],
      { enemyIsolated: true, elementalAilmentCount: 1, currentMana: 95, maximumMana: 100 }) !== undefined ||
    ['melee', 'projectile', 'other'].some(delivery => resolveAssaultSupportDamage(line, support.id, delivery,
      { projectileAttackHitInPast4Seconds: true, projectileAttackHitInPast8Seconds: true,
        meleeHitInPast4Seconds: true, meleeHitInPast8Seconds: true }) !== undefined) ||
    resolveQualityReservationEfficiency(line, 10) !== undefined ||
    /spirit|reservation|supported skill gems/i.test(line.text ?? ''));
  let evidence;
  if (definition && hasCandidate) for (const context of availableContexts()) {
    const active = gems.get(context.group.skillId);
    const compatible = context.group.skillDefinitionId
      ? selectedSupportCompatibility(active, support, data.skills.skillTypes, context.group.skillDefinitionId)
      : supportCompatibility(active, support, data.skills.skillTypes);
    if (compatible.state !== 'eligible') continue;
    for (const set of definition.statSets ?? []) {
      const level = set.levels?.find(row => row.level === 20) ?? set.levels?.[0];
      if (!level) continue;
      const build = structuredClone(context.build);
      const group = build.poe2Skills.find(g => g.groupId === context.group.groupId);
      group.supports = [support.id];
      const quality = support.qualityApplicable && support.maxQuality > 0 ? Math.min(20, support.maxQuality) : 0;
      group.supportMetadata = { [support.id]: { level: level.level, quality, enabled: true, statSetId: set.id } };
      const scenario = { ...(context.scenario ?? {}), distanceMeters: 2, supportCombat: combat };
      const evaluation = evaluateBuild(build, data, undefined, undefined, undefined, scenario);
      const eligibility = evaluateBuildMetricEligibility(evaluation, context.metric);
      const value = metricValue(evaluation, context.metric);
      const before = context.metric === 'reservation.used' ? context.baseline?.used.value
        : context.metric === 'offence.dps' ? context.baseline?.dps : context.baseline?.averageHit;
      if (eligibility.status !== 'eligible' || !Number.isFinite(value) ||
          (context.metric === 'reservation.used' ? value < 0 : value <= 0) ||
          !Number.isFinite(before) || Math.abs(value - before) < 1e-8) continue;
      evidence = { gemId: support.id, definitionId: definition.id, statSetId: set.id,
        level: level.level, quality, activeGemId: active.id,
        activeDefinitionId: group.skillDefinitionId ?? null, metric: context.metric, before, value, scenario };
      break;
    }
    if (evidence) break;
  }
  if (evidence) positiveSupportProfiles.push(evidence);
  else unproven.push(support.id);
}
console.log(JSON.stringify({ schemaVersion: 1, positiveSupportProfiles, unproven,
  scope: 'Legal linked offensive metric changes at available quality, preferentially level 20. Reference build contexts only; unproven does not establish global incompatibility.' }));


