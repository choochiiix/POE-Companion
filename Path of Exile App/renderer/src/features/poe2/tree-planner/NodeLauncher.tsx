import type { KeyboardEvent, RefObject, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { nodeText } from '../TreeNodeDetails';
import type { IndexedTreeNode } from '../tree-model';
import type { Poe2SpriteLookup } from '../tree-assets';
import { favoriteLimit } from './node-bookmarks';

export const launcherModes = [
  ['search', 'All nodes'], ['keystone', 'Keystones'], ['notable', 'Notables'],
  ['ascendancy', 'Ascendancy'], ['favorite', 'Favorites'], ['recent', 'Recent'], ['pins', 'Map pins'],
] as const;
export type LauncherMode = typeof launcherModes[number][0];

interface Props {
  mode: LauncherMode;
  onMode: (mode: LauncherMode) => void;
  query: string;
  matches: IndexedTreeNode[];
  page: number;
  activeId: string;
  listRef: RefObject<HTMLUListElement | null>;
  onSelect: (index: number) => void;
  onPage: (page: number, focus: boolean) => void;
  onClose: () => void;
  sprites?: Poe2SpriteLookup;
  favorites: string[];
  onFavorite: (id: string) => void;
  temporary: boolean;
  distance?: string;
  selectedName?: string;
  pinsPanel?: ReactNode;
  pinCount?: number;
}

const pageSize = 20;

function NodeArt({ node, sprites }: { node: IndexedTreeNode; sprites?: Poe2SpriteLookup }) {
  const type = node.isKeystone ? 'keystone' : node.isNotable ? 'notable' : 'normal';
  const sprite = node.icon && (sprites?.('skills', type + 'Active:' + node.icon) ?? sprites?.('skills', 'normalActive:' + node.icon));
  return sprite ? <svg width="36" height="36" aria-hidden="true" viewBox={[sprite.rect.x, sprite.rect.y, sprite.rect.w, sprite.rect.h].join(' ')}>
    <image href={sprite.image.src} width={sprite.image.naturalWidth} height={sprite.image.naturalHeight}/>
  </svg> : <span className="poe2-launcher-art-fallback" aria-hidden="true">{node.name?.[0] || '•'}</span>;
}

function searchEffect(node: IndexedTreeNode, query: string) {
  const lines = [...node.stats, ...(node.variantEffects ?? []).flatMap(effect => effect.stats)]
    .map(nodeText).filter(Boolean);
  if (!lines.length) return '';
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return lines.find(line => terms.length && terms.every(term => line.toLocaleLowerCase().includes(term)))
    ?? lines.find(line => terms.some(term => line.toLocaleLowerCase().includes(term)))
    ?? lines[0]!;
}

function SearchHighlight({ text, query }: { text: string; query: string }) {
  const terms = query.trim().split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!terms.length) return text;
  const escaped = terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const matcher = new RegExp('(' + escaped.join('|') + ')', 'ig');
  return text.split(matcher).map((part, index) => terms.some(term => part.toLocaleLowerCase() === term.toLocaleLowerCase())
    ? <mark key={index}>{part}</mark> : part);
}

export function NodeLauncher({ mode, onMode, query, matches, page, activeId, listRef, onSelect, onPage,
  onClose, sprites, favorites, onFavorite, temporary, distance, selectedName, pinsPanel, pinCount }: Props) {
  const maxPage = Math.max(0, Math.ceil(matches.length / pageSize) - 1);
  const currentPage = Math.min(page, maxPage);
  const keyNavigate = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('.poe2-launcher-select')];
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (current < 0 || !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
      : current + (event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1);
    buttons[Math.max(0, Math.min(next, buttons.length - 1))]?.focus();
  };
  return <section className="poe2-tree-results poe2-node-launcher" aria-label="Search results" id="tree-node-launcher"
    onKeyDown={event => { if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); onClose(); } }}>
    <header>
      <div className="poe2-launcher-modes" role="group" aria-label="Node collections">
        {launcherModes.map(([id, name]) => <Button key={id} size="sm" variant="ghost" aria-pressed={mode === id}
          onClick={() => onMode(id)}>{name}{id === 'favorite' && favorites.length ? ' (' + favorites.length + ')' : id === 'pins' && pinCount ? ' (' + pinCount + ')' : ''}</Button>)}
      </div>
      {mode !== 'pins' && <p role="status">{matches.length === 1 ? '1 node'
      : matches.length ? matches.length + ' nodes · Showing ' + (currentPage * pageSize + 1) + '–' + Math.min((currentPage + 1) * pageSize, matches.length)
      : !query.trim() && mode === 'search' ? 'Search by node name or stat, or choose a landmark collection.'
      : mode === 'favorite' ? 'No favorite nodes match this class and search.'
      : mode === 'recent' ? 'No recently inspected nodes match this class and search.' : 'No matching nodes.'}</p>}
      <Button variant="outline" size="sm" onClick={onClose}>Close browser</Button>
    </header>
    {selectedName && distance && <div className="poe2-launcher-distance" aria-live="polite">
      <strong>{selectedName}</strong><span>{distance}</span>
    </div>}
    {mode === 'pins' ? pinsPanel : <>
    {matches.length > 0 && <>
      <ul className="poe2-launcher-results" ref={listRef} onKeyDown={keyNavigate}>{matches.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((node, offset) => {
        const saved = favorites.includes(node.id);
        return <li key={node.id}>
          <button type="button" className="poe2-launcher-select" aria-pressed={activeId === node.id} onClick={() => onSelect(currentPage * pageSize + offset)}>
            <NodeArt node={node} sprites={sprites}/>
            <span>
              <strong>{node.name || 'Starting point'}</strong>
              <span className="poe2-launcher-effect"><SearchHighlight text={searchEffect(node, query)} query={query}/></span>
              <small>
                {node.isKeystone ? 'Keystone · ' : node.isNotable ? 'Notable · ' : ''}
                {node.ascendancyName || 'Passive tree'} · Node {node.id}
              </small>
            </span>
          </button>
          <label className="poe2-launcher-favorite">
            <input type="checkbox" aria-label={(saved ? 'Remove ' : 'Save ') + (node.name || node.id) + ' favorite'}
              checked={saved} disabled={!saved && favorites.length >= favoriteLimit} onChange={() => onFavorite(node.id)}/>
            <span aria-hidden="true">{saved ? '★' : '☆'}</span>
          </label>
        </li>;
      })}</ul>
      {maxPage > 0 && <div className="poe2-tree-results-pages">
        <Button variant="outline" disabled={currentPage === 0} onClick={event => onPage(currentPage - 1, event.detail === 0)}>Previous results</Button>
        <span>Page {currentPage + 1} of {maxPage + 1}</span>
        <Button variant="outline" disabled={currentPage === maxPage} onClick={event => onPage(currentPage + 1, event.detail === 0)}>Next results</Button>
      </div>}
    </>}
    </>}
    {favorites.length >= favoriteLimit && <p>Favorites are full. Remove a saved node before adding another.</p>}
    {temporary && <p role="note">Personal node shortcuts are available for this session. Browser storage is unavailable.</p>}
  </section>;
}
