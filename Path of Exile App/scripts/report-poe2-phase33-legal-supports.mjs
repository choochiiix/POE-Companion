import { resolveConditionalSupportState } from '../renderer/src/features/poe2/phase33-conditional-support-state.ts';
import { readFileSync, readdirSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
import { resolveGroupSupports } from '../renderer/src/features/poe2/phase33-group-support-resolution.ts';
import { resolveFullLifeSupportAlwaysHit } from '../renderer/src/features/poe2/phase33-full-life-accuracy.ts';
import { resolveExciseLine } from '../renderer/src/features/poe2/phase33-excise-support.ts';
import { resolveConstellationSupport } from '../renderer/src/features/poe2/phase33-constellation-support.ts';
import { resolvePhase33SupportDamage } from '../renderer/src/features/poe2/phase33-support-damage-rules.ts';
import { resolveSupportCriticalProhibition } from '../renderer/src/features/poe2/phase33-support-speed-rules.ts';
import { resolveTypedSupportedGemLevel } from '../renderer/src/features/poe2/phase33-support-utility-rules.ts';
import { isDeferredSupportChildDefinition } from '../renderer/src/features/poe2/phase33-support-child-actor.ts';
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
const combat = { targetFrozen: true, targetArmourFullyBroken: true, distinctSpellsCastInPast8Seconds: 3, secondsSinceDodgeOrTravel: 5, secondsSinceLastSupportedCritical: 5, hasAnyCharge: true, comboBeforeUse: 10, usedManaFlaskInPast8Seconds: true, consumedPowerCharge: true,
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
const baselineCache = new WeakMap();
const positiveSupportProfiles = [];
// The first legal pairing can change when another skill gains coverage.
// Keep searching for a previous pairing and remeasure it from scratch.
// A missing prior pairing remains visible to the strict regression check.
const previousPairs = new Map(read(new URL('../phase34-baseline.json', ref)).supportProfiles
  .map(profile => [profile.gemId,profile]));
const additionalSupportProfiles = [];
const samePair = (a,b) => ['definitionId','statSetId','level','quality','activeGemId','activeDefinitionId','metric']
  .every(field => a[field] === b[field]) && JSON.stringify(a.scenario) === JSON.stringify(b.scenario);
const unproven = [];
const deferredSupportChildren = [];
const generated = legalPoe2Contexts(data);
function supportScenario(support, context, lines) {
  const supportCombat = { ...(context.scenario?.supportCombat ?? {}) };
  const clauses = lines.map(line => String(line.text ?? '').toLowerCase());
  const require = (pattern, field, value) => {
    if (clauses.some(text => pattern.test(text))) supportCombat[field] = value;
  };
  require(/target.*frozen|consume freeze/, 'targetFrozen', true);
  require(/fully broken armour/, 'targetArmourFullyBroken', true);
  require(/different spell.*(?:last|past) eight seconds/, 'distinctSpellsCastInPast8Seconds', 3);
  require(/dodge roll|travel skill/, 'secondsSinceDodgeOrTravel', 5);
  require(/different cooldown skills/, 'distinctCooldownSkillsInPast8Seconds', 3);
  require(/last supported critical|critically hits/, 'secondsSinceLastSupportedCritical', 5);
  require(/have a charge|any charge/, 'hasAnyCharge', true);
  require(/combo/, 'comboBeforeUse', 10);
  require(/mana flask/, 'usedManaFlaskInPast8Seconds', true);
  require(/power charge/, 'consumedPowerCharge', true);
  require(/blinded/, 'enemyBlinded', true);
  require(/ignited/, 'enemyIgnited', true);
  require(/bleeding/, 'enemyBleeding', true);
  require(/player.*low life/, 'playerOnLowLife', true);
  require(/enemy.*low life|enemies.*low life/, 'enemyOnLowLife', true);
  require(/full life/, 'targetOnFullLife', true);
  require(/parried/, 'targetParried', true);
  require(/shocked/, 'targetShocked', true);
  require(/chilled/, 'targetChilled', true);
  require(/frozen/, 'targetFrozen', true);
  require(/immobilised|immobilized/, 'enemyImmobilised', true);
  require(/isolated/, 'enemyIsolated', true);
  require(/within two metres|within 2 metres/, 'enemyWithinTwoMetres', true);
  require(/empowered/, 'empowered', true);
  require(/maximum rage/, 'atMaximumRage', false);
  require(/rage/, 'rage', 50);
  require(/mana.*(?:below|above)|unreserved mana/, 'manaPercent', 95);
  require(/stun buildup/, 'stunBuildup', 1);
  require(/ailment.*count|number of.*ailment/, 'elementalAilmentCount', 1);
  require(/chain/, 'priorChains', 1);
  require(/pierce/, 'priorPierces', 1);
  require(/poison.*stack/, 'enemyPoisonStacks', 3);
  require(/stationary/, 'stationaryMs', 2500);
  require(/corpse/, 'corpsesConsumedOnUse', 1);
  require(/projectile attack hit.*(?:last|past) eight seconds|projectile attack.*eight seconds/, 'projectileAttackHitPast8s', true);
  require(/projectile attack hit recently/, 'projectileAttackHitRecently', true);
  require(/melee hit.*(?:last|past) eight seconds|melee hit.*past eight seconds/, 'meleeHitPast8s', true);
  require(/melee hit recently/, 'meleeHitRecently', true);
  require(/projectile.*forked|after forking/, 'projectileForked', true);
  require(/player.*low life|you are on low life|while on low life/, 'playerOnLowLife', true);
  require(/(?:above|below|at least|more than|less than|maximum mana|unreserved mana).*(?:mana|maximum mana)|mana.*(?:above|below|at least|more than|less than)/,
    'manaPercent', 95);
  if (support.name === 'Heightened Accuracy II') {
    supportCombat.targetOnFullLife = true;
    supportCombat.enemyOnLowLife = false;
  }
  return { ...(context.scenario ?? {}), distanceMeters: 2, supportCombat };
}

// Try a bounded compatible encounter for a conditional rule whose translated
// description does not expose every required context field. Any successful
// witness is subsequently minimized through the evaluator, retaining the
// active skill's own conditions and the real metric change.
function conditionalScenario(context, requested) {
  const state = { ...combat, rage: 10, elementalAilmentCount: 2,
    ...requested.supportCombat, ...(context.scenario?.supportCombat ?? {}) };
  if (state.targetOnFullLife === true) state.enemyOnLowLife = false;
  return { ...requested, supportCombat: state };
}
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
  for (const child of support.skillDefinitions?.filter(isDeferredSupportChildDefinition) ?? []) {
    deferredSupportChildren.push({ gemId: support.id, definitionId: child.id,
      reason: 'Granted triggered/proxy child skill is distinct from the linked active skill.' });
  }
  // A link can only change a measured metric through a runtime-recognized
  // effect. Retain reservation text for the separate reservation resolver.
  const lines = (definition?.statSets ?? []).flatMap(set => [
    ...(set.staticLines ?? []), ...(set.levels ?? []).flatMap(level => level.statLines ?? []),
    ...(set.qualityLines ?? []),
  ]);
  const hasCandidate = lines.some(line => reviewedSupportLine(line) ||
    resolveExciseLine(line, 'review') !== undefined ||
    resolveConstellationSupport(line, 'review', { playerHit: true, nonInstantCooldownSkill: true, distinctCooldownSkillsInPast8Seconds: 3 }) !== undefined ||
    resolveFullLifeSupportAlwaysHit(line, ['Attack','Hit'], true) !== undefined ||
    resolveSupportEffect(line, support.id, 1) !== undefined ||
    resolveSupportDamageEffect(line, support.id, ['Attack', 'Spell', 'Melee', 'Area', 'Projectile']) !== undefined ||
    resolvePhase33SupportDamage(line, support.id, 1, ['Attack', 'Melee', 'Area', 'Offering']) !== undefined ||
    resolveSupportCriticalProhibition(line, support.id) !== undefined ||
    resolveTypedSupportedGemLevel(line, ['Fire', 'Cold', 'Lightning', 'Physical', 'Chaos', 'Minion']) !== undefined ||
    resolveSupportGainEffect(line, support.id) !== undefined ||
    resolveConditionalSupportedGemLevelBonus(line, 0) !== undefined ||
    resolveSupportedGemQualityBonus(line) !== undefined ||
    [['Attack', 'Hit', 'Melee', 'Strike'], ['Attack', 'Hit', 'Projectile', 'ProjectilesFromUser'], ['Spell', 'Hit']].some(types =>
      resolveConditionalSupportState(line, support.id, types, combat) !== undefined ||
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
  let evidence, firstAlternative;
  const previousPair = previousPairs.get(support.id);
  if (definition && hasCandidate) for (const context of availableContexts()) {
    const active = gems.get(context.group.skillId);
    const definitionId = context.group.skillDefinitionId ?? active.skillDefinitions.find(d => d.primary)?.id ??
      (active.skillDefinitions.length === 1 ? active.skillDefinitions[0].id : undefined);
    if (!definitionId) continue;
    for (const set of definition.statSets ?? []) {
      const level = set.levels?.find(row => row.level === 20) ?? set.levels?.[0];
      if (!level) continue;
      const build = structuredClone(context.build);
      const group = build.poe2Skills.find(g => g.groupId === context.group.groupId);
      group.supports = [support.id];
      const quality = support.qualityApplicable && support.maxQuality > 0 ? Math.min(20, support.maxQuality) : 0;
      const compatibility = resolveGroupSupports(active, definitionId, [{ instanceId: support.id, gem: support, level: level.level, quality }],
        [...data.skills.skillTypes, 'FixedSpeedProjectile']);
      if (compatibility.state !== 'eligible') continue;
      group.supportMetadata = { [support.id]: { level: level.level, quality, enabled: true, statSetId: set.id } };
      // Keep each witness tied to one coherent explicit scenario. The previous
      // all-conditions context combined mutually exclusive states and could
      // incorrectly authorize a support profile.
      const requested = supportScenario(support, context, lines);
      const scenarios = [requested, conditionalScenario(context, requested)];
      const measure = (scenario, metric) => {
        const key = JSON.stringify(scenario);
        let baselines = baselineCache.get(context);
        if (!baselines) { baselines = new Map(); baselineCache.set(context, baselines); }
        if (!baselines.has(key)) baselines.set(key, evaluateBuild(context.build, data, undefined, undefined, undefined, scenario));
        const baseline = baselines.get(key);
        const evaluation = evaluateBuild(build, data, undefined, undefined, undefined, scenario);
        const before = metricValue(baseline, metric);
        const value = metricValue(evaluation, metric);
        if (evaluateBuildMetricEligibility(baseline, metric).status !== 'eligible' ||
            evaluateBuildMetricEligibility(evaluation, metric).status !== 'eligible' || !Number.isFinite(value) ||
            (metric === 'reservation.used' ? value < 0 : value <= 0) || !Number.isFinite(before) ||
            Math.abs(value - before) < 1e-8) return undefined;
        return { before, value };
      };
      for (const scenario of scenarios) {
        const metrics = context.metric === 'reservation.used' ? ['reservation.used'] : ['offence.dps', 'offence.averageHit'];
        for (const metric of metrics) {
          let measured = measure(scenario, metric);
          if (!measured) continue;
          const minimized = { ...scenario, supportCombat: { ...scenario.supportCombat } };
          for (const field of Object.keys(minimized.supportCombat)) {
            if (Object.hasOwn(context.scenario?.supportCombat ?? {}, field)) continue;
            const previous = minimized.supportCombat[field];
            delete minimized.supportCombat[field];
            const next = measure(minimized, metric);
            if (next) measured = next;
            else minimized.supportCombat[field] = previous;
          }
          evidence = { gemId: support.id, definitionId: definition.id, statSetId: set.id,
            level: level.level, quality, activeGemId: active.id,
            activeDefinitionId: definitionId, metric, ...measured, scenario: minimized };
          break;
        }
        if (evidence) break;
      }
      if (evidence) break;

    }
    if (evidence) {
      if (!previousPair || samePair(evidence,previousPair)) break;
      firstAlternative ??= evidence;
      evidence = undefined;
    }
  }
  if (firstAlternative && evidence) additionalSupportProfiles.push(firstAlternative);
  evidence ??= firstAlternative;
  if (evidence) positiveSupportProfiles.push(evidence);
  else unproven.push(support.id);
}
console.log(JSON.stringify({ schemaVersion: 1, positiveSupportProfiles, additionalSupportProfiles, unproven, deferredSupportChildren,
  scope: 'Legal linked offensive metric changes at available quality, preferentially level 20. Reference build contexts only; unproven does not establish global incompatibility.' }));


