import type { Poe2UpfrontManaCostInput } from '../../../../calculation-engine/poe2/upfront-mana-cost.ts';
import { resolveConditionalSupportedCostEffect, resolveSupportedCostEffect } from './phase33-support-utility-rules.ts';

type Line = { text?: unknown; sourceIds?: unknown; valuesById?: unknown };
type Level = { level: number; costs?: Record<string, number>; statLines: readonly Line[] };
type StatSet = { id: string; levels: readonly Level[]; staticLines: readonly Line[]; qualityLines: readonly Line[];
  alternateQualityLines?: readonly Line[] };
type Definition = { id: string; types: readonly string[]; manuallyCasted: boolean | null;
  statSets: readonly StatSet[] };

// Only reviewed player-delivery types are accepted. Unknown types can change
// resource payment, actor, trigger, or timing semantics.
const directTypes = new Set(['Attack', 'Spell', 'Hit', 'Projectile', 'ProjectilesFromUser',
  'Totemable', 'Chains', 'Multicastable', 'Triggerable', 'Lightning', 'Cold', 'Fire',
  'Chaos', 'Physical', 'Unleashable', 'Invokable', 'UsableWhileMoving', 'ConsumesInfusion',
  'Area', 'AreaSpell', 'Nova', 'Cascadable', 'Duration', 'CreatesGroundEffect',
  'Strike', 'Melee', 'AttackInPlace', 'Totemable', 'Slam', 'Travel', 'Bow', 'Crossbow']);

export function isFlatUpfrontManaDefinition(definition: Definition, statSet: StatSet): boolean {
  if (!definition.id || definition.manuallyCasted !== true ||
      definition.statSets.filter(set => set.id === statSet.id).length !== 1 ||
      !definition.statSets.includes(statSet) || !Array.isArray(definition.types)) return false;
  const types = definition.types;
  return types.includes('Hit') && (types.includes('Attack') !== types.includes('Spell')) &&
    types.every(type => directTypes.has(type));
}

export interface ManaCostSupportSelection {
  /** Selected compatible enabled support definition and stat set. */
  readonly statSet: StatSet;
  readonly level: number;
  readonly costMultiplier?: number;
}

/**
 * Resolve a selected flat, upfront Mana cost. The caller establishes skill
 * eligibility (no conversion, reservation-as-cost, periodic or proxy costs)
 * and supplies the exact selected stat sets. Unknown cost lines fail closed.
 */
export function resolveSelectedUpfrontManaCost(
  skill: { definition: Definition; statSet: StatSet; level: number },
  supports: readonly ManaCostSupportSelection[],
  context: { externalCostEffectsVerified?: boolean; usedManaFlaskInPast8Seconds?: boolean; usedWhileEmpowered?: boolean } = {},
): Poe2UpfrontManaCostInput | undefined {
  if (context.externalCostEffectsVerified !== true || !isFlatUpfrontManaDefinition(skill.definition, skill.statSet) ||
      skill.statSet.levels.filter(row => row.level === skill.level).length !== 1) return undefined;
  const level = skill.statSet.levels.find(row => row.level === skill.level);
  if (!level?.costs || Object.keys(level.costs).length !== 1 ||
      !Object.hasOwn(level.costs, 'Mana') || !Number.isFinite(level.costs.Mana) ||
      level.costs.Mana! < 0) return undefined;
  const costLine = (line: Line) => typeof line.text !== 'string' ||
    /\bcosts?\b|\breserv(?:e|es|ed|ation|ing)\b/i.test(line.text);
  const lines = (set: StatSet, row: Level) => [...set.staticLines, ...row.statLines,
    ...set.qualityLines, ...(set.alternateQualityLines ?? [])];
  if (lines(skill.statSet, level).some(costLine)) return undefined;
  const multipliers: number[] = [];
  let more = 1;
  let efficiency = 0;
  for (const support of supports) {
    const row = support.statSet.levels.find(item => item.level === support.level);
    if (support.statSet.levels.filter(item => item.level === support.level).length !== 1 ||
        !row || typeof support.costMultiplier !== 'number' ||
        !Number.isFinite(support.costMultiplier) || support.costMultiplier <= 0) return undefined;
    multipliers.push(support.costMultiplier / 100);
    // Quality lines use per-quality source units and require separate scaling.
    if ([...support.statSet.qualityLines, ...(support.statSet.alternateQualityLines ?? [])].some(costLine)) return undefined;
    for (const line of [...support.statSet.staticLines, ...row.statLines]) {
      if (!costLine(line)) continue;
      const effect = resolveSupportedCostEffect(line) ?? resolveConditionalSupportedCostEffect(line, context);
      if (!effect) return undefined;
      if (effect.kind === 'lessCost') more *= 1 - effect.value / 100;
      else efficiency += effect.value;
    }
  }
  return { base: level.costs.Mana!, supportMultipliers: multipliers,
    moreGenericCost: more, efficiencyFactor: 1 + efficiency / 100 };
}


