import { Button } from '@/components/ui/button';
import type { IndexedTreeNode } from '../tree-model';
import type { planRoute } from './route-plan';

interface Props {
  goals: string[];
  nodes: Map<string, IndexedTreeNode>;
  plan: ReturnType<typeof planRoute>;
  onReveal: (id: string) => void;
  onChange: (goals: string[]) => void;
  onApply: () => void;
  sharedMode: boolean;
  budgetUnknown: boolean;
}

export function RoutePlanner({ goals, nodes, plan, onReveal, onChange, onApply, sharedMode, budgetUnknown }: Props) {
  const move = (index: number, offset: number) => {
    const next = [...goals];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    onChange(next);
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
      <div className="poe2-route-totals" aria-live="polite">
        <span>Passive points <strong data-over={plan.after.passive > plan.after.passiveBudget}>
          {plan.before.passive} → {plan.after.passive} / {plan.after.passiveBudget}</strong></span>
        <span>Ascendancy points <strong data-over={plan.after.ascendancy > plan.after.ascendancyBudget}>
          {plan.before.ascendancy} → {plan.after.ascendancy} / {plan.after.ascendancyBudget}</strong></span>
        <span>New nodes <strong>{plan.rows.reduce((sum, row) => sum + row.path.length, 0)}</strong></span>
      </div>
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
      <footer>
        <div aria-live="polite">
          {!sharedMode ? <p>Switch to All sets to apply a shared route.</p>
            : budgetUnknown ? <p>Enter a manual or verified point budget before applying.</p>
            : plan.errors.length ? <p>{plan.errors[0]}.</p>
            : plan.rows.some(row => row.error) ? <p>Resolve or remove unavailable goals before applying.</p>
            : <p>Shared route · New generic attributes default to Strength, and new variants use their first effect.</p>}
        </div>
        <Button disabled={!sharedMode || !plan.canApply} onClick={onApply}>Apply route</Button>
      </footer>
    </>}
  </section>;
}
