import { useMemo, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Artwork } from '../Artwork';
import { colors, type LootBase, type LootRule } from './model';
import { evaluateDrop, type DropSample, type Rarity, type Remainder, type Trace } from './playground-model';

const rarities: Rarity[] = ['Normal', 'Magic', 'Rare', 'Unique'];
const sampleLimit = 40;

function level(value: number) {
  return Math.max(1, Math.min(100, Math.round(value) || 1));
}

function why(trace: Trace, sample: DropSample) {
  switch (trace.status) {
    case 'winner': return 'First match · exact base and ilvl ≥ ' + trace.rule.minLevel;
    case 'disabled': return 'Disabled';
    case 'different-base': return 'Does not contain ' + sample.base;
    case 'below-level': return 'Item level ' + sample.itemLevel + ' is below ' + trace.rule.minLevel;
    case 'unreached': return 'Skipped after the first match';
  }
}

export function DropPlayground({ bases, rules, onEdit }: {
  bases: LootBase[];
  rules: LootRule[];
  onEdit: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [baseName, setBaseName] = useState('');
  const [areaLevel, setAreaLevel] = useState(75);
  const [itemLevel, setItemLevel] = useState(75);
  const [rarity, setRarity] = useState<Rarity>('Rare');
  const [remainder, setRemainder] = useState<Remainder>('unknown');
  const [samples, setSamples] = useState<DropSample[]>([]);
  const baseByName = useMemo(() => new Map(bases.map(base => [base.name, base])), [bases]);
  const filteredBases = useMemo(() => {
    const words = query.trim().toLocaleLowerCase().split(/\s+/);
    return bases.filter(base => words.every(word => (base.name + ' ' + base.itemClass).toLocaleLowerCase().includes(word))).slice(0, 70);
  }, [bases, query]);
  const currentBase = filteredBases.find(base => base.name === baseName) ?? filteredBases[0];
  const results = useMemo(() => samples.map(sample => ({ sample, result: evaluateDrop(rules, sample, remainder) })), [samples, rules, remainder]);

  function append(names: Array<{ base: string; itemLevel: number }>) {
    setSamples(previous => [...previous, ...names.map(value => ({
      ...value, id: crypto.randomUUID(), areaLevel, rarity,
    }))].slice(0, sampleLimit));
  }

  function addBoundaryPair() {
    if (!currentBase) return;
    const relevant = rules.find(rule => rule.enabled && rule.bases.includes(currentBase.name));
    if (!relevant) {
      append([{ base: currentBase.name, itemLevel }]);
      return;
    }
    const threshold = relevant.minLevel;
    append([
      ...(threshold > 1 ? [{ base: currentBase.name, itemLevel: threshold - 1 }] : []),
      { base: currentBase.name, itemLevel: threshold },
    ]);
  }

  function editSample(id: string, change: Partial<DropSample>) {
    setSamples(old => old.map(sample => sample.id === id ? { ...sample, ...change } : sample));
  }

  return <div className="loot-drop-playground">
    <div className="loot-drop-compose">
      <label>Search drop base<Input type="search" aria-label="Search drop base" placeholder="Base name or class" value={query} onChange={event => { setQuery(event.target.value); setBaseName(''); }} /></label>
      <label>Sample base<SpringSelect aria-label="Sample drop base" value={currentBase?.name ?? ''} onChange={event => setBaseName(event.target.value)}>
        {!filteredBases.length && <option value="">No matching bases</option>}
        {filteredBases.map(base => <option key={base.name} value={base.name}>{base.name}</option>)}
      </SpringSelect></label>
      <label>Area level<Input type="number" min={1} max={100} value={areaLevel} onChange={event => setAreaLevel(level(Number(event.target.value)))} /></label>
      <label>Item level<Input type="number" min={1} max={100} value={itemLevel} onChange={event => setItemLevel(level(Number(event.target.value)))} /></label>
      <label>Rarity<SpringSelect aria-label="Sample drop rarity" value={rarity} onChange={event => setRarity(event.target.value as Rarity)}>
        {rarities.map(value => <option key={value} value={value}>{value}</option>)}
      </SpringSelect></label>
      <Button variant="outline" size="sm" onClick={() => setItemLevel(areaLevel)}>Use area level</Button>
    </div>
    <div className="loot-drop-actions">
      <Button size="sm" disabled={!currentBase || samples.length >= sampleLimit} onClick={() => currentBase && append([{ base: currentBase.name, itemLevel }])}>Add drop</Button>
      <Button size="sm" variant="outline" disabled={!currentBase || samples.length > sampleLimit - 2 || !rules.some(rule => rule.enabled && rule.bases.includes(currentBase.name))}
        onClick={addBoundaryPair}>Add threshold pair</Button>
      <Button size="sm" variant="ghost" disabled={!samples.length} onClick={() => setSamples([])}>Clear samples</Button>
    </div>
    <p className="loot-notice">Area and rarity describe the hypothetical drop. Current Show rules match only the exact base name and item level.</p>
    <label>Assumed remaining filter behavior<SpringSelect aria-label="Assumed remaining filter behavior" value={remainder} onChange={event => setRemainder(event.target.value as Remainder)}>
      <option value="unknown">Unknown visibility outside snippet</option>
      <option value="show">Remaining filter shows unmatched drops</option>
      <option value="hide">Remaining filter hides unmatched drops</option>
    </SpringSelect></label>
    <div className="loot-drop-summary">
      {(['visible', 'hidden', 'unknown'] as const).map(status => <div key={status} data-state={status}>
        <strong>{results.filter(value => value.result.visibility === status).length}</strong>
        <small>{status === 'unknown' ? 'Unresolved' : status === 'hidden' ? 'Hidden by remainder' : 'Visible'}</small>
      </div>)}
    </div>
    <div className="loot-drop-list">
      {results.map(({ sample, result }) => {
        const base = baseByName.get(sample.base);
        const winner = result.winner;
        const border = colors.find(color => color.id === winner?.border)?.css;
        const closest = result.trace.find(trace => trace.status === 'below-level')?.rule;
        return <article key={sample.id} className="loot-drop-card" data-state={result.visibility}
          data-highlighted={Boolean(winner)} style={border ? { '--loot-highlight': border } as CSSProperties : undefined}>
          <header>
            <Artwork name={sample.base} src={base?.icon} kind="item" />
            <div><strong data-item-rarity={sample.rarity}>{sample.base}</strong><small>{sample.rarity} · ilvl {sample.itemLevel} · area {sample.areaLevel}</small></div>
            <Button variant="ghost" size="sm" aria-label={'Remove sample ' + sample.base} onClick={() => setSamples(old => old.filter(value => value.id !== sample.id))}>×</Button>
          </header>
          <div className="loot-drop-outcome">
            <strong>{winner ? 'Show · ' + winner.label : result.visibility === 'hidden' ? 'Hidden by assumed remainder' : result.visibility === 'visible' ? 'Visible by assumed remainder' : 'No matching Show rule'}</strong>
            <small>{winner ? 'Rule ' + (rules.indexOf(winner) + 1) + ' · ilvl ≥ ' + winner.minLevel : 'Visibility outside these rules depends on the remaining filter.'}</small>
            {(winner || closest) && <Button variant="outline" size="sm" onClick={() => onEdit((winner ?? closest)!.id)}>{winner ? 'Edit winning group' : 'Edit below-level group'}</Button>}
          </div>
          <details className="loot-drop-trace">
            <summary>Trace first matching rule</summary>
            <div className="loot-drop-sample-fields">
              <label>Area level<Input type="number" min={1} max={100} value={sample.areaLevel} onChange={event => editSample(sample.id, { areaLevel: level(Number(event.target.value)) })} /></label>
              <label>Item level<Input type="number" min={1} max={100} value={sample.itemLevel} onChange={event => editSample(sample.id, { itemLevel: level(Number(event.target.value)) })} /></label>
              <label>Rarity<SpringSelect aria-label={'Rarity for ' + sample.base} value={sample.rarity} onChange={event => editSample(sample.id, { rarity: event.target.value as Rarity })}>{rarities.map(value => <option key={value}>{value}</option>)}</SpringSelect></label>
            </div>
            <ol>{result.trace.map(trace => <li key={trace.rule.id} data-status={trace.status}><button type="button" onClick={() => onEdit(trace.rule.id)}>{trace.rule.label}</button><small>{why(trace, sample)}</small></li>)}</ol>
            {!result.trace.length && <p className="loot-empty">No rules to evaluate.</p>}
          </details>
        </article>;
      })}
      {!samples.length && <p className="loot-empty">Add a hypothetical drop to see its visibility and exactly which group wins.</p>}
    </div>
  </div>;
}
