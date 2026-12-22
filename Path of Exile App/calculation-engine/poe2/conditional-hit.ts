import type { Poe2Modifier } from './model.ts';

export type HitSection = 'static' | 'quality' | 'alternate-quality';
const immobilised = 'active_skill_damage_+%_final_vs_immobilised_enemies';
const display = 'quality_display_' + immobilised + '_is_gem';

// Only the sections present in the pinned data. Rolling Slam's heavy stun
// applies to its second impact and is handled by the sequence evaluator.
export const hitRules = [
  { stat: immobilised, condition: 'enemyImmobilised', label: 'Enemy immobilised',
    sections: ['static', 'quality', 'alternate-quality'] },
  { stat: 'active_skill_damage_+%_final_vs_fully_broken_armour',
    condition: 'targetArmourFullyBroken', label: 'Target armour fully broken', sections: ['quality'] },
  { stat: 'active_skill_damage_+%_final_vs_burning_enemies',
    condition: 'enemyBurning', label: 'Enemy burning', sections: ['quality'] },
  { stat: 'active_skill_damage_+%_final_against_heavy_stunned_enemies',
    condition: 'enemyHeavyStunned', label: 'Enemy heavy stunned', sections: ['alternate-quality'] },
  { stat: 'active_skill_damage_+%_final_vs_unique_enemies',
    condition: 'enemyUnique', label: 'Unique enemy', sections: ['static'] },
] as const;
type HitRule = (typeof hitRules)[number];
type Conditions = Partial<Record<HitRule['condition'], boolean>>;

export interface HitTrace {
  readonly rule: string;
  readonly component: string;
  readonly condition: string;
  readonly state: boolean | 'unknown';
  readonly quality: number;
  readonly terms: readonly { section: HitSection; raw: number; percent: number }[];
  readonly percent: number;
}

export function readHitTerm(input: unknown, section: HitSection) {
  if (!input || typeof input !== 'object') return;
  const { sourceIds: ids, valuesById } = input as Record<string, unknown>;
  if (!Array.isArray(ids) || !valuesById || typeof valuesById !== 'object') return;
  const rule = hitRules.find(row => row.stat === ids[0] && row.sections.some(s => s === section));
  if (!rule) return;
  const values = valuesById as Record<string, unknown>;
  const raw = values[rule.stat];
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < 0) return;
  if (section === 'static' && rule.stat === immobilised) {
    if (ids.length !== 2 || ids[1] !== display || values[display] !== 1 ||
        (values[ids.join('\n')] !== undefined && values[ids.join('\n')] !== raw)) return;
  } else if (ids.length !== 1) return;
  return { rule, section, raw };
}

/** A stat belongs to the selected component. Quality increments that stat
 * before the MORE pool is evaluated, so a 100 + 40 bonus contributes 2.4x. */
export function resolveConditionalHits(skillId: string, component: string, quality: number,
  conditions: Conditions, sections: Partial<Record<HitSection, unknown>>) {
  const modifiers: Poe2Modifier[] = [];
  const issues: string[] = [];
  const groups = new Map<HitRule, HitTrace['terms'][number][]>();
  for (const section of ['static', 'quality', 'alternate-quality'] as const) {
    const lines = sections[section];
    if (!Array.isArray(lines) || (section !== 'static' && quality === 0)) continue;
    for (const line of lines) {
      const term = readHitTerm(line, section);
      if (!term) continue;
      const { rule, raw } = term;
      const terms = groups.get(rule) ?? [];
      if (terms.some(t => t.section === section)) {
        issues.push('Duplicate ' + section + ' source for ' + rule.stat + '.');
        continue;
      }
      if (!Number.isSafeInteger(quality) || quality < 0 || !Number.isSafeInteger(raw * quality)) {
        issues.push('Invalid quality or magnitude for ' + rule.stat + '.');
        continue;
      }
      terms.push({ section, raw, percent: section === 'static' ? raw : Math.trunc(raw * quality / 1000) });
      groups.set(rule, terms);
    }
  }
  for (const [rule, terms] of groups) {
    const percent = terms.reduce((sum, term) => sum + term.percent, 0);
    const state = conditions[rule.condition];
    if (!Number.isSafeInteger(percent) || issues.some(issue => issue.includes(rule.stat))) {
      if (!Number.isSafeInteger(percent)) issues.push('Invalid total for ' + rule.stat + '.');
      continue;
    }
    if (percent && typeof state !== 'boolean') {
      issues.push('Set “' + rule.label + '” in encounter conditions for ' + component + '.');
    }
    const hitTrace: HitTrace = { rule: rule.stat, component, condition: rule.label,
      state: typeof state === 'boolean' ? state : 'unknown', quality, terms, percent };
    modifiers.push({ id: component + ':' + rule.stat, skillId, stat: 'damage', kind: 'MORE',
      scope: 'global', value: state === true ? percent : 0, hitTrace });
  }
  return { modifiers, issues };
}
