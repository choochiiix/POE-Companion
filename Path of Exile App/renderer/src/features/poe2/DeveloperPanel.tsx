import { useEffect, useState } from 'react';
import { Popover } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { CircleAlert, CloseIcon, Code2, RefreshCw } from '@/components/ui/icons';
import { poe2Patch } from './platform';

// Vite gives the entry script and stylesheet content-specific names. Ignore
// stylesheets added later as individual workspaces load.
function entryAssets(doc: Document) {
  const script = doc.querySelector('script[type="module"][src]')?.getAttribute('src');
  const styles = doc.querySelector('link[rel="stylesheet"]')?.getAttribute('href');
  return { script, styles };
}

const messages = {
  checking: 'Checking local build…',
  refreshing: 'Refreshing app…',
  current: 'Latest UI loaded',
  available: 'New UI available',
  development: 'Development server',
  unavailable: 'Local build unavailable',
};

function BuildDetails() {
  const [loaded] = useState(() => entryAssets(document));
  const [status, setStatus] = useState<keyof typeof messages>('checking');
  const pending = status === 'checking' || status === 'refreshing';

  useEffect(() => {
    if (!pending) return;
    const controller = new AbortController();
    async function check() {
      try {
        const response = await fetch('/index.html', {
          cache: 'no-store',
          mode: 'same-origin',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
        });
        if (!response.ok) throw new Error('Local build unavailable');
        const page = new DOMParser().parseFromString(await response.text(), 'text/html');
        if (controller.signal.aborted) return;
        const latest = entryAssets(page);
        if (!page.getElementById('root') || !latest.script || (!import.meta.env.DEV && !latest.styles)) {
          throw new Error('Incomplete local build');
        }
        const changed = latest.script !== loaded.script || latest.styles !== loaded.styles;
        setStatus(import.meta.env.DEV ? 'development' : changed ? 'available' : 'current');
        // The local server can go away mid-build while the panel stays open.
        if (status === 'refreshing') window.location.reload();
      } catch {
        if (!controller.signal.aborted) setStatus('unavailable');
      }
    }
    void check();
    return () => controller.abort();
  }, [pending, status, loaded]);

  return (
    <>
      <div className="developer-status" data-status={status}>
        <strong role="status">{messages[status]}</strong>
        <Button variant="ghost" size="xs" disabled={pending}
          onClick={() => setStatus('checking')}>Check again</Button>
      </div>
      <dl>
        <dt>Local server</dt><dd>{location.host}</dd>
        <dt>Loaded script</dt><dd>{loaded.script?.split('/').pop()}</dd>
        {loaded.styles && <><dt>Stylesheet</dt><dd>{loaded.styles.split('/').pop()}</dd></>}
        <dt>Game data</dt><dd>{poe2Patch}</dd>
      </dl>
      <p id="refresh-warning">
        <CircleAlert size={15} aria-hidden />
        Save edits first. Refreshing clears unsaved work and crafting history.
      </p>
      <Button disabled={pending || status === 'unavailable'}
        aria-describedby="refresh-warning" onClick={() => setStatus('refreshing')}>
        <RefreshCw size={15} aria-hidden /> Refresh app
      </Button>
    </>
  );
}

export function DeveloperPanel() {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button size="icon-sm" variant="ghost" className="developer-trigger"
          aria-label="Developer panel" title="Developer panel · Refresh app">
          <RefreshCw size={16} aria-hidden />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="developer-panel" aria-label="Developer panel"
          align="start" sideOffset={7} collisionPadding={8}>
          <header>
            <Code2 size={17} aria-hidden />
            <h2>Developer panel</h2>
            <Popover.Close asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Close developer panel">
                <CloseIcon size={16} aria-hidden />
              </Button>
            </Popover.Close>
          </header>
          <BuildDetails />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
