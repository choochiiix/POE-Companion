import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useCalculationData, fmt } from './Comparison';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility } from './evaluation';
import type { Build } from './platform';

const supportId = 'Metadata/Items/Gem/SupportGemConsideredCasting';
const rewards = [
  'act1.beira.cold-resistance', 'act1.king-in-mists.spirit', 'act1.candlemass.life',
  'act2.sisters.lightning-resistance', 'act3.blackjaw.fire-resistance', 'act3.ignagduk.spirit',
  'act4.hinekora.mana', 'act4.tawhoa.dexterity', 'act4.tawhoa.lightning-resistance',
  'act4.tasalio.intelligence', 'act4.tasalio.cold-resistance', 'act4.ngamahu.strength',
  'act4.ngamahu.fire-resistance', 'act5.mysterious-vial.life', 'act5.heart-of-the-blight.spirit',
  'endgame.vorana.elemental-resistance', 'endgame.uhtred.spirit', 'endgame.medved.life-mana',
];
type Scenario = 'nova' | 'unspecified' | 'frostbolt';

// Fixed, isolated reference setup: it is never patched into the working build or Lab.
function example(scenario: Scenario, supported: boolean): Build {
  const frost = scenario === 'frostbolt';
  const group = {
    groupId: 'cold-evidence', name: frost ? 'Frostbolt' : 'Ice Nova',
    skillId: frost ? 'Metadata/Items/Gems/SkillGemFrostbolt' : 'Metadata/Items/Gems/SkillGemIceNova',
    skillDefinitionId: frost ? 'frost_bolt' : 'ice_nova',
    statSetId: frost ? 'FrostboltPlayer' : 'IceNovaPlayer',
    level: 1, quality: 0, selected: true, enabled: true, weaponSet: 1, skillPart: 1,
    supports: supported ? [supportId] : [],
    supportMetadata: supported ? { [supportId]: { level: 1, quality: 0, enabled: true } } : {},
    ...(frost ? { firstEnemyHit: true } : scenario === 'nova' ? { skillInfusion: 'none', nearFrostbolt: false } : {}),
  };
  return {
    className: 'Sorceress', level: 1, weaponSet: 1,
    tree: { schemaVersion: 1, className: 'Sorceress', ascendancy: 'None', allocatedNodeIds: ['54447'],
      nodeWeaponSets: {}, attributeSelections: {}, variantSelections: {}, masterySelections: {},
      passivePointBudget: 0, ascendancyPointBudget: 0, weaponSetPointBudgets: { '1': 0, '2': 0, '3': 0 }, pointBudgetProvenance: 'verified' },
    poe2Skills: [group], weaponSets: { '1': {}, '2': {}, '3': {} }, equipment: {},
    calculation: { resistancePenalty: 0, campaignRewards: Object.fromEntries(rewards.map(key => [key, 'absent'])),
      enemy: { enemyLevel: 1, enemyArmour: 0, enemyEvasion: 0, enemyDistance: 0,
        fireResistance: 0, coldResistance: 0, lightningResistance: 0, chaosResistance: 0,
        evasion: 0, resistances: { fire: 0, cold: 0, lightning: 0, chaos: 0 } } },
  };
}

export function ColdSpellEvidence() {
  const [scenario, setScenario] = useState<Scenario>('nova');
  const { data, error } = useCalculationData();
  const comparison = useMemo(() => {
    if (!data) return undefined;
    try {
      const before = example(scenario, false), after = example(scenario, true);
      const a = evaluateBuild(before, data, 0, 0), b = evaluateBuild(after, data, 0, 0);
      const gate = comparisonGate(before, after, a, b);
      return (['offence.averageHit', 'offence.dps'] as const).map(id => {
        const first = evaluateBuildMetricEligibility(a, id), second = evaluateBuildMetricEligibility(b, id);
        const eligible = first.status === 'eligible' && second.status === 'eligible' && gate.canCompareMetric(id);
        const values = id === 'offence.averageHit' ? [a.result.offence?.averageHit, b.result.offence?.averageHit] : [a.result.offence?.dps, b.result.offence?.dps];
        return { id, eligible: eligible && values.every(value => value != null && Number.isFinite(value)), values,
          reason: [...new Set([...first.reasons, ...second.reasons])].join(' ') || gate.reason || 'Metric or comparison inputs are unavailable.' };
      });
    } catch { return null; }
  }, [data, scenario]);

  return <section aria-label="Cold spell evidence" className="poe2-theory-section">
    <h2>Cold spell hits and cast speed</h2>
    <p>Fixed example, independent of your build: level 1 Sorceress, no gear or allocated passives beyond the start, gem and support level 1, quality 0, weapon set 1, enemy resistance 0%. The values compare without Considered Casting to with Considered Casting.</p>
    <p>Considered Casting: 35% more spell damage and 15% less cast speed. These results cover modeled hits, not Freeze or Chill outcomes.</p>
    <div role="group" aria-label="Evidence scenario" className="poe2-theory-modes">
      {([['nova', 'Ice Nova: player origin'], ['unspecified', 'Ice Nova: unspecified'], ['frostbolt', 'Frostbolt: primary projectile']] as const).map(([id, label]) =>
        <Button key={id} variant={scenario === id ? 'secondary' : 'ghost'} aria-pressed={scenario === id} onClick={() => setScenario(id)}>{label}</Button>)}
    </div>
    <p>{scenario === 'nova' ? 'IceNovaPlayer: uninfused, player origin; not cast from a Frostbolt.' : scenario === 'unspecified' ? 'IceNovaPlayer: infusion and origin are unspecified.' : 'FrostboltPlayer: first enemy hit; terrain explosion and other effects are unresolved.'}</p>
    {!comparison ? <p role="status">{error ? `Calculation data unavailable: ${error}` : data ? 'Example calculation unavailable.' : 'Loading calculation data.'}</p> : <div aria-live="polite">{comparison.map(row => <p key={row.id}><strong>{row.id === 'offence.averageHit' ? 'Average hit' : 'Modeled hits DPS'}:</strong> {row.eligible ? `${fmt(row.values[0])} → ${fmt(row.values[1])}` : `Unavailable — ${row.reason}`}</p>)}</div>}
    <details className="poe2-reference-source"><summary>Source and scope</summary>
      <p>App target: 1.0.0 Hotfix 9. The pinned RePoE skills export is source version 1.0.0.2.8, commit 5fd57bd592f1d08a9768e3283aa14ba7fbc71511. Exact sets: IceNovaPlayer, FrostboltPlayer and SupportConsideredCastingPlayer. Reference contexts: phase33-skill-support-inputs and the Ice Nova and Frostbolt first-hit candidate fixtures.</p>
      <p>Both sides and each metric must pass evaluator eligibility and comparison gates. Unresolved effects are not included as measured totals.</p>
    </details>
  </section>;
}
