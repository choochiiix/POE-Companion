import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Check, Compass, GitFork, SkillTreeIcon } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { loadPoe2TreeAssets, type Poe2SpriteLookup } from '../tree-assets';
import { recordSourceLabel } from '../theory-data';
import { labels } from './library-model';
import { localArt } from './source-card-model';
import { canExpand, expansionCard, expansionRows, filterExpansion, type ExpansionRow } from './expand-model';
import { maxCards, maxEdges, type Board, type BoardNode, type CardRef, type Kind, type Sources } from './types';
import './expand.css';

type Props = { node: BoardNode; board: Board; data: Sources; onAdd: (cards: CardRef[]) => void };
let passiveAtlas: Promise<Poe2SpriteLookup> | undefined;

function ExpansionArt({ row, sprites }: { row: ExpansionRow; sprites?: Poe2SpriteLookup }) {
  if (row.kind === 'skill' || row.kind === 'support' || row.kind === 'unique' || row.kind === 'base') {
    return <Artwork name={row.title} src={localArt(row.icon)} kind={row.kind === 'skill' || row.kind === 'support' ? row.kind : 'item'} />;
  }
  if (row.kind === 'passive' && row.passiveIcon) {
    const sprite = sprites?.('skills', (row.passiveType ?? 'normal') + 'Active:' + row.passiveIcon) ?? sprites?.('skills', 'normalActive:' + row.passiveIcon);
    if (sprite) return <svg className="canvas-expand-passive-art" aria-hidden="true"
      viewBox={[sprite.rect.x, sprite.rect.y, sprite.rect.w, sprite.rect.h].join(' ')}>
      <image href={sprite.image.src} width={sprite.image.naturalWidth} height={sprite.image.naturalHeight} />
    </svg>;
  }
  const Icon = row.kind === 'passive' ? SkillTreeIcon : Compass;
  return <span className="canvas-expand-symbol"><Icon aria-hidden="true" /></span>;
}

function ExpansionDialog({ node, board, data, onAdd }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query);
  const [kind, setKind] = useState<'all' | Kind>('all');
  const [limit, setLimit] = useState(24);
  const [selection, setSelection] = useState<string[]>([]);
  const [sprites, setSprites] = useState<Poe2SpriteLookup>();
  const [includeExisting, setIncludeExisting] = useState(false);
  const rows = useMemo(() => open ? expansionRows(node, board, data) : [], [open, node, board, data]);
  const available = rows.filter(row => !row.alreadyOnBoard);
  const capacity = Math.max(0, Math.min(6, maxCards - board.nodes.length, maxEdges - board.edges.length));
  const filtered = useMemo(() => filterExpansion(includeExisting ? rows : available, search, kind), [rows, available, search, kind, includeExisting]);
  const displayed = filtered.slice(0, limit);
  const kinds = [...new Set(rows.map(row => row.kind))];
  const selected = selection.filter(key => available.some(row => row.key === key)).slice(0, capacity);
  const needPassiveArt = displayed.some(row => row.kind === 'passive');
  useEffect(() => {
    if (!open || !needPassiveArt || sprites) return;
    let live = true;
    passiveAtlas ??= loadPoe2TreeAssets(['skills']);
    passiveAtlas.then(value => { if (live) setSprites(() => value); });
    return () => { live = false; };
  }, [open, needPassiveArt, sprites]);

  function close(next: boolean) {
    setOpen(next);
    if (next) { setQuery(''); setKind('all'); setLimit(24); setSelection([]); setIncludeExisting(false); }
  }

  function toggle(row: ExpansionRow) {
    if (row.alreadyOnBoard) return;
    if (selected.includes(row.key)) setSelection(selected.filter(key => key !== row.key));
    else if (selected.length < capacity) setSelection([...selected, row.key]);
  }

  return <Dialog open={open} onOpenChange={close}>
    <DialogTrigger asChild><Button variant="outline" size="sm"><GitFork aria-hidden="true" size={15} /> Explore connections</Button></DialogTrigger>
    <DialogContent className="canvas-expand-dialog">
      <DialogHeader>
        <DialogTitle>Explore connections · {node.title}</DialogTitle>
        <DialogDescription>Browse documented adjacent source records. Select up to six new cards to connect to this source.</DialogDescription>
      </DialogHeader>
      <div className="canvas-expand-toolbar">
        <label>Search connected records<Input type="search" autoFocus value={query} onChange={event => { setQuery(event.target.value); setLimit(24); }}
          placeholder="Name, source effect, condition or ID" /></label>
        <label><input type="checkbox" checked={includeExisting} onChange={event => { setIncludeExisting(event.target.checked); setLimit(24); }} /> Include existing cards</label>
      </div>
      <div className="canvas-expand-filters" role="group" aria-label="Connection source type">
        <Button size="sm" variant={kind === 'all' ? 'secondary' : 'ghost'} aria-pressed={kind === 'all'} onClick={() => { setKind('all'); setLimit(24); }}>All · {(includeExisting ? rows : available).length}</Button>
        {kinds.map(value => <Button key={value} size="sm" variant={kind === value ? 'secondary' : 'ghost'} aria-pressed={kind === value} onClick={() => { setKind(value); setLimit(24); }}>
          {labels[value]} · {(includeExisting ? rows : available).filter(row => row.kind === value).length}
        </Button>)}
      </div>
      <div className="canvas-expand-count" role="status">{filtered.length} connections · {displayed.length} shown · {selected.length}/{capacity} selected</div>
      {!!data.issues.length && <p className="canvas-expand-notice">Local reference coverage is incomplete. Results reflect available data.</p>}
      {capacity === 0 && <p className="canvas-expand-notice">The canvas has reached its card or connection limit.</p>}
      <div className="canvas-expand-gallery">
        {displayed.map(row => {
          const checked = selected.includes(row.key);
          const disabled = row.alreadyOnBoard || (!checked && selected.length >= capacity);
          return <article className="canvas-expand-card" key={row.key} data-selected={checked}>
            <header>
              <ExpansionArt row={row} sprites={sprites} />
              <div><small>{labels[row.kind]}</small><h3>{row.title}</h3></div>
            </header>
            <p>{row.evidence.explanation}</p>
            {!!row.evidence.conditions?.length && <ul className="canvas-expand-conditions">
              {row.evidence.conditions.map((line, index) => <li key={index}>{line}</li>)}
            </ul>}
            <details className="poe2-reference-source"><summary>Relationship evidence</summary>
              {row.evidence.details?.map((line, index) => <p key={index}>{line}</p>)}
              {row.evidence.sources?.map((source, index) => <p key={index}>{recordSourceLabel(source)}</p>)}
              {row.summary && <p>{row.summary}</p>}
              <small>{row.sourceId}</small>
            </details>
            <Button size="sm" variant={checked ? 'secondary' : 'outline'} disabled={disabled} aria-pressed={checked}
              aria-label={row.alreadyOnBoard ? row.title + ' already on canvas' : (checked ? 'Deselect ' : 'Select ') + row.title}
              onClick={() => toggle(row)}>{checked && <Check aria-hidden="true" size={14} />}{row.alreadyOnBoard ? 'Already on canvas' : checked ? 'Selected' : 'Select card'}</Button>
          </article>;
        })}
        {!displayed.length && <p className="canvas-expand-notice">{rows.length ? 'No new connections match these filters.' : 'No documented adjacent records were found for this source.'}</p>}
      </div>
      <footer className="canvas-expand-footer">
        {filtered.length > limit && <Button variant="outline" size="sm" onClick={() => setLimit(value => value + 24)}>Show more ({filtered.length - limit})</Button>}
        <Button variant="ghost" size="sm" onClick={() => setSelection([])} disabled={!selected.length}>Clear selection</Button>
        <Button size="sm" disabled={!selected.length} onClick={() => {
          onAdd(selected.flatMap(key => {
            const row = available.find(value => value.key === key);
            return row ? [expansionCard(row)] : [];
          }));
          setOpen(false);
        }}>Add {selected.length} connected card{selected.length !== 1 ? 's' : ''}</Button>
      </footer>
    </DialogContent>
  </Dialog>;
}

export function Expand(props: Props) {
  if (!canExpand(props.node.kind)) return null;
  return <ExpansionDialog key={props.node.id} {...props} />;
}
