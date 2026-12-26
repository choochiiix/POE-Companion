import { useMemo } from 'react';
import type { Build } from '../platform';
import type { Poe2CalculationData } from '../calculations-adapter';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation';
import { openTool } from '../tools';
import { useLab } from '../intelligence/lab';
import { fmt } from '../Comparison';
import { controlledStarterEvaluationBuild } from './model';

const metrics = [
  ['resources.life', 'Life'],
  ['resistances.cold', 'Cold resistance'],
  ['reservation.remaining', 'Remaining Spirit'],
  ['offence.averageHit', 'Average hit'],
  ['offence.dps', 'Hit DPS'],
] as const;

function actionFor(domain: string | undefined) {
  if (domain === 'passives') return { label: 'Review passive allocation', run: () => openTool('tree') };
  if (domain === 'reservation') return { label: 'Review Spirit sources', run: () => openTool('character') };
  if (domain === 'equipment') return { label: 'Review equipment', run: () => openTool('character') };
  if (domain === 'campaign') return { label: 'Review campaign rewards', run: () => openTool('campaign') };
  return undefined;
}

export function StarterReadiness({ build, data }: { build: Build; data: Poe2CalculationData }) {
  const { encounter } = useLab();
  const fresh = !!controlledStarterEvaluationBuild(build);
  const evaluation = useMemo(() => {
    try { return evaluateBuild(build, data, encounter.penalty, encounter.enemy, undefined, encounter); }
    catch (error) { return { error: error instanceof Error ? error.message : String(error) }; }
  }, [build, data, encounter]);

  if ('error' in evaluation) return <section className="studio-surface studio-readiness">
    <h2>Build readiness</h2><p role="status">Validation unavailable · {evaluation.error}</p>
  </section>;

  const tree = build.tree && typeof build.tree === 'object' && !Array.isArray(build.tree)
    ? build.tree as Record<string, unknown> : undefined;
  const treeData = data.tree && typeof data.tree === 'object' && !Array.isArray(data.tree)
    ? data.tree as Record<string, unknown> : undefined;
  const nodes = treeData?.nodes && typeof treeData.nodes === 'object' && !Array.isArray(treeData.nodes)
    ? treeData.nodes as Record<string, Record<string, unknown>> : {};
  const allocated = Array.isArray(tree?.allocatedNodeIds) ? tree.allocatedNodeIds.filter((id): id is string => typeof id === 'string') : [];
  const sets = tree?.nodeWeaponSets && typeof tree.nodeWeaponSets === 'object' && !Array.isArray(tree.nodeWeaponSets)
    ? tree.nodeWeaponSets as Record<string, unknown> : {};
  const spent = { passive: 0, ascendancy: 0, 'weapon set 1': 0, 'weapon set 2': 0, 'weapon set 3': 0 };
  let unresolvedAllocations = 0;
  for (const id of allocated) {
    const node = nodes[id];
    if (!node) { unresolvedAllocations++; continue; }
    if (node.isFree === true || node.type === 'masteryMarker' || node.type === 'classStart' || node.type === 'ascendancyStart') continue;
    if (typeof node.ascendancyId === 'string' || node.isAscendancyStart === true) spent.ascendancy++;
    else {
      const assigned = Array.isArray(sets[id]) ? (sets[id] as unknown[]).filter(value => value === 1 || value === 2 || value === 3) : [];
      if (assigned.length) for (const set of assigned) spent[`weapon set ${set}` as keyof typeof spent]++;
      else spent.passive++;
    }
  }
  const budgets = {
    passive: tree?.passivePointBudget,
    ascendancy: tree?.ascendancyPointBudget,
    'weapon set 1': (tree?.weaponSetPointBudgets as Record<string, unknown> | undefined)?.['1'],
    'weapon set 2': (tree?.weaponSetPointBudgets as Record<string, unknown> | undefined)?.['2'],
    'weapon set 3': (tree?.weaponSetPointBudgets as Record<string, unknown> | undefined)?.['3'],
  };
  const budgetKnown = fresh || (tree?.pointBudgetProvenance === 'verified' && evaluation.legality.passives === 'verified');

  return <section className="studio-surface studio-readiness" aria-labelledby="studio-readiness-heading">
    <div className="studio-section-title"><h2 id="studio-readiness-heading">Build readiness</h2>
      <span>Independent engine · partial coverage · patch {data.patch ?? 'unknown'}</span></div>
    <p>Each result uses the saved allocation and reward evidence. Unknown inputs stay unconfirmed.</p>
    <details className="studio-budget-summary">
      <summary>Passive points by source · {budgetKnown ? 'earned budget confirmed' : 'earned budget unconfirmed'}</summary>
      <dl>{Object.keys(spent).map(source => {
        const key = source as keyof typeof spent;
        const earned = budgets[key];
        return <div key={source}>
        <dt>{source}</dt>
        <dd>Earned {budgetKnown && typeof earned === 'number' && Number.isInteger(earned) ? String(earned) : 'unconfirmed'}</dd>
        <dd>Allocated {spent[key]}{source === 'passive' && unresolvedAllocations ? ` · ${unresolvedAllocations} unresolved node${unresolvedAllocations === 1 ? '' : 's'}` : ''}</dd>
        </div>;
      })}</dl>
      {!budgetKnown && tree?.pointBudgetProvenance === 'manual' &&
        <p>The entered point budget is manual and does not establish points earned from a source.</p>}
    </details>
    <ul>{metrics.map(([id, label]) => {
      const value = id === 'resources.life' ? evaluation.result.resources.life.value
        : id === 'resistances.cold' ? evaluation.result.resistances.cold.effective
        : id === 'reservation.remaining' ? evaluation.result.reservation.remaining.value
        : id === 'offence.averageHit' ? evaluation.result.offence?.averageHit ?? null
        : evaluation.result.offence?.dps ?? null;
      const check = evaluateBuildMetricEligibility(evaluation, id);
      const title = check.status === 'eligible' ? 'Evidence verified'
        : check.status === 'rejected' ? 'Configuration rejected'
        : check.verificationStatus === 'unsupported' ? 'Engine limitation'
        : 'Needs more information';
      const domain = check.reasons.some(reason => /passive|allocation|point budget/i.test(reason)) ? 'passives'
        : check.reasons.some(reason => /campaign reward/i.test(reason)) ? 'campaign'
        : check.reasons.some(reason => /equipment/i.test(reason)) ? 'equipment'
        : check.reasons.some(reason => /spirit|reservation/i.test(reason)) ? 'reservation' : undefined;
      const spear = domain === 'equipment' && evaluation.result.diagnostics.some(d => /spear throw/i.test(d.effect));
      const action = spear || check.verificationStatus === 'unsupported' ? undefined : actionFor(domain);
      return <li key={id} data-state={check.status}>
        <span><strong>{label}</strong><small>{spear ? 'Engine limitation · Spear Throw' : title}</small></span>
        <b>{value == null ? 'Unavailable' : fmt(value)}</b>
        {check.status !== 'eligible' && <details><summary>Why this is unconfirmed</summary>
          {spear && <p>Hardwood Spear grants Spear Throw. The engine cannot verify that granted skill yet.</p>}
          <ul>{(check.reasons.length ? check.reasons : ['The engine does not have enough validated evidence for this metric.']).map((reason, index) =>
            <li key={index}>{reason}</li>)}</ul>
          {action && <button type="button" onClick={action.run}>{action.label}</button>}
        </details>}
      </li>;
    })}</ul>
  </section>;
}
