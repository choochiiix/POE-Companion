import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { ChevronDown, ChevronUp, Move } from '@/components/ui/icons';
import { fetchJson } from '@/adapters/api';
import { Artwork } from '../Artwork';
import { downloadText } from '../ForeignTransfer';
import type { ItemCatalogData } from '../items-types';
import {
  collapseBases, colors, compileRules, exportFilename, maxBases, maxRules, maxSets,
  moveRule, parseSets, simulate, subscribeTemporaryGoals, validateRules, type Border, type LootBase, type LootRule, type LootSet,
} from './model';
import { DropPlayground } from './DropPlayground';
import { FilterImportDialog } from './FilterImportDialog';
import { LootRehearsal, type RehearsalSource } from './LootRehearsal';
import { diagnoseRules } from './playground-model';
import './loot-filter.css';

const storageKey = 'poe-companion.poe2.loot-filter-sets.v1';
let sessionSets: LootSet[] | undefined;
type ParkedDraft = { id: string; name: string; rules: LootRule[]; loadedId: string; savedChoice: string; selectedId: string };
const maxParkedDrafts = 8;
const draftName = 'My loot filter';

function readSaved() {
  let raw: string | null;
  try { raw = localStorage.getItem(storageKey); }
  catch { return { sets: sessionSets ?? [], raw: null, warning: 'Saved sets are session only.', invalid: false }; }
  try {
    return { sets: sessionSets ?? parseSets(raw), raw, warning: sessionSets ? 'Saved sets are session only.' : '', invalid: false };
  } catch {
    return { sets: [], raw, warning: 'Saved filters could not be read. Draft editing and export are available.', invalid: true };
  }
}

function newRule(label: string, previous?: LootRule): LootRule {
  return {
    label, id: crypto.randomUUID(), enabled: true,
    bases: previous?.bases ? [...previous.bases] : [],
    minLevel: previous?.minLevel ?? 1, border: previous?.border ?? 2,
  };
}

function colorFor(rule: LootRule | undefined) {
  return colors.find(color => color.id === rule?.border)?.css;
}

function clampLevel(value: number) {
  return Number.isFinite(value) ? Math.max(1, Math.min(100, Math.round(value))) : 1;
}

function BaseRow({ base, children }: { base: LootBase; children?: ReactNode }) {
  return <span className="loot-base-row">
    <Artwork name={base.name} src={base.icon} kind="item" />
    <span><strong>{base.name}</strong><small>{base.itemClass}{base.records > 1 ? ' · ' + base.records + ' source records' : ''}</small></span>
    {children}
  </span>;
}

export default function LootFilterStudio({ active = true }: { active?: boolean }) {
  const [stored, setStored] = useState(readSaved);
  const [catalog, setCatalog] = useState<ItemCatalogData>();
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [rules, setRules] = useState<LootRule[]>(() => [newRule('Wanted bases')]);
  const [selectedId, setSelectedId] = useState('');
  const blankRules = useRef(rules);
  const [name, setName] = useState(draftName);
  const [loadedId, setLoadedId] = useState('');
  const [savedChoice, setSavedChoice] = useState('');
  const [parked, setParked] = useState<ParkedDraft[]>([]);
  const [parkedChoice, setParkedChoice] = useState('');
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [itemClass, setItemClass] = useState('all');
  const [catalogLimit, setCatalogLimit] = useState(80);
  const [sampleLevel, setSampleLevel] = useState(75);
  const [simulationMode, setSimulationMode] = useState<'catalog' | 'drops'>('drops');
  const [sampleScope, setSampleScope] = useState<'all' | 'matched' | 'unchanged'>('all');
  const [sampleQuery, setSampleQuery] = useState('');
  const [sampleLimit, setSampleLimit] = useState(60);
  const [dragId, setDragId] = useState('');
  const dragRef = useRef('');

  useEffect(() => {
    if (!active) return;
    return subscribeTemporaryGoals(temporaryGoal => {
      setRules(rows => rows.some(rule => rule.id === temporaryGoal.id) ? rows : [...rows, temporaryGoal]);
      setSelectedId(temporaryGoal.id);
      setMessage('Temporary Workshop goal added to this draft for preview. Save only if you want to keep it, and retire it once the goal is filled.');
    });
  }, [active]);

  useEffect(() => {
    if (!active || catalog) return;
    let live = true;
    setLoadError('');
    fetchJson<ItemCatalogData>('/poe2/items/items.json').then(data => {
      if (!Array.isArray(data.bases) || data.bases.some(base => typeof base.name !== 'string' || typeof base.itemClass !== 'string')) {
        throw new Error('Invalid local base records.');
      }
      if (live) setCatalog(data);
    }).catch(error => { if (live) setLoadError(error.message || 'Local base records could not be opened.'); });
    return () => { live = false; };
  }, [active, catalog, attempt]);

  const bases = useMemo(() => collapseBases(catalog?.bases ?? []), [catalog]);
  const available = useMemo(() => new Set(bases.map(base => base.name)), [bases]);
  const diagnostics = useMemo(() => diagnoseRules(rules, available), [rules, available]);
  const classes = useMemo(() => [...new Set(bases.map(base => base.itemClass))].sort(), [bases]);
  const selected = rules.find(rule => rule.id === selectedId) ?? rules[0];
  const selectedDiagnostic = selected ? diagnostics.get(selected.id) : undefined;
  const selectedBases = useMemo(() => new Set(selected?.bases ?? []), [selected]);
  const catalogMatches = useMemo(() => {
    const words = query.trim().toLocaleLowerCase().split(/\s+/);
    return bases.filter(base => (itemClass === 'all' || base.itemClass === itemClass) &&
      words.every(word => (base.name + ' ' + base.itemClass).toLocaleLowerCase().includes(word)));
  }, [bases, query, itemClass]);
  const displayed = catalogMatches.slice(0, catalogLimit);
  const additions = displayed.filter(base => !selectedBases.has(base.name));
  const tooMany = additions.length > maxBases - selectedBases.size;
  const simulation = useMemo(() => simulate(rules, bases, sampleLevel), [rules, bases, sampleLevel]);
  const ruleById = useMemo(() => new Map(rules.map(rule => [rule.id, rule])), [rules]);
  const preview = useMemo(() => {
    const words = sampleQuery.trim().toLocaleLowerCase().split(/\s+/);
    return bases.filter(base => {
      const matched = simulation.winnerByBase.has(base.name);
      return (sampleScope === 'all' || (sampleScope === 'matched' ? matched : !matched)) &&
        words.every(word => (base.name + ' ' + base.itemClass).toLocaleLowerCase().includes(word));
    }).sort((a, b) => Number(simulation.winnerByBase.has(b.name)) - Number(simulation.winnerByBase.has(a.name)));
  }, [bases, simulation, sampleScope, sampleQuery]);
  const compiled = useMemo(() => {
    if (!catalog) return { text: '', error: '' };
    try { return { text: compileRules(rules, available), error: '' }; }
    catch (error) { return { text: '', error: error instanceof Error ? error.message : 'Could not compile rules.' }; }
  }, [rules, available, catalog]);
  const loaded = stored.sets.find(set => set.id === loadedId);
  const dirty = loaded ? loaded.name !== name || JSON.stringify(loaded.rules) !== JSON.stringify(rules) : true;

  const untouched = !loadedId && name === draftName && rules === blankRules.current;
  const needsParking = dirty && !untouched;

  function currentDraft(): ParkedDraft {
    return { id: crypto.randomUUID(), name, rules: rules.map(rule => ({ ...rule, bases: [...rule.bases] })), loadedId, savedChoice, selectedId };
  }

  function parkCurrentDraft() {
    if (!needsParking) return true;
    if (parked.length >= maxParkedDrafts) {
      setMessage('The draft shelf is full. Save this draft or return to a parked one.');
      return false;
    }
    const previous = currentDraft();
    setParked(drafts => [...drafts, previous]);
    setParkedChoice(previous.id);
    return true;
  }

  function openImportedDraft(nextName: string, nextRules: LootRule[]) {
    try {
      const checked = validateRules(nextRules);
      if (!parkCurrentDraft()) return false;
      setRules(checked);
      setName(nextName);
      setLoadedId('');
      setSavedChoice('');
      setSelectedId('');
      setMessage('Opened ' + nextName + '.' + (needsParking ? ' Previous draft parked.' : ''));
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to open imported draft.');
      return false;
    }
  }

  function switchParked(targetId = parkedChoice) {
    const target = parked.find(draft => draft.id === targetId);
    if (!target) return;
    const remaining = parked.filter(draft => draft.id !== target.id);
    if (needsParking) remaining.push(currentDraft());
    setParked(remaining);
    setParkedChoice(remaining.at(-1)?.id ?? '');
    setRules(target.rules.map(rule => ({ ...rule, bases: [...rule.bases] })));
    setName(target.name);
    setLoadedId(target.loadedId);
    setSavedChoice(target.savedChoice);
    setSelectedId(target.selectedId);
    setMessage('Returned to ' + target.name + '.');
  }
  function editRule(id: string, change: Partial<LootRule>) {
    setRules(current => current.map(rule => rule.id === id ? { ...rule, ...change } : rule));
  }

  function addRule(copy?: LootRule) {
    if (rules.length >= maxRules) return;
    const rule = newRule(copy ? (copy.label + ' copy').slice(0, 96) : 'Group ' + (rules.length + 1), copy);
    setRules(current => [...current, rule]);
    setSelectedId(rule.id);
  }

  function removeRule(id: string) {
    setRules(current => current.filter(rule => rule.id !== id));
    if (selectedId === id) setSelectedId('');
  }

  function reorder(id: string, targetId: string) {
    setRules(current => moveRule(current, id, targetId));
    setSelectedId(id);
  }

  function step(id: string, amount: number) {
    const index = rules.findIndex(rule => rule.id === id);
    const target = rules[index + amount];
    if (target) reorder(id, target.id);
  }

  function toggleBase(base: string) {
    if (!selected || !available.has(base)) return;
    const next = selectedBases.has(base) ? selected.bases.filter(value => value !== base) : [...selected.bases, base];
    if (next.length <= maxBases) editRule(selected.id, { bases: next });
  }

  function addVisible() {
    if (!selected || !additions.length || tooMany) return;
    editRule(selected.id, { bases: [...selected.bases, ...additions.map(base => base.name)] });
  }

  function openSaved(id: string) {
    const set = stored.sets.find(value => value.id === id);
    if (!set || !parkCurrentDraft()) return false;
    setRules(set.rules.map(rule => ({ ...rule, bases: [...rule.bases] })));
    setName(set.name);
    setLoadedId(set.id);
    setSavedChoice(set.id);
    setSelectedId('');
    setMessage('Opened ' + set.name + '.' + (needsParking ? ' Previous draft parked.' : ''));
    return true;
  }

  function fresh() {
    if (untouched || !parkCurrentDraft()) return;
    const empty = [newRule('Wanted bases')];
    blankRules.current = empty;
    setName(draftName);
    setRules(empty);
    setSelectedId('');
    setLoadedId('');
    setSavedChoice('');
    setMessage(needsParking ? 'Previous draft parked.' : 'New draft opened.');
  }

  function persist(next: LootSet[]) {
    try {
      const validated = parseSets(JSON.stringify(next));
      if (stored.invalid) throw new Error('Existing saved data could not be validated. It has been preserved. Export your draft or reopen after resolving the saved data.');
      let raw: string | null;
      try { raw = localStorage.getItem(storageKey); }
      catch { raw = stored.raw; }
      if (raw !== stored.raw) throw new Error('Saved sets changed elsewhere. Reopen the studio before saving.');
      const encoded = JSON.stringify(validated);
      try {
        localStorage.setItem(storageKey, encoded);
        sessionSets = undefined;
        setStored({ sets: validated, raw: encoded, warning: '', invalid: false });
      } catch {
        sessionSets = validated;
        setStored({ sets: validated, raw, warning: 'Saved sets are session only.', invalid: false });
      }
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save filter set.');
      return false;
    }
  }

  function save(copy = false) {
    if (!name.trim()) { setMessage('Enter a filter name.'); return; }
    const id = !copy && loadedId ? loadedId : crypto.randomUUID();
    const set = { id, name: name.trim(), rules };
    if (stored.sets.some(value => value.id !== id && value.name.toLocaleLowerCase() === set.name.toLocaleLowerCase())) {
      setMessage('Choose a distinct name for this filter set.'); return;
    }
    const existing = stored.sets.some(value => value.id === id);
    const next = existing ? stored.sets.map(value => value.id === id ? set : value) : [...stored.sets, set];
    if (persist(next)) {
      setLoadedId(id);
      setSavedChoice(id);
      setName(set.name);
      setMessage('Saved ' + set.name + '.');
    }
  }

  const rehearsalSources = useMemo<RehearsalSource[]>(() => [
    { key: 'draft', label: 'Draft · ' + name, rules },
    ...stored.sets.map(set => ({ key: 'saved:' + set.id, label: 'Saved · ' + set.name, rules: set.rules })),
    ...parked.map(draft => ({ key: 'parked:' + draft.id, label: 'Parked · ' + draft.name, rules: draft.rules })),
  ], [name, rules, stored.sets, parked]);

  function editRehearsal(source: RehearsalSource, rule: LootRule) {
    if (source.key.startsWith('saved:')) {
      if (!openSaved(source.key.slice(6))) return false;
    } else if (source.key.startsWith('parked:')) {
      switchParked(source.key.slice(7));
    }
    setSelectedId(rule.id);
    setTimeout(() => document.querySelector('.loot-edit-panel')?.scrollIntoView({ block: 'nearest' }), 0);
    return true;
  }
  const blockCount = rules.filter(rule => rule.enabled).reduce((count, rule) => count + rule.bases.length, 0);

  const blockLabel = blockCount + (blockCount === 1 ? ' Show block' : ' Show blocks');
  return <div id="poe2LootFilterStudio" className="loot-filter-studio">
    <header className="page-heading loot-heading">
      <h1>Loot Filter Studio</h1>
      <div className="loot-filter-header-actions">
        <LootRehearsal bases={bases} sources={rehearsalSources} initialLevel={sampleLevel} onEdit={editRehearsal}/>
        <FilterImportDialog bases={bases} available={available} ready={!!catalog} current={rules} level={sampleLevel} onOpenDraft={openImportedDraft}/>
        {compiled.text && !compiled.error && <Button onClick={() => downloadText(exportFilename(name), compiled.text + '\n')}>Download .filter snippet</Button>}
      </div>
    </header>

    <section className="loot-set-bar" data-has-saves={stored.sets.length > 0} aria-label="Filter set">
      <label>Filter name<Input maxLength={96} value={name} onChange={event => setName(event.target.value)} /></label>
      {stored.sets.length > 0 && <label>Saved filters<SpringSelect aria-label="Saved filters" value={savedChoice} onChange={event => setSavedChoice(event.target.value)}>
        <option value="">Choose a saved set</option>{stored.sets.map(set => <option value={set.id} key={set.id}>{set.name}</option>)}
      </SpringSelect></label>}
      <div className="loot-set-actions">
        {stored.sets.length > 0 && <Button variant="outline" disabled={!savedChoice || (savedChoice === loadedId && !dirty)}
          onClick={() => openSaved(savedChoice)}>Open set</Button>}
        {!untouched && <Button variant="outline" onClick={fresh}>New draft</Button>}
        <Button disabled={!name.trim() || (!loadedId && stored.sets.length >= maxSets)} onClick={() => save()}>{loadedId ? 'Save changes' : 'Save set'}</Button>
        {loadedId && <Button variant="outline" disabled={stored.sets.length >= maxSets} onClick={() => save(true)}>Save as new</Button>}
      </div>
      <span className="loot-draft-status" data-dirty={dirty} role="status">{untouched ? 'New draft' : dirty ? 'Unsaved changes' : 'Saved'}</span>
    </section>
    {!!parked.length && <section className="loot-parked-drafts" aria-label="Session draft shelf">
      <label>Parked drafts · {parked.length}<SpringSelect value={parkedChoice} aria-label="Choose parked draft" onChange={event => setParkedChoice(event.target.value)}>
        <option value="">Choose previous draft</option>
        {parked.map(draft => <option key={draft.id} value={draft.id}>{draft.name}</option>)}
      </SpringSelect></label>
      <Button variant="outline" size="sm" disabled={!parkedChoice} onClick={() => switchParked()}>Return to draft</Button>
      <small>Parked until you reload.</small>
    </section>}
    {(stored.warning || message) && <p className="loot-notice" role="status">{[stored.warning, message].filter(Boolean).join(' · ')}</p>}
    {loadError ? <p className="loot-notice" role="alert">{loadError} <Button variant="outline" onClick={() => setAttempt(n => n + 1)}>Retry local catalog</Button></p> : !catalog && <p role="status" className="loot-notice">Loading the local item catalog…</p>}

    <div className="loot-studio-grid">
      <section className="loot-panel loot-rule-panel" aria-label="Ordered filter groups">
        <header><div><h2><span className="loot-step-number" aria-hidden="true">01</span>Rule order</h2><small>Top to bottom · first match wins</small></div><Button size="sm" onClick={() => addRule()} disabled={rules.length >= maxRules}>{rules.length ? 'Add group' : 'Add first group'}</Button></header>
        <div className="loot-rule-list">
          {rules.map((rule, index) => {
            const counts = simulation.counts.get(rule.id);
            const diagnostic = diagnostics.get(rule.id);
            const activeRule = rule.id === selected?.id;
            return <article className="loot-rule-row" key={rule.id} data-selected={activeRule} data-enabled={rule.enabled} data-dragging={dragId === rule.id}
              onDragOver={event => { if (dragRef.current) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; } }}
              onDrop={event => { event.preventDefault(); if (dragRef.current) reorder(dragRef.current, rule.id); dragRef.current = ''; setDragId(''); }}>
              {rules.length > 1 && <button className="loot-drag" draggable type="button" aria-label={'Move ' + rule.label + ' with arrow keys or drag'}
                onKeyDown={event => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); step(rule.id, event.key === 'ArrowUp' ? -1 : 1); } }}
                onDragStart={event => { dragRef.current = rule.id; setDragId(rule.id); event.dataTransfer.setData('text/plain', rule.id); event.dataTransfer.effectAllowed = 'move'; }}
                onDragEnd={() => { dragRef.current = ''; setDragId(''); }}><Move size={15} aria-hidden="true"/></button>}
              <button type="button" className="loot-rule-select" aria-current={activeRule ? 'true' : undefined} onClick={() => setSelectedId(rule.id)}>
                <span className="loot-rule-title"><i style={{ background: colorFor(rule) }} /><strong>{rule.label || 'Untitled group'}</strong></span>
                <small>{!rule.enabled ? 'Disabled' : !rule.bases.length ? 'Choose bases to highlight'
                  : rule.bases.length + (rule.bases.length === 1 ? ' base' : ' bases') + ' · ilvl ≥ ' + rule.minLevel}</small>
                {rule.enabled && rule.bases.length > 0 && <span className="loot-rule-metrics" aria-label={`${counts?.winners ?? 0} winning, ${(counts?.candidates ?? 0) - (counts?.winners ?? 0)} shadowed at item level ${sampleLevel}`}>
                  <small data-state="winning">{counts?.winners ?? 0} winning</small><small data-state="shadowed">{(counts?.candidates ?? 0) - (counts?.winners ?? 0)} shadowed</small>
                </span>}
                {rule.enabled && diagnostic?.fullyShadowed && <small className="loot-proof-tag">Fully shadowed at all levels</small>}
                {rule.enabled && diagnostic?.sameStyleRedundant && <small className="loot-proof-tag">Redundant highlight</small>}
                {rule.enabled && !diagnostic?.fullyShadowed && !!diagnostic?.fullyShadowedBases.length && <small className="loot-proof-tag">{diagnostic.fullyShadowedBases.length} bases never win</small>}
              </button>
              {rules.length > 1 && <div className="loot-order-actions">
                <Button size="sm" variant="ghost" aria-label={'Move ' + rule.label + ' up'} disabled={index === 0} onClick={() => step(rule.id, -1)}><ChevronUp size={14} aria-hidden="true"/></Button>
                <Button size="sm" variant="ghost" aria-label={'Move ' + rule.label + ' down'} disabled={index === rules.length - 1} onClick={() => step(rule.id, 1)}><ChevronDown size={14} aria-hidden="true"/></Button>
              </div>}
            </article>;
          })}
          {!rules.length && <div className="loot-empty-state"><p className="loot-empty">Create a group to choose exact base names and a highlight.</p></div>}
        </div>
        {blockCount > 0 && <footer><small>{rules.length} {rules.length === 1 ? 'group' : 'groups'} · {blockLabel}</small></footer>}
      </section>

      <section className="loot-panel loot-edit-panel" aria-label="Selected group">
        <header><div><h2><span className="loot-step-number" aria-hidden="true">02</span>Group editor</h2><small>Any selected base may match this group.</small></div></header>
        {selected ? <>
          <div className="loot-editor-fields">
            <label>Group name<Input maxLength={96} value={selected.label} onChange={event => editRule(selected.id, { label: event.target.value })} onBlur={() => { if (!selected.label.trim()) editRule(selected.id, { label: 'Untitled group' }); }} /></label>
            <label>Minimum item level<Input key={selected.id} type="number" min={1} max={100} value={selected.minLevel} onChange={event => editRule(selected.id, { minLevel: clampLevel(Number(event.target.value)) })} /></label>
            <label className="loot-enabled"><input type="checkbox" checked={selected.enabled} onChange={event => editRule(selected.id, { enabled: event.target.checked })} /> Enabled</label>
          </div>
          <div className="loot-border-options" role="group" aria-label="Border color">
            <span>Border color</span>
            {colors.map(color => <Button key={color.id} size="sm" variant={selected.border === color.id ? 'secondary' : 'outline'}
              aria-pressed={selected.border === color.id} onClick={() => editRule(selected.id, { border: color.id as Border })}>
              <i style={{ background: color.css }} />{color.name}
            </Button>)}
          </div>
          <div className="loot-editor-actions">
            <Button size="sm" variant="outline" disabled={rules.length >= maxRules} onClick={() => addRule(selected)}>Duplicate</Button>
            <Button size="sm" variant="outline" onClick={() => removeRule(selected.id)}>Remove group</Button>
          </div>
          {selected.enabled && selectedDiagnostic && (selectedDiagnostic.fullyShadowed || selectedDiagnostic.sameStyleRedundant || selectedDiagnostic.overlappingBases.length > 0) &&
            <details className="loot-proof-detail">
              <summary>Rule diagnostics · {selectedDiagnostic.fullyShadowed ? 'fully shadowed' : selectedDiagnostic.sameStyleRedundant ? 'redundant style' : selectedDiagnostic.overlappingBases.length + ' overlapping'}</summary>
              {selectedDiagnostic.fullyShadowed ? <p>Every known base in this group always matches an earlier enabled rule first.</p>
                : selectedDiagnostic.sameStyleRedundant ? <p>Whenever this group wins, the next eligible group applies the same border. Disabling this group would preserve visibility and border styling for its known base names.</p>
                  : <p>{selectedDiagnostic.overlappingBases.length} base names match an earlier group at one or more item levels.</p>}
              {selectedDiagnostic.fullyShadowedBases.length > 0 && <p>Never wins for {selectedDiagnostic.fullyShadowedBases.join(', ')}.</p>}
              {selectedDiagnostic.missingBases.length > 0 && <p>Missing catalog names: {selectedDiagnostic.missingBases.join(', ')}.</p>}
            </details>}
          {selected.bases.length > 0 && <>
          <div className="loot-group-head"><h3>Selected bases <small>{selected.bases.length}</small></h3><Button variant="ghost" size="sm" onClick={() => editRule(selected.id, { bases: [] })}>Clear</Button></div>
          <div className="loot-base-chips">
            {selected.bases.map(base => <Button key={base} size="sm" variant="outline" aria-label={'Remove ' + base} onClick={() => editRule(selected.id, { bases: selected.bases.filter(name => name !== base) })}>
              {base}{!available.has(base) && catalog ? ' (missing)' : ''} <span aria-hidden="true">×</span>
            </Button>)}
          </div>
          </>}
          <div className="loot-group-head"><h3>Local base catalog</h3><small>{catalogMatches.length.toLocaleString()} {catalogMatches.length === 1 ? 'match' : 'matches'}</small></div>
          <div className="loot-catalog-controls">
            <Input type="search" aria-label="Search local base names" placeholder="Search base names or classes" value={query} onChange={event => { setQuery(event.target.value); setCatalogLimit(80); }} />
            <SpringSelect aria-label="Filter item class" value={itemClass} onChange={event => { setItemClass(event.target.value); setCatalogLimit(80); }}>
              <option value="all">All item classes</option>{classes.map(value => <option key={value} value={value}>{value}</option>)}
            </SpringSelect>
          </div>
          {selectedBases.size >= maxBases ? <p className="loot-empty">Group full · {maxBases} bases. Remove one to add another.</p>
            : tooMany ? <p className="loot-empty">Narrow the search to add up to {maxBases - selectedBases.size} more.</p>
            : additions.length > 0 && <Button size="sm" variant="outline" onClick={addVisible}>
              Add {additions.length} displayed {additions.length === 1 ? 'base' : 'bases'}
            </Button>}
          <div className="loot-catalog-list">
            {displayed.map(base => <button key={base.name} type="button"
              aria-pressed={selectedBases.has(base.name)} className="loot-catalog-row" onClick={() => toggleBase(base.name)}
              disabled={!selectedBases.has(base.name) && selected.bases.length >= maxBases}>
              <BaseRow base={base}><b className="loot-base-check">{selectedBases.has(base.name) ? '✓' : '+'}</b></BaseRow>
            </button>)}
            {!catalogMatches.length && catalog && <p className="loot-empty">No matching bases. <Button variant="ghost" size="sm" onClick={() => {
              setQuery(''); setItemClass('all'); setCatalogLimit(80);
            }}>Reset search</Button></p>}
          </div>
          {catalogMatches.length > catalogLimit && <Button variant="outline" size="sm" onClick={() => setCatalogLimit(n => n + 80)}>Show more bases</Button>}
        </> : <div className="loot-empty-state"><p className="loot-empty">Add or select a group to edit its highlight.</p></div>}
      </section>

      <section className="loot-panel loot-simulation" aria-label="First-match simulation">
        <header><div><h2><span className="loot-step-number" aria-hidden="true">03</span>First-match simulator</h2><small>{catalog?.patch || 'Local catalog'} · hypothetical item level</small></div></header>
        <div className="loot-simulation-tabs" role="group" aria-label="Simulator mode">
          <Button size="sm" variant={simulationMode === 'catalog' ? 'secondary' : 'ghost'} aria-pressed={simulationMode === 'catalog'} onClick={() => setSimulationMode('catalog')}>Catalog overview</Button>
          <Button size="sm" variant={simulationMode === 'drops' ? 'secondary' : 'ghost'} aria-pressed={simulationMode === 'drops'} onClick={() => setSimulationMode('drops')}>Drop playground</Button>
        </div>
        <div hidden={simulationMode !== 'drops'}>
          <DropPlayground bases={bases} rules={rules} previewNames={preview.map(base => base.name)} previewLevel={sampleLevel} groupNames={(selected?.bases ?? []).filter(name => available.has(name))} onEdit={id => {
            setSelectedId(id);
            requestAnimationFrame(() => document.querySelector('.loot-edit-panel')?.scrollIntoView({ block: 'nearest' }));
          }} />
        </div>
        <div hidden={simulationMode !== 'catalog'}>
        <div className="loot-sample-level">
          <label>Sample item level<Input type="number" min={1} max={100} value={sampleLevel} onChange={event => setSampleLevel(clampLevel(Number(event.target.value)))} /></label>
          <input type="range" aria-label="Sample item level slider" min={1} max={100} value={sampleLevel} onChange={event => setSampleLevel(Number(event.target.value))} />
        </div>
        <div className="loot-sim-stats">
          <div><strong>{simulation.winnerByBase.size.toLocaleString()}</strong><span>Highlighted names</span></div>
          <div><strong>{(bases.length - simulation.winnerByBase.size).toLocaleString()}</strong><span>Unaffected names</span></div>
        </div>
        <small className="loot-stage-note">Tests each exact catalog name at the chosen level. Actual drop availability and other filter rules are outside the snippet.</small>
        <div className="loot-sim-controls">
          <div className="loot-scope" role="group" aria-label="Preview filter">
            {(['all', 'matched', 'unchanged'] as const).map(scope => <Button key={scope} size="sm" variant={scope === sampleScope ? 'secondary' : 'ghost'}
              aria-pressed={scope === sampleScope} onClick={() => { setSampleScope(scope); setSampleLimit(60); }}>
              {scope === 'all' ? 'All' : scope === 'matched' ? 'Highlighted' : 'Unaffected'}
            </Button>)}
          </div>
          <Input type="search" aria-label="Search simulated bases" placeholder="Search preview" value={sampleQuery} onChange={event => { setSampleQuery(event.target.value); setSampleLimit(60); }} />
        </div>
        <div className="loot-preview-list">
          {preview.slice(0, sampleLimit).map(base => {
            const winnerId = simulation.winnerByBase.get(base.name);
            const winner = winnerId ? ruleById.get(winnerId) : undefined;
            return <article key={base.name} className="loot-preview-row" style={winner ? { '--loot-highlight': colorFor(winner) } as CSSProperties : undefined} data-highlighted={Boolean(winner)}>
              <BaseRow base={base} />
              {winner ? <button type="button" className="loot-winning-rule" title={'Read rule ' + winner.label} onClick={() => setSelectedId(winner.id)}>{rules.indexOf(winner) + 1} · {winner.label || 'Untitled group'}</button>
                : <small className="loot-unaffected">Unaffected</small>}
            </article>;
          })}
          {!preview.length && <p className="loot-empty">No names match this preview.</p>}
        </div>
        {preview.length > sampleLimit && <Button size="sm" variant="outline" onClick={() => setSampleLimit(n => n + 60)}>Show more of {preview.length}</Button>}
        </div>
      </section>
    </div>

    <section className="loot-panel loot-output" aria-label="Generated loot filter">
      <header><div><h2>Filter output</h2><small>{blockLabel} · ordered by group</small></div>
        <Button variant="outline" disabled={!compiled.text || !!compiled.error} onClick={() => downloadText(exportFilename(name), compiled.text + '\n')}>Export .filter</Button>
      </header>
      <p>Add these blocks above broader rules in a copy of your filter. Unmatched items continue to later rules.</p>
      {compiled.error && <p role="alert" className="loot-notice">{compiled.error}</p>}
      <textarea readOnly value={compiled.text} aria-label="Generated filter text" placeholder="Add enabled groups with local base names to generate a snippet." rows={6} />
    </section>
  </div>;
}
