import { useState, useSyncExternalStore } from 'react';
import { Popover } from 'radix-ui';
import { routes, type Route } from '@/App';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Check, LayoutGrid, Save, Trash2 } from '@/components/ui/icons';
import { normalizeArrangement, readLayoutSnapshot, removeLayout, sameArrangement, saveLayout, subscribeLayouts, workflowLayouts, type Arrangement, type LayoutRoute, type NamedLayout } from './layouts';
import './layouts.css';

function routeLabel(route: LayoutRoute) { return routes.find(([id]) => id === route)?.[1] ?? route; }

function Pane({ route, side }: { route: LayoutRoute; side: 'left' | 'right' }) {
  const Icon = routes.find(([id]) => id === route)?.[2];
  return <span className="layouts-mini-pane" data-side={side}>
    <span className="layouts-mini-bar"><span/><span/><span/></span>
    <span className="layouts-mini-title">{Icon && <Icon aria-hidden="true"/>}<span>{routeLabel(route)}</span></span>
    <span className="layouts-mini-content"><i/><i/><i/></span>
  </span>;
}

function Miniature({ arrangement }: { arrangement: Arrangement }) {
  return <span className="layouts-mini" aria-hidden="true" style={{ gridTemplateColumns: arrangement.right ? `${arrangement.ratio}fr ${100 - arrangement.ratio}fr` : '1fr' }}><Pane route={arrangement.left} side="left"/>{arrangement.right && <Pane route={arrangement.right} side="right"/>}</span>;
}

function LayoutCard({ layout, description, current, onSelect }: { layout: NamedLayout; description?: string; current: Arrangement | null; onSelect: () => void }) {
  const active = sameArrangement(layout, current);
  const accessibleName = `${layout.name}: ${routeLabel(layout.left)}${layout.right ? ` and ${routeLabel(layout.right)}, ${layout.ratio}/${100 - layout.ratio} split` : ', single pane'}`;
  return <button className="layouts-card" type="button" aria-label={accessibleName} aria-pressed={active} onClick={onSelect}>
    <Miniature arrangement={layout}/><span className="layouts-card-name"><strong>{layout.name}</strong>{active && <Check aria-label="Active arrangement"/>}</span>
    <small>{description ?? (layout.right ? `${layout.ratio}/${100 - layout.ratio} split` : 'Single pane')}</small>
  </button>;
}

export function Layouts({ left, right, ratio, onApply }: {
  left: Route; right: Route | null; ratio: number;
  onApply: (left: Exclude<Route, 'settings'>, right: Exclude<Route, 'settings'> | null, ratio: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [status, setStatus] = useState('');
  const allowed: LayoutRoute[] = routes.flatMap(([id]) => id === 'settings' ? [] : [id]);
  const store = useSyncExternalStore(subscribeLayouts, () => readLayoutSnapshot(allowed));
  const current = normalizeArrangement(left, right, ratio, allowed);
  function apply(layout: Arrangement) {
    try { onApply(layout.left, layout.right, layout.ratio); setOpen(false); setStatus(''); }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Could not apply this layout.'); }
  }
  function save() {
    if (!current) return;
    try { saveLayout(name, current, allowed); setName(''); setStatus('Layout saved.'); }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save this layout.'); }
  }
  return <Popover.Root open={open} onOpenChange={value => { setOpen(value); if (value) setStatus(''); }}>
    <Popover.Trigger asChild><Button type="button" size="icon-sm" variant="ghost" className="layouts-trigger" title="Workspace layouts" aria-label="Workspace layouts"><LayoutGrid aria-hidden="true"/></Button></Popover.Trigger>
    <Popover.Portal><Popover.Content className="layouts-popover" side="bottom" align="end" sideOffset={7} collisionPadding={10} aria-label="Workspace layouts">
      <header className="layouts-heading"><div><h2>Workspace layouts</h2><p>Arrange your tools for the task at hand.</p></div><span className="layouts-heading-icon"><LayoutGrid aria-hidden="true"/></span></header>
      <section aria-label="Workflow templates"><h3>Workflow templates</h3><div className="layouts-template-grid">{workflowLayouts.filter(layout => allowed.includes(layout.left) && (layout.right === null || allowed.includes(layout.right))).map(layout => <LayoutCard key={layout.id} layout={layout} description={layout.description} current={current} onSelect={() => apply(layout)}/>)}</div></section>
      <section className="layouts-personal" aria-label="Saved layouts"><h3>My layouts <small>{store.layouts.length}/16</small></h3>{store.layouts.length ? <div className="layouts-template-grid">{store.layouts.map(layout => <div className="layouts-saved-card" key={layout.id}><LayoutCard layout={layout} current={current} onSelect={() => apply(layout)}/><Button className="layouts-remove" type="button" size="icon-xs" variant="ghost" title={`Remove ${layout.name}`} aria-label={`Remove saved layout ${layout.name}`} onClick={() => { try { removeLayout(layout.id, allowed); setStatus(`Removed ${layout.name}.`); } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not remove this layout.'); } }}><Trash2 aria-hidden="true"/></Button></div>)}</div> : <p className="layouts-muted">Save an arrangement and return to it any time.</p>}</section>
      <form className="layouts-save" onSubmit={event => { event.preventDefault(); save(); }}><div className="layouts-current">{current && <Miniature arrangement={current}/>}<span><strong>Save my arrangement</strong><small>{current ? `${routeLabel(current.left)}${current.right ? ` + ${routeLabel(current.right)} · ${current.ratio}/${100 - current.ratio}` : ' · Single pane'}` : 'Settings is not part of a workspace layout.'}</small></span></div><div className="layouts-save-fields"><Input aria-label="Layout name" value={name} maxLength={60} placeholder="Name this layout" onChange={event => setName(event.target.value)} disabled={!current || store.layouts.length >= 16}/><Button size="sm" type="submit" disabled={!current || !name.trim() || store.layouts.length >= 16}><Save aria-hidden="true"/> Save</Button></div></form>
      {status && <p role="status" aria-live="polite" className="layouts-status">{status}</p>}{store.warning && <p role="status" className="layouts-warning">{store.warning}</p>}
    </Popover.Content></Popover.Portal>
  </Popover.Root>;
}
