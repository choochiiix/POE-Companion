import { ItemWorkspace } from './ItemWorkspace';
import './item-workspace.css';
import { lazy, Suspense, type ComponentType, type ReactNode, useState } from 'react';
import type { Route } from '@/App';
import { mergePoe2Build, type Props } from './platform';
import { useLab } from './intelligence/lab';
import { SpringSelect } from '@/components/ui/spring-select';

const pages = {
  character: lazy(() => import('./Character')),
  crafting: lazy(() => import('./Crafting')),
  tree: lazy(() => import('./Tree')),
  skills: lazy(() => import('./Skills')),
  theorycrafting: lazy(() => import('./Theorycrafting')),
  items: lazy(() => import('./Items')),
  compendium: lazy(() => import('./Compendium')),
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

export function Poe2Workspace({ route, Boundary }: {
  route: Route;
  Boundary: ComponentType<{ children: ReactNode }>;
}) {
  const { build, id, entries, replace, select, warning } = useLab();
  const patch = (changes: Props['build']) => replace(mergePoe2Build(build, changes));
  return (
    <ItemWorkspace><div className="poe2-workspace">
      <div className="poe2-active-build" aria-label="Active PoE2 build">
        <span>Active build</span>
        <SpringSelect value={id} onChange={event => select(event.target.value)} aria-label="Select active build">
          {entries.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </SpringSelect>
        {warning && <span role="status">{warning}</span>}
      </div>
      {(Object.keys(pages) as PageId[]).map(id => (
        <div key={id} hidden={route !== id}>
          <Boundary>
            <Page id={id} active={route === id} build={build} patch={patch}/>
          </Boundary>
        </div>
      ))}
    </div></ItemWorkspace>
  );
}
