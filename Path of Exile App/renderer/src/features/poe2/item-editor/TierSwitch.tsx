import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { eligibleMods, modifierFamily, modifierLevel, type Engine, type Item, type ModRecord } from '../../../../../crafting-engine/poe2/engine.ts';
import { presetRoll, type Roll, type RollPreset } from './draft-lab-model';
import './draft-lab.css';

function statsText(line: ModRecord) {
  return line.stats.map(stat => ({
    id: stat.id,
    range: stat.min === null || stat.max === null ? 'Unverified' : stat.min === stat.max ? String(stat.min) : Math.min(stat.min, stat.max) + '–' + Math.max(stat.min, stat.max),
  }));
}

type Props = { engine: Engine; item: Item; line: ModRecord; roll: Roll; disabled?: boolean; onReplace: (next: Roll) => boolean };
export function TierSwitch({ engine, item, line, roll, disabled, onReplace }: Props) {
  const [choice, choose] = useState('');
  const [preset, setPreset] = useState<RollPreset>('minimum');
  const alternatives = useMemo(() => eligibleMods(engine, { ...item, modifiers: item.modifiers.filter(row => row.id !== roll.id) })
    .map(row => row.mod).filter(mod => mod.id !== line.id && mod.affixType === line.affixType &&
      modifierFamily(engine, mod) === modifierFamily(engine, line) &&
      mod.stats.every(stat => Number.isSafeInteger(stat.min) && Number.isSafeInteger(stat.max)))
    .sort((a, b) => modifierLevel(engine, a) - modifierLevel(engine, b) || a.id.localeCompare(b.id)), [engine, item, line, roll.id]);
  const next = alternatives.find(option => option.id === choice) ?? alternatives[0];
  if (!alternatives.length || disabled) return null;
  const oldStats = statsText(line);
  const nextStats = next ? statsText(next) : [];
  const stats = [...new Set([...oldStats.map(stat => stat.id), ...nextStats.map(stat => stat.id)])];
  return <details className="draft-tier-switch">
    <summary>Compare family tiers · {alternatives.length} alternatives</summary>
    <label>Source tier
      <SpringSelect value={next?.id ?? ''} aria-label={'Compare tier for ' + line.id} onChange={e => choose(e.target.value)}>
        {alternatives.map(option => <option key={option.id} value={option.id}>{(option.name || option.id) + ' · ilvl ' + modifierLevel(engine, option) + (option.tier ? ' · ' + option.tier : '')}</option>)}
      </SpringSelect>
    </label>
    {next && <>
      <div className="draft-tier-comparison">
        <div><small>Current · ilvl {modifierLevel(engine, line)}</small><strong>{line.text || line.name || line.id}</strong></div>
        <div><small>Candidate · ilvl {modifierLevel(engine, next)}</small><strong>{next.text || next.name || next.id}</strong></div>
      </div>
      <div className="draft-tier-stat-table" role="table" aria-label="Source range comparison">
        <div role="row"><strong role="columnheader">Stat</strong><strong role="columnheader">Current range</strong><strong role="columnheader">Candidate range</strong></div>
        {stats.map(stat => <div role="row" key={stat}><span role="cell">{stat}</span><span role="cell">{oldStats.find(row => row.id === stat)?.range ?? '—'}</span><span role="cell">{nextStats.find(row => row.id === stat)?.range ?? '—'}</span></div>)}
      </div>
      <div className="item-actions">
        <label>Candidate numeric rolls
          <SpringSelect aria-label={'Tier switch roll preset for ' + line.id} value={preset} onChange={e => setPreset(e.target.value as RollPreset)}>
            <option value="minimum">Minimum</option><option value="midpoint">Midpoint</option><option value="maximum">Maximum</option>
          </SpringSelect>
        </label>
        <Button size="sm" onClick={() => onReplace(presetRoll(next, preset))}>Use selected tier</Button>
      </div>
      <small className="draft-lab-muted">Uses exact source bounds. The resulting draft is validated before replacing the current tier.</small>
    </>}
  </details>;
}
