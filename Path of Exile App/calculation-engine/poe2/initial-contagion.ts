import type { Poe2CalculationInput, Poe2CalculationResult, Poe2Contribution, Poe2MetricValidity } from './model.ts';
import { ongoingStats } from './persistent-stats.generated.ts';

export const contagionGem = 'Metadata/Items/Gems/SkillGemContagion';

/** The initial player debuff on one living target, excluding spread, Decay, and reapplication.
 * A formatted tooltip (1.9/s) cannot replace the positional source row (117/minute). */
export function initialContagion(input: Poe2CalculationInput, modifiers: readonly Poe2Contribution[]):
  { dot?: Poe2CalculationResult['dot']; validity: Poe2MetricValidity } | undefined {
  const window = input.effectWindow;
  if (window?.id !== 'ContagionPlayer') return;
  const { source, level, quality } = window;
  const selection = input.componentSelections?.filter(s => s.gemId === contagionGem);
  const row = ongoingStats.find(s => s.id === window.id)?.levels[level - 1];
  const reasons: string[] = [];
  if (input.skill || quality !== 0 || selection?.length !== 1 || selection[0]?.additional ||
      selection[0]?.definitionId !== 'contagion' || selection[0]?.setId !== window.id ||
      selection[0]?.level !== level || selection[0]?.quality !== quality ||
      source.kind !== 'debuff' || source.durationMs !== 5000 || source.qualityMs !== 0 ||
      !row || source.chaosPerMinute !== row[0] || source.decayPerMinute !== row[1]) {
    reasons.push('Requires a single exact Contagion level row with standard quality zero.');
  }
  // This slice has no scaling rule for supports, spell damage or altered duration.
  // Allow independent attributes and defensive stats, but never silently drop an unknown modifier.
  const independent = new Set(['strength','intelligence','dexterity','life','mana','spirit','armour',
    'energyShield','ward','evasion','accuracy','fireResistance','coldResistance','lightningResistance',
    'chaosResistance','fireMaximumResistance','coldMaximumResistance','lightningMaximumResistance','chaosMaximumResistance']);
  if (modifiers.some(mod => !independent.has(mod.stat)) ||
      input.sources.some(s => s.unsupported?.length || s.unsupportedIssues?.some(issue =>
        !issue.domains.length || issue.domains.some(d => ['offence','duration'].includes(d)))) ||
      input.equipment?.some(e => e.kind === 'support-gem')) {
    reasons.push('A linked support, modifier or unresolved source may change the initial debuff.');
  }
  const chaos = input.enemy?.resistances?.chaos;
  if (chaos === undefined || !Number.isFinite(chaos) || chaos < -200 || chaos > 100) {
    reasons.push('Supply the target’s effective Chaos resistance.');
  }
  if (reasons.length || !row || chaos === undefined || source.kind !== 'debuff') {
    return { validity: { status: 'unavailable', reasons } };
  }
  return { dot: { skillId: contagionGem, level, quality, durationMs: source.durationMs,
    perSecond: row[0] / 60 * (1 - chaos / 100) }, validity: { status: 'verified', reasons: [] } };
}
