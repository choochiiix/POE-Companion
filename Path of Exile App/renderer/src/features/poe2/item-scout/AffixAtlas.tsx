import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Artwork } from '../Artwork';
import { affixCapacity } from '../../../../../crafting-engine/poe2/engine.ts';
import type { ItemData } from '../item-editor/item-bridge';
import { readSave, writeSave } from '@/adapters/storage';
import { AffixTargetPlanner } from './AffixTargetPlanner';
import { MAX_TARGETS, PLAN_KEY, targetKey, toTarget, validateTargets, type Target } from './target-model';
import type { ItemCatalogData, ItemRecord, ItemStatRange } from '../items-types';
import { affixAvailability, affixBreakpoints, affixFamilies, highestLevelEntries, visibleAffixFamilies, type AffixFamily, type AffixView, type Availability } from './affix-model';

const statusLabel: Record<Availability, string> = {
  both: 'A + B',
  'only-a': 'A only',
  'only-b': 'B only',
  neither: 'Locked',
  unknown: 'Unknown',
};

function rangeLabel(stat: ItemStatRange) {
  if (stat.min === null && stat.max === null) return 'Unknown';
  if (stat.min === stat.max) return String(stat.min);
  return (stat.min ?? '?') + '–' + (stat.max ?? '?');
}

function familyTitle(family: AffixFamily) {
  return family.name.replaceAll('_', ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
}

function counts(family: AffixFamily, level: number) {
  return family.entries.filter(({ link }) => affixAvailability(link, level, level) === 'both').length;
}

function HighestAvailable({ family, level, label }: { family: AffixFamily; level: number; label: string }) {
  const entries = highestLevelEntries(family, level);
  return <div><small>{label} · Level {level}</small>{entries.length
    ? entries.map(({ link, mod }) => <p key={link.id}><strong>ilvl {link.requiredItemLevel} · {mod?.name ?? link.id}</strong><span>{mod?.text ?? 'Source wording unavailable'}</span></p>)
    : <p>No confirmed tier at this item level</p>}</div>;
}

function LevelControl({ label, level, maximum, points, onChange }: {
  label: string; level: number; maximum: number; points: ReturnType<typeof affixBreakpoints>; onChange: (level: number) => void;
}) {
  const previous = points.filter(point => point.level < level).at(-1);
  const next = points.find(point => point.level > level);
  return <div className="affix-atlas-level">
    <label>{label}<input className="affix-atlas-range" type="range" aria-label={label} min={0} max={maximum} value={level}
      onChange={event => onChange(Number(event.target.value))}/></label>
    <Input type="number" aria-label={label + ' number'} min={0} max={maximum} value={level}
      onChange={event => onChange(Math.max(0, Math.min(maximum, Math.floor(Number(event.target.value)))))}/>
    <div className="item-scout-actions">
      <Button variant="ghost" size="xs" disabled={!previous} onClick={() => previous && onChange(previous.level)}>Previous breakpoint{previous ? ' · ' + previous.level : ''}</Button>
      <Button variant="ghost" size="xs" disabled={!next} onClick={() => next && onChange(next.level)}>Next{next ? ' · ' + next.level : ''}</Button>
    </div>
  </div>;
}

export function AffixAtlas({ catalog, craftingData, selected, onInspect }: { catalog: ItemCatalogData; craftingData?: ItemData; selected?: ItemRecord; onInspect: (item: ItemRecord) => void }) {
  const [lockedBase, setLockedBase] = useState('');
  const [query, setQuery] = useState('');
  const [type, setType] = useState<'all' | 'prefix' | 'suffix'>('all');
  const [view, setView] = useState<AffixView>('all');
  const [levelA, setLevelA] = useState(65);
  const [levelB, setLevelB] = useState(85);
  const [focusFamily, setFocusFamily] = useState('');
  const [targets, setTargets] = useState(() => readSave(PLAN_KEY, validateTargets));
  const [planWarning, setPlanWarning] = useState('');
  function persistTargets(next: Target[]) {
    setTargets(next);
    setPlanWarning(writeSave(PLAN_KEY, next));
  }
  const bases = useMemo(() => catalog.bases.filter(base => base.modPoolLinks?.length).sort((a, b) => a.name.localeCompare(b.name)), [catalog.bases]);
  const options = useMemo(() => [
    <option key="" value="">Follow selected library item</option>,
    ...bases.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name + ' · ' + candidate.category}</option>),
  ], [bases]);
  const index = useMemo(() => new Map(catalog.mods.map(mod => [mod.id, mod])), [catalog.mods]);
  const selectedBase = catalog.bases.find(base => base.id === selected?.baseId || base.id === selected?.id);
  const base = (lockedBase ? bases.find(candidate => candidate.id === lockedBase) : selectedBase) ?? bases[0];
  const engineBase = craftingData?.catalog.bases.find(candidate => candidate.id === base?.id);
  const cap = engineBase ? affixCapacity(engineBase, 'rare') : undefined;
  const capacity = cap === undefined ? undefined : { prefix: cap, suffix: cap };
  const families = useMemo(() => affixFamilies(base, index), [base, index]);
  const points = useMemo(() => affixBreakpoints(families), [families]);
  const maximum = Math.max(100, points.at(-1)?.level ?? 100);
  const results = useMemo(() => visibleAffixFamilies(families, query, type, view, levelA, levelB), [families, query, type, view, levelA, levelB]);
  const active = results.find(family => family.key === focusFamily) ?? results[0];
  const fullFamily = families.find(family => family.key === active?.key);
  const totals = families.flatMap(family => family.entries);
  const atA = totals.filter(({ link }) => ['both', 'only-a'].includes(affixAvailability(link, levelA, levelB))).length;
  const atB = totals.filter(({ link }) => ['both', 'only-b'].includes(affixAvailability(link, levelA, levelB))).length;
  const changes = totals.filter(({ link }) => ['only-a', 'only-b'].includes(affixAvailability(link, levelA, levelB))).length;
  const unknown = totals.filter(({ link }) => affixAvailability(link, levelA, levelB) === 'unknown').length;
  const delta = atB - atA;

  return <section className="affix-atlas" aria-label="Affix availability explorer">
    <div className="affix-atlas-base">
      {base && <Artwork kind="item" src={base.icon} name={base.name}/>}
      <label>Crafting base
        <Select aria-label="Crafting base" value={lockedBase} onChange={event => { setLockedBase(event.target.value); setFocusFamily(''); }}>
          {options}
        </Select>
      </label>
      <div className="affix-atlas-base-info"><strong>{base?.name ?? 'No base selected'}</strong><small>{base?.category} · {totals.length} linked affix records</small></div>
      {base && <Button size="sm" variant="outline" onClick={() => onInspect(base)}>Open base in library</Button>}
    </div>
    {selected?.rarity === 'Unique' && !lockedBase && selectedBase && <p className="item-scout-help">Showing the underlying crafting base for {selected.name}.</p>}
    {!lockedBase && !selectedBase && base && <p className="item-scout-help">Selected item has no mapped crafting base. Showing {base.name}; choose a base above.</p>}
    <div className="affix-atlas-controls">
      <LevelControl label="Item level A" level={levelA} maximum={maximum} points={points} onChange={setLevelA}/>
      <LevelControl label="Item level B" level={levelB} maximum={maximum} points={points} onChange={setLevelB}/>
      <div className="affix-atlas-totals" aria-label="Affix availability summary">
        <div><span>Available at A</span><strong>{atA}</strong></div><div><span>Available at B</span><strong>{atB}</strong></div>
        <div><span>Net change</span><strong>{delta > 0 ? '+' : ''}{delta}</strong><small>{changes} changed records{unknown ? ' · ' + unknown + ' unknown' : ''}</small></div>
      </div>
    </div>
    <AffixTargetPlanner base={base} targets={targets} mods={index} level={levelB} capacity={capacity}
      warning={planWarning} onRemove={target => persistTargets(targets.filter(other => targetKey(other) !== targetKey(target)))}/>
    <details className="affix-atlas-breakpoints"><summary>Item level breakpoints · {points.length}</summary>
      <p className="item-scout-help">Choose a breakpoint to set level B. Counts show newly level-eligible source records.</p>
      <div className="affix-atlas-chips">{points.map(({ level, count }) => <button type="button" key={level} aria-pressed={levelB === level} title={count + ' records unlock here'} onClick={() => setLevelB(level)}>
        <span>{level}</span><small>+{count}</small>
      </button>)}</div>
    </details>
    <div className="affix-atlas-search">
      <label>Find family, modifier or stat<Input type="search" value={query} placeholder="e.g. attack speed, life, cold…" onChange={event => setQuery(event.target.value)}/></label>
      <label>Affix<Select value={type} onChange={event => setType(event.target.value as typeof type)}><option value="all">All</option><option value="prefix">Prefixes</option><option value="suffix">Suffixes</option></Select></label>
      <label>Availability<Select value={view} onChange={event => setView(event.target.value as AffixView)}><option value="all">All tiers</option><option value="available-a">Available at A</option><option value="available-b">Available at B</option><option value="changes">Changed between levels</option></Select></label>
    </div>
    <p className="affix-atlas-result" role="status">{results.length} families · {results.reduce((total, family) => total + family.entries.length, 0)} matching records</p>
    <div className="affix-atlas-workspace">
      <div className="affix-atlas-families" role="group" aria-label="Affix families">
        {results.map(family => <button type="button" key={family.key} aria-pressed={family.key === active?.key} onClick={() => setFocusFamily(family.key)}>
          <strong>{familyTitle(family)}</strong><small>{family.affix} · {family.entries.length} matches</small>
          <span className="affix-atlas-counts">{counts(family, levelA)} A / {counts(family, levelB)} B</span>
        </button>)}
      </div>
      <div className="affix-atlas-ladder">
        {active && fullFamily ? <>
          <header><h3>{familyTitle(active)}</h3><span>{active.affix} · {active.entries.length}/{fullFamily.entries.length} records shown</span></header>
          <div className="affix-atlas-highest">
            <HighestAvailable family={fullFamily} level={levelA} label="A · Highest available threshold"/>
            <HighestAvailable family={fullFamily} level={levelB} label="B · Highest available threshold"/>
          </div>
          <p className="item-scout-help">Sorted by base-specific minimum item level. Higher thresholds are shown below lower thresholds.</p>
          <div className="affix-atlas-table-scroll" tabIndex={0} role="region" aria-label="Affix tier ladder">
            <table className="affix-atlas-table">
              <thead><tr><th scope="col">Item level</th><th scope="col">Modifier / roll ranges</th><th scope="col">Char. level</th><th scope="col">Available</th></tr></thead>
              <tbody>{active.entries.map(({ link, mod }) => {
                const availability = affixAvailability(link, levelA, levelB);
                const target = toTarget({ link, mod });
                const marked = targets.some(other => targetKey(other) === targetKey(target));
                return <tr key={link.id + ':' + link.requiredItemLevel} data-availability={availability}>
                  <td><strong>{link.requiredItemLevel ?? '—'}</strong>{mod?.tier && <small>{mod.tier}</small>}</td>
                  <td><strong>{mod?.name || link.id}</strong><p>{mod?.text || 'No translated modifier text'}</p>
                    {mod?.stats.length ? <details><summary>{mod.stats.length} source roll {mod.stats.length === 1 ? 'range' : 'ranges'}</summary><dl>{mod.stats.map((stat, idx) => <div key={stat.id + idx}><dt>{stat.id}</dt><dd>{rangeLabel(stat)}</dd></div>)}</dl></details> : <small>No numerical source range</small>}
                  </td>
                  <td>{mod?.requiredLevel ?? '—'}</td><td><span className="affix-atlas-status">{statusLabel[availability]}</span>
                    <Button className="affix-target-add" size="xs" variant={marked ? 'default' : 'outline'} aria-pressed={marked}
                      aria-label={(marked ? 'Unmark ' : 'Mark ') + (mod?.name ?? link.id) + ' as affix target'}
                      disabled={!marked && targets.length >= MAX_TARGETS}
                      onClick={() => persistTargets(marked ? targets.filter(other => targetKey(other) !== targetKey(target)) : [...targets, target])}>
                      {marked ? 'Marked' : 'Mark target'}
                    </Button></td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        </> : <p className="item-scout-help">No linked families match these filters. Choose another base, search or availability filter.</p>}
      </div>
    </div>
    <p className="item-scout-help">Availability uses the catalog's base-specific item level thresholds. Roll ranges are stored source values, which can use internal units. The planner checks source groups and ordinary capacity. Conditional restrictions and roll probabilities remain outside this view.</p>
  </section>;
}
