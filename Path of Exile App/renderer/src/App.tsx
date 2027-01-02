import { Component, Fragment, type CSSProperties, type ErrorInfo, type ReactNode, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Popover } from 'radix-ui';
import { ActiveBuild, Crest, ProtectionShortcut, RailShortcut } from './features/poe2/studio/Rail';
import { Layouts } from './features/poe2/studio/Layouts.tsx';
import { WorkspaceArchive } from './features/poe2/archive/WorkspaceArchive';
import { LabProvider } from './features/poe2/intelligence/lab';
import { BuildHistory, HistoryControls } from './features/poe2/studio/BuildHistory';
import { KeyboardGuide } from './KeyboardGuide';
import { Keyboard, LayoutGrid, LayoutDashboard, Workflow, Columns2, CloseIcon, ArrowLeftRight, NotebookPen } from '@/components/ui/icons';
import { SpringSelect } from '@/components/ui/spring-select';
import { QuickFork } from './features/poe2/studio/QuickFork';
import { QuickCapture } from './features/poe2/notes/QuickCapture';
import { poe2Patch } from './features/poe2/platform';
import { DeveloperPanel } from './features/poe2/DeveloperPanel';
import { OnlineControl } from './features/poe2/market/MarketConnection';
import './styles/workbench.css';
import { ItemWorkspace } from './features/poe2/ItemWorkspace';
import { Discovery } from './features/poe2/Discovery';
import { BuildTransfer } from './features/poe2/BuildTransfer';
import { Poe2Workspace } from './features/poe2/Workspace';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/panel';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { CompendiumIcon, SkillTreeIcon, CraftingIcon, ItemLibraryIcon, SettingsIcon, SkillsIcon, TheorycraftingIcon, CharacterIcon, MarketIcon, SidebarCollapseIcon, SidebarExpandIcon } from '@/components/ui/icons';
import { getAppearanceStatus, subscribeAppearance } from '@/adapters/appearance';
import SettingsPage from '@/features/settings/SettingsPage';

export const routes = [
  ['studio', 'Build Studio', LayoutDashboard],
  ['character', 'Character', CharacterIcon],
  ['skills', 'Skills', SkillsIcon],
  ['tree', 'Skill tree', SkillTreeIcon],
  ['theorycrafting', 'Theorycrafting', TheorycraftingIcon],
  ['canvas', 'Canvas', Workflow],
  ['notes', 'Notes', NotebookPen],
  ['compendium', 'Compendium', CompendiumIcon],
  ['crafting', 'Crafting', CraftingIcon],
  ['items', 'Item library', ItemLibraryIcon],
  ['market', 'Market', MarketIcon],
  ['settings', 'Settings', SettingsIcon],
] as const;
export type Route = typeof routes[number][0];
type WorkspaceRoute = Exclude<Route, 'settings'>;
const companionPane: Record<WorkspaceRoute, WorkspaceRoute> = {
  studio: 'skills', character: 'tree', skills: 'character',
  tree: 'character', theorycrafting: 'canvas', canvas: 'theorycrafting', notes: 'compendium',
  compendium: 'notes', crafting: 'items', items: 'crafting', market: 'items',
};

const headings: Partial<Record<Route,string>> = { studio: 'Build', theorycrafting: 'Research', crafting: 'Equipment' };

function SectionPicker({ route, onSelect }: { route: Route; onSelect: (id: Route) => void }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button className="section-picker" variant="ghost" size="icon" aria-label="All sections">
          <LayoutGrid size={18} />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="section-menu" aria-label="All sections" align="start"
          sideOffset={6} collisionPadding={6}>
          {routes.map(([id, label, Icon]) => <Fragment key={id}>
            {headings[id] && <h2>{headings[id]}</h2>}
            <Popover.Close asChild>
              <Button variant="ghost" aria-current={route === id ? 'page' : undefined}
                onClick={() => onSelect(id)}>
                <Icon size={16} />{label}
              </Button>
            </Popover.Close>
          </Fragment>)}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const readRoute = (): Route => {
  const requested = location.hash.slice(1) || new URLSearchParams(location.search).get('screen');
  return routes.find(([id]) => id === (requested === 'catalog' ? 'items' : requested))?.[0] || 'character';
};

class FeatureBoundary extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: '' };
  static getDerivedStateFromError(error: Error) { return { error: error.message }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error(error, info); }
  render() {
    return this.state.error
      ? <Panel title="This view could not load"><p role="alert">{this.state.error}</p><Button onClick={() => this.setState({ error: '' })}>Try again</Button></Panel>
      : this.props.children;
  }
}

function lastRoute(): Route {
  try {
    const id = sessionStorage.getItem('poe-companion.route.v1.poe2');
    return routes.find(([key]) => key === id && key !== 'settings')?.[0] ?? 'studio';
  } catch {
    return 'studio';
  }
}

export function App() {
  const [saveWarning, setSaveWarning] = useState('');
  const [route, setRoute] = useState<Route>(() =>
    readRoute() === 'settings' || (!location.hash && !location.search) ? lastRoute() : readRoute(),
  );
  const [guideOpen, showGuide] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(() => readRoute() === 'settings');
  const [pinned, pin] = useState<Exclude<Route, 'settings'> | null>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const [preferredRatio, setPreferredRatio] = useState(50);
  const [minShare, setMinShare] = useState(30);
  const maxShare = 100 - minShare;
  const clampShare = (value: number) => Math.max(minShare, Math.min(maxShare, Math.round(value)));
  const ratio = clampShare(preferredRatio);
  const adjust = (value: number) => setPreferredRatio(clampShare(value));
  const [wide, setWide] = useState(() => matchMedia('(min-width: 1060px)').matches);
  const pairedRoute = companionPane[route === 'settings' ? 'studio' : route];
  const pairedLabel = routes.find(([id]) => id === pairedRoute)?.[1];
  const split = wide && pinned && pinned !== route ? pinned : null;
  useLayoutEffect(() => {
    const host = workspace.current;
    if (!wide || !host) return;
    // Leave room for a phone layout plus pane padding and a desktop scrollbar.
    // A temporary squeeze shouldn't overwrite the user's preferred proportions.
    const minimumPaneWidth = 344;
    const measure = () => setMinShare(Math.min(50, Math.max(30,
      Math.ceil(100 * minimumPaneWidth / host.clientWidth))));
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    measure();
    return () => observer.disconnect();
  }, [wide]);
  useEffect(() => {
    const query = matchMedia('(min-width: 1060px)');
    const resize = () => setWide(query.matches);
    query.addEventListener('change', resize);
    return () => query.removeEventListener('change', resize);
  }, []);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('poe-companion-sidebar-collapsed') === 'true'; }
    catch { return false; }
  });

  const sections = useRef<HTMLElement>(null);
  const previousRoute = useRef(route);
  useLayoutEffect(() => {
    if (previousRoute.current !== route) {
      previousRoute.current = route;
      // Keep mounted editors, but don't carry the previous page's scroll offset into them.
      // Tool handoffs can still reveal their own target after this layout pass.
      document.dispatchEvent(new Event('workspace:change'));
      window.scrollTo(0, 0);
    }
    const nav = sections.current;
    if (!nav) return;
    const reveal = () => {
      const current = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!current || nav.scrollWidth <= nav.clientWidth) return;
      const item = current.getBoundingClientRect();
      const rail = nav.getBoundingClientRect();
      nav.scrollLeft += item.left - rail.left + (item.width - rail.width) / 2;
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(nav);
    reveal();
    return () => observer.disconnect();
  }, [route]);

  function navigate(id: Route, shift = false) {
    if (id === 'settings') setSettingsOpen(true);
    else if (shift && wide && id !== route) pin(id === split ? null : id);
    else if (id === route) {
      if (split) document.querySelector('[data-pane="left"]:not([hidden])')?.scrollTo(0, 0);
      else window.scrollTo(0, 0);
    } else {
      if (split === id && route !== 'settings') pin(route);
      location.hash = id;
    }
  }

  const appearanceWarning = useSyncExternalStore(subscribeAppearance, getAppearanceStatus);

  useEffect(() => {
    const changed = (event: Event) => {
      const { game: owner, warning, source } = (event as CustomEvent).detail;
      if (owner === 'poe2' && source === 'local') setSaveWarning(warning);
    };
    document.addEventListener('poe-companion:build-change', changed);
    return () => document.removeEventListener('poe-companion:build-change', changed);
  }, []);

  useEffect(() => {
    const hash = () => {
      const next = readRoute();
      setSettingsOpen(next === 'settings');
      if (next !== 'settings') {
        if (next === pinned && route !== 'settings') pin(route);
        setRoute(next);
      }
    };
    window.addEventListener('hashchange', hash);
    return () => window.removeEventListener('hashchange', hash);
  }, [pinned, route]);

  useEffect(() => {
    try { sessionStorage.setItem('poe-companion.route.v1.poe2', route); } catch {}
  }, [route]);

  return (
    <LabProvider><BuildHistory><ItemWorkspace enabled><div className="app-shell" data-game="poe2" data-route={route} data-split={Boolean(split)}
      data-sidebar-collapsed={sidebarCollapsed} style={{ '--left-size': ratio + '%' } as CSSProperties}>
      <a className="skip-link" href="#workspace-content" onClick={event => { event.preventDefault(); document.getElementById('workspace-content')?.focus(); }}>Skip to content</a>
      <aside className="app-sidebar">
        <header>
          <strong className="app-brand"><Crest/><span>Exile <b>Companion</b></span></strong>
        </header>
        <Button variant="ghost" className="sidebar-toggle"
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={() => {
            const next = !sidebarCollapsed;
            try { localStorage.setItem('poe-companion-sidebar-collapsed', String(next)); } catch {}
            setSidebarCollapsed(next);
          }}>
          <span className="sidebar-toggle-glyph" aria-hidden="true">
            {sidebarCollapsed ? <SidebarExpandIcon size={18}/> : <SidebarCollapseIcon size={18}/>}
          </span>
        </Button>
        <SectionPicker route={route} onSelect={navigate} />
        <nav aria-label="App sections" ref={sections} onKeyDown={event => {
          if (event.altKey || event.metaKey || event.ctrlKey) return;
          const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('.nav-item')];
          const index = items.indexOf(event.target as HTMLButtonElement);
          if (index < 0) return;
          const moves: Record<string, number> = {
            ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1,
            Home: 0, End: items.length - 1,
          };
          const next = moves[event.key];
          if (next === undefined) return;
          event.preventDefault();
          items[(next + items.length) % items.length].focus();
        }}>
          {routes.map(([id, label, Icon]) => <Fragment key={id}>
            {headings[id] && <span className="nav-group-label" aria-hidden>{headings[id]}</span>}
            {id === 'settings' && <RailShortcut/>}
            <Button variant="ghost" className="nav-item" title={wide && id !== 'settings' && id !== route
              ? label + (id === split ? ' · Shift-click to unpin' : ' · Shift-click to pin') : label} data-section={id}
              aria-label={label} aria-current={route === id ? 'page' : undefined} data-pinned={split === id}
              onClick={event => navigate(id, event.shiftKey)}>
              <span aria-hidden="true"><Icon size={17} strokeWidth={1.75}/></span>
              <span className="nav-label">{label}</span>
            </Button>
          </Fragment>)}
        </nav>

      </aside>
      <div className="workspace" ref={workspace}>
        <header className="utility-bar">
          <Discovery route={route} />
          <div className="utility-capture"><QuickCapture /></div>
          <OnlineControl />
          {wide && <Layouts left={route} right={split} ratio={ratio} onApply={(left, right, share) => {
            setRoute(left); pin(right); setPreferredRatio(share); location.hash = left;
          }}/>}
          {wide && <Button variant="ghost" size="sm" className="split-toggle" aria-label="Split view"
            aria-pressed={Boolean(split)}
            title={split ? 'Close split view' : 'Open ' + pairedLabel + ' alongside · Shift-click any section to pin it'}
            onClick={() => pin(split ? null : pairedRoute)}>
            <Columns2 size={16}/> Split</Button>}
          <HistoryControls />
          <QuickFork />
          <ProtectionShortcut />
          <ActiveBuild />
        </header>
        {split && <div className="split-tools">
          <SpringSelect value={route} aria-label="Left pane" onChange={event => { location.hash = event.target.value; }}>
            {routes.filter(([id]) => id !== split && id !== 'settings').map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </SpringSelect>
          <div className="split-balance" role="group" aria-label="Pane widths">
            <Button variant="ghost" size="icon-sm" title={ratio === maxShare ? 'Restore equal pane widths' : 'Widen left pane to ' + maxShare + '%'}
              aria-label="Widen left pane" aria-pressed={ratio === maxShare} onClick={() => adjust(ratio === maxShare ? 50 : maxShare)}>
              <span className="split-meter split-preset-left" aria-hidden="true"><i/><i/></span>
            </Button>
            <Button variant="ghost" size="sm" className="split-ratio" title="Reset to equal widths"
              aria-label="Reset to equal widths" aria-description={ratio + '% left, ' + (100 - ratio) + '% right'}
              onClick={() => adjust(50)}>
              <span>{ratio}</span>
              <span className="split-meter" aria-hidden="true"><i/><i/></span>
              <span>{100 - ratio}</span>
            </Button>
            <Button variant="ghost" size="icon-sm" title={ratio === minShare ? 'Restore equal pane widths' : 'Widen right pane to ' + maxShare + '%'}
              aria-label="Widen right pane" aria-pressed={ratio === minShare} onClick={() => adjust(ratio === minShare ? 50 : minShare)}>
              <span className="split-meter split-preset-right" aria-hidden="true"><i/><i/></span>
            </Button>
          </div>
          <Button variant="ghost" size="icon-sm" title="Swap panes" aria-label="Swap panes"
            onClick={() => { if (route !== 'settings') pin(route); setPreferredRatio(100 - preferredRatio); location.hash = split; }}>
            <ArrowLeftRight size={15}/></Button>
          <SpringSelect value={split} aria-label="Right pane" onChange={event => pin(event.target.value as typeof split)}>
            {routes.filter(([id]) => id !== route && id !== 'settings').map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </SpringSelect>
          <Button variant="ghost" size="icon-sm" aria-label="Close split view" title="Close split view" onClick={() => pin(null)}><CloseIcon size={15}/></Button>
        </div>}
        <main id="workspace-content" className="workspace-content" tabIndex={-1}>
          {appearanceWarning && <p className="save-warning" role="status">{appearanceWarning}</p>}
          {saveWarning && <p className="save-warning" role="status">{saveWarning}</p>}
          <Poe2Workspace route={route} split={split} Boundary={FeatureBoundary}/>
          {split && <div className="pane-resizer" role="separator" tabIndex={0} aria-label="Resize split view"
            aria-orientation="vertical" aria-valuemin={minShare} aria-valuemax={maxShare} aria-valuenow={ratio} aria-valuetext={ratio + '% left, ' + (100 - ratio) + '% right'}
            title="Drag to resize · Double-click to reset" onDoubleClick={() => adjust(50)}
            onPointerDown={e => { if (e.button === 0) e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={e => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const rect = e.currentTarget.parentElement!.getBoundingClientRect();
              adjust((e.clientX - rect.left) * 100 / rect.width);
            }}
            onKeyDown={e => {
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                adjust(ratio + (e.key === 'ArrowLeft' ? -2 : 2)); e.preventDefault();
              } else if (e.key === 'Home' || e.key === 'End') {
                adjust(e.key === 'Home' ? minShare : maxShare); e.preventDefault();
              } else if (e.key === 'Enter') adjust(50);
            }}/>}
        </main>
      </div>
      <Dialog open={settingsOpen} onOpenChange={open => {
        setSettingsOpen(open);
        if (!open && readRoute() === 'settings') history.replaceState(history.state, '', '#' + route);
      }}>
        <DialogContent variant="settings" className="settings-dialog" onOpenAutoFocus={event => {
          const first = (event.target as HTMLElement).querySelector<HTMLButtonElement>('.settings-jump button');
          if (first) {
            event.preventDefault();
            first.focus({ preventScroll: true });
          }
        }}>
          <DialogHeader>
            <DialogTitle>Settings</DialogTitle>
            <small className="settings-version" title="Pinned game data · Independent engine · Partial coverage">
              {poe2Patch}
            </small>
            <Button className="shortcuts-trigger" variant="ghost" size="sm" aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)" onClick={() => showGuide(true)}>
              <Keyboard size={16} aria-hidden="true"/><span>Shortcuts</span>
            </Button>
            <DeveloperPanel/>
            <DialogDescription className="sr-only">Appearance, display, build transfer and workspace backup</DialogDescription>
          </DialogHeader>
          <SettingsPage><BuildTransfer/><WorkspaceArchive/></SettingsPage>
        </DialogContent>
      </Dialog>
      <KeyboardGuide route={route} split={split} open={guideOpen} onOpenChange={showGuide}/>
    </div></ItemWorkspace></BuildHistory></LabProvider>
  );
}
