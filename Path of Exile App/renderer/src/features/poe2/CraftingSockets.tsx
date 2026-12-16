import { useEffect, useMemo, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import type { Augment, Item } from '../../../../crafting-engine/poe2/engine';
import { augmentTarget, conflictsWithLimit, type AugmentRecord } from './augments';
import './augments.css';

export default function CraftingSockets({ item, onSocket,preview }: {
  preview:(augment:Augment,index:number)=>React.ReactNode;
  item: Item;
  onSocket: (augment: Augment, index: number) => void;
}) {
  const [catalog, setCatalog] = useState<AugmentRecord[]>([]);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [slot, setSlot] = useState(0);
  useEffect(() => {
    let current = true;
    setFailed(false);
    fetchJson<{entries: AugmentRecord[]}>('/poe2/augments/index.json')
      .then(data => { if (current) setCatalog(data.entries); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [retry]);

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return catalog.flatMap(row => {
      const target = augmentTarget(row, item.base.itemClass, item.base.tags);
      if (!target) return [];
      const text = [row.name, row.type, ...target.effects, ...target.bonded].join(' ');
      return text.toLowerCase().includes(term) ? [{row, target}] : [];
    }).sort((a, b) => a.row.name.localeCompare(b.row.name));
  }, [catalog, item.base, query]);
  const match = rows.find(({row}) => row.id === selected) ?? rows[0];
  const index = slot < item.sockets.length ? slot : 0;
  const current = item.sockets[index];
  const conflict = match && item.sockets.some((other, i) =>
    i !== index && other && conflictsWithLimit(match.row, other));
  const reason = current?.socketBound?'Socket-bound Augment cannot be changed.':!item.sockets.length ? 'Add an Augment socket before inserting an Augment.'
    : conflict ? 'This item already uses the selected augment limit.'
    : !match?.target.effects.length ? 'The export has no ordinary effect text for this target.'
    : current?.id === match.row.id ? 'Already socketed here.' : '';

  return (
    <section className="poe2-augments" aria-label="Augment sockets">
      <h2>Augment sockets</h2>
      {item.sockets.length > 0 && <div className="augment-slots">
        {item.sockets.map((gem, i) => (
          <Button key={i} variant="outline" aria-pressed={i === index} onClick={() => setSlot(i)}>
            {gem?.icon && <img width="22" height="22" src={gem.icon} alt=""/>}
            {i + 1} · {gem?.name || 'Empty'}
          </Button>
        ))}
      </div>}
      {failed ? <Button variant="outline" onClick={() => setRetry(n => n + 1)}>Retry augment catalog</Button>
        : !catalog.length ? <p role="status">Loading augments…</p> : <>
          <Input aria-label="Search augments" placeholder="Find an Augment or effect" value={query}
            onChange={event => setQuery(event.target.value)}/>
          {match ? <>
            <SpringSelect aria-label="Compatible augment" value={match.row.id}
              onChange={event => setSelected(event.target.value)}>
              {rows.map(({row}) => <option key={row.id} value={row.id}>{row.name}</option>)}
            </SpringSelect>
            <div className="augment-detail">
              {match.row.icon ? <img width="40" height="40" alt="" src={match.row.icon}/> : <small>Art unavailable</small>}
              <div>
                <strong>{match.row.type} · {match.target.category}</strong>
                <small>Requires level {match.row.level ?? 1}{match.row.limit && ' · Limit ' + match.row.limit}</small>
                {match.target.effects.map((line, i) => <div key={i}>{line}</div>)}
                {!!match.target.bonded.length && <details>
                  <summary>Bonded effects</summary>
                  {match.target.bonded.map((line, i) => <div key={i}>{line}</div>)}
                </details>}
              </div>
            </div>
            <small>{reason || (current ? 'Replacing this augment consumes the old one.' : 'Checks apply to this item only.')}</small>
            {!reason&&<><small>Preview uses this socket only. Review character-wide limits and bonded effects separately.</small>{preview({id:match.row.id,name:match.row.name,icon:match.row.icon,effects:match.target.effects,...(match.row.limit?{limit:match.row.limit}:{}),...(match.row.level?{level:match.row.level}:{})},index)}</>}
            <Button variant="outline" disabled={Boolean(reason)} onClick={() => {
              const {id, name, icon, limit, level} = match.row;
              onSocket({id, name, icon, effects: match.target.effects,
                ...(limit ? {limit} : {}), ...(level ? {level} : {})}, index);
            }}>{current ? 'Replace augment' : 'Insert augment'}</Button>
          </> : <small>No matching augments for this base.</small>}
        </>}
    </section>
  );
}
