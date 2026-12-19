import { Activity, Component, type ErrorInfo, type ReactNode, useEffect, useState } from 'react';
import { readGame, saveGame, type Game } from './features/poe2/platform';
import { LabProvider } from './features/poe2/intelligence/lab';
import { ItemWorkspace } from './features/poe2/ItemWorkspace';
import { Discovery } from './features/poe2/Discovery';
import { BuildTransfer } from './features/poe2/BuildTransfer';
import { Poe2Workspace } from './features/poe2/Workspace';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/panel';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { CompendiumIcon, SkillTreeIcon, CraftingIcon, ItemLibraryIcon, SettingsIcon, SkillsIcon, TheorycraftingIcon, CharacterIcon, SidebarCollapseIcon, SidebarExpandIcon } from '@/components/ui/icons';
import { readAurora, auroraStorageKey, type AuroraChoice } from '@/adapters/aurora';
import { applyAppearance } from '@/adapters/appearance';
import CharacterPage from '@/features/character/CharacterPage';
import { LiquidGlassLayer } from '@/components/ui/LiquidGlassLayer';
import auroraEmerald from '@/features/character/aurora-emerald.png';
import auroraViolet from '@/features/character/aurora-violet.png';
import auroraRoseGold from '@/features/character/aurora-rosegold.png';
import SkillsPage from '@/features/skills/SkillsPage';
import CompendiumPage from '@/features/compendium/CompendiumPage';
import SettingsPage from '@/features/settings/SettingsPage';
import CraftingPage from '@/features/crafting/CraftingPage';
import ItemsPage from '@/features/items/ItemsPage';
import TreePage from '@/features/tree/TreePage';
import TheorycraftingPage from '@/features/theorycrafting/TheorycraftingPage';
export const routes = [ ['character','Character',CharacterIcon],['crafting','Crafting',CraftingIcon],['tree','Skill tree',SkillTreeIcon],['skills','Skills',SkillsIcon],['theorycrafting','Theorycrafting',TheorycraftingIcon],['items','Item library',ItemLibraryIcon],['compendium','Compendium',CompendiumIcon],['settings','Settings',SettingsIcon] ] as const;
export type Route = typeof routes[number][0];
const readRoute = (): Route => {const requested=location.hash.slice(1)||new URLSearchParams(location.search).get('screen');return routes.find(([id]) => id === (requested==='catalog'?'items':requested))?.[0] || 'character';};
const auroraArt={emerald:auroraEmerald,violet:auroraViolet,rosegold:auroraRoseGold} as const;
class FeatureBoundary extends Component<{children:ReactNode}, {error:string}> {
  state = {error:''};
  static getDerivedStateFromError(error:Error) { return {error:error.message}; }
  componentDidCatch(error:Error, info:ErrorInfo) { console.error(error,info); }
  render() { return this.state.error ? <Panel title="This view could not load"><p role="alert">{this.state.error}</p><Button onClick={()=>this.setState({error:''})}>Try again</Button></Panel> : this.props.children; }
}
function LegacyWorkspace({route, active}: {route: Route; active: boolean}) {
  return <>
    <div hidden={route!=='character'}><FeatureBoundary><CharacterPage active={active && route==='character'}/></FeatureBoundary></div>
    <div hidden={route!=='crafting'}><FeatureBoundary><CraftingPage/></FeatureBoundary></div>
    <div hidden={route!=='skills'}><FeatureBoundary><SkillsPage/></FeatureBoundary></div>
    <div hidden={route!=='theorycrafting'}><FeatureBoundary><TheorycraftingPage/></FeatureBoundary></div>
    <div hidden={route!=='items'}><FeatureBoundary><ItemsPage/></FeatureBoundary></div>
    <div hidden={route!=='compendium'}><FeatureBoundary><CompendiumPage/></FeatureBoundary></div>
    <div hidden={route!=='tree'}><FeatureBoundary><TreePage active={active && route==='tree'}/></FeatureBoundary></div>
  </>
}
const games = {
  poe1: { label: 'PoE1', version: '3.29' },
  poe2: { label: 'PoE2', version: '1.0.0' },
} as const;

function lastRoute(game: Game): Route {
  try {
    const id = sessionStorage.getItem('poe-companion.route.v1.' + game);
    return routes.find(([key]) => key === id && key !== 'settings')?.[0] ?? 'character';
  } catch {
    return 'character';
  }
}

function GameSwitch({ game, onChange }: { game: Game; onChange: (next: Game) => void }) {
  return (
    <div className="game-switch" role="group" aria-label="Game workspace">
      {(['poe1', 'poe2'] as const).map(id => (
        <button type="button" key={id} aria-pressed={id === game}
          title={games[id].label + ' · ' + games[id].version} onClick={() => onChange(id)}>
          {games[id].label}
        </button>
      ))}
    </div>
  );
}

export function App() {
  const [game, setGame] = useState<Game>(readGame);
  const [saveWarning, setSaveWarning] = useState('');
  useEffect(() => {
    const changed = (event: Event) => {
      const { game: owner, warning, source } = (event as CustomEvent).detail;
      if (owner === game && source === 'local') setSaveWarning(warning);
    };
    document.addEventListener('poe-companion:build-change', changed);
    return () => document.removeEventListener('poe-companion:build-change', changed);
  }, [game]);
  const [routesByGame, setRoutes] = useState<Partial<Record<Game, Route>>>(() => ({
    [game]: readRoute() === 'settings' || (!location.hash && !location.search)
      ? lastRoute(game) : readRoute(),
  }));
  const route = routesByGame[game] ?? 'character';
  const [settingsOpen, setSettingsOpen] = useState(() => readRoute() === 'settings');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('poe-companion-sidebar-collapsed') === 'true'; }
    catch { return false; }
  });
  const [aurora, setAurora] = useState<AuroraChoice>(readAurora);

  function switchGame(next: Game) {
    if (next === game) return;
    const destination = routesByGame[next] ?? lastRoute(next);
    history.replaceState(history.state, '', '#' + destination);
    setRoutes(current => ({...current, [next]: destination}));
    setSaveWarning(saveGame(next));
    setGame(next);
  }

  useEffect(() => {
    applyAppearance();
    const sync = () => applyAppearance();
    const syncAurora = () => setAurora(readAurora());
    const storage = (event: StorageEvent) => {
      sync();
      if (!event.key || event.key === auroraStorageKey) syncAurora();
    };
    window.addEventListener('storage', storage);
    window.addEventListener('appearance:change', sync);
    window.addEventListener('aurora:change', syncAurora);
    return () => {
      window.removeEventListener('storage', storage);
      window.removeEventListener('appearance:change', sync);
      window.removeEventListener('aurora:change', syncAurora);
    };
  }, []);

  useEffect(() => {
    const hash = () => {
      const next = readRoute();
      if (next === 'settings') setSettingsOpen(true);
      else setRoutes(current => ({...current, [game]: next}));
    };
    window.addEventListener('hashchange', hash);
    return () => window.removeEventListener('hashchange', hash);
  }, [game]);

  useEffect(() => {
    try { sessionStorage.setItem('poe-companion.route.v1.' + game, route); } catch {}
    if (game === 'poe1') {
      const panelId = route === 'items' ? 'catalogPanel' : route + 'Panel';
      document.dispatchEvent(new CustomEvent('workspace:change', {detail: {panelId}}));
    }
  }, [game, route]);

  return (
    <LabProvider><ItemWorkspace enabled={game === 'poe2'}><div className="app-shell" data-game={game} data-route={route}
      data-sidebar-collapsed={sidebarCollapsed} data-aurora={aurora}
      style={{ backgroundImage: 'url(' + auroraArt[aurora] + ')' }}>
      <a className="skip-link" href="#workspace-content">Skip to content</a>
      <aside className="app-sidebar">
        <LiquidGlassLayer borderRadius={0}/>
        <header>
          <div>
            <span className="eyebrow">PATH OF EXILE {game === 'poe1' ? 1 : 2} · {games[game].version}</span>
            <strong>Exile companion</strong>
          </div>
          <GameSwitch game={game} onChange={switchGame}/>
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
          {routes.map(([id,label,Icon]) => (
            <Button key={id} variant="ghost" className="nav-item" title={sidebarCollapsed ? label : undefined}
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
        {game==='poe2'&&<Discovery compact={sidebarCollapsed}/>}
        <p className="sidebar-note"><span className="connection-dot"/>
          <span className="sidebar-note-label">Personal workspace<small>Stored on this device</small></span>
        </p>
      </aside>
      <div className="workspace">
        <main id="workspace-content" className="workspace-content" tabIndex={-1}>
          {saveWarning && <p className="save-warning" role="status">{saveWarning}</p>}
          {routesByGame.poe1 && (
            <Activity mode={game === 'poe1' ? 'visible' : 'hidden'}>
              <LegacyWorkspace route={routesByGame.poe1} active={game === 'poe1'}/>
            </Activity>
          )}
          {routesByGame.poe2 && (
            <Activity mode={game === 'poe2' ? 'visible' : 'hidden'}>
              <Poe2Workspace route={routesByGame.poe2} Boundary={FeatureBoundary}/>
            </Activity>
          )}
        </main>
      </div>
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent variant="settings" className="settings-dialog">
          <DialogHeader>
            <DialogTitle>Settings</DialogTitle>
            <DialogDescription>Appearance is shared. Character and build saves are separate for each game.</DialogDescription>
          </DialogHeader>
          <SettingsPage>{game === 'poe2' && <BuildTransfer/>}</SettingsPage>
        </DialogContent>
      </Dialog>
    </div></ItemWorkspace></LabProvider>
  );
}
