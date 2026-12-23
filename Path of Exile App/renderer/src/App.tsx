import { Component, type ErrorInfo, type ReactNode, useEffect, useState, useSyncExternalStore } from 'react';
import { LabProvider } from './features/poe2/intelligence/lab';
import { ItemWorkspace } from './features/poe2/ItemWorkspace';
import { Discovery } from './features/poe2/Discovery';
import { BuildTransfer } from './features/poe2/BuildTransfer';
import { ActiveBuild, Poe2Workspace } from './features/poe2/Workspace';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/panel';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { BrandIcon, ChevronRight, CompendiumIcon, SkillTreeIcon, CraftingIcon, ItemLibraryIcon, SettingsIcon, SkillsIcon, TheorycraftingIcon, CharacterIcon, MarketIcon, SidebarCollapseIcon, SidebarExpandIcon } from '@/components/ui/icons';
import { getAppearanceStatus, subscribeAppearance } from '@/adapters/appearance';
import SettingsPage from '@/features/settings/SettingsPage';

export const routes = [
  ['character', 'Character', CharacterIcon],
  ['crafting', 'Crafting', CraftingIcon],
  ['tree', 'Skill tree', SkillTreeIcon],
  ['skills', 'Skills', SkillsIcon],
  ['theorycrafting', 'Theorycrafting', TheorycraftingIcon],
  ['items', 'Item library', ItemLibraryIcon],
  ['compendium', 'Compendium', CompendiumIcon],
  ['market', 'Market', MarketIcon],
  ['settings', 'Settings', SettingsIcon],
] as const;
export type Route = typeof routes[number][0];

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
    return routes.find(([key]) => key === id && key !== 'settings')?.[0] ?? 'character';
  } catch {
    return 'character';
  }
}

export function App() {
  const [saveWarning, setSaveWarning] = useState('');
  const [route, setRoute] = useState<Route>(() =>
    readRoute() === 'settings' || (!location.hash && !location.search) ? lastRoute() : readRoute(),
  );
  const [settingsOpen, setSettingsOpen] = useState(() => readRoute() === 'settings');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('poe-companion-sidebar-collapsed') === 'true'; }
    catch { return false; }
  });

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
      if (next !== 'settings') setRoute(next);
    };
    window.addEventListener('hashchange', hash);
    return () => window.removeEventListener('hashchange', hash);
  }, []);

  useEffect(() => {
    try { sessionStorage.setItem('poe-companion.route.v1.poe2', route); } catch {}
  }, [route]);

  return (
    <LabProvider><ItemWorkspace enabled><div className="app-shell" data-game="poe2" data-route={route}
      data-sidebar-collapsed={sidebarCollapsed}>
      <a className="skip-link" href="#workspace-content" onClick={event => { event.preventDefault(); document.getElementById('workspace-content')?.focus(); }}>Skip to content</a>
      <aside className="app-sidebar">
        <header>
          <strong className="app-brand"><BrandIcon size={23} strokeWidth={3} aria-hidden />Exile Companion</strong>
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
        <nav aria-label="App sections">
          {routes.map(([id, label, Icon]) => (
            <Button key={id} variant="ghost" className="nav-item" title={label} data-section={id}
              aria-label={label} aria-current={route === id ? 'page' : undefined}
              onClick={() => {
                if (id === 'settings') setSettingsOpen(true);
                else location.hash = id;
              }}>
              <span aria-hidden="true"><Icon size={16} strokeWidth={1.8}/></span>
              <span className="nav-label">{label}</span>
            </Button>
          ))}
        </nav>

        <p className="sidebar-note"><span className="connection-dot"/>
          <span className="sidebar-note-label">Local workspace</span>
        </p>
      </aside>
      <div className="workspace">
        <header className="utility-bar">
          <div className="workspace-path">
            <span>PoE2 · 1.0.0</span>
            <ChevronRight size={14} aria-hidden />
            <strong>{routes.find(([key]) => key === route)?.[1]}</strong>
          </div>
          <><Discovery /><ActiveBuild /></>
        </header>
        <main id="workspace-content" className="workspace-content" tabIndex={-1}>
          {appearanceWarning && <p className="save-warning" role="status">{appearanceWarning}</p>}
          {saveWarning && <p className="save-warning" role="status">{saveWarning}</p>}
          <Poe2Workspace route={route} Boundary={FeatureBoundary}/>
        </main>
      </div>
      <Dialog open={settingsOpen} onOpenChange={open => {
        setSettingsOpen(open);
        if (!open && readRoute() === 'settings') history.replaceState(history.state, '', '#' + route);
      }}>
        <DialogContent variant="settings" className="settings-dialog">
          <DialogHeader>
            <DialogTitle>Settings</DialogTitle>
            <DialogDescription>Appearance and display preferences for the PoE2 workspace.</DialogDescription>
          </DialogHeader>
          <SettingsPage><BuildTransfer/></SettingsPage>
        </DialogContent>
      </Dialog>
    </div></ItemWorkspace></LabProvider>
  );
}
