import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type { IndexedTreeNode } from '../tree-model';
import type { planRoute } from './route-plan';
import type { RouteOrderPreview } from './route-order';

interface Props {
  goals: string[];
  nodes: Map<string, IndexedTreeNode>;
  plan: ReturnType<typeof planRoute>;
  onReveal: (id: string) => void;
  onChange: (goals: string[]) => void;
  onApply: () => void;
  onFindShorterOrder: () => RouteOrderPreview;
  sharedMode: boolean;
  budgetUnknown: boolean;
  alternatives?: ReactNode;
  alternateSelected?: boolean;
  alternatePlan?: ReturnType<typeof planRoute>;
}

export function RoutePlanner({ goals, nodes, plan, onReveal, onChange, onApply, onFindShorterOrder, sharedMode, budgetUnknown, alternatives, alternateSelected, alternatePlan }: Props) {
  const chosenPlan = alternateSelected ? alternatePlan : plan;
  const [orderPreview, setOrderPreview] = useState<{ plan: Props['plan']; result: RouteOrderPreview }>();
  const [orderHistory, setOrderHistory] = useState<string[][]>([]);
  const goalKey = [...goals].sort().join('|');
  useEffect(() => {
    setOrderHistory([]);
    setOrderPreview(undefined);
  }, [goalKey]);
  const proposal = orderPreview?.plan === plan ? orderPreview.result : undefined;
  const changeOrder = (next: string[]) => {
    setOrderHistory(history => [...history.slice(-19), goals]);
    setOrderPreview(undefined);
    onChange(next);
  };
  const undoOrder = () => {
    const previous = orderHistory.at(-1);
    if (!previous || previous.length !== goals.length || previous.some(id => !goals.includes(id))) return;
    setOrderHistory(history => history.slice(0, -1));
    setOrderPreview(undefined);
    onChange(previous);
  };
  const move = (index: number, offset: number) => {
    const next = [...goals];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    changeOrder(next);
  };
  return <section className="poe2-route-planner" aria-label="Passive route planner">
    <header>
      <div>
        <h2>Route planner</h2>
        <p>Queue targets from the node inspector. Dashed paths and rings on the tree show the planned route and goals.</p>
      </div>
      {goals.length > 0 && <Button variant="ghost" onClick={() => onChange([])}>Clear goals</Button>}
    </header>
    {goals.length > 0 && <>
      {alternateSelected && <p>Original route costs below. Alternate preview is selected.</p>}
      <div className="poe2-route-totals" aria-live="polite">
        <span>Passive points <strong data-over={plan.after.passive > plan.after.passiveBudget}>
          {plan.before.passive} → {plan.after.passive} / {plan.after.passiveBudget}</strong></span>
        <span>Ascendancy points <strong data-over={plan.after.ascendancy > plan.after.ascendancyBudget}>
          {plan.before.ascendancy} → {plan.after.ascendancy} / {plan.after.ascendancyBudget}</strong></span>
        <span>New nodes <strong>{plan.rows.reduce((sum, row) => sum + row.path.length, 0)}</strong></span>
      </div>
      {goals.length > 1 && <div className="poe2-route-order-tools">
        <Button variant="outline" size="sm" onClick={() => setOrderPreview({ plan, result: onFindShorterOrder() })}>Find shorter order</Button>
        <Button variant="ghost" size="sm" disabled={!orderHistory.length} onClick={undoOrder}>Undo order</Button>
      </div>}
      {proposal && <div className="poe2-route-order-preview" role="status">
        <strong>{proposal.message}</strong>
        {proposal.after && proposal.goals && <>
          <div className="poe2-route-order-costs">
            <span>Current order <b>{proposal.before.passive} passive · {proposal.before.ascendancy} ascendancy</b></span>
            <span>Proposed order <b>{proposal.after.passive} passive · {proposal.after.ascendancy} ascendancy</b></span>
            <span>Point savings <b>{proposal.before.passive + proposal.before.ascendancy - proposal.after.passive - proposal.after.ascendancy}</b></span>
          </div>
          <ol className="poe2-route-order-sequence" aria-label="Proposed route goal order">
            {proposal.goals.map(id => <li key={id}>{nodes.get(id)?.name || id}</li>)}
          </ol>
        </>}
        <p>{proposal.evaluated} alternative order{proposal.evaluated === 1 ? '' : 's'} checked.</p>
        <div className="poe2-route-order-tools">
          {proposal.goals && <Button size="sm" onClick={() => { if (proposal.goals) changeOrder(proposal.goals); }}>Use proposed order</Button>}
          <Button variant="ghost" size="sm" onClick={() => setOrderPreview(undefined)}>Dismiss preview</Button>
        </div>
      </div>}
      <ol className="poe2-route-goals">
        {plan.rows.map((row, index) => <li key={row.id}>
          <span className="poe2-route-number">{index + 1}</span>
          <button type="button" className="poe2-route-title" onClick={() => onReveal(row.id)}>
            <strong>{nodes.get(row.id)?.name || row.id}</strong>
            <small>{row.error ?? (row.path.length
              ? [row.passive && (row.passive + ' passive'), row.ascendancy && (row.ascendancy + ' ascendancy')].filter(Boolean).join(' · ') || 'Free allocation'
              : 'Already connected')}</small>
          </button>
          <div className="poe2-route-row-actions">
            <Button variant="outline" size="sm" aria-label={'Move goal ' + (index + 1) + ' earlier'} disabled={!index} onClick={() => move(index, -1)}>↑</Button>
            <Button variant="outline" size="sm" aria-label={'Move goal ' + (index + 1) + ' later'} disabled={index === goals.length - 1} onClick={() => move(index, 1)}>↓</Button>
            <Button size="sm" variant="ghost" aria-label={'Remove goal ' + (index + 1)} onClick={() => onChange(goals.filter(id => id !== row.id))}>Remove</Button>
          </div>
        </li>)}
      </ol>
      {alternatives}
      <footer>
        <div aria-live="polite">
          {!sharedMode ? <p>Switch to All sets to apply a shared route.</p>
            : budgetUnknown ? <p>Enter a manual or verified point budget before applying.</p>
            : !chosenPlan ? <p>The selected alternate route is unavailable.</p>
            : chosenPlan.errors.length ? <p>{chosenPlan.errors[0]}.</p>
            : chosenPlan.rows.some(row => row.error) ? <p>Resolve or remove unavailable goals before applying.</p>
            : <p>Shared route · New generic attributes default to Strength, and new variants use their first effect.</p>}
        </div>
        <Button disabled={!sharedMode || !chosenPlan?.canApply} onClick={onApply}>{alternateSelected ? 'Apply alternate route' : 'Apply route'}</Button>
      </footer>
    </>}
  </section>;
}
