import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { History, Undo2, Redo2, GitFork } from '@/components/ui/icons';
import { useLab } from '../intelligence/lab';
import { poe2BuildStorageKey } from '../platform';
import { recordBuild, type Revision, type Timeline } from './history';

type HistoryApi = Timeline & { go: (index: number) => void };
const Context = createContext<HistoryApi | null>(null);
export const useHistory = () => useContext(Context)!;

export function BuildHistory({ children }: { children: ReactNode }) {
  const { id, build, replace, entries } = useLab();
  const timelines = useRef(new Map<string, Timeline>());
  const pending = useRef<{ id: string; revision: Revision } | null>(null);
  const [timeline, setTimeline] = useState(() => recordBuild(undefined, build));
  const [external, reset] = useState(0);
  useEffect(() => {
    function storage(event: StorageEvent) {
      if (event.key === null || event.key === poe2BuildStorageKey || event.key === 'poe-companion.poe2.lab.v1') {
        // Never offer an undo across a save made in another window.
        timelines.current.clear();
        pending.current = null;
        reset(value => value + 1);
      }
    }
    window.addEventListener('storage', storage);
    return () => window.removeEventListener('storage', storage);
  }, []);
  useLayoutEffect(() => {
    const map = timelines.current;
    const next = recordBuild(map.get(id), build, pending.current?.id === id ? pending.current.revision : undefined);
    pending.current = null;
    for (const key of map.keys()) if (!entries.some(entry => entry.id === key)) map.delete(key);
    map.delete(id);
    map.set(id, next);
    if (map.size > 6) map.delete(map.keys().next().value!);
    setTimeline(next);
  }, [id, build, entries, external]);
  function go(index: number) {
    const revision = timeline.revisions[index];
    if (!revision || index === timeline.cursor || timeline !== timelines.current.get(id)) return;
    pending.current = { id, revision };
    replace(revision.build);
  }
  return <Context.Provider value={{ ...timeline, go }}>{children}</Context.Provider>;
}

export function HistoryControls() {
  const { revisions, cursor, go } = useHistory();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const lab = useLab();
  const name = lab.entries.find(entry => entry.id === lab.id)?.name;
  return <div className="build-history" role="group" aria-label="Build history">
    {revisions.length > 1 && <>
    <Button variant="ghost" size="icon-sm" aria-label="Undo build edit" disabled={!cursor}
      title={cursor ? 'Undo ' + revisions[cursor].label : 'No build edits yet'} onClick={() => go(cursor - 1)}>
      <Undo2 size={16}/>
    </Button>
    <Button variant="ghost" size="icon-sm" aria-label="Redo build edit" disabled={cursor === revisions.length - 1}
      title={cursor < revisions.length - 1 ? 'Redo ' + revisions[cursor + 1].label : 'No edits to redo'} onClick={() => go(cursor + 1)}><Redo2 size={16}/></Button>
    </>}
    <Button variant="ghost" size="icon-sm" aria-label="Open build history" title="Build history"
      onClick={() => { setError(''); setOpen(true); }}><History size={16}/></Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="revision-dialog">
        <DialogHeader>
          <DialogTitle>Build history</DialogTitle>
          <DialogDescription>{name} · This session</DialogDescription>
        </DialogHeader>
        {(error || lab.warning) && <p role="alert">{error || lab.warning}</p>}
        {revisions.length === 1 ? <p className="revision-hint">No build edits yet. Crafting has its own undo.</p> :
          <p className="revision-hint">Rewind changes the active build. Fork a revision to keep both.</p>}
        <ol>{revisions.map((revision, index) => <li key={index} aria-current={index === cursor ? 'step' : undefined}>
          <time dateTime={new Date(revision.time).toISOString()}>
            {new Date(revision.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </time>
          <strong>{revision.label}</strong>
          {index === cursor ? <span className="current-revision">Current</span> :
            <Button variant="outline" size="sm" onClick={() => go(index)}>
              {index < cursor ? 'Rewind' : 'Forward'}
            </Button>}
          <Button variant="ghost" size="icon-sm" title="Copy as new variant" aria-label={'Copy ' + revision.label + ' as new variant'}
            onClick={() => {
              try {
                setError('');
                if (lab.create((name + ' · ' + revision.label).slice(0, 200), revision.build)) setOpen(false);
              }
              catch (reason) { setError(String(reason)); }
            }}><GitFork size={15}/></Button>
        </li>).reverse()}</ol>
      </DialogContent>
    </Dialog>
  </div>;
}
