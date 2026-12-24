import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { CharacterIcon, Compass, Plus, SearchIcon, SkillTreeIcon } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { useLab } from '../intelligence/lab';
import { loadPoe2TreeAssets, type Poe2SpriteLookup } from '../tree-assets';
import { labels, libraryKinds, libraryRows, searchLibrary, type LibraryRow } from './library-model';
import type { CardRef, Kind, Sources } from './types';
import { localArt } from './source-card-model';
import './library.css';

let passiveArtwork: Promise<Poe2SpriteLookup> | undefined;

function CardArtwork({ row, sprites }: { row: LibraryRow; sprites?: Poe2SpriteLookup }) {
  if (row.kind === 'skill' || row.kind === 'support' || row.kind === 'base' || row.kind === 'unique') {
    return <Artwork name={row.title} src={localArt(row.icon)} kind={row.kind === 'skill' || row.kind === 'support' ? row.kind : 'item'}/>;
  }
  if (row.kind === 'passive' && row.passiveIcon) {
    const sprite = sprites?.('skills', (row.passiveType ?? 'normal') + 'Active:' + row.passiveIcon) ??
      sprites?.('skills', 'normalActive:' + row.passiveIcon);
    if (sprite) {
      const scale = 36 / Math.max(sprite.rect.w, sprite.rect.h);
      return <span className="canvas-library-passive-art" aria-hidden style={{
        width: sprite.rect.w * scale, height: sprite.rect.h * scale,
        backgroundImage: 'url("/poe2/tree/assets/skills.webp")',
        backgroundSize: sprite.image.naturalWidth * scale + 'px ' + sprite.image.naturalHeight * scale + 'px',
        backgroundPosition: -sprite.rect.x * scale + 'px ' + -sprite.rect.y * scale + 'px',
      }} />;
    }
  }
  const Icon = row.kind === 'passive' ? SkillTreeIcon : row.kind === 'build' ? CharacterIcon : Compass;
  return <span className="canvas-library-symbol"><Icon size={24} aria-hidden /></span>;
}

export function Library({ data, onAdd }: { data: Sources; onAdd: (card: CardRef) => void }) {
  const lab = useLab();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [filter, setFilter] = useState<'all' | Kind>('all');
  const [limit, setLimit] = useState(48);
  const [added, setAdded] = useState('');
  const [sprites, setSprites] = useState<Poe2SpriteLookup>();
  const input = useRef<HTMLInputElement>(null);
  const rows = useMemo(() => open ? libraryRows(data, [...lab.entries, ...lab.checkpointEntries]) : [], [open, data, lab.entries, lab.checkpointEntries]);
  const results = useMemo(() => searchLibrary(rows, deferredQuery, filter), [rows, deferredQuery, filter]);
  const displayed = results.slice(0, limit);
  const needsPassiveArt = displayed.some(row => row.kind === 'passive');
  const counts = useMemo(() => new Map(libraryKinds.map(kind => [kind, rows.filter(row => row.kind === kind).length])), [rows]);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open || !needsPassiveArt || sprites) return;
    let live = true;
    passiveArtwork ??= loadPoe2TreeAssets(['skills']);
    passiveArtwork.then(value => { if (live) setSprites(() => value); }).catch(() => { passiveArtwork = undefined; });
    return () => { live = false; };
  }, [open, needsPassiveArt, sprites]);

  function add(row: LibraryRow) {
    onAdd({ kind: row.kind, sourceId: row.sourceId, title: row.title });
    setAdded(row.title);
  }

  return <Dialog open={open} onOpenChange={next => { setOpen(next); if (next) setAdded(''); }}>
    <DialogTrigger asChild><Button size="sm" variant="outline"><Plus size={16} aria-hidden /> Add card</Button></DialogTrigger>
    <DialogContent className="canvas-library-dialog">
      <DialogHeader>
        <DialogTitle>Add cards to canvas</DialogTitle>
        <DialogDescription>Choose local source records. The gallery stays open as you add cards.</DialogDescription>
      </DialogHeader>
      <div className="canvas-library-search">
        <SearchIcon size={19} aria-hidden />
        <Input ref={input} autoFocus type="search" aria-label="Search canvas card library" value={query} placeholder="Search names, effects, tags, IDs or builds"
          onChange={event => { setQuery(event.target.value); setLimit(48); }}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              const first = searchLibrary(rows, query, filter)[0];
              if (first) add(first);
            }
          }} />
      </div>
      <div className="canvas-library-filters" role="group" aria-label="Canvas card type">
        <Button size="sm" variant={filter === 'all' ? 'secondary' : 'ghost'} aria-pressed={filter === 'all'} onClick={() => { setFilter('all'); setLimit(48); }}>All sources</Button>
        {libraryKinds.map(kind => <Button key={kind} size="sm" variant={filter === kind ? 'secondary' : 'ghost'}
          aria-pressed={filter === kind} onClick={() => { setFilter(kind); setLimit(48); }}>
          {labels[kind]} <small>{counts.get(kind) ?? 0}</small>
        </Button>)}
      </div>
      <div className="canvas-library-status"><span role="status">{Math.min(limit, results.length)} of {results.length.toLocaleString()} results</span>{added && <span role="status">Latest selection: {added}</span>}</div>
      {data.issues.length > 0 && <p className="canvas-library-notice">Unavailable local slices: {data.issues.join(' · ')}</p>}
      <div className="canvas-library-grid" aria-label="Source card gallery">
        {displayed.map(row => <article className="canvas-library-row" key={row.key} data-kind={row.kind}>
          <header><CardArtwork row={row} sprites={sprites}/><div><small>{labels[row.kind]}</small><h3>{row.title}</h3></div></header>
          <p>{row.summary || 'Source text unavailable.'}</p>
          {!!row.tags.length && <div className="canvas-library-tags">{row.tags.slice(0, 4).map((tag, index) => <span key={index}>{tag}</span>)}</div>}
          <Button size="sm" variant="outline" aria-label={'Add ' + row.title + ' to canvas'} onClick={() => add(row)}><Plus size={14} aria-hidden /> Add card</Button>
        </article>)}
        {!displayed.length && <p className="canvas-library-notice">No matching source records.</p>}
      </div>
      <footer className="canvas-library-footer">
        {results.length > limit && <Button size="sm" variant="outline" onClick={() => setLimit(value => value + 48)}>Show more</Button>}
        <Button size="sm" onClick={() => setOpen(false)}>Done</Button>
      </footer>
    </DialogContent>
  </Dialog>;
}
