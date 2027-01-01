import './item-workspace.css';
import { lazy, Suspense, type ComponentType, type ReactNode, useState } from 'react';
import type { Route } from '@/App';
import { LocalTradeReview } from './market/LocalTradeReview';
import { mergePoe2Build, type Props } from './platform';
import { useLab } from './intelligence/lab';

const pages = {
  studio: lazy(() => import('./studio/Studio')),
  notes: lazy(() => import('./notes/Notes')),
  canvas: lazy(() => import('./canvas/Canvas')),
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

export function Poe2Workspace({ route, split, Boundary }: {
  route: Route;
  split: PageId | null;
  Boundary: ComponentType<{ children: ReactNode }>;
}) {
  const { build, replace, warning } = useLab();
  const patch = (changes: Props['build']) => replace(mergePoe2Build(build, changes));
  return (
    <div className="poe2-workspace">
      {window.companionTrade && <LocalTradeReview/>}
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
