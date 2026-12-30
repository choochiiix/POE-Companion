import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CloseIcon, SearchIcon } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import type { ItemRecord } from '../theory-data';

type Props = {
  items: ItemRecord[];
  selected?: string;
  query: string;
  onQuery: (value: string) => void;
  onSelect: (id: string) => void;
};

export function UniqueIndex({ items, selected, query, onQuery, onSelect }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const position = items.findIndex(item => item.id === selected);
  useEffect(() => {
    const root = list.current;
    const row = root?.children[position] as HTMLElement | undefined;
    if (!root || !row) return;
    if (row.offsetTop < root.scrollTop) root.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > root.scrollTop + root.clientHeight)
      root.scrollTop = row.offsetTop + row.offsetHeight - root.clientHeight;
  }, [position, items]);
  function clear() { onQuery(''); input.current?.focus(); }
  return <section className="unique-index" aria-label="Unique items" onKeyDown={event => {
    if (event.key === 'Escape' && query) { event.preventDefault(); clear(); return; }
    if (!items.length || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const jump = event.target === input.current ? 0 : event.key === 'ArrowDown' ? 1 : -1;
    const index = Math.max(0, Math.min(items.length - 1, position + jump));
    onSelect(items[index].id);
    (list.current?.children[index] as HTMLElement)?.focus({ preventScroll: true });
  }}>
    <header><h2>Uniques</h2><span role="status">{items.length} {items.length === 1 ? 'item' : 'items'}</span></header>
    <div className="theory-find">
      <SearchIcon size={16}/>
      <Input type="search" aria-label="Find a unique" ref={input} value={query}
        placeholder="Name, base or modifier" onChange={e => onQuery(e.target.value)}/>
      {query && <Button size="icon-sm" variant="ghost" aria-label="Clear unique search" onClick={clear}><CloseIcon size={15}/></Button>}
    </div>
    <div className="unique-list" ref={list}>
      {items.map(item => <button type="button" key={item.id}
        aria-pressed={item.id === selected} tabIndex={item.id === selected ? 0 : -1}
        onClick={() => {
          onSelect(item.id);
          const card = document.getElementById('theory-unique-card');
          if (card && card.getBoundingClientRect().top >= window.innerHeight * .5) {
            card.focus({ preventScroll: true });
            card.scrollIntoView({ block: 'start' });
          }
        }}>
        <Artwork kind="item" name={item.name} src={item.icon}/>
        <span><strong>{item.name}</strong>
          <small>{[item.baseType || item.itemClass, item.variant === 'Current' ? '' : item.variant].filter(Boolean).join(' · ')}</small>
        </span>
      </button>)}
    </div>
    {!items.length && <div className="unique-empty">
      <p>{query ? 'No uniques match this search.' : 'No unique items available.'}</p>
      {query && <Button variant="outline" onClick={clear}>Clear search</Button>}
    </div>}
  </section>;
}
