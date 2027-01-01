import { useEffect, useId, useMemo, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { reveal } from './reveal';
import type { Build } from '../platform';
import {
  ailmentInteractionId,
  ailmentInteractionTitle,
  interactionChecks,
  interactionSourceIds,
  protectedInteractionsChangedEvent,
  protectedInteractionsKey,
  readProtectedInteractions,
  trialWithoutSource,
} from './interaction-checks-model';

const sessionValues = new Map<string, string>();
function readStore(): string | null {
  try {
    return sessionValues.get(protectedInteractionsKey) ??
      globalThis.localStorage.getItem(protectedInteractionsKey) ?? null;
  }
  catch { return sessionValues.get(protectedInteractionsKey) ?? null; }
}
function saveStore(value: string): boolean {
  try {
    globalThis.localStorage.setItem(protectedInteractionsKey, value);
    sessionValues.delete(protectedInteractionsKey);
    return false;
  } catch {
    sessionValues.set(protectedInteractionsKey, value);
    return true;
  }
}

function subscribe(listener: () => void) {
  globalThis.addEventListener?.('storage', listener);
  globalThis.addEventListener?.(protectedInteractionsChangedEvent, listener);
  return () => {
    globalThis.removeEventListener?.('storage', listener);
    globalThis.removeEventListener?.(protectedInteractionsChangedEvent, listener);
  };
}

export function useProtection(buildId: string) {
  const raw = useSyncExternalStore(subscribe, readStore);
  const store = useMemo(() => readProtectedInteractions(raw), [raw]);
  return { store, protectedNow: store.interactions.some(
    row => row.buildId === buildId && row.id === ailmentInteractionId,
  ) };
}

export function InteractionChecks({
  build,
  buildId,
  manage = false,
  onOpenSource = id => {
    if (id.startsWith('support:')) reveal({ kind: 'Gem', route: 'skills', id: id.slice('support:'.length) });
    else if (id.startsWith('unique:')) reveal({ kind: 'Unique', route: 'items', id: id.slice('unique:'.length).split('@')[0] });
  },
}: {
  build: Build;
  buildId: string;
  manage?: boolean;
  onOpenSource?: (id: string) => void;
}) {
  const checks = useMemo(() => interactionChecks(build), [build]);
  const titleId = useId();
  const [storageWarning, setStorageWarning] = useState('');
  const [trial, setTrial] = useState<{
    title: string;
    baseline: ReturnType<typeof interactionChecks>;
    checks: ReturnType<typeof interactionChecks>;
  }>();
  const { store, protectedNow } = useProtection(buildId);
  const mainCheck = checks[0]!;
  useEffect(() => setTrial(undefined), [build, buildId]);
  if (!manage && !protectedNow) return null;

  function toggleProtection() {
    const retained = store.interactions.filter(
      row => !(row.buildId === buildId && row.id === ailmentInteractionId),
    );
    const interactions = protectedNow
      ? retained
      : [
          ...retained,
          { id: ailmentInteractionId, buildId, title: ailmentInteractionTitle, protectedAt: Date.now() },
        ];
    const denied = saveStore(JSON.stringify({ version: 1, interactions }));
    setStorageWarning(denied ? 'Storage is unavailable. This protection stays in session memory.' : '');
    setTrial(undefined);
    globalThis.dispatchEvent?.(new Event(protectedInteractionsChangedEvent));
  }

  function runTrial(sourceId: string, title: string) {
    const candidate = trialWithoutSource(build, sourceId);
    setTrial({ title, baseline: checks, checks: interactionChecks(candidate) });
  }

  return (
    <section className={manage ? 'space-y-2 rounded-lg border border-border/60 p-3' : 'space-y-2'} aria-labelledby={titleId}>
      {!manage && <h2 id={titleId} className="sr-only">Protected interactions</h2>}
      {manage && (
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id={titleId} className="text-sm font-semibold">Protected interactions</h2>
            {!protectedNow && <p className="text-sm text-muted-foreground">{ailmentInteractionTitle}</p>}
          </div>
          <Button type="button" size="sm" variant={protectedNow ? 'secondary' : 'default'} onClick={toggleProtection}>
            {protectedNow ? 'Stop protecting' : 'Protect this interaction'}
          </Button>
        </header>
      )}
      {protectedNow && <details open={manage} className="rounded-md border border-border/60 p-2 text-sm">
        <summary>Protected interaction · {mainCheck.label} · {ailmentInteractionTitle}</summary>
        <div className="rounded-md bg-muted/40 p-3">
          <p className="text-sm"><strong>{mainCheck.label}.</strong> {mainCheck.detail}</p>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {mainCheck.sources.map(item => (
              <span key={item.id}>
                <strong>{item.present ? 'Present' : 'Missing'}:</strong>{' '}
                <button type="button" className="underline underline-offset-2" onClick={() => onOpenSource(item.id)}>
                    {item.label}
                </button>
                <span className="text-muted-foreground"> · {item.detail}</span>
              </span>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline"
              onClick={() => runTrial(interactionSourceIds.beyondReach, 'Remove Beyond Reach')}>
              Test removing Beyond Reach
            </Button>
            {mainCheck.state === 'conflict' && <Button type="button" size="sm" variant="outline"
              onClick={() => runTrial(interactionSourceIds.elementalFocus, 'Remove Elemental Focus')}>
              Test removing Elemental Focus
            </Button>}
            <Button type="button" size="sm" variant="outline"
              onClick={() => setTrial({ title: 'Restore current build sources', baseline: checks, checks })}>
              Test restoring current sources
            </Button>
          </div>
          {trial && (
            <aside className="mt-2 border-l-2 border-primary pl-3 text-sm" aria-live="polite">
              <strong>Isolated trial · {trial.title} · saved build unchanged</strong>
              {trial.checks.map(check => {
                const before = trial.baseline.find(row => row.id === check.id);
                return (
                  <p key={check.id}>
                    <strong>{before?.label} → {check.label}.</strong> {check.detail}
                  </p>
                );
              })}
              <Button type="button" size="sm" variant="ghost" onClick={() => setTrial(undefined)}>Close trial</Button>
            </aside>
          )}
        </div>
      {checks.slice(1).map(check => (
        <p key={check.id} className="rounded-md border border-border/60 p-2 text-xs">
          <strong>{check.label}.</strong> {check.detail}{' '}
          {check.sources.map(item => <button key={item.id} type="button" className="underline underline-offset-2" onClick={() => onOpenSource(item.id)}>{item.label}</button>)}
        </p>
      ))}
      </details>}
      {storageWarning && <p role="status" className="text-xs text-muted-foreground">{storageWarning}</p>}
    </section>
  );
}
