import { CaptureItem, ItemLoading, useItems } from './ItemWorkspace';
import { useItemVault } from './item-vault/provider';
import RareEditor from './item-editor/RareEditor';
import ItemVault from './item-vault/ItemVault';
import { ItemDestination } from './ItemDestination';
import {PasteItem} from './PasteItem'
import {ProposalPreview} from './ProposalPreview'
import {equipmentPatch,type Poe2EquipmentSlot} from './character-model'

import { EquipmentCard, EquipmentSummary } from './EquipmentCard';
import { useEffect, useMemo, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { Select } from '@/components/ui/select';
import type { Props } from './platform';
import { weaponSetsFor } from './weaponSets';
import {
  filterItems,
  initialItemFilters,
  isWeaponSlot,
  labelForSlot,
  makeItemInstance,
  requirementSummary,
  safeWeaponSet,
  selectedVariant,
} from './items-model';
import type { ItemCatalogData, ItemFilters, ItemRecord, ItemVariant } from './items-types';
import './items.css';

const PAGE_SIZE = 54;

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function hasThirdWeaponSet(build: Record<string, unknown>): boolean {
  return weaponSetsFor(build).includes(3);
}

export default function Items({ build, patch, active }: Props) {
  const { data, mode, show, draft, start, revision, onDirty, updated } = useItems();
  const vault = useItemVault();
  const [editing, setEditing] = useState(false);
  if (mode === 'Rare Editor' && !editing) setEditing(true);
  const [catalog, setCatalog] = useState<ItemCatalogData>();
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [filters, setFilters] = useState<ItemFilters>(initialItemFilters);
  const [selectedId, setSelectedId] = useState('');
  const [variantIds, setVariantIds] = useState<Record<string, string>>({});
  const [targetSlot, setTargetSlot] = useState('');
  const [weaponSetTarget, setWeaponSetTarget] = useState<'1' | '2' | '3'>(() => safeWeaponSet(build.weaponSet, hasThirdWeaponSet(build)));
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [status, setStatus] = useState('');
  const [poolSearch, setPoolSearch] = useState('');
  const [poolType, setPoolType] = useState<'all' | 'prefix' | 'suffix'>('all');

  useEffect(() => {
    if (!active || catalog) return;
    let current = true;
    fetchJson<ItemCatalogData>('/poe2/items/items.json')
      .then(data => {
        if (current) {
          setCatalog(data);
          setLoadError('');
        }
      })
      .catch(() => {
        if (current) setLoadError('The offline PoE2 item catalog could not load. Retry the local data read.');
      });
    return () => { current = false; };
  }, [active, catalog, retry]);

  useEffect(() => {
    setWeaponSetTarget(safeWeaponSet(build.weaponSet, hasThirdWeaponSet(build)));
  }, [build.weaponSet, build.tree]);

  useEffect(() => {
    const incoming = typeof build.selectedItemId === 'string' ? build.selectedItemId : '';
    if (!incoming || !catalog) return;
    const item = [...catalog.uniques, ...catalog.bases].find(record => record.id === incoming);
    if (item) {
      setFilters(current => ({ ...current, mode: catalog.uniques.includes(item) ? 'unique' : 'base' }));
      setSelectedId(item.id);
      setTargetSlot(item.allowedSlots[0] ?? '');
      setStatus(`Opened ${item.name} from a PoE2 workspace link.`);
    }
  }, [build.selectedItemId, catalog]);

  const source = useMemo(() => {
    if (!catalog) return [];
    return filters.mode === 'unique' ? catalog.uniques : catalog.bases;
  }, [catalog, filters.mode]);
  const filtered = useMemo(() => filterItems(source, filters), [source, filters]);
  const item = filtered.find(record => record.id === selectedId) ?? filtered[0];
  const itemVariantId = item ? variantIds[item.id] ?? item.variantId ?? item.variants[0]?.id ?? '' : '';
  const variant = item && itemVariantId ? selectedVariant(item, itemVariantId) : undefined;

  const categoryScope = source.filter(record => !filters.category || record.category === filters.category);
  const categories = [...new Set(source.map(record => record.category).filter(Boolean))].sort();
  const itemClasses = [...new Set(categoryScope.map(record => record.itemClass).filter(Boolean))].sort();
  const rarities = [...new Set(source.map(record => record.rarity).filter(Boolean))].sort();
  const tags = [...new Set(source.flatMap(record => record.tags).filter(Boolean))].sort();
  const pageItems = filtered.slice(0, limit);
  const linkedMods = item?.modPoolLinks?.map(link => ({ link, mod: catalog?.mods.find(entry => entry.id === link.id) })) ?? [];
  const visibleMods = linkedMods.filter(({ link, mod }) =>
    (poolType === 'all' || link.affixType === poolType) &&
    (!poolSearch.trim() || `${link.id} ${link.family} ${mod?.name ?? ''} ${mod?.text ?? ''}`.toLowerCase().includes(poolSearch.trim().toLowerCase())),
  );
  const availableSlots = item?.allowedSlots ?? [];
  const selectedSlot = availableSlots.includes(targetSlot) ? targetSlot : availableSlots[0] ?? '';

  function updateFilters(next: ItemFilters) {
    const nextSource = next.mode === 'unique' ? catalog?.uniques ?? [] : catalog?.bases ?? [];
    const categoryScope = nextSource.filter(record => !next.category || record.category === next.category);
    if (next.itemClass && !categoryScope.some(record => record.itemClass === next.itemClass)) {
      next = { ...next, itemClass: '' };
    }
    setFilters(next);
    setLimit(PAGE_SIZE);
    setSelectedId('');
    setStatus('');
  }

  function chooseItem(record: ItemRecord) {
    setSelectedId(record.id);
    setTargetSlot(record.allowedSlots[0] ?? '');
    if (record.variantId) setVariantIds(current => ({ ...current, [record.id]: record.variantId! }));
    setStatus(`${record.name} selected.`);
  }

  useEffect(()=>{
    function reveal(e:Event){
      const {kind,id}=(e as CustomEvent).detail
      if(!active||!catalog||!['Base','Unique'].includes(kind))return
      const record=(kind==='Base'?catalog.bases:catalog.uniques).find(i=>i.id===id)
      if(record){show('Library');setFilters({...initialItemFilters,mode:kind==='Base'?'base':'unique',search:record.name});setSelectedId(id)}
    }
    window.addEventListener('poe2:reveal',reveal)
    return ()=>window.removeEventListener('poe2:reveal',reveal)
  },[active,catalog])
  function equipItem(record: ItemRecord, slot: string, selectedVariant?: ItemVariant) {
    if (!active || !record.baseId || !slot) return;
    const instance = makeItemInstance(record, selectedVariant);
    if (isWeaponSlot(slot)) {
      const sets = asRecord(build.weaponSets);
      const key = weaponSetTarget;
      const set = asRecord(sets[key]);
      patch({ weaponSets: { ...sets, [key]: { ...set, [slot]: instance } } });
    } else {
      patch({ equipment: { ...asRecord(build.equipment), [slot]: instance } });
    }
    setStatus(`${record.name} added to ${labelForSlot(slot)}${isWeaponSlot(slot) ? ` · weapon set ${weaponSetTarget}` : ''}.`);
  }

  const details = item ? <article className="poe2-item-details" aria-label={`${item.name} details`}>
    <EquipmentCard item={{ ...makeItemInstance(item, variant), icon: item.icon, flavorText: item.flavorText }} source="Item library"/>
    <div className="poe2-item-meta">
      <span>{item.category || item.itemClass}</span>
      {item.dropLevel !== null && <span>Drop level {item.dropLevel}</span>}
      <span>{requirementSummary(item)}</span>
    </div>
    {item.variants.length > 1 && <label className="poe2-item-variant-label">
      Variant
      <Select
        value={itemVariantId}
        onChange={event => {
          const next = event.target.value;
          setVariantIds(current => ({ ...current, [item.id]: next }));
          const nextVariant = selectedVariant(item, next);
          setStatus(`${item.name} · ${nextVariant?.label ?? 'Current'} variant selected.`);
        }}
      >
        {item.variants.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
      </Select>
    </label>}
    {item.detailStatus && <p className="poe2-item-source-gap" role="note">{item.detailStatus}</p>}

    {!!item.tags.length && <div className="poe2-item-tags" aria-label="Item tags">
      {item.tags.slice(0, 18).map(tag => <span key={tag}>{tag}</span>)}
    </div>}
    <CaptureItem key={item.id + itemVariantId} source="catalog" item={{ ...makeItemInstance(item, variant), allowedSlots: item.allowedSlots, icon: item.icon }}/>
    {!!item.allowedSlots.length && item.baseId && <section className="poe2-item-equip" aria-label="Add item to the PoE2 build">
      <label>
        Equipment slot
        <Select value={selectedSlot} onChange={event => setTargetSlot(event.target.value)}>
          {availableSlots.map(slot => <option value={slot} key={slot}>{labelForSlot(slot)}</option>)}
        </Select>
      </label>
      {isWeaponSlot(selectedSlot) && <label>
        Weapon set
        <Select value={weaponSetTarget} onChange={event => setWeaponSetTarget(event.target.value as '1' | '2' | '3')}>
          <option value="1">Set 1</option>
          <option value="2">Set 2</option>
          {hasThirdWeaponSet(build) && <option value="3">Set 3 · unlocked</option>}
        </Select>
      </label>}
      <ProposalPreview build={build} label={item.name+' · '+selectedSlot} changes={equipmentPatch(build,selectedSlot as Poe2EquipmentSlot,Number(weaponSetTarget) as 1|2|3,makeItemInstance(item,variant))}/>
      <Button disabled={!active} onClick={() => equipItem(item, selectedSlot, variant)}>
        Add to build
      </Button>
    </section>}
    {item.modPool.length > 0 && <details className="poe2-item-section-details poe2-item-mod-pool">
      <summary>Crafting modifiers · {item.modPool.length.toLocaleString()} linked records</summary>
      <p>Item levels indicate when an affix becomes available.</p>
      <div className="poe2-item-pool-controls">
        <Input type="search" aria-label="Filter crafting modifiers" placeholder="Search modifier text or family" value={poolSearch} onChange={event => setPoolSearch(event.target.value)} />
        <Select aria-label="Modifier type" value={poolType} onChange={event => setPoolType(event.target.value as typeof poolType)}>
          <option value="all">Prefixes and suffixes</option><option value="prefix">Prefixes</option><option value="suffix">Suffixes</option>
        </Select>
      </div>
      <ul className="poe2-item-pool-list">
        {visibleMods.slice(0, 100).map(({ link, mod }) => <li key={`${link.affixType}:${link.id}`}>
          <span><strong>{mod?.name || link.family || link.id}</strong><small>{link.affixType} · {link.family || 'unassigned family'} · item level {link.requiredItemLevel ?? '—'}</small></span>
          <p>{mod?.text || link.id}</p>
        </li>)}
      </ul>
      {visibleMods.length > 100 && <p>Showing 100 of {visibleMods.length.toLocaleString()} matches. Refine the filter to inspect more.</p>}
      {!visibleMods.length && <p>No linked modifiers match this filter.</p>}
    </details>}
    <details className="poe2-item-source-details">
      <summary>Source record</summary>
      <p>{item.source.dataset} · {item.source.recordId}{item.source.detailDataset ? ` · details: ${item.source.detailDataset}` : ''}</p>
    </details>
  </article> : <div className="poe2-items-inspector-empty">
    <h2>Item details</h2>
    <p>{filtered.length ? 'Select a result to inspect its requirements, modifiers and artwork.' : 'No items match these filters.'}</p>
  </div>;

  return <section id="poe2ItemsPanel" className="poe2-items-page">
    <div className="poe2-items-toolbar" role="group" aria-label="Item views">
      {(['Library', 'Rare Editor', 'Item Vault'] as const).map(view =>
        <Button key={view} aria-pressed={mode === view} variant={mode === view ? 'default' : 'outline'}
          onClick={() => show(view)}>{view}</Button>)}
      <small role="status">{vault.status} {vault.warning}</small>
    </div>
    {mode !== 'Library' && !data && <ItemLoading/>}
    {data && editing && <div hidden={mode !== 'Rare Editor'}>
      <RareEditor key={revision} data={data} initial={draft?.snapshot?.raw} baseId={draft?.baseId}
        label={draft?.entry?.label} canUpdate={!!draft?.entry && !!draft.snapshot?.raw}
        onDirty={onDirty} onCancel={() => start(null)}
        onSave={(snapshot, label, action) => {
          const entry = draft?.entry;
          if (action !== 'update' || !entry) return vault.create(snapshot, 'manual', label);
          const result = vault.update(entry.id, entry.updatedAt, { snapshot, label });
          if (result.ok && result.entry) updated(result.entry);
          return result;
        }}
        renderPreview={snapshot => <ItemDestination snapshot={snapshot}/>}/>
    </div>}
    {data && <div hidden={mode !== 'Item Vault'}>
      <ItemVault data={data} onCreate={() => start({})}
        onEdit={entry => start({ entry, snapshot: entry.snapshot, baseId: String(entry.snapshot.item.baseId) })}
        renderPreview={entry => vault.status === 'conflict' ? <p>Reload to review changed entries before equipping.</p> : <ItemDestination key={entry.id} snapshot={entry.snapshot}/>}/>
    </div>}
    <div hidden={mode !== 'Library'}>
    <div className="page-heading">
      <div>
        <h1>PoE2 item library</h1><PasteItem build={build}/>
      </div>
    </div>
    {!catalog ? <div className="poe2-items-load" role={loadError ? 'alert' : 'status'}>
      <p>{loadError || 'Loading the local PoE2 item catalog…'}</p>
      {loadError && <Button variant="outline" size="sm" onClick={() => { setLoadError(''); setRetry(value => value + 1); }}>Retry</Button>}
    </div> : <>
      <Panel title="Item filters">
        <div className="poe2-items-toolbar" role="group" aria-label="Item catalog type">
          <Button variant={filters.mode === 'unique' ? 'default' : 'outline'} aria-pressed={filters.mode === 'unique'} onClick={() => updateFilters({ ...filters, mode: 'unique', category: '', itemClass: '', rarity: 'Unique' })}>Uniques <span>{catalog.uniques.length.toLocaleString()}</span></Button>
          <Button variant={filters.mode === 'base' ? 'default' : 'outline'} aria-pressed={filters.mode === 'base'} onClick={() => updateFilters({ ...filters, mode: 'base', category: '', itemClass: '', rarity: '' })}>Bases <span>{catalog.bases.length.toLocaleString()}</span></Button>
        </div>
        <div className="poe2-items-filter-grid">
          <label className="poe2-items-search">
            Search names, bases, tags and modifiers
            <Input type="search" value={filters.search} placeholder="Search the item catalog…" onChange={event => updateFilters({ ...filters, search: event.target.value })} />
          </label>
          <label>
            Category
            <Select value={filters.category} onChange={event => updateFilters({ ...filters, category: event.target.value, itemClass: '' })}>
              <option value="">All categories</option>
              {categories.map(category => <option key={category} value={category}>{category}</option>)}
            </Select>
          </label>
          <label>
            Item class
            <Select value={filters.itemClass} onChange={event => updateFilters({ ...filters, itemClass: event.target.value })}>
              <option value="">All classes</option>
              {itemClasses.map(itemClass => <option key={itemClass} value={itemClass}>{itemClass}</option>)}
            </Select>
          </label>
          <label>
            Required attribute
            <Select value={filters.attribute} onChange={event => updateFilters({ ...filters, attribute: event.target.value as ItemFilters['attribute'] })}>
              <option value="">Any</option>
              <option value="strength">Strength</option>
              <option value="dexterity">Dexterity</option>
              <option value="intelligence">Intelligence</option>
            </Select>
          </label>
          <label>
            Item tag
            <Select value={filters.tag} onChange={event => updateFilters({ ...filters, tag: event.target.value })}>
              <option value="">Any tag</option>
              {tags.map(tag => <option key={tag} value={tag}>{tag}</option>)}
            </Select>
          </label>
          <label>
            Maximum required level
            <Input type="number" min={0} step={1} value={filters.maxLevel} onChange={event => updateFilters({ ...filters, maxLevel: event.target.value })} />
          </label>
          <label>
            Rarity
            <Select value={filters.rarity} onChange={event => updateFilters({ ...filters, rarity: event.target.value })}>
              <option value="">Any rarity</option>
              {rarities.map(rarity => <option key={rarity} value={rarity}>{rarity}</option>)}
            </Select>
          </label>
          <Button variant="outline" onClick={() => updateFilters({ ...initialItemFilters, mode: filters.mode, rarity: filters.mode === 'unique' ? 'Unique' : '' })}>Clear filters</Button>
        </div>
      </Panel>
      <div className="poe2-items-workspace">
        <section className="poe2-items-results" aria-label="Item results">
          <p className="poe2-items-result-count" role="status">
            {filtered.length.toLocaleString()} matching {filters.mode === 'unique' ? 'unique records' : 'base records'} · showing {Math.min(limit, filtered.length).toLocaleString()}
          </p>
          {filtered.length ? <div className="poe2-item-grid">
            {pageItems.map(record => <article className={`poe2-item-card${record.id === item?.id ? ' is-selected' : ''}`} key={record.id}>
              <button className="poe2-item-card-select" type="button" aria-pressed={record.id === item?.id} onClick={() => chooseItem(record)}>
                <span className="poe2-item-card-copy">
                  <EquipmentSummary item={record}><small>{requirementSummary(record)}</small></EquipmentSummary>
                </span>
              </button>
            </article>)}
          </div> : <div className="poe2-items-empty-results"><h2>No matching items</h2><p>Change a filter or clear the current search.</p></div>}
          {filtered.length > pageItems.length && <Button variant="outline" onClick={() => setLimit(value => value + PAGE_SIZE)}>Show more items</Button>}
        </section>
        <aside className="poe2-items-inspector" aria-label="Item inspector">{details}</aside>
      </div>
      <details className="poe2-items-coverage">
        <summary>Catalog coverage · {catalog.patch}</summary>
        <div className="poe2-items-coverage-grid">
          <p><strong>Bases:</strong> {catalog.counts.bases?.toLocaleString() ?? catalog.bases.length.toLocaleString()}</p>
          <p><strong>Unique records:</strong> {catalog.counts.uniques?.toLocaleString() ?? catalog.uniques.length.toLocaleString()}</p>
          <p><strong>Linked affix definitions:</strong> {catalog.counts.mods?.toLocaleString() ?? catalog.mods.length.toLocaleString()}</p>
          <p><strong>Artwork:</strong> {catalog.report.artwork.matched.toLocaleString()} matched · {catalog.report.artwork.missing.toLocaleString()} missing</p>
          <p><strong>Unique details:</strong> {catalog.report.uniqueDetails.matched.toLocaleString()} with modifier data · {catalog.report.uniqueDetails.missing.toLocaleString()} missing</p>
          <p><strong>Source exclusions:</strong> {catalog.report.exclusions.bases.toLocaleString()} non-equipment bases · {catalog.report.exclusions.uniques.toLocaleString()} non-equipment uniques</p>
        </div>
        {!!catalog.report.limitations.length && <ul>{catalog.report.limitations.map(limitation => <li key={limitation}>{limitation}</li>)}</ul>}
        {!!catalog.report.diagnostics.length && <details>
          <summary>{catalog.report.diagnostics.length.toLocaleString()} import diagnostics</summary>
          <ul>{catalog.report.diagnostics.slice(0, 40).map((diagnostic, index) => <li key={`${diagnostic.recordId}:${index}`}>{diagnostic.message} · {diagnostic.recordId}</li>)}</ul>
          {catalog.report.diagnostics.length > 40 && <p>Additional diagnostics are in the bundled import report.</p>}
        </details>}
      </details>
      {status && <p className="poe2-items-status" role="status">{status}</p>}
    </>}
    </div>
  </section>;
}
