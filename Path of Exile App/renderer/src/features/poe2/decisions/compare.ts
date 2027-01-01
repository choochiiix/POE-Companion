import type { Poe2CalculationData } from '../calculations-adapter.ts';
import type { Phase33EvaluationContext } from '../support-combat-context.ts';
import {
  availableEquipmentSlots, EQUIPMENT_SLOTS, getEquippedItem, replacementPatch, isRecord,
  type Poe2EquipmentSlot, type Poe2ItemRecord,
} from '../character-model.ts';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility, shift } from '../evaluation.ts';
import { poe2Patch, poe2SnapshotVersion, validateBuild, validateEquipmentItem, type Build } from '../platform.ts';
import { interactionChecks } from '../discovery/interaction-checks-model.ts';
import { requirementChanges, resistanceChange } from '../target/swap-order-model.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import { goalKeys, goalLabels, isResistance, validateGoals, type GoalKey, type Goals } from './goals.ts';
import { amount, metricFor, verifiedImpact, type Impact } from './impact.ts';
import { comparisonRequirements, type ComparisonRequirements } from './requirement-display.ts';

export type Encounter = Phase33EvaluationContext & {
  penalty: number; enemy: number; accuracy?: number; evasion?: number; distanceMeters?: number;
};
type Evaluation = ReturnType<typeof evaluateBuild>;
type Status = 'met' | 'miss' | 'unknown';
export type Check = {
  key: GoalKey; status: Status; goal: number; value: number | null; before: number | null;
  reason?: string; maximum?: number; uncapped?: number; minimumRoll?: number;
};
export type Decision = {
  status: Status; reasons: string[]; checks: Check[]; build?: Build; slot: Poe2EquipmentSlot;
  blocker?: 'requirements' | 'interaction';
  requirements?: ComparisonRequirements;
  shortage?: { detail: string; summary: string };
  impact?: Impact[];
  baselineLife?: number | null; removed?: string; damage?: { before: number; after: number }; damageReason?: string;
};

export { metricFor };

export function supportedSlots(build: Build, item: Poe2ItemRecord, data: Poe2CalculationData) {
  const catalog = isRecord(data.items) ? data.items : {};
  const base = Array.isArray(catalog.bases) && catalog.bases.find(row => row.id === item.baseId);
  if (!base || base.itemClass !== item.itemClass || !Array.isArray(base.allowedSlots)) return [];
  const unique = item.rarity === 'Unique' && Array.isArray(catalog.uniques) &&
    catalog.uniques.find(row => row.id === item.itemId && row.baseId === item.baseId);
  if (item.rarity === 'Unique' && !unique) return [];
  return availableEquipmentSlots(build).filter(slot => {
    const position = slot === 'ring-three' ? 'ring-two' : slot;
    return base.allowedSlots.includes(position) && (!unique || unique.allowedSlots.includes(position)) &&
      (!item.allowedSlots || item.allowedSlots.includes(position));
  });
}

export function evaluateSetup(build: Build, data: Poe2CalculationData, encounter: Encounter) {
  if ((data.snapshotId && data.snapshotId !== poe2SnapshotVersion) || (data.patch && data.patch !== poe2Patch))
    throw Error('Reload the installed data snapshot before comparing.');
  if (!Number.isFinite(encounter.penalty) || encounter.penalty < -200 || encounter.penalty > 0 ||
      !Number.isFinite(encounter.enemy) || encounter.enemy < -100 || encounter.enemy > 100)
    throw Error('Check the campaign penalty and enemy resistance in Build Doctor.');
  return evaluateBuild(build, data, encounter.penalty, encounter.enemy, undefined, encounter);
}

function requirementEvidence(before: Evaluation, after: Evaluation, source: string) {
  const changes = requirementChanges(before.result.requirements, after.result.requirements, new Set([source]));
  const reasons: string[] = [];
  let failed = false;
  let shortage: Decision['shortage'];
  if (!after.result.requirements.some(row => row.sourceId === source))
    reasons.push('The replacement has no verified requirements. Paste its full item text.');
  for (const row of after.result.requirements) {
    if (row.status === 'met') continue;
    if (row.status === 'invalid' || row.status === 'unmet') failed = true;
    const change = changes.find(c => c.sourceId === row.sourceId);
    const deficits = Object.entries(row.deficits).map(([key, value]) => key + ' short by ' + value);
    const details = [...deficits, ...row.reasons].join(' ') || 'Check the item or gem level and attribute requirements.';
    const detail = [change?.change === 'opened' && 'New blocker', row.sourceId, details].filter(Boolean).join(' · ');
    reasons.push(detail);
    if (row.sourceId === source && deficits.length && !row.reasons.length) {
      const missing = Object.entries(row.deficits).map(([key, value]) =>
        value + ' more ' + key.charAt(0).toUpperCase() + key.slice(1));
      shortage = { detail, summary: 'You need ' + missing.join(' and ') + ' to equip this item.' };
    }
  }
  if (after.legality.equipment !== 'verified') {
    failed ||= after.legality.equipment === 'illegal';
    reasons.push(failed ? 'The resulting equipment combination is illegal.' :
      'Equipment is unverified. Check both hands, granted skills and the item requirements.');
  }
  if (after.legality.skill === 'illegal' || after.result.reservation.overReserved === true) {
    failed = true;
    reasons.push(after.legality.skill === 'illegal' ? 'The active skill is no longer legal.' : 'Spirit is over-reserved.');
  }
  return { reasons, failed, shortage };
}

export { offhandIssue, replacementPatch } from '../character-model.ts';

const noGoals = 'Pin at least one goal.';

/** Both exact swaps and Vault references need a trustworthy equipped baseline.
 * A copied item can carry a stricter printed level than its catalog base. */
export function equippedWarnings(build: Build, set: 1 | 2 | 3) {
  const level = typeof build.level === 'number' ? build.level : 1;
  const warnings: string[] = [];
  for (const slot of availableEquipmentSlots(build)) {
    const item = getEquippedItem(build, slot, set);
    if (!item) continue;
    const label = EQUIPMENT_SLOTS.find(row => row.key === slot)?.label ?? slot;
    if (Array.isArray(item.unresolvedLines) && item.unresolvedLines.length > 0)
      warnings.push(label + ' · Review unresolved modifiers on the equipped item.');
    const required = item.requirements?.level;
    if (typeof required === 'number' && required > level)
      warnings.push(label + ' · Equipped item requires level ' + required + '. You are level ' + level + '.');
  }
  return warnings;
}

function goalReasons(check: Check) {
  const reasons: string[] = [];
  const label = goalLabels[check.key];
  if (check.status === 'miss' && check.value !== null) {
    reasons.push(label + ' short by ' + Math.ceil(check.goal - check.value) +
      (isResistance(check.key) ? ' points.' : '.'));
  }
  if (check.reason) reasons.push(label + ' · ' + check.reason);
  return reasons;
}

/** The overview already shows each gap and the goal editor handles empty goals.
 * Keep blockers, protected interactions and each distinct evidence issue visible. */
export function decisionWarnings(row: Decision) {
  const individual = new Set(row.checks.flatMap(goalReasons));
  const warnings = row.reasons.filter(reason => reason !== noGoals && !individual.has(reason));
  const affected = new Map<string, string[]>();
  for (const { key, reason } of row.checks) {
    if (!reason) continue;
    const labels = affected.get(reason) ?? [];
    labels.push(goalLabels[key]);
    affected.set(reason, labels);
  }
  for (const [reason, labels] of affected) warnings.push(labels.join(', ') + ' · ' + reason);
  return warnings;
}

/** Before and after evidence is combined, so identify the affected slot without
 * attributing the quality issue to the incoming item. Keep mixed evidence intact. */
export function previewWarnings(row: Decision) {
  // The Build checks disclosure retains every affected metric and its full evidence.
  // Lead with what the player actually needs, keeping unrelated blockers visible.
  const { shortage } = row;
  if (shortage) {
    const covered = new Set(row.checks.flatMap(goalReasons));
    covered.add('The resulting equipment combination is illegal.');
    covered.add(noGoals);
    return row.reasons.filter(message => !covered.has(message))
      .map(message => message === shortage.detail ? shortage.summary : message);
  }
  const reason = row.checks[0]?.reason;
  const unverified = 'Equipment is unverified. Check both hands, granted skills and the item requirements.';
  const generic = reason === 'equipment legality is not established.' && row.reasons.includes(unverified);
  const slot = EQUIPMENT_SLOTS.find(({ key, weapon }) => !weapon &&
    reason === `equipment:${key}: Alternate item quality effects are unresolved. equipment legality is not established.`);
  if ((!slot && !generic) || !row.checks.every(check =>
    check.status === 'unknown' && check.value === null && check.reason === reason))
    return decisionWarnings(row);

  const covered = new Set(row.checks.flatMap(goalReasons));
  covered.add(unverified);
  return [
    ...row.reasons.filter(message => !covered.has(message)),
    slot ? slot.label + ' · Item quality effects are unverified. Character changes are unavailable.'
      : 'Equipment unverified. Check both hands, granted skills and item requirements.',
  ];
}

/** Keep raw decisions intact for planning. Pinned checks and separate DPS evidence
 * must not reintroduce projections withheld from the swap preview. */
export function previewDecision(row: Decision): Decision {
  const { requirements } = row;
  if (!requirements?.warning && !row.blocker) return row;
  const blocker = requirements?.blocked ? 'requirements' : row.blocker;
  const staleReasons = new Set(row.checks.filter(check => check.value !== null).flatMap(goalReasons));
  const reasons = row.reasons.filter(reason => !staleReasons.has(reason));
  if (requirements?.warning) {
    reasons.unshift((requirements.blocked ? 'Your level is too low. ' : '') + requirements.warning);
  }
  const checks = row.checks.map((check): Check => check.value === null ? check : {
    key: check.key, before: check.before, goal: check.goal, value: null, status: 'unknown',
  });
  return {
    ...row, blocker, reasons, checks, impact: undefined, damage: undefined,
    damageReason: blocker === 'interaction' ? 'A protected interaction would break.'
      : 'Check the item and build requirements before comparing damage.',
    status: row.blocker && row.status === 'miss' ? 'miss' : 'unknown',
  };
}

export function compareItem(
  build: Build, item: Poe2ItemRecord, slot: Poe2EquipmentSlot, data: Poe2CalculationData,
  encounter: Encounter, goals: Goals, baseline?: Evaluation, includeImpact = false,
): Decision {
  try {
    validateEquipmentItem(item);
    validateGoals(goals);
    const set = weaponSetsFor(build).find(id => id === (build.weaponSet ?? 1));
    if (!set) throw Error('Select an available weapon set before comparing.');
    if (!supportedSlots(build, item, data).includes(slot)) throw Error('This base or destination is unavailable.');
    if (item.pending || item.forgemark || item.clipboardText ||
        (Array.isArray(item.unresolvedLines) && item.unresolvedLines.length) ||
        !isRecord(item.requirements) || ['level', 'strength', 'dexterity', 'intelligence'].some(key =>
          !Number.isSafeInteger(item.requirements?.[key])))
      throw Error('Paste full item text with its level, requirements and all rolls, or finish the item in the Rare Editor.');
    const hand = slot === 'main-hand' || slot === 'off-hand';
    const source = hand ? 'weapon-set-' + set + ':' + slot : 'equipment:' + slot;
    const before = baseline ?? evaluateSetup(build, data, encounter);
    const { changes, removed } = replacementPatch(build, slot, set, item);
    const next = validateBuild({ ...build, ...changes });
    if (hand) {
      const other = slot === 'main-hand' ? 'off-hand' : 'main-hand';
      const active = isRecord(build.weaponSets) && build.weaponSets[set];
      if (isRecord(build.equipment) && build.equipment[other] && (!isRecord(active) || !(other in active)))
        throw Error('Resolve legacy hand equipment in Character before comparing.');
    }
    const after = evaluateSetup(next, data, encounter);
    const requirements = comparisonRequirements(before, after, source, after.input.character?.level ?? 1,
      getEquippedItem(build, slot, set), item);
    const gate = comparisonGate(build, next, before, after);
    const { reasons, failed, shortage } = requirementEvidence(before, after, source);
    const unresolvedRequirements = reasons.length > 0;
    // Raw lines have no known metric scope. Even replacing their source leaves
    // the current build unverified, but the trial and its legality still stand.
    const warnings = equippedWarnings(build, set);
    reasons.push(...warnings);
    const checks: Check[] = [];
    for (const key of goalKeys) {
      const goal = goals[key];
      if (goal === undefined) continue;
      if (warnings.length) {
        checks.push({ key, goal, status: 'unknown', before: null, value: null });
        continue;
      }
      const metric = metricFor(key);
      const a = evaluateBuildMetricEligibility(before, metric);
      const b = evaluateBuildMetricEligibility(after, metric);
      const initial = amount(before, key), candidate = amount(after, key);
      const current = a.status === 'eligible' && Number.isFinite(initial) ? initial : null;
      const value = gate.canCompareMetric(metric) && shift(current, candidate) ? candidate : null;
      const check: Check = { key, goal, before: current, value,
        status: value === null ? 'unknown' : value < goal ? 'miss' : 'met' };
      if (value === null) {
        check.reason = [...new Set([...a.reasons, ...b.reasons])].join(' ') ||
          gate.blockedReason(metric) || 'This mechanic has no verified comparison in the installed engine.';
      } else if (isResistance(key)) {
        const initial = before.result.resistances[key], result = after.result.resistances[key];
        const evidence = resistanceChange(key, { ...initial, verified: true, reasons: [] },
          { ...result, verified: true, reasons: [] }, true);
        check.maximum = evidence.after.maximum;
        check.uncapped = evidence.after.uncapped;
        if (goal > result.maximum) check.reason = 'Goal exceeds the maximum of ' + result.maximum + '%.';
        else {
          // Search hint only. Use the live uncapped total and exact incoming contribution.
          const supplied = result.contributions.filter(c => c.sourceId === source &&
            c.stat === key + 'Resistance' && c.kind === 'BASE').reduce((sum, c) => sum + c.value, 0);
          check.minimumRoll = Math.max(0, Math.ceil(goal - result.uncapped + supplied));
        }
      }
      reasons.push(...goalReasons(check));
      checks.push(check);
    }
    if (!checks.length) reasons.push(noGoals);
    const status = failed || checks.some(row => row.status === 'miss') ? 'miss' :
      unresolvedRequirements || !checks.length || checks.some(row => row.status === 'unknown') ? 'unknown' : 'met';
    const decision: Decision = { slot, status, checks, reasons, build: next, removed, requirements };
    if (shortage) decision.shortage = shortage;
    if (unresolvedRequirements) decision.blocker = 'requirements';
    if (warnings.length) return { ...decision, baselineLife: null, damageReason: warnings.join(' ') };
    if (includeImpact && !decision.blocker && !requirements.warning && !requirements.blocked)
      decision.impact = verifiedImpact(before, after, gate);
    const left = before.result.offence?.dps, right = after.result.offence?.dps;
    const damage = gate.canCompareOffence && left != null && right != null ? { before: left, after: right } : undefined;
    const baselineLife = Number.isFinite(before.result.resources.life.value) &&
      evaluateBuildMetricEligibility(before, 'resources.life').status === 'eligible'
      ? before.result.resources.life.value : null;
    return { ...decision, damage, baselineLife,
      damageReason: damage ? undefined : gate.offenceReason ?? gate.reason ?? 'No eligible hit DPS comparison.' };
  } catch (error) {
    return { slot, status: 'unknown', checks: [], reasons: [error instanceof Error ? error.message : String(error)] };
  }
}

export function compareAll(build: Build, item: Poe2ItemRecord, data: Poe2CalculationData, encounter: Encounter, goals: Goals) {
  const slots = supportedSlots(build, item, data);
  let before: Evaluation;
  try { before = evaluateSetup(build, data, encounter); }
  catch (error) {
    return slots.map((slot): Decision => ({ slot, status: 'unknown', checks: [], reasons: [String(error)] }));
  }
  return slots.map(slot => compareItem(build, item, slot, data, encounter, goals, before, true));
}

/** The player-facing item decision shared by Doctor, gear comparison and spending paths. */
export function compareItemWithProtection(
  build: Build, item: Poe2ItemRecord, slot: Poe2EquipmentSlot, data: Poe2CalculationData,
  encounter: Encounter, goals: Goals, protectInteractions: boolean,
): Decision {
  return checkProtection(
    [compareItem(build, item, slot, data, encounter, goals)], protectInteractions, build,
  )[0]!;
}

/** Apply the same interaction constraint to every supported destination. */
export function compareAllWithProtection(
  build: Build, item: Poe2ItemRecord, data: Poe2CalculationData, encounter: Encounter,
  goals: Goals, protectInteractions: boolean,
): Decision[] {
  return checkProtection(compareAll(build, item, data, encounter, goals), protectInteractions, build);
}

/** A protected source is a separate constraint, never a calculated damage bonus. */
export function checkProtection(rows: Decision[], protect: boolean, baseline: Build): Decision[] {
  if (!protect) return rows;
  const before = interactionChecks(baseline)[0];
  if (!before) return rows;
  return rows.map(row => {
    if (!row.build) return row;
    const main = interactionChecks(row.build)[0];
    if (!main) return row;
    const lost = main.sources.filter(source => {
      const prior = before.sources.find(candidate => candidate.id === source.id);
      return prior?.present && !source.present;
    });
    const newConflict = main.state === 'conflict' && before.state !== 'conflict';
    if (!lost.length && !newConflict) {
      return main.state === 'conflict' || main.state === 'source-removed'
        ? { ...row, reasons: [...new Set([...row.reasons, main.detail])] }
        : row;
    }
    const lossDetails = lost.map(source => source.label + ' was removed from active sources.');
    return {
      ...row,
      status: 'miss',
      impact: undefined,
      blocker: row.blocker === 'requirements' ? 'requirements' : 'interaction',
      reasons: [...new Set([main.detail, ...lossDetails, ...row.reasons])],
    };
  });
}

export function preferredDecision(rows: Decision[], selected?: string) {
  const supported = rows.filter(row => !row.blocker && row.status === 'miss' && row.checks.length);
  return rows.find(row => row.slot === selected) ?? rows.find(row => row.status === 'met') ??
    supported.sort((a, b) => a.checks.filter(c => c.status !== 'met').length -
      b.checks.filter(c => c.status !== 'met').length)[0] ?? rows[0];
}

export function requiredRolls(decision: Decision): Goals {
  return Object.fromEntries(decision.checks.flatMap(c =>
    c.minimumRoll && c.minimumRoll > 0 ? [[c.key, c.minimumRoll]] : []));
}
