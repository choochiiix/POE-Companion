import { useMemo, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Artwork } from '../Artwork';
import { colors, type LootBase, type LootRule } from './model';
import { compareRehearsal, rehearsalSample } from './rehearsal-model';
import './rehearsal.css';

export type RehearsalSource = { key: string; label: string; rules: LootRule[] };
type Scope = 'all' | 'changed' | 'overlap' | 'matched';

export function LootRehearsal({ bases, sources, initialLevel, onEdit }: {
  bases: LootBase[]; sources: RehearsalSource[]; initialLevel: number; onEdit:(source: RehearsalSource, rule: LootRule)=>boolean;
}) {
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState('draft');
  const [right, setRight] = useState('');
  const [seed, setSeed] = useState(1);
  const [level, setLevel] = useState(initialLevel);
  const [boundary, setBoundary] = useState(false);
  const [scope, setScope] = useState<Scope>('all');
  const [selected, setSelected] = useState('');
  const [message, setMessage] = useState('');
  const a = sources.find(source => source.key === left) ?? sources[0];
  const b = sources.find(source => source.key === right) ?? sources.find(source => source.key !== a?.key);
  const samples = useMemo(() => a && b ? rehearsalSample(bases, a.rules, b.rules, seed, level, boundary) : [], [bases,a,b,seed,level,boundary]);
  const rows = useMemo(() => a && b ? compareRehearsal(samples, a.rules, b.rules) : [], [samples,a,b]);
  const baseByName = useMemo(() => new Map(bases.map(base => [base.name, base])), [bases]);
  const visible = rows.filter(row => scope === 'all' || (scope === 'changed' && row.change !== 'same') || (scope === 'overlap' && row.overlap) || (scope === 'matched' && (row.a.winner || row.b.winner)));
  const inspected = visible.find(row => row.sample.id === selected) ?? visible[0];
  const changed = rows.filter(row => row.change !== 'same');
  const overlap = rows.filter(row => row.overlap);
  const missing = [a,b].flatMap(source => source ? source.rules.flatMap(rule => rule.enabled ? rule.bases.filter(name => !baseByName.has(name)) : []) : []);
  const edit = (source: RehearsalSource, rule: LootRule) => {
    if (onEdit(source,rule)) setOpen(false);
    else setMessage('The selected draft cannot be opened safely. Save the active draft or make room on the parked draft shelf.');
  };
  function sourceSelect(side:'left'|'right', current: string) {
    return <SpringSelect aria-label={side + ' filter set'} value={current} onChange={event => { (side === 'left' ? setLeft : setRight)(event.target.value); setSelected(''); }}>
      {sources.map(source => <option value={source.key} key={source.key}>{source.label}</option>)}
    </SpringSelect>;
  }
  return <>
    <Button variant="outline" disabled={!bases.length} onClick={() => { setOpen(true); setLevel(initialLevel); setMessage(''); }}>Loot rehearsal</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="loot-rehearsal-dialog">
        <DialogHeader><DialogTitle>Loot rehearsal</DialogTitle><DialogDescription>Compare exact Show rules against the same hypothetical item sample. Catalog coverage only. Unmatched items remain unresolved.</DialogDescription></DialogHeader>
        {sources.length < 2 ? <div className="loot-rehearsal-empty">Save or park a second filter set to compare it with the active draft.</div> : a && b && <>
          <div className="loot-rehearsal-controls">
            <label>Item level <Input type="number" min={1} max={100} value={level} onChange={event => setLevel(Math.max(1,Math.min(100,Math.round(Number(event.target.value)) || 1)))}/></label>
            <label>Sample seed <Input type="number" min={0} max={2147483647} value={seed} onChange={event => setSeed(Math.max(0, Math.min(2147483647, Math.round(Number(event.target.value)) || 0)))}/></label>
            <Button variant="outline" onClick={() => setSeed(old => (old + 1) % 2147483647)}>Next sample</Button>
            <label className="loot-rehearsal-boundary"><input type="checkbox" checked={boundary} onChange={event => setBoundary(event.target.checked)}/> Probe adjacent levels at nearest rule threshold</label>
          </div>
          <div className="loot-rehearsal-summary">
            {([['all', rows.length, 'Samples'], ['changed',changed.length,'Changed outcomes'], ['overlap',overlap.length,'Overlapping rules'], ['matched', rows.filter(row=>row.a.winner || row.b.winner).length, 'Matched by either']] as const).map(([value,count,label]) => <button key={value} type="button" aria-pressed={scope===value} onClick={()=>setScope(value)}><strong>{count}</strong><small>{label}</small></button>)}
          </div>
          {missing.length > 0 && <p role="status">Some enabled rules refer to {new Set(missing).size} base names missing from the local catalog. They cannot be rehearsed.</p>}
          <div className="loot-rehearsal-scenes">
            {([['left',a,'a'],['right',b,'b']] as const).map(([side,source,resultKey]) => <section key={side}>
              <header><span>{side === 'left' ? 'A' : 'B'}</span>{sourceSelect(side,source.key)}<small>{rows.filter(row => row[resultKey].winner).length} shown</small></header>
              <div className="loot-rehearsal-ground">
                {visible.map(row => {
                  const winner = row[resultKey].winner, base = baseByName.get(row.sample.base);
                  const color = colors.find(value=>value.id===winner?.border)?.css;
                  return <button key={row.sample.id} type="button" className="loot-rehearsal-label" data-matched={!!winner} data-change={row.change !== 'same'} aria-pressed={row.sample.id === inspected?.sample.id} style={{'--match-color':color} as CSSProperties} onClick={()=>setSelected(row.sample.id)} title={(winner?.label ?? 'No matching Show rule') + ' · ilvl ' + row.sample.itemLevel}>
                    <Artwork name={row.sample.base} kind="item" src={base?.icon ?? null}/>
                    <span><strong>{row.sample.base}</strong><small>ilvl {row.sample.itemLevel} · {winner ? 'Show' : 'Unresolved'}</small></span>
                  </button>;
                })}
                {!visible.length && <p>No samples in this view.</p>}
              </div>
            </section>)}
          </div>
          {inspected && <section className="loot-rehearsal-inspector" aria-label="Selected sample provenance">
            <header><Artwork name={inspected.sample.base} kind="item" src={baseByName.get(inspected.sample.base)?.icon ?? null}/><div><strong>{inspected.sample.base}</strong><small>Item level {inspected.sample.itemLevel} · {inspected.overlap ? 'Overlapping eligible rules · ' : ''}{inspected.change === 'same' ? 'Same highlight outcome' : inspected.change === 'added' ? 'New Show match in B' : inspected.change === 'removed' ? 'Show match absent in B' : 'Different border color'}</small></div></header>
            <div>{([[a,inspected.a],[b,inspected.b]] as const).map(([source,result],index) => <article key={index}>
              <h4>{index===0?'A':'B'} · {source.label}</h4>
              {result.winner ? <><p><strong style={{color:colors.find(color=>color.id===result.winner?.border)?.css}}>{result.winner.label}</strong> · First match #{source.rules.findIndex(rule=>rule.id===result.winner?.id)+1} · ilvl ≥ {result.winner.minLevel}</p><Button variant="outline" size="sm" onClick={()=>edit(source,result.winner!)}>Edit winning rule</Button></> : <p>No matching Show rule.</p>}
              <div className="loot-rehearsal-trace">{source.rules.filter(rule=>rule.bases.includes(inspected.sample.base)).map(rule=>{
                const status = !rule.enabled ? 'Disabled' : rule.minLevel>inspected.sample.itemLevel ? 'Below threshold' : result.winner?.id===rule.id ? 'Winner' : 'Shadowed by first match';
                return <div key={rule.id}><span>{source.rules.indexOf(rule)+1}. {rule.label}</span><small>ilvl ≥ {rule.minLevel} · {status}</small><Button variant="ghost" size="sm" onClick={()=>edit(source,rule)}>Edit</Button></div>;
              })}</div>
            </article>)}</div>
          </section>}
          {message && <p role="alert">{message}</p>}
          <footer>Samples are deterministic catalog selections biased toward either filter's target names. No loot frequency or drop-rate assumptions.</footer>
        </>}
      </DialogContent>
    </Dialog>
  </>;
}
