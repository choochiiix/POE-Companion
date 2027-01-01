import { useState, useSyncExternalStore } from 'react';
import { Popover } from 'radix-ui';
import { routes, type Route } from '@/App';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Check, CloseIcon, LayoutGrid, Save, Trash2 } from '@/components/ui/icons';
import {
  maximumLayouts,
  normalizeArrangement,
  readLayoutSnapshot,
  removeLayout,
  sameArrangement,
  saveLayout,
  subscribeLayouts,
  suggestedLayouts,
  type Arrangement,
  type LayoutRoute,
  type NamedLayout,
} from './layouts';
import './layouts.css';

function routeLabel(route: LayoutRoute) {
  return routes.find(([id]) => id === route)?.[1] ?? route;
}

function paneNames(layout: Arrangement) {
  return layout.right
    ? routeLabel(layout.left) + ' + ' + routeLabel(layout.right)
    : routeLabel(layout.left);
}

function proportions(layout: Arrangement) {
  return layout.right ? layout.ratio + '/' + (100 - layout.ratio) : 'Single pane';
}

function Miniature({ layout }: { layout: Arrangement }) {
  const columns = layout.right ? layout.ratio + 'fr ' + (100 - layout.ratio) + 'fr' : '1fr';
  return (
    <span className="layouts-mini" aria-hidden="true" style={{ gridTemplateColumns: columns }}>
      {[layout.left, layout.right].map((route) => {
        if (!route) return null;
        const Icon = routes.find(([id]) => id === route)?.[2];
        return <span key={route}>{Icon && <Icon size={14} />}</span>;
      })}
    </span>
  );
}

function LayoutCard({
  layout,
  description,
  current,
  onSelect,
}: {
  layout: NamedLayout;
  description?: string;
  current: Arrangement | null;
  onSelect: () => void;
}) {
  const active = sameArrangement(layout, current);
  const name = [layout.name, paneNames(layout), proportions(layout)].join(' · ');
  return (
    <button
      className="layouts-card"
      type="button"
      title={description ?? name}
      aria-label={name}
      aria-pressed={active}
      onClick={onSelect}
    >
      <span className="layouts-card-title">
        <Miniature layout={layout} />
        {active && <Check size={15} aria-label="Active arrangement" />}
        <small>{proportions(layout)}</small>
      </span>
      <strong>{layout.name}</strong>
      <span>{paneNames(layout)}</span>
    </button>
  );
}

export function Layouts({
  left,
  right,
  ratio,
  onApply,
}: {
  left: Route;
  right: Route | null;
  ratio: number;
  onApply: (left: LayoutRoute, right: LayoutRoute | null, ratio: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [status, setStatus] = useState('');
  const [personal, setPersonal] = useState(false);
  const allowed: LayoutRoute[] = routes.flatMap(([id]) => (id === 'settings' ? [] : [id]));
  const store = useSyncExternalStore(subscribeLayouts, () => readLayoutSnapshot(allowed));
  const current = normalizeArrangement(left, right, ratio, allowed);
  const full = store.layouts.length >= maximumLayouts;
  const showSaved = personal && store.layouts.length > 0;

  function apply(layout: Arrangement) {
    try {
      onApply(layout.left, layout.right, layout.ratio);
      setOpen(false);
      setStatus('');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not apply this layout.');
    }
  }

  function save() {
    if (!current) return;
    try {
      saveLayout(name, current, allowed);
      setName('');
      setPersonal(true);
      setStatus('Layout saved.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not save this layout.');
    }
  }

  function remove(layout: NamedLayout) {
    try {
      removeLayout(layout.id, allowed);
      setStatus('Removed ' + layout.name + '.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not remove this layout.');
    }
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (value) {
          setPersonal(store.layouts.length > 0);
          setStatus('');
        }
      }}
    >
      <Popover.Trigger asChild>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="layouts-trigger"
          title="Workspace layouts"
          aria-label="Workspace layouts"
        >
          <LayoutGrid aria-hidden />
          <span className="utility-label">Layouts</span>
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="layouts-popover"
          side="bottom"
          align="end"
          sideOffset={7}
          collisionPadding={10}
          aria-label="Workspace layouts"
        >
          <header className="layouts-heading">
            <div>
              <h2>Workspace layouts</h2>
              {current && (
                <p>
                  {paneNames(current)} · {proportions(current)}
                </p>
              )}
            </div>
            <Popover.Close asChild>
              <Button size="icon-sm" variant="ghost" aria-label="Close layouts">
                <CloseIcon size={15} />
              </Button>
            </Popover.Close>
          </header>
          {current && !full && (
            <form
              className="layouts-save"
              onSubmit={(event) => {
                event.preventDefault();
                save();
              }}
            >
              <Input
                aria-label="Layout name"
                value={name}
                maxLength={60}
                placeholder="Name this layout"
                onChange={(event) => setName(event.target.value)}
              />
              <Button size="sm" type="submit" disabled={!name.trim()}>
                <Save size={14} aria-hidden /> Save
              </Button>
            </form>
          )}
          {full && (
            <p className="layouts-status">Remove a saved layout to make room for another.</p>
          )}
          {status && (
            <p role="status" className="layouts-status">
              {status}
            </p>
          )}
          {store.warning && (
            <p role="status" className="layouts-warning">
              {store.warning}
            </p>
          )}
          {store.layouts.length > 0 && (
            <div className="layouts-switch" role="group" aria-label="Choose layouts">
              <Button
                variant="ghost"
                size="sm"
                aria-pressed={showSaved}
                onClick={() => setPersonal(true)}
              >
                Saved · {store.layouts.length}/{maximumLayouts}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-pressed={!showSaved}
                onClick={() => setPersonal(false)}
              >
                Templates
              </Button>
            </div>
          )}
          <section
            key={String(showSaved)}
            aria-label={showSaved ? 'Saved layouts' : 'Workflow templates'}
            className="layouts-template-grid"
          >
            {showSaved
              ? store.layouts.map((layout) => (
                  <div className="layouts-saved-card" key={layout.id}>
                    <LayoutCard layout={layout} current={current} onSelect={() => apply(layout)} />
                    <Button
                      className="layouts-remove"
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      title={'Remove ' + layout.name}
                      aria-label={'Remove saved layout ' + layout.name}
                      onClick={() => remove(layout)}
                    >
                      <Trash2 size={14} aria-hidden />
                    </Button>
                  </div>
                ))
              : suggestedLayouts(current, allowed).map((layout) => (
                  <LayoutCard
                    key={layout.id}
                    layout={layout}
                    description={layout.description}
                    current={current}
                    onSelect={() => apply(layout)}
                  />
                ))}
          </section>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
