import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { ArrowRight, BookOpenText, CharacterIcon, Coins, FileText, Hash, Link2, Network, SearchIcon, Sparkles, Star, Waypoints } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import type { Sources } from '../canvas/types';
import type { BuildEntry } from '../canvas/source-card-model';
import { useLab } from '../intelligence/lab';
import { loadPoe2TreeAssets, type Poe2SpriteLookup } from '../tree-assets';
import { resolveInline, useCurrencyReference } from './inline-source';
import { filters, kindLabel, type PickerFilter } from './picker-model';
import { buildConstellation, filterConstellation, sharedWithReferences, type ReferenceNode, type SharedNode } from './constellation-model';
import type { Note, NoteLink } from './types';
import './constellation.css';

interface Props {
  note: Note;
  notes: Note[];
  data: Sources;
  onOpen: (id: string) => void;
  onSelect: (link: NoteLink) => void;
}

const initialLimit = 7;
const pageSize = 7;
const graphLimit = 28;
const columns = [15.5, 50, 84.5];
const step = 82;
const topMargin = 61;
const titleOf = (note: Note) => note.title.trim() || 'Untitled note';
let passivePromise: Promise<Poe2SpriteLookup> | undefined;

function point(index: number, length: number, height: number) {
  const span = Math.max(0, (length - 1) * step);
  return topMargin + (height - topMargin - 34 - span) / 2 + index * step;
}

function curve(fromColumn: number, y1: number, toColumn: number, y2: number) {
  const x1 = columns[fromColumn]! * 10, x2 = columns[toColumn]! * 10;
  const curve = (x2 - x1) * .43;
  return `M ${x1} ${y1} C ${x1 + curve} ${y1}, ${x2 - curve} ${y2}, ${x2} ${y2}`;
}

function position(column: number, y: number): CSSProperties {
  return { '--node-x': columns[column] + '%', '--node-y': y + 'px' } as CSSProperties;
}

function ReferenceCard({ row, notes, data, builds, sprites, y, active, onOpen, onSelect, onFocus }: {
  row: ReferenceNode; notes: Note[]; data: Sources; builds: BuildEntry[]; sprites?: Poe2SpriteLookup;
  y: number; active: boolean; onOpen: Props['onOpen']; onSelect: Props['onSelect']; onFocus: (key: string) => void;
}) {
  const { link } = row;
  const currency = useCurrencyReference(link.kind === 'currency', link.sourceId);
  const source = resolveInline(link, data, builds, currency.row, currency.status === 'loading');
  const linkedNote = link.kind === 'note' ? notes.find(note => note.id === link.sourceId) : undefined;
  const title = linkedNote ? titleOf(linkedNote) : source.title;
  const unavailable = !!source.unavailable || link.kind === 'note' && !linkedNote;
  const node = source.passive;
  const type = node?.isKeystone ? 'keystone' : node?.isNotable ? 'notable' : 'normal';
  const sprite = node?.icon && typeof node.icon === 'string'
    ? sprites?.('skills', type + 'Active:' + node.icon) ?? sprites?.('skills', 'normalActive:' + node.icon)
    : undefined;
  const Icon = link.kind === 'tag' ? Hash : link.kind === 'note' ? FileText
    : link.kind === 'build' ? CharacterIcon : link.kind === 'passive' ? Waypoints
    : link.kind === 'currency' ? Coins : Sparkles;
  return <button type="button" className="nc-node nc-reference-node" style={position(1, y)}
    data-kind={link.kind} data-active={active} data-missing={unavailable}
    aria-label={'Inspect ' + kindLabel[link.kind] + ' ' + title + (unavailable ? ' · source unavailable' : '')}
    title={title + (unavailable ? ' · source unavailable' : '')}
    onPointerEnter={() => onFocus(row.key)} onPointerLeave={() => onFocus('')}
    onFocus={() => onFocus(row.key)} onBlur={() => onFocus('')}
    onClick={() => linkedNote ? onOpen(linkedNote.id) : onSelect(link)}>
    <span className="nc-node-illustration">
      {sprite ? <svg aria-hidden="true" viewBox={[sprite.rect.x, sprite.rect.y, sprite.rect.w, sprite.rect.h].join(' ')}>
        <image href={sprite.image.src} width={sprite.image.naturalWidth} height={sprite.image.naturalHeight}/>
      </svg> : source.art ? <Artwork name={title} src={source.art} kind={link.kind === 'skill' || link.kind === 'support' ? link.kind : 'item'}/>
        : <Icon aria-hidden="true" size={22} strokeWidth={1.8}/>}
    </span>
    <span className="nc-node-copy">
      <small>{source.loading ? 'Loading source' : unavailable ? 'Source unavailable' : kindLabel[link.kind]}</small>
      <strong>{title}</strong>
      {!!row.shared && <span>{row.shared} other {row.shared === 1 ? 'note' : 'notes'}</span>}
    </span>
    <ArrowRight className="nc-node-arrow" size={14} aria-hidden="true"/>
  </button>;
}

function RelatedCard({ row, y, active, onOpen, onFocus }: {
  row: SharedNode; y: number; active: boolean; onOpen: Props['onOpen']; onFocus: (key: string) => void;
}) {
  const { note, referenceKeys, incoming } = row;
  const title = titleOf(note);
  const label = [
    referenceKeys.length ? referenceKeys.length + ' shared ' + (referenceKeys.length === 1 ? 'reference' : 'references') : '',
    incoming ? 'Links here' : '',
  ].filter(Boolean).join(' · ');
  return <button type="button" className="nc-node nc-related-node" style={position(2, y)} data-kind="note"
    data-active={active} aria-label={'Open ' + title + ' · ' + label} title={title + ' · ' + label}
    onPointerEnter={() => onFocus(note.id)} onPointerLeave={() => onFocus('')}
    onFocus={() => onFocus(note.id)} onBlur={() => onFocus('')}
    onClick={() => onOpen(note.id)}>
    <span className="nc-node-illustration"><BookOpenText size={23} aria-hidden="true"/></span>
    <span className="nc-node-copy"><small>Related note {note.starred && <Star size={10} aria-label="Starred"/>}</small>
      <strong>{title}</strong><span>{label}</span></span>
    <ArrowRight className="nc-node-arrow" size={14} aria-hidden="true"/>
  </button>;
}

export function Constellation({ note, notes, data, onOpen, onSelect }: Props) {
  const lab = useLab();
  const builds = [...lab.entries, ...lab.checkpointEntries];
  const [filter, setFilter] = useState<PickerFilter>('all');
  const [query, setQuery] = useState('');
  const [refLimit, setRefLimit] = useState(initialLimit);
  const [noteLimit, setNoteLimit] = useState(initialLimit);
  const [incoming, setIncoming] = useState(true);
  const [focusRef, setFocusRef] = useState('');
  const [focusNote, setFocusNote] = useState('');
  const [sprites, setSprites] = useState<Poe2SpriteLookup>();
  const graph = useMemo(() => buildConstellation(note, notes), [note, notes]);
  const filtered = useMemo(() => filterConstellation(graph, filters.find(row => row.id === filter)?.kinds ?? [], query),
    [graph, filter, query]);
  const references = filtered.slice(0, refLimit);
  const related = sharedWithReferences(graph, references, incoming);
  const displayed = related.slice(0, noteLimit);
  const height = Math.max(385, topMargin + 34 + Math.max(references.length, displayed.length) * step);
  const refY = new Map(references.map((row, index) => [row.key, point(index, references.length, height)]));
  const noteY = new Map(displayed.map((row, index) => [row.note.id, point(index, displayed.length, height)]));
  const rootY = point(0, 1, height);
  const needSprites = references.some(row => row.link.kind === 'passive');

  useEffect(() => {
    setRefLimit(initialLimit); setNoteLimit(initialLimit); setFocusRef(''); setFocusNote('');
  }, [note.id, filter, query]);
  useEffect(() => {
    if (!needSprites || sprites) return;
    let live = true;
    passivePromise ??= loadPoe2TreeAssets(['skills']);
    passivePromise.then(value => { if (live) setSprites(() => value); }).catch(() => { passivePromise = undefined; });
    return () => { live = false; };
  }, [needSprites, sprites]);

  const selectedNeighbor = displayed.find(row => row.note.id === focusNote);
  const activeRefs = selectedNeighbor ? new Set(selectedNeighbor.referenceKeys) : new Set(focusRef ? [focusRef] : []);
  const emphasizing = !!focusRef || !!focusNote;
  const visibleConnections = references.length + displayed.reduce((sum, row) => sum + row.referenceKeys.length + Number(row.incoming), 0);

  return <section className="notes-constellation" aria-label="Note constellation graph">
    <header className="nc-heading">
      <div><span className="nc-heading-icon"><Network aria-hidden="true" size={20}/></span>
        <div><h2>Constellation</h2><p>Explore the references captured by this note and the notes connected to them.</p></div></div>
      <div className="nc-metrics"><span><strong>{graph.references.length}</strong> references</span>
        <span><strong>{graph.shared.length}</strong> related notes</span></div>
    </header>
    <div className="nc-controls">
      <label className="nc-search"><SearchIcon aria-hidden="true" size={16}/><Input type="search" aria-label="Find references in graph" placeholder="Find a reference or tag"
        value={query} onChange={event => setQuery(event.target.value)}/></label>
      <SpringSelect aria-label="Filter graph reference types" value={filter} onChange={event => setFilter(event.target.value as PickerFilter)}>
        {filters.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
      </SpringSelect>
      <label className="nc-incoming"><input type="checkbox" checked={incoming} onChange={event => setIncoming(event.target.checked)}/>
        Show incoming note links</label>
    </div>
    <div className="nc-viewport" tabIndex={0} role="region" aria-label="Scrollable constellation graph">
      <div className="nc-stage" style={{ '--graph-height': height + 'px' } as CSSProperties}>
        <div className="nc-lane-label" style={{ left: columns[0] + '%' }}><span>This note</span></div>
        <div className="nc-lane-label" style={{ left: columns[1] + '%' }}><span>Direct references</span><small>{references.length} of {filtered.length}</small></div>
        <div className="nc-lane-label" style={{ left: columns[2] + '%' }}><span>Related notes</span><small>{displayed.length} of {related.length}</small></div>
        <svg className="nc-links" viewBox={`0 0 1000 ${height}`} preserveAspectRatio="none" aria-hidden="true">
          {references.map(row => <path key={row.key} data-kind={row.link.kind}
            data-emphasized={activeRefs.has(row.key)} data-dim={emphasizing && !activeRefs.has(row.key)}
            vectorEffect="non-scaling-stroke" d={curve(0, rootY, 1, refY.get(row.key)!)}/>)}
          {displayed.flatMap(row => row.referenceKeys.map(key => <path key={JSON.stringify([row.note.id, key])}
            data-kind={references.find(ref => ref.key === key)?.link.kind}
            data-emphasized={focusRef === key || focusNote === row.note.id}
            data-dim={emphasizing && focusRef !== key && focusNote !== row.note.id}
            vectorEffect="non-scaling-stroke" d={curve(1, refY.get(key)!, 2, noteY.get(row.note.id)!)}/>))}
          {displayed.filter(row => row.incoming).map(row =>
            <path key={'incoming:' + row.note.id} data-kind="note" data-incoming="true"
              data-emphasized={focusNote === row.note.id} data-dim={emphasizing && focusNote !== row.note.id}
              vectorEffect="non-scaling-stroke" d={curve(0, rootY, 2, noteY.get(row.note.id)!)}/>)}
        </svg>
        <article className="nc-node nc-root-node" style={position(0, rootY)} aria-label={'Current note: ' + titleOf(note)}>
          <span className="nc-root-illustration"><FileText size={31} aria-hidden="true"/></span>
          <small>{note.starred && <Star size={12} aria-label="Starred"/>} Current note</small>
          <strong>{titleOf(note)}</strong>
          <span><Link2 size={12} aria-hidden="true"/>{graph.references.length} direct {graph.references.length === 1 ? 'link' : 'links'}</span>
        </article>
        {references.map(row => <ReferenceCard key={row.key} row={row} notes={notes} data={data} builds={builds}
          sprites={sprites} y={refY.get(row.key)!} active={activeRefs.has(row.key)} onOpen={onOpen} onSelect={onSelect}
          onFocus={key => { setFocusRef(key); setFocusNote(''); }}/>)}
        {displayed.map(row => <RelatedCard key={row.note.id} row={row} y={noteY.get(row.note.id)!}
          active={focusNote === row.note.id || !!focusRef && row.referenceKeys.includes(focusRef)}
          onOpen={onOpen} onFocus={key => { setFocusNote(key); setFocusRef(''); }}/>)}
        {!references.length && <div className="nc-empty-node" style={position(1, rootY)}>
          {graph.references.length ? 'No references match these filters.' : 'Add a [[reference]] or #tag to this note.'}
        </div>}
        {!displayed.length && <div className="nc-empty-node" style={position(2, rootY)}>
          {references.length ? 'No other notes share these visible references.' : 'No related notes to display.'}
        </div>}
      </div>
    </div>
    <footer className="nc-footer">
      <div><span><i/>Shared reference</span><span><i data-incoming="true"/>Incoming note link</span>
        <small>{visibleConnections} visible {visibleConnections === 1 ? 'connection' : 'connections'} · Select a reference to inspect or a note to open.</small></div>
      <div className="nc-more">
        {filtered.length > references.length && <Button variant="outline" size="sm" disabled={refLimit >= graphLimit}
          onClick={() => setRefLimit(limit => Math.min(graphLimit, limit + pageSize))}>More references</Button>}
        {related.length > displayed.length && <Button variant="outline" size="sm" disabled={noteLimit >= graphLimit}
          onClick={() => setNoteLimit(limit => Math.min(graphLimit, limit + pageSize))}>More notes</Button>}
      </div>
    </footer>
    {(refLimit >= graphLimit && filtered.length > refLimit || noteLimit >= graphLimit && related.length > noteLimit) &&
      <p className="nc-limit">The graph displays up to {graphLimit} references and {graphLimit} related notes. Refine the reference filter to explore the remaining connections.</p>}
  </section>;
}
