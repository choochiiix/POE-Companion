import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { BookOpen, CharacterIcon, CloseIcon, Compass, NotebookPen, SkillTreeIcon } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { useLab } from '../intelligence/lab';
import { loadPoe2TreeAssets, type Poe2SpriteLookup } from '../tree-assets';
import type { Sources } from '../canvas/types';
import type { LinkChoice, Note } from './types';
import { filters, findPickerRows, indexedBuilds, indexedCurrencies, indexedNotebook, indexedSources, kindLabel } from './picker-model';
import type { CurrencyRecord, PickerFilter, PickerRow } from './picker-model';
import './picker.css';

interface Props {
  data: Sources;
  notes: Note[];
  query: string;
  onChoose: (link: LinkChoice) => void;
  onClose: () => void;
  tagsOnly: boolean;
  notesOnly?: boolean;
}

let passiveArtwork: Promise<Poe2SpriteLookup> | undefined;

function PickerArtwork({ row, sprites }: { row: PickerRow; sprites?: Poe2SpriteLookup }) {
  if (row.kind === 'skill' || row.kind === 'support' || row.kind === 'base' || row.kind === 'unique' || row.kind === 'currency') {
    return <Artwork name={row.title} src={row.icon} kind={row.kind === 'skill' || row.kind === 'support' ? row.kind : 'item'}/>;
  }
  if (row.kind === 'passive' && row.passiveIcon) {
    const sprite = sprites?.('skills', (row.passiveType ?? 'normal') + 'Active:' + row.passiveIcon) ??
      sprites?.('skills', 'normalActive:' + row.passiveIcon);
    if (sprite) return <svg className="poe2-note-picker-passive" width="32" height="32" aria-hidden="true"
      viewBox={[sprite.rect.x, sprite.rect.y, sprite.rect.w, sprite.rect.h].join(' ')}>
      <image href={sprite.image.src} width={sprite.image.naturalWidth} height={sprite.image.naturalHeight}/>
    </svg>;
  }
  const Icon = row.kind === 'note' ? NotebookPen : row.kind === 'term' ? BookOpen :
    row.kind === 'build' ? CharacterIcon : row.kind === 'passive' ? SkillTreeIcon : Compass;
  return <span className="poe2-note-picker-symbol" aria-hidden="true">{row.kind === 'tag' ? '#' : <Icon size={18}/>}</span>;
}

export function Picker({ data, notes, query, onChoose, onClose, tagsOnly, notesOnly = false }: Props) {
  const lab = useLab();
  const listId = useId();
  const [filter, setFilter] = useState<PickerFilter>('all');
  const [active, setActive] = useState(0);
  const [currencies, setCurrencies] = useState<CurrencyRecord[]>([]);
  const [currencyIssue, setCurrencyIssue] = useState(false);
  const [sprites, setSprites] = useState<Poe2SpriteLookup>();
  const list = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLElement | null>(null);
  const sourceRows = useMemo(() => tagsOnly || notesOnly ? [] : indexedSources(data), [data, tagsOnly, notesOnly]);
  const noteRows = useMemo(() => indexedNotebook(notes), [notes]);
  const buildRows = useMemo(() => tagsOnly || notesOnly ? [] : indexedBuilds([...lab.entries, ...lab.checkpointEntries]),
    [tagsOnly, notesOnly, lab.entries, lab.checkpointEntries]);
  const currencyRows = useMemo(() => tagsOnly || notesOnly ? [] : indexedCurrencies(currencies), [tagsOnly, notesOnly, currencies]);
  const allRows = useMemo(() => [...noteRows, ...buildRows, ...sourceRows, ...currencyRows],
    [noteRows, buildRows, sourceRows, currencyRows]);
  const found = useMemo(() => findPickerRows(allRows, query, notesOnly ? 'notes' : filter, tagsOnly), [allRows, query, filter, tagsOnly, notesOnly]);
  const rows = found.rows;
  const current = Math.min(active, Math.max(0, rows.length - 1));
  const selection = rows[current];
  const needsPassiveArt = rows.some(row => row.kind === 'passive' && row.passiveIcon);

  useEffect(() => {
    if (tagsOnly || notesOnly) return;
    let live = true;
    fetchJson<{ currencies: CurrencyRecord[] }>('/poe2/currency/catalog.json').then(value => {
      if (live) { setCurrencies(Array.isArray(value.currencies) ? value.currencies : []); setCurrencyIssue(false); }
    }).catch(() => { if (live) setCurrencyIssue(true); });
    return () => { live = false; };
  }, [tagsOnly, notesOnly]);
  useEffect(() => {
    if (!needsPassiveArt || sprites) return;
    let live = true;
    passiveArtwork ??= loadPoe2TreeAssets(['skills']);
    passiveArtwork.then(value => { if (live) setSprites(() => value); }).catch(() => { passiveArtwork = undefined; });
    return () => { live = false; };
  }, [needsPassiveArt, sprites]);
  useEffect(() => { setActive(0); }, [query, filter, tagsOnly]);
  useLayoutEffect(() => {
    const container = list.current;
    const item = container?.querySelector<HTMLElement>('[data-index="' + current + '"]');
    if (!container || !item) return;
    const itemRect = item.getBoundingClientRect(), containerRect = container.getBoundingClientRect();
    if (itemRect.top < containerRect.top) container.scrollTop -= containerRect.top - itemRect.top;
    if (itemRect.bottom > containerRect.bottom) container.scrollTop += itemRect.bottom - containerRect.bottom;
  }, [current, rows]);

  const choose = (row: PickerRow) => onChoose({ kind: row.kind, sourceId: row.sourceId, title: row.title });
  const latest = useRef({ rows, current, choose, onClose });
  latest.current = { rows, current, choose, onClose };
  useEffect(() => {
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && (focused instanceof HTMLTextAreaElement || focused.isContentEditable)) editor.current = focused;
    const keys = (event: KeyboardEvent) => {
      if (!editor.current || !(event.target instanceof Node) || !editor.current.contains(event.target) ||
          event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
      const state = latest.current;
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopPropagation(); state.onClose(); return;
      }
      if (!state.rows.length) {
        if (event.key === 'Enter') state.onClose();
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault(); event.stopPropagation();
        const offset = event.key === 'ArrowDown' ? 1 : -1;
        setActive((state.current + offset + state.rows.length) % state.rows.length);
      } else if (event.key === 'Enter') {
        event.preventDefault(); event.stopPropagation();
        state.choose(state.rows[state.current]);
      }
    };
    document.addEventListener('keydown', keys, true);
    return () => document.removeEventListener('keydown', keys, true);
  }, []);

  return <section className="poe2-note-picker" aria-label={tagsOnly ? 'Tag suggestions' : notesOnly ? 'Note suggestions' : 'Reference suggestions'}>
    <header className="poe2-note-picker-heading">
      <div>
        <strong>{tagsOnly ? 'Personal tags' : notesOnly ? 'Link a note' : 'Link a reference'}</strong>
        <span>{query.trim() ? 'Matching ' + query.trim() : tagsOnly ? 'Type a tag or choose one below' : notesOnly ? 'Search note title, text or ID' : 'Search local PoE2 sources or notes'}</span>
      </div>
      <button type="button" className="poe2-note-picker-close" tabIndex={-1} aria-label="Close suggestions"
        onMouseDown={event => event.preventDefault()} onClick={onClose}><CloseIcon size={16}/></button>
    </header>
    {!tagsOnly && !notesOnly && <div className="poe2-note-picker-filters" role="group" aria-label="Reference categories">
      {filters.map(category => <button type="button" key={category.id} tabIndex={-1}
        aria-pressed={filter === category.id} onMouseDown={event => event.preventDefault()}
        onClick={() => setFilter(category.id)}>{category.title}</button>)}
    </div>}
    <div className="poe2-note-picker-results" ref={list} role="listbox" id={listId}
      aria-label="Matching references" aria-activedescendant={selection ? listId + '-' + current : undefined}>
      {rows.map((row, index) => <button type="button" key={row.key} id={listId + '-' + index}
        role="option" tabIndex={-1} data-index={index} data-kind={row.kind} aria-selected={index === current}
        className="poe2-note-picker-row" onMouseDown={event => event.preventDefault()}
        onMouseMove={event => {
          // A changing result list can move under a stationary pointer as the player types.
          if (event.movementX || event.movementY) setActive(index);
        }} onClick={() => choose(row)}>
        <PickerArtwork row={row} sprites={sprites}/>
        <span className="poe2-note-picker-copy">
          <span><strong>{row.title}</strong><small>{row.origin || kindLabel[row.kind]}</small></span>
          <span className="poe2-note-picker-description">{row.summary || row.tags.join(' · ') || 'Local reference'}</span>
        </span>
        <span className="poe2-note-picker-enter" aria-hidden="true">{index === current ? '↵' : ''}</span>
      </button>)}
      {!rows.length && <p className="poe2-note-picker-empty">{tagsOnly ? 'No matching tags. Use letters, numbers, dashes or underscores.' : notesOnly ? 'No matching notebook pages.' : 'No matching local references.'}</p>}
      {!tagsOnly && currencyIssue && filter === 'currency' && <p className="poe2-note-picker-empty">The local currency catalog is unavailable.</p>}
    </div>
    <footer className="poe2-note-picker-footer">
      <span>{found.matched ? Math.min(rows.length, found.matched) + ' shown · ' + found.matched + ' matches' : selection ? 'New tag' : '0 matches'}</span>
      <span><kbd>↑</kbd><kbd>↓</kbd> Navigate <kbd>↵</kbd> Insert <kbd>Esc</kbd> Close</span>
    </footer>
    <span className="poe2-note-picker-announcement" aria-live="polite">{selection ? selection.title + ', ' + kindLabel[selection.kind] : 'No matching references'}</span>
  </section>;
}
