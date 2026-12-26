import './item-workspace.css';
import { lazy, Suspense, type ComponentType, type ReactNode, useState } from 'react';
import type { Route } from '@/App';
import { LocalTradeReview } from './market/LocalTradeReview';
import { InteractionChecks } from './discovery/InteractionChecks';
import { mergePoe2Build, poe2Patch, type Props } from './platform';
import { useLab } from './intelligence/lab';
import { RailPortrait } from './studio/Rail';
import { SpringSelect } from '@/components/ui/spring-select';

const pages = {
  studio: lazy(() => import('./studio/Studio')),
  notes: lazy(() => import('./notes/Notes')),
  canvas: lazy(() => import('./canvas/Canvas')),
  filters: lazy(() => import('./filter-studio/LootFilterStudio')),
  character: lazy(() => import('./Character')),
  crafting: lazy(() => import('./Crafting')),
  tree: lazy(() => import('./Tree')),
  skills: lazy(() => import('./Skills')),
  theorycrafting: lazy(() => import('./Theorycrafting')),
  items: lazy(() => import('./Items')),
  compendium: lazy(() => import('./Compendium')),
  market: lazy(() => import('./market/Market')),
} satisfies Record<Exclude<Route, 'settings'>, ComponentType<Props>>;

type PageId = keyof typeof pages;

function Page({ id, active, ...props }: Props & { id: PageId }) {
  // Avoid opening every catalog on first visit. Once opened, preserve drafts and history.
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  if (!visited && !active) return null;
  const View = pages[id];
  return (
    <div className="poe2-page" data-page={id} hidden={!active}>
      <Suspense fallback={<p role="status">Opening workspace…</p>}>
        <View {...props} active={active}/>
      </Suspense>
    </div>
  );
}

export function ActiveBuild() {
  const { id, entries, select, build } = useLab();
  return (
    <>
    <small className="active-snapshot" title="Pinned game data · Independent engine · Partial coverage">{poe2Patch}</small>
    <div className="utility-build poe2-active-build" aria-label="Active PoE2 build">
      <RailPortrait build={build} showIdentity/>
      <SpringSelect value={id} onChange={event => select(event.target.value)}
        title={entries.find(entry => entry.id === id)?.name} aria-label="Select active build">
        {entries.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </SpringSelect>
    </div>
    </>
  );
}

export function Poe2Workspace({ route, split, Boundary }: {
  route: Route;
  split: PageId | null;
  Boundary: ComponentType<{ children: ReactNode }>;
}) {
  const { build, replace, warning, id: buildId } = useLab();
  const patch = (changes: Props['build']) => replace(mergePoe2Build(build, changes));
  return (
    <div className="poe2-workspace">
      {window.companionTrade && <LocalTradeReview/>}
      <InteractionChecks build={build} buildId={buildId}/>
      {warning && <p className="save-warning" role="status">{warning}</p>}
      {(Object.keys(pages) as PageId[]).map(id => (
        <div key={id} data-pane={split === id ? 'right' : 'left'} hidden={route !== id && split !== id}>
          <Boundary>
            <Page id={id} active={route === id || split === id} build={build} patch={patch}/>
          </Boundary>
        </div>
      ))}
    </div>
  );
}
