import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { IndexedTreeNode } from '../tree-model';
import type { planRoute } from './route-plan';
import type { RouteAlternative, RouteConstraints } from './route-alternatives';
import './route-alternatives.css';

type Plan = ReturnType<typeof planRoute>;
interface Props {
  goals: string[];
  nodes: Map<string, IndexedTreeNode>;
  original: Plan;
  alternate?: RouteAlternative;
  constraints: RouteConstraints;
  onConstraint: (id: string, type: keyof RouteConstraints) => void;
  onClear: () => void;
  displayed: boolean;
  onDisplay: (displayed: boolean) => void;
  inspectedTravel?: string;
  onReveal: (id: string) => void;
}

const cost = (plan: Plan) => ({
  passive: plan.after.passive - plan.before.passive,
  ascendancy: plan.after.ascendancy - plan.before.ascendancy,
});

export function RouteAlternatives({ goals, nodes, original, alternate, constraints, onConstraint,
  onClear, displayed, onDisplay, inspectedTravel, onReveal }: Props) {
  const [open, setOpen] = useState(false);
  const travel = useMemo(() => [...new Set([
    ...(inspectedTravel ? [inspectedTravel] : []), ...constraints.required, ...constraints.avoid,
    ...original.rows.flatMap(row => row.path), ...(alternate?.added ?? []),
  ])].filter(id => !goals.includes(id) || constraints.avoid.includes(id) || constraints.required.includes(id)),
    [inspectedTravel, constraints, original, alternate, goals]);
  const before = cost(original), after = alternate?.plan ? cost(alternate.plan) : undefined;
  const changed = constraints.avoid.length + constraints.required.length;
  const failed = alternate?.plan?.rows.find(row => row.error);
  return <section className="poe2-route-alternatives" aria-label="Route alternatives">
    <header>
      <div><h3>Route alternatives</h3><p>{changed ? changed + ' travel constraint' + (changed === 1 ? '' : 's') : 'Choose travel nodes to include or bypass.'}</p></div>
      <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? 'Hide alternatives' : 'Explore alternatives'}</Button>
    </header>
    {open && <>
      <p>Required nodes are routed first, then queued goals in their existing order. Avoided nodes are excluded from new paths.</p>
      {travel.length ? <ul className="poe2-route-alternatives-travel">
        {travel.map(id => {
          const name = nodes.get(id)?.name || id;
          const avoided = constraints.avoid.includes(id), required = constraints.required.includes(id);
          return <li key={id} data-mark={avoided ? 'avoid' : required ? 'required' : ''}>
            <button type="button" className="poe2-alternate-node-link" onClick={() => onReveal(id)}>
              <strong>{name}</strong><small>{id === inspectedTravel ? 'Inspected travel node' : avoided ? 'Avoided' : required ? 'Required' : 'Travel node'}</small>
            </button>
            <Button size="xs" variant="outline" aria-pressed={avoided} aria-label={'Avoid ' + name + ' travel node'}
              onClick={() => onConstraint(id, 'avoid')}>Avoid</Button>
            <Button size="xs" variant="outline" aria-pressed={required} aria-label={'Require ' + name + ' travel node'}
              onClick={() => onConstraint(id, 'required')}>Require</Button>
          </li>;
        })}
      </ul> : <p>Select an unallocated travel node on the map or search to add a constraint.</p>}
      {!!changed && <Button size="sm" variant="ghost" onClick={onClear}>Clear travel constraints</Button>}
      {alternate?.limitation && <p className="poe2-alt-warning" role="status">{alternate.limitation}</p>}
      {alternate?.limitation && displayed && <Button size="sm" variant="outline" onClick={() => onDisplay(false)}>Show original route</Button>}
      {after && alternate?.plan && <>
        <div className="poe2-alt-totals" aria-live="polite">
          <span>Original route <b>{before.passive} passive · {before.ascendancy} ascendancy</b></span>
          <span>Alternate route <b>{after.passive} passive · {after.ascendancy} ascendancy</b></span>
          <span>Additional points <b>{after.passive + after.ascendancy - before.passive - before.ascendancy > 0 ? '+' : ''}{after.passive + after.ascendancy - before.passive - before.ascendancy}</b></span>
        </div>
        {failed && <p role="status" className="poe2-alt-warning">{nodes.get(failed.id)?.name || failed.id} · {failed.error} Successful legs are shown only.</p>}
        {alternate.plan.errors.length > 0 && <p role="status" className="poe2-alt-warning">{alternate.plan.errors[0]}.</p>}
        <div className="poe2-alt-differences">
          <details open={alternate.added.length > 0}><summary>Alternate-only nodes ({alternate.added.length})</summary>
            <ul>{alternate.added.map(id => <li key={id}><button type="button" onClick={() => onReveal(id)}>{nodes.get(id)?.name || id}</button></li>)}</ul>
          </details>
          <details open={alternate.traded.length > 0}><summary>Original-only nodes ({alternate.traded.length})</summary>
            <ul>{alternate.traded.map(id => <li key={id}><button type="button" onClick={() => onReveal(id)}>{nodes.get(id)?.name || id}</button></li>)}</ul>
          </details>
        </div>
        <Button size="sm" variant="outline" aria-pressed={displayed} onClick={() => onDisplay(!displayed)}>{displayed ? 'Show original route' : 'Preview alternate on map'}</Button>
        {displayed && <p>Dashed paths show the alternate; gold rings identify its new travel nodes. Apply alternate route explicitly when all checks pass.</p>}
      </>}
    </>}
  </section>;
}
