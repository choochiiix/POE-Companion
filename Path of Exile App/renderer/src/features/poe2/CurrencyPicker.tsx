import { useEffect, useMemo, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CURRENCIES, type Engine, type Item } from '../../../../crafting-engine/poe2/engine.ts';
import { fracture, matchesOmen, omenTargets, orbName, workshopReason } from '../../../../crafting-engine/poe2/workshop.ts';
import { qualityNames } from '../../../../crafting-engine/poe2/quality.ts';
import { essenceEffects, essenceNames } from '../../../../crafting-engine/poe2/essences.ts';

interface Entry { id: string; name: string; description: string; category: string; icon: string | null }
interface Props {
  engine: Engine;
  item: Item;
  omen: string | undefined;
  onApply: (id: string) => void;
  onOmen: (name: string) => void;
}

const actions = new Map(CURRENCIES.map(row => [row.name, row]));
const extras = new Set([...qualityNames, ...essenceNames, fracture]);
const tabs = ['Basic', 'Greater', 'Perfect', 'Essences', 'Omens', 'Quality', 'Catalysts', 'Reference'];

function group(row: Entry) {
  const orb = actions.get(row.name);
  if (!row.icon || (!orb && !extras.has(row.name) && !omenTargets.has(row.name))) return 'Reference';
  if (orb || row.name === fracture) {
    if (row.name.startsWith('Greater ')) return 'Greater';
    if (row.name.startsWith('Perfect ')) return 'Perfect';
    return 'Basic';
  }
  return row.category;
}

export default function CurrencyPicker({ engine, item, omen, onApply, onOmen }: Props) {
  const [rows, setRows] = useState<Entry[]>([]);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [tab, setTab] = useState('Basic');
  const [query, setQuery] = useState('');
  const [usable, setUsable] = useState(false);
  useEffect(() => {
    let alive = true;
    setError(false);
    fetchJson<{ currencies: Entry[] }>('/poe2/currency/catalog.json').then(data => {
      if (!Array.isArray(data.currencies) || !data.currencies.length) throw new Error();
      if (alive) setRows(data.currencies);
    }).catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [retry]);
  const results = useMemo(() => {
    const search = query.trim().toLowerCase();
    return rows.filter(row => search
      ? row.name.toLowerCase().includes(search) || row.description.toLowerCase().includes(search)
      : group(row) === tab).map(row => {
        const orb = actions.get(row.name);
        const id = orb?.id ?? row.name;
        const reference = group(row) === 'Reference';
        const target = omenTargets.get(id);
        const reason = reference ? 'Reference only' : target ? null : workshopReason(engine, item, id, omen);
        const guaranteed = essenceNames.includes(id) ? essenceEffects(engine, item, id).join(' / ') : '';
        return { row, id, target, reason, reference, label: guaranteed || orb?.action };
      }).filter(result => !usable || !result.reason)
        .sort((a, b) => Number(!!a.reason) - Number(!!b.reason) || a.row.name.localeCompare(b.row.name));
  }, [rows, item, engine, omen, query, usable, tab]);

  if (error) return <Button onClick={() => setRetry(value => value + 1)}>Retry currency catalog</Button>;
  if (!rows.length) return <p role="status">Loading currencies…</p>;
  return <section className="poe2-picker" aria-label="Crafting currencies">
    <div className="poe2-picker-heading"><h3>Currency</h3><span>{results.length} of {rows.length}</span></div>
    <div className="poe2-picker-search">
      <Input type="search" aria-label="Search currencies" placeholder="Search all currencies and effects" value={query} onChange={e => setQuery(e.target.value)} />
      <label><input type="checkbox" checked={usable} onChange={e => setUsable(e.target.checked)} /> Usable only</label>
    </div>
    <div className="poe2-picker-tabs" role="group" aria-label="Currency families">
      {tabs.map(name => <Button key={name} size="sm" variant="ghost" aria-pressed={!query.trim() && tab === name}
        onClick={() => { setTab(name); setQuery(''); if (name === 'Reference') setUsable(false); }}>{name}</Button>)}
    </div>
    {omen && <div className="poe2-omen"><span>{omen} · next {orbName(omenTargets.get(omen)!)}</span>
      <Button variant="ghost" size="sm" onClick={() => onOmen(omen)}>Disarm</Button></div>}
    {tab === 'Omens' && !query && <small>Arm one Omen. It triggers on the next matching orb, including higher tiers.</small>}
    {results.some(r => qualityNames.includes(r.id)) && <small>Estimated +1% per use. Changing catalyst type resets quality.</small>}
    <div className="poe2-craft-currencies">
      {results.map(({ row, id, target, reason, reference, label }) => {
        const active = omen === id;
        const triggered = omen && matchesOmen(id, omen);
        return <div key={row.id} className="poe2-currency-choice" data-unavailable={!!reason}>
          <button type="button" aria-disabled={!!reason} aria-pressed={target ? active : undefined}
            title={reason || row.description} data-triggered={!!triggered}
            onClick={() => { if (!reason) target ? onOmen(id) : onApply(id); }}>
            {row.icon ? <span className="poe2-currency-icon"><img src={row.icon} alt="" width="40" height="40" loading="lazy" />
              {actions.has(row.name) && /^(Perfect|Greater) /.test(row.name) && <b aria-hidden="true">{row.name.startsWith('Perfect') ? 'III' : 'II'}</b>}</span> : <span>—</span>}
            <span><strong>{row.name}</strong>
              <small>{reference ? 'Reference only' : target ? active ? 'Armed' : 'Arm for ' + orbName(target) : triggered ? 'Uses Omen' : label || row.category}</small>
            </span>
          </button>
          <details><summary>{reason && !reference ? 'Why unavailable?' : 'Effect'}</summary>
            {reason && !reference && <p>{reason}</p>}<p>{row.description}</p>
          </details>
        </div>;
      })}
    </div>
    {!results.length && <p>No currencies match these filters.</p>}
  </section>;
}
