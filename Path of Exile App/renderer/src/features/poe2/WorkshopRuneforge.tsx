import { useState } from 'react';
import { SpringSelect } from '@/components/ui/spring-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { BaseRecord, Catalog, Item } from '../../../../crafting-engine/poe2/engine.ts';
import { recipesForMaterial, type RuneforgeRecipe } from '../../../../crafting-engine/poe2/runeforge.ts';
import { CraftArt } from './CurrencyPicker';
import type { Library } from './workshop-model';

export type StartForge = (baseId: string, uniqueId: string) => void;

function features(base: BaseRecord) {
  return [base.level ? 'Lv ' + base.level : '', ...Object.entries(base.baseStats)
    .filter(([key, value]) => !!value && key !== 'movement_speed')
    .map(([key, value]) => key.replaceAll('_', ' ') + ' ' + value),
    ...base.implicit.map(i => i.text || i.id)].filter(Boolean).join(' · ');
}

export function WorkshopRuneforge({ material, catalog, library, item, options, select, current, start }: {
  material: string; catalog: Catalog; library: Library; item: Item;
  options: readonly RuneforgeRecipe[]; select: (id: string) => void;
  current?: RuneforgeRecipe; start: StartForge;
}) {
  const [filter, setFilter] = useState('');
  const [input, setInput] = useState('');
  const bases = new Map(catalog.bases.map(b => [b.id, b]));
  const uniques = new Map(catalog.uniques?.map(u => [u.id, u]));
  const recipes = recipesForMaterial(material);
  const starts = new Map<string, { base: string; unique: string; name: string }>();
  for (const row of recipes) {
    if (!row.from) continue;
    const u = uniques.get(row.uniqueId);
    if (u && u.baseId !== row.from) continue;
    const base = bases.get(row.from)!;
    const name = [u?.name, base.name, base.itemClass, 'Lv ' + (base.level || 1),
      base.implicit.map(line => line.text).join(', ')].filter(Boolean).join(' · ');
    if (name.toLowerCase().includes(filter.toLowerCase().trim()))
      starts.set(row.from + row.uniqueId, { base: row.from, unique: row.uniqueId, name });
  }
  const selected = starts.get(input) ?? [...starts.values()][0];
  const output = current && bases.get(current.to);
  return <>
    {recipes.some(r => r.from) && <details className="ws-forge" open={!options.length || undefined}>
      <summary>Start from a matching input</summary>
      <Input aria-label="Find a Runeforge input" placeholder="Search bases or uniques" value={filter}
        onChange={e => { setFilter(e.target.value); setInput(''); }}/>
      {selected ? <>
        <SpringSelect aria-label="Runeforge input" value={selected.base + selected.unique} onChange={e => setInput(e.target.value)}>
          {[...starts].map(([key, row]) => <option key={key} value={key}>{row.name}</option>)}
        </SpringSelect>
        <small>Creates a separate {selected.unique ? 'Unique' : 'Normal'} sample at iLvl {item.itemLevel}.
          {' '}Your current item stays in its session.</small>
        <Button size="sm" variant="outline" onClick={() => start(selected.base, selected.unique)}>Open input copy</Button>
      </> : <small>No matching direct inputs. Some recipes require a previous upgrade.</small>}
    </details>}
    {options.length > 1 && <label>Output variant
      <SpringSelect aria-label="Runeforge result" value={current?.id ?? ''} onChange={e => select(e.target.value)}>
        <option value="">Choose a result</option>
        {options.map(r => {
          const b = bases.get(r.to)!;
          return <option key={r.id} value={r.id}>{b.name + ' · ' + features(b)}</option>;
        })}
      </SpringSelect>
    </label>}
    {current && output && <div className="ws-effect ws-forge">
      <strong>{uniques.get(current.uniqueId)?.name ?? output.name}</strong>
      {current.uniqueId && <span>{output.name}</span>}
      <small>{features(output)}</small>
      <div className="ws-spending">{current.costs.map(([id, n]) => <span key={id}>
        <CraftArt entry={library.get(id)} size={24}/>{library.get(id)?.name}<b>×{n}</b>
      </span>)}</div>
    </div>}
  </>;
}
