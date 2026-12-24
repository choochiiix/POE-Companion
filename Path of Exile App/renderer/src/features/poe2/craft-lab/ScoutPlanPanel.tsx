import { Button } from '@/components/ui/button';
import type { Item } from '../../../../../crafting-engine/poe2/engine.ts';
import { scoutMatches, scoutReady, type ScoutExperiment } from './scout-experiment';

export function ScoutPlanPanel({ pending, accepted, item, onAccept, onCreate, onDismiss, onClear, onRecipe }: {
  pending?: ScoutExperiment;
  accepted?: ScoutExperiment;
  item: Item;
  onAccept: () => void;
  onCreate: () => void;
  onDismiss: () => void;
  onClear: () => void;
  onRecipe: () => void;
}) {
  if (!pending && !accepted) return null;
  return <div className="cl-scout-panel">
    {pending && <section className="cl-box">
      <h3>Item Scout experiment request</h3>
      <strong>{pending.plan.baseName} · item level {pending.plan.itemLevel}</strong>
      <small>All selected exact modifier tiers are required, at any legal roll. Applying this request never replaces an existing Workshop item.</small>
      {pending.issue && <p className="cl-warning" role="status">{pending.issue}</p>}
      <div className="cl-scout-targets">{pending.targets.map(target => <div key={target.id}>
        <strong>{target.label}</strong><small>{target.side} · {target.id}</small>
        {target.issue ? <span className="cl-warning">{target.issue}</span> : <small>Exact natural tier present in pinned pool.</small>}
      </div>)}</div>
      {!scoutMatches(pending, item) && <p className="cl-assumption">The current item has a different base or item level. Open an independent planned item to use this target set.</p>}
      <div className="cl-examples">
        <Button disabled={!scoutReady(pending) || !scoutMatches(pending, item)} onClick={onAccept}>Use matching current item</Button>
        <Button variant="outline" disabled={!scoutReady(pending)} onClick={onCreate}>Open planned Normal item</Button>
        <Button variant="ghost" onClick={onDismiss}>Dismiss request</Button>
      </div>
    </section>}
    {accepted && <section className="cl-box">
      <h3>Attached Scout target set</h3>
      <small>{accepted.plan.baseName} · item level {accepted.plan.itemLevel} · all {accepted.targets.length} exact tiers, any roll</small>
      <div className="cl-scout-targets">{accepted.targets.map(target => <div key={target.id}>
        <strong>{target.label}</strong><small>{target.side} · {target.id}</small>
        <span>{item.modifiers.some(mod => mod.id === target.id) ? 'Present on starting item' : 'Missing on starting item'}</span>
      </div>)}</div>
      {!scoutMatches(accepted, item) && <p className="cl-warning">This item no longer matches the planned base or level.</p>}
      <div className="cl-examples">
        <Button variant="outline" disabled={!scoutMatches(accepted, item)} onClick={onRecipe}>Use target set in recipe designer</Button>
        <Button variant="ghost" onClick={onClear}>Remove attached target set</Button>
      </div>
    </section>}
  </div>;
}
