import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { previewRecombination } from '../../../../crafting-engine/poe2/benches.ts';
import { emotionCurrencies, emotionInstillRecipes, findInstillRecipe } from '../../../../crafting-engine/poe2/distillation.ts';
import { instill, previewWorkshop } from '../../../../crafting-engine/poe2/workshop.ts';
import { CraftArt } from './CurrencyPicker';
import type { Library, SessionState } from './workshop-model';

export function Recombination({ current, sessions, onChange }: {
  current: SessionState; sessions: readonly SessionState[]; onChange: (message: string) => void;
}) {
  const others = sessions.filter(s => s.id !== current.id);
  const [id, setId] = useState('');
  const [selected, select] = useState({ primary: [] as number[], secondary: [] as number[] });
  const other = others.find(s => s.id === id) ?? others.find(s => s.engine.base.id === current.engine.base.id);
  const plan = other && previewRecombination(current.engine, current.session.item, other.engine,
    other.session.item, selected);
  return <>
    <p className="ws-warning"><strong>Historical experiment</strong> · GGG disabled the Recombinator in 0.5.0. This simulates its earlier rules.</p>
    <label>Second session copy
      <SpringSelect aria-label="Second session copy" value={other?.id ?? ''} onChange={e => {
        setId(e.target.value); select({ primary: [], secondary: [] });
      }}>
        <option value="">Choose another session</option>
        {others.map(s => <option value={s.id} key={s.id}>{s.label + ' · ' + s.id + ' · step ' + s.session.step}</option>)}
      </SpringSelect>
    </label>
    <small>Uses two working copies with the same base and item level. The other session stays intact.</small>
    {plan && (['primary', 'secondary'] as const).map(input => <fieldset key={input} className="ws-bench-input">
      <legend>{input === 'primary' ? 'Current item' : 'Second copy'}</legend>
      {plan.choices.filter(c => c.input === input).map(c => <label key={c.index}>
        <input type="checkbox" checked={selected[input].includes(c.index)} onChange={e =>
          select({ ...selected, [input]: e.target.checked ? [...selected[input], c.index]
            : selected[input].filter(i => i !== c.index) })}/>
        {(input === 'primary' ? current : other)?.engine.byId.get(c.modifierId)?.text ?? c.modifierId}
      </label>)}
    </fieldset>)}
    <p className="ws-warning">{plan?.reason ?? (plan ? 'Failure destroys both copies.' : 'Create a second item or fork a checkpoint.')}</p>
    <small>Uniform success/failure sample. Game odds and Artifact costs are unknown.</small>
    <Button disabled={!plan?.ok} onClick={() => {
      if (!other || !plan?.ok) return;
      const result = current.session.recombine(other.session.item, selected);
      onChange(result.ok ? result.item.special?.destroyed ? 'Recombination failed. Both copies were consumed.' :
        'Recombined both item copies.' : result.reason);
      if (result.ok) select({ primary: [], secondary: [] });
    }}>Consume both copies</Button>
  </>;
}

const liquids = emotionCurrencies.filter(c => c.target === 'both');
const tokenToId = new Map(liquids.map(c => [c.name.replaceAll(' ', ''), c.id]));
type Tuple = readonly [string, string, string];

export function Instilling({ current, library, apply }: {
  current: SessionState; library: Library; apply: (id: string, tuple: Tuple) => boolean;
}) {
  const [query, search] = useState('');
  const [tuple, setTuple] = useState<Tuple>(['', '', '']);
  const notable = findInstillRecipe(tuple);
  const preview = previewWorkshop(current.engine, current.session.item, instill, [], tuple);
  const matching = emotionInstillRecipes.filter(r => r.name.toLowerCase().includes(query.toLowerCase())).slice(0, 60);
  return <>
    <Input aria-label="Search notable recipes" type="search" placeholder="Search notable recipes" value={query}
      onChange={e => search(e.target.value)}/>
    <SpringSelect aria-label="Notable recipe" value={notable?.id ?? ''} onChange={e => {
      const recipe = matching.find(r => r.id === e.target.value);
      if (recipe) {
        const [a, b, c] = recipe.emotions;
        setTuple([tokenToId.get(a) ?? '', tokenToId.get(b) ?? '', tokenToId.get(c) ?? '']);
      }
    }}>
      <option value="">Choose a notable</option>
      {matching.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
    </SpringSelect>
    {tuple.map((id, index) => <div key={index} className="ws-inline">
      <CraftArt entry={library.get(id)} size={28}/>
      <SpringSelect aria-label={'Emotion ' + (index + 1)} value={id} onChange={e => {
        const next: [string, string, string] = [...tuple];
        next[index] = e.target.value;
        setTuple(next);
      }}>
        <option value="">Emotion {index + 1}</option>
        {liquids.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
      </SpringSelect>
    </div>)}
    {notable && <strong>{notable.name}</strong>}
    <p className="ws-warning">{preview.reason ?? 'Consumes all three liquids and replaces any instilled notable.'}</p>
    <Button disabled={!!preview.reason} onClick={() => apply(instill, tuple)}>Instil notable</Button>
  </>;
}
