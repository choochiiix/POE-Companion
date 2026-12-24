import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { orbName } from '../../../../../crafting-engine/poe2/workshop.ts';
import { CraftArt } from '../CurrencyPicker';
import { CraftCard } from '../WorkshopItem';
import type { Library, SessionState } from '../workshop-model';
import { comparePoints, comparisonPoint, type ComparisonPoint } from './branch-comparison-model';
import './branch-comparison.css';

const signed = (n: number) => (n > 0 ? '+' : '') + n;
type Diff = ReturnType<typeof comparePoints>;
type Line = NonNullable<Diff['mods'][number]['before']>;

function RollDetails({ line }: { line?: Line }) {
  if (!line) return <span className="bc-absent">—</span>;
  return <div className="bc-line">
    <small>{line.scope} · {line.tier === '—' ? 'Tier unavailable' : line.tier}{line.origin && ' · ' + line.origin}</small>
    <strong>{line.text || line.title}</strong>
    <small className="bc-family">{line.family}</small>
    {line.rolls.map(roll => <div key={roll.id} className="bc-roll">
      <span>{roll.id.replaceAll('_', ' ')}</span>
      <b>{roll.raw ?? 'Unrecorded'}{roll.effective !== undefined && roll.effective !== roll.raw ? ' → ' + roll.effective + ' effective' : ''}</b>
      <small>{roll.min === null || roll.max === null ? 'Source range unavailable' : 'Source range ' + roll.min + '–' + roll.max}</small>
    </div>)}
  </div>;
}

function DiffView({ a, b, library }: { a: ComparisonPoint; b: ComparisonPoint; library: Library }) {
  const [showAll, setShowAll] = useState(false);
  const diff = comparePoints(a, b);
  const counts = {
    added: diff.mods.filter(row => row.change === 'Added').length,
    removed: diff.mods.filter(row => row.change === 'Removed').length,
    changed: diff.mods.filter(row => !['Added', 'Removed', 'Unchanged'].includes(row.change)).length,
  };
  return <div className="bc-diff">
    <header><h3>Recorded changes</h3><small>A → B · {a.label} / step {a.step} → {b.label} / step {b.step}</small></header>
    <div className="bc-counts"><span data-tone="add"><b>{counts.added}</b> Added</span>
      <span data-tone="remove"><b>{counts.removed}</b> Removed</span><span data-tone="change"><b>{counts.changed}</b> Changed</span></div>
    <div className="bc-header"><b>A · Before</b><b>B · After</b></div>
    {(a.item.special?.destroyed || b.item.special?.destroyed) && <p className="bc-note">Destroyed outcome present. Remaining stored rolls are checkpoint provenance only.</p>}
    {diff.facts.map(row => <div className="bc-fact" key={row.label}><small>{row.label}</small><div><strong>{row.before ?? '—'}</strong><strong>{row.after ?? '—'}</strong></div></div>)}
    {diff.mods.filter(row => showAll || row.change !== 'Unchanged').map((row, index) =>
      <article className="bc-mod" key={index} data-change={row.change}>
        <div className="bc-mod-title"><b>{row.change}</b><span>{row.before?.title ?? row.after?.title}</span></div>
        <div className="bc-pair"><RollDetails line={row.before}/><RollDetails line={row.after}/></div>
      </article>)}
    {!counts.added && !counts.removed && !counts.changed && !diff.facts.length && <p className="bc-note">No recorded modifier or item-property changes.</p>}
    {diff.mods.some(row => row.change === 'Unchanged') && <Button size="sm" variant="outline" onClick={() => setShowAll(v => !v)}>
      {showAll ? 'Hide unchanged modifiers' : 'Show unchanged modifiers'}</Button>}
    <p className="bc-note">Raw rolls appear with effective values where recorded by the item model. Source ranges describe catalog rolls and may differ from transformed outcomes. Unrecorded values remain uncertain. Families and current base tier labels are sourced directly from the catalog.</p>
    <section className="bc-spend">
      <h4>Currency difference</h4>
      <small>Cumulative material counts from each starting session, with signed B − A difference.</small>
      <div className="bc-money bc-money-head"><span>Material</span><b>A</b><b>B</b><b>Δ</b></div>
      {diff.spend.map(row => <div className="bc-money" key={row.id}>
        <span><CraftArt entry={library.get(row.id)} size={20}/>{library.get(row.id)?.name ?? orbName(row.id)}</span>
        <b>{row.before}</b><b>{row.after}</b><b data-positive={row.delta > 0}>{signed(row.delta)}</b>
      </div>)}
      {!diff.spend.length && <small>No recorded currency spending.</small>}
    </section>
  </div>;
}

export function RouteDiff({ left, right, library }: { left: SessionState; right: SessionState; library: Library }) {
  return <DiffView a={comparisonPoint(left)} b={comparisonPoint(right)} library={library}/>;
}

export function HistoryDiff({ current, library, onFreezeStep }: {
  current: SessionState; library: Library; onFreezeStep: (step: number) => void;
}) {
  const [selected, setSelected] = useState('current');
  const [earlier, setEarlier] = useState('previous');
  const max = current.session.step;
  const last = selected === 'current' ? max : Math.min(max, Number(selected));
  const first = earlier === 'previous' ? Math.max(0, last - 1) : Math.min(last, Number(earlier));
  const a = comparisonPoint(current, first), b = comparisonPoint(current, last);
  return <div className="bc-history">
    <div className="bc-history-head"><div><h3>Current branch history</h3><small>{current.label} · Compare any recorded step with an earlier step</small></div>
      <Button size="sm" variant="outline" onClick={() => { setSelected('current'); setEarlier('previous'); }}>Latest change</Button></div>
    <div className="bc-pair">
      <label>Step A<SpringSelect value={earlier === 'previous' ? earlier : String(first)} onChange={e => setEarlier(e.target.value)}>
        <option value="previous">Previous step</option>{Array.from({ length: last + 1 }, (_, step) => <option key={step} value={step}>Step {step}</option>)}
      </SpringSelect></label>
      <label>Step B<SpringSelect value={selected === 'current' ? selected : String(last)} onChange={e => setSelected(e.target.value)}>
        <option value="current">Current step ({max})</option>{Array.from({ length: max + 1 }, (_, step) => <option key={step} value={step}>Step {step}</option>)}
      </SpringSelect></label>
    </div>
    <div className="bc-pair">
      {[a,b].map((point, index) => <div className="bc-card" key={index}>
        <header><strong>Step {point.step}</strong><Button size="sm" variant="ghost" onClick={() => onFreezeStep(point.step)}>Set freeze step</Button></header>
        {point.item.special?.destroyed ? <p className="bc-note">Item destroyed</p> : <CraftCard engine={point.engine} item={point.item}/>}
      </div>)}
    </div>
    <DiffView a={a} b={b} library={library}/>
  </div>;
}
