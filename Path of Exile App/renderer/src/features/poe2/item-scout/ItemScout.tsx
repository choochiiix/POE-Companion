import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ChevronLeft, ChevronRight } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { AffixAtlas } from './AffixAtlas';
import { focusSection } from '../tools';
import type { ItemData } from '../item-editor/item-bridge';
import { selectedVariant, labelForSlot } from '../items-model';
import type { ItemCatalogData, ItemRecord, ItemFilters, ItemModLine } from '../items-types';
import { candidateKey, candidateLines, initialScoutFilters, requirements, type Candidate, type ScoutFilters, type ScoutSave } from './model';

type Props = {
  catalog: ItemCatalogData;
  craftingData?: ItemData;
  reveal?: { panel: 'filters' | 'shortlist' };
  selected?: ItemRecord;
  library: ItemFilters;
  filters: ScoutFilters;
  onFilters: (filters: ScoutFilters) => void;
  onLibrary: (filters: ItemFilters) => void;
  saved: ScoutSave;
  onSave: (save: ScoutSave) => void;
  onInspect: (item: ItemRecord, candidate: Candidate) => void;
  onCraft: (item: ItemRecord) => void;
};

function lines(value: ItemModLine[]): ReactNode {
  return value.length ? <ul>{value.map((line, index) => <li key={line.id + index}>{line.text || line.id}</li>)}</ul> : <span className="item-scout-muted">None listed</span>;
}

function ComparisonColumns({ scroll, total }: { scroll: RefObject<HTMLDivElement | null>; total: number }) {
  const [range, setRange] = useState({ start: 0, end: 0, back: false, forward: false });
  const stops = useRef<number[]>([]);
  // Measure after the following sibling has attached its scroll ref.
  useEffect(() => {
    const view = scroll.current;
    const table = view?.querySelector('table');
    if (!view || !table) return;
    function measure() {
      if (!view || !table) return;
      const [label, ...columns] = Array.from(table.tHead?.rows[0]?.cells ?? []);
      if (!label || !columns.length) return;
      const left = label.getBoundingClientRect().right;
      const right = view.getBoundingClientRect().right;
      const boxes = columns.map(cell => cell.getBoundingClientRect());
      stops.current = boxes.map(box => view.scrollLeft + box.left - left);
      const onScreen = boxes.flatMap((box, index) => {
        const middle = (box.left + box.right) / 2;
        return middle > left && middle < right ? [index + 1] : [];
      });
      const start = onScreen[0] ?? boxes.findIndex(box => box.right > left) + 1;
      const end = onScreen.at(-1) ?? start;
      const back = view.scrollLeft > 1;
      const forward = view.scrollWidth - view.scrollLeft - view.clientWidth > 1;
      setRange(old => old.start === start && old.end === end && old.back === back && old.forward === forward
        ? old : { start, end, back, forward });
    }
    const observer = new ResizeObserver(measure);
    observer.observe(view);
    observer.observe(table);
    view.addEventListener('scroll', measure, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      view.removeEventListener('scroll', measure);
    };
  }, [scroll, total]);

  function move(direction: number) {
    const view = scroll.current;
    if (!view) return;
    const positions = direction < 0 ? [...stops.current].reverse() : stops.current;
    const target = positions.find(x => (x - view.scrollLeft) * direction > 1);
    view.scrollLeft = target ?? (direction < 0 ? 0 : view.scrollWidth);
  }

  if (!range.back && !range.forward) return null;
  return <div className="scout-column-nav" role="group" aria-label="Comparison columns">
    <Button variant="outline" size="icon-sm" aria-label="Previous item column" disabled={!range.back}
      onClick={() => move(-1)}><ChevronLeft size={16}/></Button>
    <span role="status">{range.start}{range.end !== range.start && '\u2013' + range.end} of {total}</span>
    <Button variant="outline" size="icon-sm" aria-label="Next item column" disabled={!range.forward}
      onClick={() => move(1)}><ChevronRight size={16}/></Button>
  </div>;
}

export function ItemScout({ catalog, craftingData, reveal, selected, library, filters, onLibrary, onFilters, saved, onSave, onInspect, onCraft }: Props) {
  const [panel, setPanel] = useState<'filters' | 'atlas' | 'shortlist'>();
  const open = panel === 'filters', atlas = panel === 'atlas', comparison = panel === 'shortlist';
  useEffect(() => {
    if (!reveal) return;
    setPanel(reveal.panel);
    focusSection(reveal.panel === 'shortlist' ? '.item-scout-compare' : '.item-scout-filters');
  }, [reveal]);
  const comparisonScroll = useRef<HTMLDivElement>(null);
  const [differenceOnly, setDifferenceOnly] = useState(false);
  const [name, setName] = useState('');
  const [preset, setPreset] = useState('');
  const candidates = saved.candidates.flatMap(candidate => {
    const item = [...catalog.bases, ...catalog.uniques].find(entry => entry.id === candidate.id);
    return item ? [{ item, candidate }] : [];
  });
  const baseKeys = [...new Set(candidates.flatMap(({ item }) => Object.keys(item.baseStats)))].sort();
  const remove = (candidate: Candidate) => onSave({ ...saved, candidates: saved.candidates.filter(other => candidateKey(other) !== candidateKey(candidate)) });
  const selectedPreset = saved.searches[Number(preset)];
  const activeFilterCount = Number(Boolean(filters.modifiers.trim())) +
    Object.values(filters.limits).filter(Boolean).length + Number(filters.source === 'pool');
  const row = (label: string, values: ReactNode[], identities?: string[]) => {
    const comparable = identities ?? values.map(value => String(value));
    if (differenceOnly && candidates.length > 1 && comparable.every(value => value === comparable[0])) return null;
    return <tr key={label}><th scope="row">{label}</th>{values.map((value, index) => <td key={candidateKey(candidates[index].candidate)}>{value}</td>)}</tr>;
  };

  return <section className="item-scout" aria-label="Item scouting workbench">
    <div className="item-scout-heading">
      <h2>Item scout</h2>
      <div className="item-scout-actions">
        <Button variant="outline" aria-label={`Scout filters${activeFilterCount ? `, ${activeFilterCount} active` : ''}`}
          aria-expanded={open} onClick={() => setPanel(open ? undefined : 'filters')}>
          Scout filters{activeFilterCount > 0 && <span className="item-scout-filter-count">{activeFilterCount}</span>}
        </Button>
        <Button variant={atlas ? 'default' : 'outline'} aria-expanded={atlas} onClick={() => setPanel(atlas ? undefined : 'atlas')}>Affix atlas</Button>
        <Button variant={comparison ? 'default' : 'outline'} aria-expanded={comparison} onClick={() => setPanel(comparison ? undefined : 'shortlist')}>Shortlist · {saved.candidates.length}/8</Button>
      </div>
    </div>
    {open && <div className="item-scout-filters">
      <label className="item-scout-query">Modifier terms (comma-separated, all required)
        <Input type="search" value={filters.modifiers} placeholder="e.g. maximum life, fire resistance" onChange={event => onFilters({ ...filters, modifiers: event.target.value })}/>
      </label>
      <label>Modifier source
        <Select value={filters.source} onChange={event => onFilters({ ...filters, source: event.target.value as ScoutFilters['source'] })}>
          <option value="item">Listed item / variant effects</option><option value="pool">Linked crafting affixes</option>
        </Select>
      </label>
      {filters.source === 'pool' && <>
        <label>Affix type<Select value={filters.affix} onChange={event => onFilters({ ...filters, affix: event.target.value as ScoutFilters['affix'] })}>
          <option value="all">Any affix</option><option value="prefix">Prefix</option><option value="suffix">Suffix</option>
        </Select></label>
        <label>Affix item level cap<Input type="number" min="0" step="1" value={filters.maxItemLevel} onChange={event => onFilters({ ...filters, maxItemLevel: event.target.value })}/></label>
        <p className="item-scout-help">Linked affixes indicate source eligibility. Multiple matches do not guarantee that affixes can roll together.</p>
      </>}
      {requirements.map(key => <label key={key}>Maximum required {key}<Input type="number" min="0" step="1" placeholder="Any" value={filters.limits[key]} onChange={event => onFilters({ ...filters, limits: { ...filters.limits, [key]: event.target.value } })}/></label>)}
      <Button variant="ghost" onClick={() => onFilters(initialScoutFilters)}>Reset scout filters</Button>
      <div className="item-scout-presets">
        <label>Search name<Input value={name} maxLength={60} placeholder="Name this search…" onChange={event => setName(event.target.value)}/></label>
        <Button variant="outline" disabled={!name.trim() || saved.searches.length >= 24} onClick={() => {
          onSave({ ...saved, searches: [...saved.searches, { label: name.trim(), library, scout: filters }] });
          setPreset(String(saved.searches.length)); setName('');
        }}>Save search</Button>
        <label>Saved searches<Select value={preset} onChange={event => setPreset(event.target.value)}><option value="">Choose saved search</option>
          {saved.searches.map((search, index) => <option key={index} value={index}>{search.label}</option>)}
        </Select></label>
        <Button variant="outline" disabled={!preset || !selectedPreset} onClick={() => { onLibrary(selectedPreset.library); onFilters(selectedPreset.scout); }}>Apply</Button>
        <Button variant="ghost" disabled={!preset || !selectedPreset} onClick={() => { onSave({ ...saved, searches: saved.searches.filter((_, index) => index !== Number(preset)) }); setPreset(''); }}>Delete</Button>
      </div>
    </div>}
    {atlas && <AffixAtlas catalog={catalog} craftingData={craftingData} selected={selected} onInspect={item => onInspect(item, { id: item.id, variantId: item.variantId ?? '' })}/>}
    {comparison && <div className="item-scout-compare">
      {saved.candidates.length > candidates.length && <p role="status">{saved.candidates.length - candidates.length} saved targets are missing from this catalog. <Button size="sm" variant="outline" onClick={() => onSave({ ...saved, candidates: candidates.map(entry => entry.candidate) })}>Remove unavailable targets</Button></p>}
      {candidates.length ? <>
        <div className="scout-compare-controls"><label className="item-scout-checkbox"><input type="checkbox" checked={differenceOnly} onChange={event => setDifferenceOnly(event.target.checked)}/> Differences only</label>
          <span className="item-scout-muted">Raw catalog values, requirements and modifier text</span>
          <ComparisonColumns scroll={comparisonScroll} total={candidates.length}/>
        </div>
        <div ref={comparisonScroll} className="item-scout-table-scroll" tabIndex={0} role="region" aria-label="Scrollable shortlisted item comparison">
          <table className="item-scout-table">
            <thead><tr><th scope="col">Source record</th>{candidates.map(({ item, candidate }) => <th scope="col" key={candidateKey(candidate)}>
              <div className="item-scout-candidate"><Artwork kind="item" src={item.icon} name={item.name}/>
              <strong>{item.name}</strong><small>{selectedVariant(item, candidate.variantId)?.label ?? item.variant ?? item.baseType}</small></div>
              <div className="item-scout-actions">
                <Button size="xs" variant="outline" onClick={() => onInspect(item, candidate)}>Inspect</Button>
                {item.rarity !== 'Unique' && item.baseId && <Button size="xs" variant="outline" onClick={() => onCraft(item)}>Rare editor</Button>}
                <Button size="xs" variant="ghost" aria-label={'Remove ' + item.name + ' from shortlist'} onClick={() => remove(candidate)}>Remove</Button>
              </div>
            </th>)}</tr></thead>
            <tbody>
              {row('Category', candidates.map(({ item }) => item.category || item.itemClass))}
              {row('Slots', candidates.map(({ item }) => item.allowedSlots.map(labelForSlot).join(', ') || '—'))}
              {requirements.map(key => row('Required ' + key, candidates.map(({ item }) => item.requirements[key])))}
              {row('Drop level', candidates.map(({ item }) => item.dropLevel ?? '—'))}
              {baseKeys.map(key => row(key, candidates.map(({ item }) => item.baseStats[key] ?? '—')))}
              {row('Implicit effects', candidates.map(({ item, candidate }) => lines(candidateLines(item, candidate).implicit)), candidates.map(({ item, candidate }) => JSON.stringify(candidateLines(item, candidate).implicit)))}
              {row('Explicit effects', candidates.map(({ item, candidate }) => lines(candidateLines(item, candidate).explicit)), candidates.map(({ item, candidate }) => JSON.stringify(candidateLines(item, candidate).explicit)))}
              {row('Linked crafting affixes', candidates.map(({ item }) => item.modPool.length))}
              {row('Source detail notes', candidates.map(({ item }) => item.detailStatus || '—'))}
            </tbody>
          </table>
        </div>
      </> : <p className="item-scout-help">Select an item in the library and choose Add to shortlist. Compare up to eight variants or bases together.</p>}
    </div>}
  </section>;
}
