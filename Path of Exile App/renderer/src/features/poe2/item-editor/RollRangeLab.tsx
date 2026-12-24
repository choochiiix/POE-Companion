import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ItemCard } from '../ItemCard';
import { type ExactDraft, type ItemData } from './item-bridge';
import { forgeValue, rollPosition, type ForgeAffix } from './forge-model';
import type { RollPreset } from './draft-lab-model';
import { rangeLine, rangeScenario, stageRange } from './roll-range-model';
import './roll-range.css';

const modes: { key: RollPreset; label: string }[] = [
  { key: 'minimum', label: 'Min' }, { key: 'midpoint', label: 'Mid' }, { key: 'maximum', label: 'Max' },
];

export function AffixGhost({ row, raw, data, disabled, onApply }: {
  row: ForgeAffix; raw: ExactDraft; data: ItemData; disabled?: boolean; onApply: (draft: ExactDraft) => boolean;
}) {
  const [mode, choose] = useState<RollPreset>();
  const [source, setSource] = useState<ExactDraft>();
  if (row.locked || !row.stats.some(stat => stat.min !== stat.max)) return null;
  // A changed draft invalidates any previous ghost, including edits from undo or tier swaps.
  const active = source === raw ? mode : undefined;
  const staged = (() => {
    if (!active) return undefined;
    try { return { draft: stageRange(data, raw, active, row.key), error: '' }; }
    catch (error) { return { draft: undefined, error: String(error) }; }
  })();
  const changed = active && row.stats.some(stat => stat.current !== forgeValue(stat, active));
  return <div className="roll-ghost">
    <div className="roll-ghost-controls">
      <small>Preview source rolls</small>
      {modes.map(entry => <Button key={entry.key} size="sm" variant={entry.key === active ? 'secondary' : 'outline'}
        aria-pressed={entry.key === active} disabled={disabled} onClick={() => { choose(entry.key); setSource(raw); }}>
        {entry.label}</Button>)}
    </div>
    {active && <section className="roll-ghost-preview" aria-label="Staged affix ghost preview">
      <small>Hypothetical {active} rolls</small>
      {staged?.draft && <strong>{rangeLine(data, staged.draft, row)}</strong>}
      {staged?.error && <p role="alert">{staged.error}</p>}
      {row.stats.filter(stat => stat.min !== stat.max).map(stat => {
        const next = forgeValue(stat, active), current = rollPosition(stat, stat.current) ?? 0;
        return <div className="roll-ghost-stat" key={stat.key}>
          <span>{stat.id.replaceAll('_', ' ')}</span><b>{stat.current} → {next}</b>
          <div className="roll-ghost-track"><i style={{ left: current + '%' }}/><em style={{ left: (rollPosition(stat, next) ?? 0) + '%' }}/></div>
        </div>;
      })}
      <div className="item-actions">
        <Button size="sm" disabled={disabled || !staged?.draft || !changed} onClick={() => {
          if (staged?.draft && onApply(staged.draft)) { choose(undefined); setSource(undefined); }
        }}>Apply staged rolls</Button>
        <Button variant="ghost" size="sm" onClick={() => choose(undefined)}>Discard preview</Button>
      </div>
    </section>}
  </div>;
}

export function RollRangeLab({ raw, data, disabled, onApply }: {
  raw: ExactDraft; data: ItemData; disabled?: boolean; onApply: (draft: ExactDraft) => boolean;
}) {
  const [open, setOpen] = useState(false);
  const scenario = useMemo(() => {
    if (!open) return undefined;
    try { return { result: rangeScenario(data, raw), error: '' }; }
    catch (error) { return { result: undefined, error: String(error) }; }
  }, [raw, data, open]);
  const result = scenario?.result;
  return <section className="item-box roll-range-lab">
    <div className="roll-range-head"><div><h3>Roll range explorer</h3><small>Compare simultaneous numeric endpoints while preserving locked source rolls.</small></div>
      <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? 'Hide range' : 'Compare low and high'}</Button></div>
    {open && scenario?.error && <p role="alert">{scenario.error}</p>}
    {open && result && <>
      <div className="roll-range-count"><strong>{result.variable} variable lines</strong><span>{result.locked} locked lines retained</span></div>
      <div className="roll-range-cards">
        {([{ label: 'All numeric low', card: result.lowCard, draft: result.low }, { label: 'All numeric high', card: result.highCard, draft: result.high }]).map(({ label, card, draft }) =>
          <div className="roll-range-card" key={label}><h4>{label}</h4><ItemCard snapshot={card} data={data}/>
            <Button variant="outline" size="sm" disabled={disabled || JSON.stringify(raw) === JSON.stringify(draft)} onClick={() => onApply(draft)}>Apply this range</Button></div>)}
      </div>
      {result.totalRanges.length > 0 && <div className="roll-range-totals">
        <h4>Exact represented item totals</h4>
        <div className="roll-range-grid"><span>Stat</span><b>Low</b><b>Current</b><b>High</b><b>Δ</b></div>
        {result.totalRanges.map(row => <div className="roll-range-grid" key={row.id}><span>{row.label}</span><b>{row.low}</b><b>{row.current}</b><b>{row.high}</b><b>{row.delta > 0 ? '+' : ''}{row.delta}</b></div>)}
      </div>}
      <div className="roll-range-lines"><h4>Variable lines</h4>
        {result.lines.filter(line => line.changed.length).map(line => <article key={line.row.key}>
          <small>{line.row.type}</small><div><span>{line.low}</span><span>{line.high}</span></div>
          {line.changed.map(stat => <small key={stat.key}>{stat.id.replaceAll('_', ' ')} · {stat.min} → {stat.max}</small>)}
        </article>)}
        {!result.variable && <p>No independently editable variable rolls on this draft.</p>}
      </div>
      <p className="roll-range-note">Source numeric endpoints are hypothetical. Higher numbers may be undesirable and joint roll feasibility is unverified. Totals cover the existing item-level flat resource, resistance and attribute summary only. They are independent of character calculations and item crafting odds.</p>
    </>}
  </section>;
}
