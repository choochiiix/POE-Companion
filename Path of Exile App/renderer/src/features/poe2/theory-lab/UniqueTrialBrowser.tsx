import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Artwork } from '../Artwork';
import type { Build } from '../platform';
import type { Poe2CalculationData } from '../calculations-adapter';
import { EQUIPMENT_SLOTS, isRecord } from '../character-model';
import { resolveSelectedSkillGroup } from '../selected-skill-group';
import { weaponSetsFor } from '../weaponSets';
import { recordSourceLabel, type ItemRecord, type TheoryRelation } from '../theory-data';
import { ItemTrial } from './ItemTrial';
import './item-trial.css';

type Props = {
  build: Build;
  data: Poe2CalculationData;
  items: ItemRecord[];
  relations: TheoryRelation[];
  onStage: (changes: Build) => void;
};

type LinkedItem = { item: ItemRecord; evidence: TheoryRelation[]; slots: string[]; search: string };
const PAGE_SIZE = 8;

function relatedIds(relation: TheoryRelation) {
  if (relation.kind === 'skill-item') return { itemId: relation.targetId, skillId: relation.sourceId };
  if (relation.kind === 'item-skill') return { itemId: relation.sourceId, skillId: relation.targetId };
  return undefined;
}

function slotIds(item: ItemRecord) {
  return Array.isArray(item.allowedSlots) ? item.allowedSlots.filter((value): value is string => typeof value === 'string') : [];
}

function searchText(item: ItemRecord) {
  const variants = Array.isArray(item.variants) ? item.variants.filter(isRecord) : [];
  const variantText = variants.flatMap(variant => [
    variant.label, ...(['implicit', 'explicit'] as const).flatMap(kind =>
      Array.isArray(variant[kind]) ? variant[kind].filter(isRecord).map(line => line.text) : []),
  ]);
  return [
    item.name, item.baseType, item.itemClass, item.variant,
    ...(item.tags ?? []), ...(item.implicit?.map(line => line.text) ?? []),
    ...(item.explicit?.map(line => line.text) ?? []), ...variantText,
  ].filter(Boolean).join(' ').toLowerCase();
}

const statusOrder = { reviewed: 0, 'source-recommended': 1, conditional: 2 };
const rank = (relation: TheoryRelation) => statusOrder[relation.status ?? 'conditional'];
const isRelated = (entry: LinkedItem) => entry.evidence.length > 0;

export function UniqueTrialBrowser({ build, data, items, relations, onStage }: Props) {
  const [mode, setMode] = useState<'related' | 'all'>('related');
  const [query, setQuery] = useState('');
  const [slot, setSlot] = useState('');
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState('');
  const set = weaponSetsFor(build).find(set => set === build.weaponSet) ?? 1;
  const selectedSkill = resolveSelectedSkillGroup(build.poe2Skills, set);
  const activeSkillId = typeof selectedSkill?.skillId === 'string' ? selectedSkill.skillId : typeof selectedSkill?.id === 'string' ? selectedSkill.id : undefined;
  const hasActiveRelations = !!activeSkillId && relations.some(relation => relatedIds(relation)?.skillId === activeSkillId);
  const entries = useMemo(() => {
    const byItem = new Map<string, TheoryRelation[]>();
    for (const relation of relations) {
      const ids = relatedIds(relation);
      if (!ids) continue;
      const evidence = byItem.get(ids.itemId) ?? [];
      evidence.push(relation);
      byItem.set(ids.itemId, evidence);
    }
    return items.filter(item => !item.rarity || item.rarity === 'Unique').map(item => {
      const evidence = (byItem.get(item.id) ?? []).filter(relation => !hasActiveRelations || relatedIds(relation)?.skillId === activeSkillId)
        .sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
      return { item, evidence, slots: slotIds(item), search: searchText(item) };
    }).sort((a, b) => Number(isRelated(b)) - Number(isRelated(a)) ||
      (a.evidence.length && b.evidence.length ? rank(a.evidence[0]) - rank(b.evidence[0]) : 0) ||
      a.item.name.localeCompare(b.item.name));
  }, [items, relations, activeSkillId, hasActiveRelations]);
  const relatedCount = entries.filter(isRelated).length;
  const modeEffective = relatedCount ? mode : 'all';
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = entries.filter(entry =>
    (modeEffective === 'all' || isRelated(entry)) &&
    (!slot || entry.slots.includes(slot)) && terms.every(term => entry.search.includes(term)));
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const selected = visible.find(entry => entry.item.id === selectedId) ?? visible[0];
  const activeGem = isRecord(data.skills) && Array.isArray(data.skills.gems) ? data.skills.gems.find(gem => isRecord(gem) && gem.id === activeSkillId) : undefined;
  const activeSkillName = isRecord(activeGem) && typeof activeGem.name === 'string' ? activeGem.name : undefined;

  function chooseMode(next: 'related' | 'all') {
    setMode(next);
    setPage(0);
    setSelectedId('');
  }

  return <section className="unique-trial-browser" aria-label="Unique item trial browser">
    <div className="unique-trial-browser-top">
      <div><h3>Unique equipment trials</h3><p>Explore sourced item effects and test a replacement on the active character.</p></div>
      <div className="unique-trial-browser-switch" role="group" aria-label="Unique item source">
        <Button size="sm" variant={modeEffective === 'related' ? 'default' : 'outline'} aria-pressed={modeEffective === 'related'} disabled={!relatedCount}
          onClick={() => chooseMode('related')}>Related · {relatedCount}</Button>
        <Button size="sm" variant={modeEffective === 'all' ? 'default' : 'outline'} aria-pressed={modeEffective === 'all'} onClick={() => chooseMode('all')}>All catalog · {entries.length}</Button>
      </div>
    </div>
    <div className="unique-trial-browser-controls">
      <label>Find unique or effect<Input type="search" value={query} placeholder="Name, base, modifier, variant…" onChange={event => { setQuery(event.target.value); setPage(0); setSelectedId(''); }}/></label>
      <label>Equipment slot<Select value={slot} onChange={event => { setSlot(event.target.value); setPage(0); setSelectedId(''); }}>
        <option value="">Any equipment slot</option>
        {EQUIPMENT_SLOTS.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
      </Select></label>
    </div>
    <div className="unique-trial-browser-caption">
      <span>{relatedCount ? (hasActiveRelations && activeSkillName ? 'Source-backed matches for ' + activeSkillName + ' are listed first.' : 'Supplied source-backed skill matches are listed first.') : 'No supplied skill relation found. Browse catalog records.'}</span>
      <span role="status">{filtered.length} results</span>
    </div>
    {visible.length ? <div className="unique-trial-browser-grid">
      <div className="unique-trial-browser-list" role="group" aria-label="Unique candidates">
        {visible.map(entry => <button type="button" className="unique-trial-browser-row" key={entry.item.id} aria-pressed={entry.item.id === selected?.item.id} onClick={() => setSelectedId(entry.item.id)}>
          <Artwork kind="item" src={entry.item.icon} name={entry.item.name}/>
          <span className="unique-trial-browser-row-label">
            <strong>{entry.item.name}</strong>
            <small>{entry.item.baseType ?? entry.item.itemClass ?? 'Unique'}{entry.item.requirements?.level ? ' · Lv ' + entry.item.requirements.level : ''}</small>
            {entry.evidence.length > 0 && <span className="unique-trial-browser-evidence-tag">{entry.evidence.length} sourced relation{entry.evidence.length > 1 ? 's' : ''}</span>}
          </span>
        </button>)}
        <div className="unique-trial-browser-page">
          <Button size="xs" variant="outline" disabled={currentPage === 0} onClick={() => { setPage(currentPage - 1); setSelectedId(''); }}>Previous</Button>
          <small>Page {currentPage + 1} of {pageCount}</small>
          <Button size="xs" variant="outline" disabled={currentPage + 1 >= pageCount} onClick={() => { setPage(currentPage + 1); setSelectedId(''); }}>Next</Button>
        </div>
      </div>
      {selected && <div className="unique-trial-browser-inspector">
        {selected.evidence.length > 0 ? <section className="unique-trial-browser-evidence" aria-label="Skill interaction evidence">
          <h4>Skill interaction evidence</h4>
          {selected.evidence.map((relation, index) => <details key={relation.id + ':' + index} open={index === 0}>
            <summary>{relation.explanation || (relation.status ?? 'Conditional') + ' source relation'}</summary>
            {relation.conditions.length > 0 && <ul>{relation.conditions.map((condition, index) => <li key={index}>{condition}</li>)}</ul>}
            {relation.sourceRefs.length > 0 && <ul className="unique-trial-browser-sources">{relation.sourceRefs.map((source, index) => <li key={index}>{recordSourceLabel(source)}</li>)}</ul>}
          </details>)}
        </section> : <p className="theory-item-trial-note">No supplied skill interaction is recorded for this unique.</p>}
        <ItemTrial key={selected.item.id} initiallyExpanded build={build} item={selected.item} data={data} onStage={onStage}/>
      </div>}
    </div> : <p className="theory-item-trial-note">No unique items match this search. Try removing a filter or browse all catalog uniques.</p>}
  </section>;
}
