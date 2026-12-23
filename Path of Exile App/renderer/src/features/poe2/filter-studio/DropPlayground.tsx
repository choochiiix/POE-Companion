import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { RotateCcw, Plus, CloseIcon, Crosshair } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { colors, type LootBase, type LootRule } from './model';
import { evaluateDrop, type DropSample, type Rarity, type Remainder, type Trace } from './playground-model';

const rarities: Rarity[] = ['Normal', 'Magic', 'Rare', 'Unique'];
const sampleLimit = 40;
const zero = { x: 0, y: 0 };
type Position = { x: number; y: number };
type Visibility = 'all' | 'visible' | 'hidden' | 'unknown';
type Drag = { id: string; start: Position; offset: Position; bounds: { left: number; right: number; top: number; bottom: number } };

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

function outcomeText(result: ReturnType<typeof evaluateDrop>) {
  return result.winner ? 'Show · ' + result.winner.label : result.visibility === 'hidden'
    ? 'Hidden by assumed remainder' : result.visibility === 'visible' ? 'Visible by assumed remainder' : 'No matching Show rule';
}

export function DropPlayground({ bases, rules, previewNames, previewLevel, groupNames, onEdit }: {
  bases: LootBase[];
  rules: LootRule[];
  previewNames: readonly string[];
  previewLevel: number;
  groupNames: readonly string[];
  onEdit: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [baseName, setBaseName] = useState('');
  const [areaLevel, setAreaLevel] = useState(75);
  const [itemLevel, setItemLevel] = useState(75);
  const [rarity, setRarity] = useState<Rarity>('Rare');
  const [remainder, setRemainder] = useState<Remainder>('unknown');
  const [samples, setSamples] = useState<DropSample[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [positions, setPositions] = useState<Record<string, Position>>({});
  const [scope, setScope] = useState<Visibility>('all');
  const [dragging, setDragging] = useState('');
  const initialized = useRef(false);
  const drag = useRef<Drag | undefined>(undefined);
  const ground = useRef<HTMLDivElement>(null);
  const baseByName = useMemo(() => new Map(bases.map(base => [base.name, base])), [bases]);
  const filteredBases = useMemo(() => {
    const words = query.trim().toLocaleLowerCase().split(/\s+/);
    return bases.filter(base => words.every(word => (base.name + ' ' + base.itemClass).toLocaleLowerCase().includes(word))).slice(0, 70);
  }, [bases, query]);
  const currentBase = filteredBases.find(base => base.name === baseName) ?? filteredBases[0];
  const results = useMemo(() => samples.map(sample => ({ sample, result: evaluateDrop(rules, sample, remainder) })), [samples, rules, remainder]);
  const visibleResults = results.filter(row => scope === 'all' || row.result.visibility === scope);
  const inspected = visibleResults.find(row => row.sample.id === selectedId) ?? visibleResults[0];
  const selectedSample = inspected?.sample;
  const selectedResult = inspected?.result;
  const selectedBase = selectedSample && baseByName.get(selectedSample.base);
  const selectedWinner = selectedResult?.winner;
  const closest = selectedResult?.trace.find(trace => trace.status === 'below-level')?.rule;
  const selectedBorder = colors.find(color => color.id === selectedWinner?.border)?.css;

  useEffect(() => {
    if (initialized.current || !previewNames.length) return;
    initialized.current = true;
    const starting = previewNames.slice(0, 7).map(base => ({
      id: crypto.randomUUID(), base, areaLevel: previewLevel, itemLevel: previewLevel, rarity: 'Normal' as const,
    }));
    setSamples(starting);
    setSelectedId(starting[0]?.id ?? '');
  }, [previewNames, previewLevel]);

  function append(names: Array<{ base: string; itemLevel: number }>) {
    const added = names.slice(0, sampleLimit - samples.length).map(value => ({
      ...value, id: crypto.randomUUID(), areaLevel, rarity,
    }));
    setSamples(previous => [...previous, ...added].slice(0, sampleLimit));
    if (added.length) { setSelectedId(added[0]!.id); setScope('all'); }
  }

  function stagePreview() {
    const next = previewNames.slice(0, Math.min(sampleLimit, 12)).map(base => ({
      id: crypto.randomUUID(), base, areaLevel: previewLevel, itemLevel: previewLevel, rarity,
    }));
    setSamples(next); setSelectedId(next[0]?.id ?? ''); setPositions({}); setScope('all');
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

  function removeSample(id: string) {
    setSamples(old => old.filter(sample => sample.id !== id));
    setPositions(old => { const { [id]: removed, ...rest } = old; return rest; });
    if (selectedId === id) setSelectedId('');
  }

  function beginDrag(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (event.button !== 0 || !ground.current) return;
    const label = event.currentTarget.getBoundingClientRect();
    const stage = ground.current.getBoundingClientRect();
    const offset = positions[id] ?? zero;
    setSelectedId(id);
    drag.current = {
      id, start: { x: event.clientX, y: event.clientY }, offset,
      bounds: { left: stage.left - label.left + offset.x + 4, right: stage.right - label.right + offset.x - 4,
        top: stage.top - label.top + offset.y + 4, bottom: stage.bottom - label.bottom + offset.y - 4 },
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveLabel(event: PointerEvent<HTMLButtonElement>, id: string) {
    const transaction = drag.current;
    if (!transaction || transaction.id !== id) return;
    const x = event.clientX - transaction.start.x, y = event.clientY - transaction.start.y;
    if (Math.abs(x) + Math.abs(y) < 4 && dragging !== id) return;
    setDragging(id);
    const { bounds, offset } = transaction;
    setPositions(old => ({ ...old, [id]: {
      x: Math.max(bounds.left, Math.min(bounds.right, offset.x + x)),
      y: Math.max(bounds.top, Math.min(bounds.bottom, offset.y + y)),
    } }));
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    drag.current = undefined;
    setDragging('');
  }

  return <div className="loot-drop-playground">
    <div className="loot-drop-stage-heading">
      <div><h3>Ground preview</h3><small>{samples.length}/{sampleLimit} hypothetical drops</small></div>
      <Button variant="ghost" size="sm" disabled={!Object.keys(positions).length} onClick={() => setPositions({})}><RotateCcw size={14}/>Reset layout</Button>
    </div>
    <div className="loot-drop-summary" role="group" aria-label="Filter stage visibility">
      {(['visible', 'hidden', 'unknown'] as const).map(status => <button key={status} type="button" data-state={status}
        aria-pressed={scope === status} onClick={() => setScope(scope === status ? 'all' : status)}>
        <strong>{results.filter(value => value.result.visibility === status).length}</strong>
        <small>{status === 'unknown' ? 'Unresolved' : status === 'hidden' ? 'Hidden by remainder' : 'Visible'}</small>
      </button>)}
    </div>
    <div className="loot-ground-scroll">
      <div ref={ground} className="loot-ground" aria-label="Hypothetical ground labels">
        {visibleResults.map(({ sample, result }) => {
          const base = baseByName.get(sample.base);
          const border = colors.find(color => color.id === result.winner?.border)?.css;
          const offset = positions[sample.id] ?? zero;
          const selected = inspected?.sample.id === sample.id;
          return <button type="button" key={sample.id} className="loot-ground-label"
            aria-label={sample.base + ' · ilvl ' + sample.itemLevel + ' · ' + outcomeText(result)}
            aria-pressed={selected} data-state={result.visibility} data-highlighted={!!result.winner}
            data-dragging={dragging === sample.id}
            style={{ '--loot-highlight': border, transform: `translate(${offset.x}px, ${offset.y}px)` } as CSSProperties}
            onClick={() => setSelectedId(sample.id)}
            onPointerDown={event => beginDrag(event, sample.id)}
            onPointerMove={event => moveLabel(event, sample.id)}
            onPointerUp={endDrag} onPointerCancel={endDrag}>
            <Artwork name={sample.base} src={base?.icon} kind="item"/>
            <span><strong data-item-rarity={sample.rarity}>{sample.base}</strong>
              <small>ilvl {sample.itemLevel}{result.visibility === 'hidden' ? ' · hidden' : result.visibility === 'unknown' && !result.winner ? ' · unresolved' : ''}</small></span>
            {selected && <Crosshair size={13} aria-hidden="true"/>}
          </button>;
        })}
        {!visibleResults.length && <p className="loot-stage-empty">{samples.length ? 'No samples in this visibility group.' : 'Add a hypothetical ground drop to begin.'}</p>}
      </div>
    </div>
    <div className="loot-stage-legend">
      <span>Drag labels to rearrange · click to inspect</span>
      <span>{scope === 'all' ? 'All samples' : 'Showing ' + scope + ' samples'}</span>
    </div>

    {selectedSample && selectedResult && <section className="loot-drop-inspector" aria-label="Selected drop inspection"
      data-highlighted={!!selectedWinner} style={{ '--loot-highlight': selectedBorder } as CSSProperties}>
      <header>
        <Artwork name={selectedSample.base} src={selectedBase?.icon} kind="item"/>
        <div><small>Selected sample</small><strong data-item-rarity={selectedSample.rarity}>{selectedSample.base}</strong>
          <span>{selectedSample.rarity} · item level {selectedSample.itemLevel} · area {selectedSample.areaLevel}</span></div>
        <Button variant="ghost" size="icon-sm" aria-label={'Remove sample ' + selectedSample.base} onClick={() => removeSample(selectedSample.id)}><CloseIcon/></Button>
      </header>
      <div className="loot-drop-outcome" data-state={selectedResult.visibility}>
        <strong>{outcomeText(selectedResult)}</strong>
        <small>{selectedWinner
          ? 'Rule ' + (rules.indexOf(selectedWinner) + 1) + ' wins: exact name · ' + selectedSample.itemLevel + ' ≥ ' + selectedWinner.minLevel
          : closest ? 'No group wins at ilvl ' + selectedSample.itemLevel + '; first below-level match needs ' + closest.minLevel + '.'
          : 'No enabled group contains this exact base name.'}</small>
        {(selectedWinner || closest) && <Button variant="outline" size="sm" onClick={() => onEdit((selectedWinner ?? closest)!.id)}>
          {selectedWinner ? 'Edit winning group' : 'Edit below-level group'}</Button>}
      </div>
      <div className="loot-drop-sample-fields">
        <label>Area level<Input type="number" min={1} max={100} value={selectedSample.areaLevel} onChange={event => editSample(selectedSample.id, { areaLevel: level(Number(event.target.value)) })}/></label>
        <label>Item level<Input type="number" min={1} max={100} value={selectedSample.itemLevel} onChange={event => editSample(selectedSample.id, { itemLevel: level(Number(event.target.value)) })}/></label>
        <label>Rarity<SpringSelect aria-label={'Rarity for ' + selectedSample.base} value={selectedSample.rarity}
          onChange={event => editSample(selectedSample.id, { rarity: event.target.value as Rarity })}>{rarities.map(value => <option key={value}>{value}</option>)}</SpringSelect></label>
      </div>
      <details className="loot-drop-trace">
        <summary>First-match rule trace · {selectedResult.trace.length} groups</summary>
        <ol>{selectedResult.trace.map((trace, index) => <li key={trace.rule.id} data-status={trace.status}>
          <button type="button" onClick={() => onEdit(trace.rule.id)}>{index + 1} · {trace.rule.label}</button>
          <small>{why(trace, selectedSample)}</small></li>)}</ol>
        {!selectedResult.trace.length && <p className="loot-empty">No rules to evaluate.</p>}
      </details>
    </section>}

    <details className="loot-drop-compose-panel">
      <summary><strong>Add custom drop or threshold test</strong><Plus size={15}/></summary>
      <div className="loot-drop-compose">
        <label>Search drop base<Input type="search" aria-label="Search drop base" placeholder="Base name or class" value={query}
          onChange={event => { setQuery(event.target.value); setBaseName(''); }} /></label>
        <label>Sample base<SpringSelect aria-label="Sample drop base" value={currentBase?.name ?? ''} onChange={event => setBaseName(event.target.value)}>
          {!filteredBases.length && <option value="">No matching bases</option>}
          {filteredBases.map(base => <option key={base.name} value={base.name}>{base.name}</option>)}
        </SpringSelect></label>
        <label>Area level<Input type="number" min={1} max={100} value={areaLevel} onChange={event => setAreaLevel(level(Number(event.target.value)))} /></label>
        <label>Item level<Input type="number" min={1} max={100} value={itemLevel} onChange={event => setItemLevel(level(Number(event.target.value)))} /></label>
        <label>Rarity<SpringSelect aria-label="Sample drop rarity" value={rarity} onChange={event => setRarity(event.target.value as Rarity)}>
          {rarities.map(value => <option key={value}>{value}</option>)}
        </SpringSelect></label>
        <Button variant="outline" size="sm" onClick={() => setItemLevel(areaLevel)}>Use area level</Button>
      </div>
      <div className="loot-drop-actions">
        <Button size="sm" disabled={!currentBase || samples.length >= sampleLimit} onClick={() => currentBase && append([{ base: currentBase.name, itemLevel }])}>Add drop</Button>
        <Button size="sm" variant="outline" disabled={!currentBase || samples.length > sampleLimit - 2 || !rules.some(rule => rule.enabled && rule.bases.includes(currentBase.name))}
          onClick={addBoundaryPair}>Add threshold pair</Button>
      </div>
    </details>
    <div className="loot-drop-actions loot-stage-actions">
      <Button variant="outline" size="sm" disabled={!previewNames.length} onClick={stagePreview}>Replace stage with overview</Button>
      <Button variant="outline" size="sm" disabled={!groupNames.length || samples.length >= sampleLimit}
        onClick={() => append(groupNames.slice(0, sampleLimit - samples.length).map(base => ({ base, itemLevel })))}>Add group bases</Button>
      <Button variant="ghost" size="sm" disabled={!samples.length} onClick={() => {
        setSamples([]); setPositions({}); setSelectedId(''); setScope('all');
      }}>Clear samples</Button>
    </div>
    <label>Assumed remaining filter behavior<SpringSelect aria-label="Assumed remaining filter behavior" value={remainder}
      onChange={event => setRemainder(event.target.value as Remainder)}>
      <option value="unknown">Unknown visibility outside snippet</option>
      <option value="show">Remaining filter shows unmatched drops</option>
      <option value="hide">Remaining filter hides unmatched drops</option>
    </SpringSelect></label>
    <small className="loot-stage-note">Illustrative ground labels use actual local base names. Only exact name and item level affect these Show rules; area, rarity and the remaining filter are hypothetical.</small>
  </div>;
}
