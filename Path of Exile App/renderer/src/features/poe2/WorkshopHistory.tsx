import { CraftCost } from './market/CraftCost';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CraftArt } from './CurrencyPicker';
import { CraftCard, RollChanges } from './WorkshopItem';
import type { Library, SessionState } from './workshop-model';
import { siblingEngine, type Item } from '../../../../crafting-engine/poe2/engine.ts';
import { orbName } from '../../../../crafting-engine/poe2/workshop.ts';

export function Spending({ current, library }: { current: SessionState; library: Library }) {
  const costs = Object.entries(current.session.spentById);
  return <div className="ws-spending">
    <h4>Spent · {costs.reduce((sum, [, n]) => sum + n, 0)}</h4>
    {!costs.length && <small role="status">Starting rolls are free. History clears on reload.</small>}
    {costs.map(([key, n]) => {
      const entry = library.get(key);
      return <span key={key}><CraftArt entry={entry} size={23}/>{entry?.name ?? key}<b>×{n}</b></span>;
    })}
  </div>;
}

export function WorkshopHistory({ current, library, fork, copy }: {
  current: SessionState; library: Library; fork: (step: number) => void; copy: (item: Item) => void;
}) {
  const { history } = current.session;
  const costs: Record<string, number> = {};
  for (const [id, count] of Object.entries(current.session.spentById)) {
    const name = library.get(id)?.name ?? orbName(id) ?? id;
    costs[name] = (costs[name] ?? 0) + count;
  }
  const forItem = (item: Item) => siblingEngine(current.engine, item.base.id)!;
  const [index, select] = useState<number>();
  const selected = index !== undefined && history[index] ? index : history.length - 1;
  const entry = history[selected];
  const separate = entry && (entry.secondary?.length || entry.secondaryAugments?.length ||
    entry.kind === 'currency' && entry.outcome === 'failure') && JSON.stringify(entry.before) === JSON.stringify(entry.after);
  return <section aria-label="Session history" className="ws-history">
    <div><h3>Session steps</h3>
      <Button size="sm" variant="outline" onClick={() => fork(0)}>Fork initial item</Button>
      {history.map((e, i) => {
        const row = library.get(e.kind === 'currency' ? e.id : e.augment.id);
        return <button type="button" key={i} aria-pressed={i === selected} onClick={() => select(i)}>
          <span>{i + 1}</span><CraftArt entry={row} size={28}/>
          {row?.name ?? (e.kind === 'currency' ? orbName(e.id) : e.augment.name)}
        </button>;
      })}
      <Spending current={current} library={library}/>
    </div>
    {entry ? <div>
      <div className="ws-panel-title"><h3>Step {selected + 1}</h3>
        <Button size="sm" variant="outline" onClick={() => fork(selected + 1)}>Fork checkpoint</Button>
      </div>
      <div className="ws-step-cost">
        {!entry.costs.length && <small>No additional material</small>}
        {[...new Set(entry.costs)].map(id => <span key={id}>
          <CraftArt entry={library.get(id)} size={24}/>{library.get(id)?.name ?? orbName(id)}
          <b>×{entry.costs.filter(cost => cost === id).length * (entry.amounts?.[id] ?? 1)}</b>
        </span>)}
        {entry.kind === 'currency' && entry.input && <strong>Two input copies consumed · {entry.outcome} · Artifact cost unknown</strong>}
      </div>
      {entry.secondary?.map((output, i) => <div className="ws-output" key={i}>
        <div className="ws-panel-title">
          <h4>{output.special?.mirrored ? 'Mirrored output' : 'Created item'}</h4>
          <Button size="sm" variant="outline" onClick={() => copy(output)}>Open output copy</Button>
        </div>
        <CraftCard item={output} engine={forItem(output)}/>
      </div>)}
      {entry.kind === 'currency' && !entry.input && entry.outcome === 'failure' && <p className="ws-warning">Soul Core destroyed</p>}
      {entry.destroyedAugments?.map((a, i) => <p key={i}>
        <CraftArt entry={library.get(a.id)} size={32}/>Destroyed · {a.name}</p>)}
      {entry.secondaryAugments?.map((a, i) => <p key={i}>
        <CraftArt entry={library.get(a.id)} size={32}/>Returned · {a.name}</p>)}
      {separate ? <details>
        <summary>Current item unchanged · {entry.after.base.name}</summary>
        <CraftCard item={entry.after} engine={forItem(entry.after)}/>
      </details> : <>
        <div className="ws-compare">
          <div><h4>Before</h4><CraftCard item={entry.before} engine={forItem(entry.before)}/></div>
          <div><h4>After</h4>{entry.after.special?.destroyed ? 'Destroyed' :
            <CraftCard item={entry.after} engine={forItem(entry.after)}/>}</div>
        </div>
        {entry.kind === 'currency' && entry.input && <details><summary>Second input</summary>
          <CraftCard engine={forItem(entry.input)} item={entry.input}/></details>}
        <RollChanges engine={forItem(entry.after)} item={entry.after} before={entry.before}/>
      </>}
      <CraftCost key={current.id} costs={costs}/>
    </div> : <p>Apply a craft to compare exact changes and replay a checkpoint.</p>}
  </section>;
}
