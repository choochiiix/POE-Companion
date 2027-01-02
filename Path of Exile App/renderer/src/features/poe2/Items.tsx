import { MatchingItems } from './decisions/MatchingItems';
import { useDecisionPlan } from './decisions/plan';
import { CaptureItem, ItemLoading, useItemDataDemand, useItems } from './ItemWorkspace';
import { useItemVault } from './item-vault/provider';
import RareEditor from './item-editor/RareEditor';
import { consumeVaultEntryFocus } from './target/navigation';
import ItemVault from './item-vault/ItemVault';
import { ItemDestination } from './ItemDestination';
import {PasteItem} from './PasteItem'
import {ProposalPreview} from './ProposalPreview'
import { EQUIPMENT_SLOTS, equipmentPatch, getEquippedItem, itemStableId, type Poe2EquipmentSlot } from './character-model';
import { orders, parseQuery, searchCatalog, type CatalogOrder } from './catalog/query';
import { QueryTools, moveInGallery } from './catalog/QueryTools';

import { Artwork } from './Artwork';
import { CatalogEmblem } from './CatalogEmblem';
import { EquipmentCard } from './EquipmentCard';
import { byPrice, comparablePrices } from './market/unique-price-model';
import { UniquePrice } from './market/UniquePrice';
import { UniqueCardPrice, useUniqueCardPrices } from './market/UniqueCardPrice';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Archive, Check, Columns2, Hammer, ItemLibraryIcon, Brackets, ListChecks, ListFilter, NotebookPen, SearchIcon, Star, ChevronDown } from '@/components/ui/icons';
import { Select } from '@/components/ui/select';
import type { Props } from './platform';
import { weaponSetsFor } from './weaponSets';
import {
  filterItems,
  matchesItemType,
  initialItemFilters,
  isWeaponSlot,
  labelForSlot,
  makeItemInstance,
  requirementSummary,
  safeWeaponSet,
  selectedVariant,
} from './items-model';
import type { ItemFilters, ItemRecord, ItemVariant } from './items-types';
import { ItemScout } from './item-scout/ItemScout';
import { focusSection, useItemReveal, useTool } from './tools';
import { candidateKey, initialScoutFilters, scoutItems, validateScoutSave, type ScoutFilters, type ScoutSave } from './item-scout/model';
import { readSave, writeSave } from '@/adapters/storage';
import { sendToNotes } from './notes/send';
import './items.css';

const priceOrders = ['Price ↑', 'Price ↓'] as const;
type LibraryOrder = CatalogOrder | typeof priceOrders[number];
const PAGE_SIZE = 54;
const SCOUT_KEY = 'poe-companion.item-scout.v1';

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function hasThirdWeaponSet(build: Record<string, unknown>): boolean {
  return weaponSetsFor(build).includes(3);
}

function slotName(slot: string) {
  if (slot === 'jewel') return 'Jewel';
  return EQUIPMENT_SLOTS.find(entry => entry.key === slot)?.label ?? labelForSlot(slot);
}

function CatalogKind({ record }: { record: ItemRecord }) {
  const { baseId, baseType, itemClass, name } = record;
  const showBase = baseId && baseType && baseType !== name && baseType !== itemClass;
  // Keep the class readable once, including when it already ends the base name.
  const prefix = !showBase ? '' : baseType.endsWith(' ' + itemClass)
    ? baseType.slice(0, -itemClass.length) : baseType + ' · ';
  return <span className="catalog-kind">{prefix}<small>{itemClass}</small></span>;
}

export default function Items({ build, patch, active }: Props) {
  useItemDataDemand(active);
  const { data, catalog, catalogError: loadError, retry: retryItems, mode, show, draft, start, revision, onDirty, updated } = useItems();
  const decisionPlan = useDecisionPlan();
  const [scoutReveal, setScoutReveal] = useState<{ panel: 'filters' | 'shortlist' }>();
  useTool('scout', () => {
    show('Library');
    setToolsOpen(true);
    if (decisionPlan) {
      setFilters({ ...initialItemFilters, mode: 'base', itemClass: String(decisionPlan.item.itemClass ?? '') });
      setScout({ ...initialScoutFilters, source: 'pool', modifiers: Object.keys(decisionPlan.rolls).map(k => k + ' resistance').join(', ') });
      setSelectedId(decisionPlan.baseId);
      setTargetSlot(decisionPlan.slot);
      focusSection('.decision-match');
    } else setScoutReveal({ panel: 'filters' });
  }, active && !!catalog);
  const [vaultFocus, setVaultFocus] = useState<{ id: string }>();
  useTool('loadout', () => {
    show('Item Vault');
    const requested = consumeVaultEntryFocus();
    setVaultFocus(requested ? { id: requested } : undefined);
    if (requested) return;
    requestAnimationFrame(() => {
      const closed = document.querySelector<HTMLButtonElement>('.poe2-page:not([hidden]) .loadout-studio button[aria-expanded="false"]');
      closed?.click();
      focusSection('.loadout-plan');
    });
  }, active && !!data);
  const vault = useItemVault();
  const [editing, setEditing] = useState(false);
  if (mode === 'Rare Editor' && !editing) setEditing(true);
  const [help, setHelp] = useState(false);
  const [order, setOrder] = useState<LibraryOrder>('Catalog order');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [sortViewOpen, setSortViewOpen] = useState(false);
  const compareRef = useRef<HTMLButtonElement>(null);
  const toolsRef = useRef<HTMLButtonElement>(null);
  const filtersRef = useRef<HTMLButtonElement>(null);
  const viewRef = useRef<HTMLDetailsElement>(null);
  const inspectorRef = useRef<HTMLElement>(null);
  const [display, setDisplay] = useState<'art' | 'list'>('art');
  const [filters, setFilters] = useState<ItemFilters>(initialItemFilters);
  const [scout, setScout] = useState<ScoutFilters>(initialScoutFilters);
  const [scoutSave, setScoutSave] = useState(() => readSave(SCOUT_KEY, validateScoutSave));
  const [scoutWarning, setScoutWarning] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [mobileDetail, setMobileDetail] = useState(false);
  const [variantIds, setVariantIds] = useState<Record<string, string>>({});
  const [targetSlot, setTargetSlot] = useState('');
  const [weaponSetTarget, setWeaponSetTarget] = useState<'1' | '2' | '3'>(() => safeWeaponSet(build.weaponSet, hasThirdWeaponSet(build)));
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [status, setStatus] = useState('');
  const [poolSearch, setPoolSearch] = useState('');
  const [poolType, setPoolType] = useState<'all' | 'prefix' | 'suffix'>('all');

  useEffect(() => {
    if (!sortViewOpen) return;
    function closeOutside(event: Event) {
      if (event.target instanceof Node && !viewRef.current?.contains(event.target)) {
        setSortViewOpen(false);
      }
    }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, [sortViewOpen]);

  useEffect(() => {
    setWeaponSetTarget(safeWeaponSet(build.weaponSet, hasThirdWeaponSet(build)));
  }, [build.weaponSet, build.tree]);

  useEffect(() => {
    const incoming = typeof build.selectedItemId === 'string' ? build.selectedItemId : '';
    if (!incoming || !catalog) return;
    const item = [...catalog.uniques, ...catalog.bases].find(record => record.id === incoming);
    if (item) {
      setScout(initialScoutFilters);
      setFilters({ ...initialItemFilters, mode: catalog.uniques.includes(item) ? 'unique' : 'base', search: item.name });
      show('Library');
      chooseItem(item);
      setStatus(`Opened ${item.name} from a PoE2 workspace link.`);
    }
  }, [build.selectedItemId, catalog]);

  const source = useMemo(() => {
    if (!catalog) return [];
    return filters.mode === 'unique' ? catalog.uniques : catalog.bases;
  }, [catalog, filters.mode]);
  const linkedModIndex = useMemo(() => new Map(catalog?.mods.map(mod => [mod.id, mod])), [catalog]);
  const plan = useMemo(() => parseQuery(filters.search), [filters.search]);
  const worn = useMemo(() => {
    const ids = new Set<string>();
    for (const slot of EQUIPMENT_SLOTS) {
      for (const set of slot.weapon ? weaponSetsFor(build) : [1] as const) {
        const id = itemStableId(getEquippedItem(build, slot.key, set));
        if (id) ids.add(id);
      }
    }
    return ids;
  }, [build]);
  const catalogOrder = order === 'Price ↑' || order === 'Price ↓' ? 'Catalog order' : order;
  const priceOrder = filters.mode === 'unique' && (order === 'Price ↑' || order === 'Price ↓') ? order : null;
  const { results: matches, variants: matchingVariants, preview: previewModifier } = useMemo(() => {
    const basic = filterItems(source, plan.advanced ? { ...filters, search: '' } : filters);
    const withScout = scoutItems(basic, scout, linkedModIndex);
    return searchCatalog(withScout, plan, {
      equipped: worn,
      shortlisted: new Set(scoutSave.candidates.map(candidate => candidate.id)),
      scoutTerms: scout.source === 'item' ? scout.modifiers.toLowerCase().split(',').map(s => s.trim()).filter(Boolean) : [],
    }, catalogOrder);
  }, [source, filters, plan, scout, linkedModIndex, worn, scoutSave.candidates, catalogOrder]);
  const priceCandidates = useMemo(() => priceOrder ? matches : matches.slice(0, limit), [matches, limit, priceOrder]);
  const { prices: cardPrices, rates: cardRates } = useUniqueCardPrices(
    priceCandidates, source, active && mode === 'Library' && filters.mode === 'unique',
  );
  const values = useMemo(() => priceOrder && comparablePrices(cardPrices, cardRates), [priceOrder, cardPrices, cardRates]);
  const filtered = useMemo(() => values
    ? [...matches].sort(byPrice(values, priceOrder === 'Price ↑' ? 1 : -1))
    : matches, [matches, values, priceOrder]);
  const pageItems = filtered.slice(0, limit);
  const item = filtered.find(record => record.id === selectedId) ?? filtered[0];
  function resultVariant(record: ItemRecord) {
    const matches = matchingVariants.get(record.id);
    const preferred = variantIds[record.id] ?? record.variantId ?? record.variants[0]?.id ?? '';
    return matches && !matches.includes(preferred) ? matches[0] : preferred;
  }
  const itemVariantId = item ? resultVariant(item) : '';
  const variant = item && itemVariantId ? selectedVariant(item, itemVariantId) : undefined;

  const types = useMemo(() => {
    const categories = [...new Set(source.map(record => record.category).filter(Boolean))];
    const order = ['One-handed', 'Two-handed', 'Bow', 'Crossbow', 'Wand', 'Staff', 'Quarterstaff',
      'Sceptre', 'Sword', 'Dagger', 'Mace', 'Spear', 'Talisman', 'Quiver', 'Shield', 'Focus',
      'Helmet', 'Body Armour', 'Gloves', 'Boots', 'Belt', 'Amulet', 'Ring', 'Jewel'];
    return ['', ...order.filter(key => key.endsWith('-handed') || categories.includes(key)),
      ...categories.filter(key => !order.includes(key))].map(key => {
      const rows = key ? source.filter(row => matchesItemType(row, key)) : source;
      const art = rows.find(row => row.icon && (key !== 'One-handed' || row.category === 'Wand'));
      return { key, icon: art?.icon, count: rows.length };
    });
  }, [source]);
  const rarities = [...new Set(source.map(record => record.rarity).filter(Boolean))].sort();
  const tags = [...new Set(source.flatMap(record => record.tags).filter(Boolean))].sort();
  const linkedMods = item?.modPoolLinks?.map(link => ({ link, mod: catalog?.mods.find(entry => entry.id === link.id) })) ?? [];
  const visibleMods = linkedMods.filter(({ link, mod }) =>
    (poolType === 'all' || link.affixType === poolType) &&
    (!poolSearch.trim() || `${link.id} ${link.family} ${mod?.name ?? ''} ${mod?.text ?? ''}`.toLowerCase().includes(poolSearch.trim().toLowerCase())),
  );
  const picks = useMemo(() => {
    if (!catalog || !scoutSave.candidates.length) return [];
    return scoutSave.candidates.flatMap(candidate => {
      const record = catalog.uniques.find(row => row.id === candidate.id) ?? catalog.bases.find(row => row.id === candidate.id);
      return record ? [{ record, candidate }] : [];
    });
  }, [scoutSave.candidates, catalog]);
  const shortlistCandidate = item ? { id: item.id, variantId: itemVariantId } : undefined;
  const shortlisted = !!shortlistCandidate && scoutSave.candidates.some(candidate => candidateKey(candidate) === candidateKey(shortlistCandidate));
  const availableSlots = item?.allowedSlots ?? [];
  const selectedSlot = availableSlots.includes(targetSlot) ? targetSlot : availableSlots[0] ?? '';
  const equippedAtDestination = data && selectedSlot
    ? getEquippedItem(build, selectedSlot as Poe2EquipmentSlot, Number(weaponSetTarget) as 1 | 2 | 3)
    : null;
  const equippedVariant = typeof equippedAtDestination?.variantId === 'string' ? equippedAtDestination.variantId : '';
  const alreadyAtDestination = !!item && !!equippedAtDestination &&
    itemStableId(equippedAtDestination) === item.id && equippedVariant === itemVariantId;
  const destinationName = typeof equippedAtDestination?.name === 'string'
    ? equippedAtDestination.name
    : typeof equippedAtDestination?.baseType === 'string' ? equippedAtDestination.baseType : 'equipped item';
  const hasScoutFilters = scout.source === 'pool' || scout.modifiers.trim() || Object.values(scout.limits).some(Boolean);
  const activeRefinements = [
    hasScoutFilters && { label: 'Scout', clear: () => updateScout(initialScoutFilters) },
    filters.itemClass && { label: `Class · ${filters.itemClass}`, clear: () => updateFilters({ ...filters, itemClass: '' }) },
    filters.category && { label: `Type · ${filters.category}`, clear: () => updateFilters({ ...filters, category: '' }) },
    filters.attribute && { label: `Attribute · ${filters.attribute}`, clear: () => updateFilters({ ...filters, attribute: '' }) },
    filters.tag && { label: `Tag · ${filters.tag}`, clear: () => updateFilters({ ...filters, tag: '' }) },
    filters.maxLevel && { label: `Level ≤ ${filters.maxLevel}`, clear: () => updateFilters({ ...filters, maxLevel: '' }) },
    filters.rarity && { label: `Rarity · ${filters.rarity}`, clear: () => updateFilters({ ...filters, rarity: '' }) },
  ].filter((entry): entry is { label: string; clear: () => void } => Boolean(entry));

  function clearFilters() {
    setScout(initialScoutFilters);
    updateFilters({ ...initialItemFilters, mode: filters.mode });
  }

  function updateScout(next: ScoutFilters) {
    setScout(next);
    setLimit(PAGE_SIZE);
    setSelectedId('');
    setStatus('');
  }

  function persistScout(next: ScoutSave) {
    setScoutSave(next);
    setScoutWarning(writeSave(SCOUT_KEY, next));
  }

  function updateFilters(next: ItemFilters) {
    setFilters(next);
    setLimit(PAGE_SIZE);
    setSelectedId('');
    setMobileDetail(false);
    setStatus('');
  }

  function toggleShortlist(record: ItemRecord) {
    const candidate = { id: record.id, variantId: resultVariant(record) };
    const remaining = scoutSave.candidates.filter(row => candidateKey(row) !== candidateKey(candidate));
    if (remaining.length === scoutSave.candidates.length) {
      if (remaining.length >= 8) {
        setScoutWarning('Your shortlist has eight items. Remove a version to make room.');
        return;
      }
      remaining.push(candidate);
    }
    persistScout({ ...scoutSave, candidates: remaining });
  }

  function chooseItem(record: ItemRecord, focusActions = false) {
    setSelectedId(record.id);
    setTargetSlot(record.allowedSlots[0] ?? '');
    setMobileDetail(true);
    // Arrow keys keep focus in the gallery. Enter goes straight to the selected
    // item's actions without tabbing past the entire page of results.
    requestAnimationFrame(() => {
      const panel = inspectorRef.current;
      const back = panel?.querySelector<HTMLButtonElement>('.item-inspector-back');
      if (back?.getClientRects().length) back.focus();
      else if (focusActions) panel?.querySelector<HTMLButtonElement>('.poe2-item-inspector-actions button:enabled')?.focus();
    });

    setStatus(`${record.name} selected.`);
  }

  function returnToResults() {
    setMobileDetail(false);
    requestAnimationFrame(() => inspectorRef.current?.closest('.poe2-items-workspace')?.querySelector<HTMLButtonElement>(
      '.poe2-item-card-select[aria-pressed="true"]',
    )?.focus());
  }

  function showRecord(kind: 'Base' | 'Unique', id: string) {
    if (!active || !catalog) return;
    const record = (kind === 'Base' ? catalog.bases : catalog.uniques).find(item => item.id === id);
    if (!record) return;
    show('Library');
    setScout(initialScoutFilters);
    updateFilters({ ...initialItemFilters, mode: kind === 'Base' ? 'base' : 'unique', search: record.name });
    chooseItem(record);
  }

  useItemReveal(showRecord, active && !!catalog);
  useEffect(() => {
    function reveal(event: Event) {
      const detail = (event as CustomEvent).detail;
      if (detail && (detail.kind === 'Base' || detail.kind === 'Unique') && typeof detail.id === 'string') {
        showRecord(detail.kind, detail.id);
      }
    }
    window.addEventListener('poe2:reveal', reveal);
    return () => window.removeEventListener('poe2:reveal', reveal);
  }, [active, catalog]);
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
    setStatus(`${record.name} added to ${slotName(slot)}${isWeaponSlot(slot) ? ` · weapon set ${weaponSetTarget}` : ''}.`);
  }

  const canEquip = !!data && !!item?.baseId && availableSlots.length > 0;
  const details = item ? <article className="poe2-item-details" aria-label={`${item.name} details`}>
    <div className="poe2-item-inspector-actions" role="group" aria-label="Item actions">
      <Button variant="ghost" size="sm" aria-pressed={shortlisted}
        aria-label={shortlisted ? 'Remove from shortlist' : 'Add to shortlist'}
        disabled={scoutSave.candidates.length >= 8 && !shortlisted}
        onClick={() => toggleShortlist(item)}>
        <Star size={14} aria-hidden="true"/>{shortlisted ? 'Shortlisted' : 'Shortlist'}
      </Button>
      <CaptureItem key={item.id + itemVariantId} source="catalog"
        item={{ ...makeItemInstance(item, variant), allowedSlots: item.allowedSlots, icon: item.icon }}/>
      <Button variant="ghost" size="sm" onClick={() => sendToNotes({
        kind: item.rarity === 'Unique' ? 'unique' : 'base', sourceId: item.id, title: item.name,
      }, variant ? 'Catalog variant · ' + variant.label : undefined)}>
        <NotebookPen size={14}/> Add to Notes
      </Button>
    </div>
    <EquipmentCard item={{ ...makeItemInstance(item, variant), icon: item.icon, flavorText: item.flavorText }} source="Item library"/>
    {item.detailStatus && <p className="poe2-item-source-gap" role="note">{item.detailStatus}</p>}
    {matchingVariants.has(item.id) && <p className="catalog-match">
      {matchingVariants.get(item.id)?.length} of {item.variants.length} versions match · Clear search filters to see all.
    </p>}
    <div className="item-equip-fields">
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
          {item.variants.filter(option => !matchingVariants.has(item.id) || matchingVariants.get(item.id)?.includes(option.id)).map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </Select>
      </label>}
      {canEquip && <label>
        Equipment slot
        <Select value={selectedSlot} onChange={event => setTargetSlot(event.target.value)}>
          {availableSlots.map(slot => <option value={slot} key={slot}>{slotName(slot)}</option>)}
        </Select>
      </label>}
      {canEquip && isWeaponSlot(selectedSlot) && <label>
        Weapon set
        <Select value={weaponSetTarget} onChange={event => setWeaponSetTarget(event.target.value as '1' | '2' | '3')}>
          <option value="1">Set 1</option>
          <option value="2">Set 2</option>
          {hasThirdWeaponSet(build) && <option value="3">Set 3 · unlocked</option>}
        </Select>
      </label>}
    </div>
    {canEquip && <section className="poe2-item-equip" aria-label="Add item to the PoE2 build">
      <p className="item-equip-context" data-replacing={!!equippedAtDestination && !alreadyAtDestination}>
        {alreadyAtDestination ? 'Already equipped here.' : equippedAtDestination
          ? `Replaces ${destinationName}.` : 'Empty slot · nothing to replace.'}
      </p>
      <div className="item-equip-actions">
        <ProposalPreview build={build} triggerLabel="Preview" label={item.name + ' · ' + slotName(selectedSlot)}
          changes={equipmentPatch(build, selectedSlot as Poe2EquipmentSlot, Number(weaponSetTarget) as 1 | 2 | 3, makeItemInstance(item, variant))}/>
        <Button disabled={!active || alreadyAtDestination} onClick={() => equipItem(item, selectedSlot, variant)}>
          {alreadyAtDestination ? 'Equipped here' : equippedAtDestination ? 'Replace equipped item' : 'Add to build'}
        </Button>
      </div>
    </section>}
    {active && mode === 'Library' && filters.mode === 'unique' && catalog &&
      <UniquePrice item={item} catalog={catalog.uniques} variant={variant?.label}/>}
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
      <div className="poe2-item-meta">
        <span>{item.category || item.itemClass}</span>
        {item.dropLevel !== null && <span>Drop level {item.dropLevel}</span>}
        <span>{requirementSummary(item)}</span>
      </div>
      {!!item.tags.length && <div className="poe2-item-tags" aria-label="Item tags">
        {item.tags.slice(0, 18).map(tag => <span key={tag}>{tag}</span>)}
      </div>}
      <p>{item.source.dataset} · {item.source.recordId}{item.source.detailDataset ? ` · details: ${item.source.detailDataset}` : ''}</p>
    </details>
  </article> : <div className="poe2-items-inspector-empty">
    <h2>Item details</h2>
    <p>{filtered.length ? 'Select a result to inspect its requirements, modifiers and artwork.' : 'No items match these filters.'}</p>
  </div>;

  function switchTool(next: typeof mode) {
    show(next);
    setToolsOpen(false);
    // The menu is hidden on selection. Keep the next Tab in the chosen tool.
    requestAnimationFrame(() => {
      const button = toolsRef.current;
      const selector = next === 'Item Vault' ? '.vault-search input' : '.catalog-query input';
      const search = next !== 'Rare Editor' && button?.closest('.poe2-items-page')
        ?.querySelector<HTMLInputElement>(selector);
      (search || button)?.focus();
    });
  }

  return <section id="poe2ItemsPanel" className="poe2-items-page" onKeyDown={event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    const target = event.target;
    if (!(target instanceof Element) || !event.currentTarget.contains(target)) return;
    if (sortViewOpen) {
      event.preventDefault();
      setSortViewOpen(false);
      viewRef.current?.querySelector('summary')?.focus();
    } else if (filtersOpen && target.closest('#catalog-refinements, [aria-controls="catalog-refinements"]')) {
      event.preventDefault();
      setFiltersOpen(false);
      filtersRef.current?.focus();
    } else if (inspectorRef.current?.contains(target) && !target.closest('select, input')) {
      event.preventDefault();
      returnToResults();
    } else if (toolsOpen) {
      event.preventDefault();
      setToolsOpen(false);
      const trigger = scoutReveal?.panel === 'shortlist' ? compareRef.current : null;
      (trigger ?? toolsRef.current)?.focus();
      setScoutReveal(undefined);
    }
  }}>
    <header className="poe2-items-page-header">
      <div className="poe2-items-title">
        <h1>{mode === 'Library' ? 'Item library' : mode}
          {mode === 'Item Vault' && <small> · {vault.entries.length}/100</small>}
        </h1>
      </div>
      {mode === 'Library' && data && catalog && scoutSave.candidates.length > 0 &&
        <Button ref={compareRef} variant="outline" className="catalog-compare" aria-controls="item-tools"
          aria-label={`Compare shortlist, ${scoutSave.candidates.length} of 8 saved`}
          onClick={() => {
            setToolsOpen(true);
            setScoutReveal({ panel: 'shortlist' });
          }}>
          <span className="catalog-picks" aria-hidden="true">
            {picks.slice(0, 3).map(({ record, candidate }) =>
              <Artwork key={candidateKey(candidate)} kind="item" src={record.icon} name={record.name}/>)}
          </span>
          <Star size={14} aria-hidden="true"/>
          <span>Compare</span>
          <span className="catalog-pick-count">{scoutSave.candidates.length}/8</span>
        </Button>}
      <div className="poe2-items-header-actions">
        {mode === 'Library' && <PasteItem build={build}/>}
        <Button ref={toolsRef} variant="outline" aria-label="Item tools" aria-controls="item-tools"
          aria-expanded={toolsOpen} onClick={() => { setScoutReveal(undefined); setToolsOpen(value => !value); }}>
          Tools <ChevronDown size={14} aria-hidden="true"/>
        </Button>
      </div>
      {(vault.status !== 'durable' || vault.warning) && <small role="status">{vault.warning || vault.status}</small>}
    </header>
    <div id="item-tools" className="poe2-items-tools" hidden={!toolsOpen} role="group" aria-label="Item tools">
      <div className="poe2-items-menu-links">
        <Button variant="outline" aria-pressed={mode === 'Library'} onClick={() => switchTool('Library')}><ItemLibraryIcon/>Library</Button>
        <Button variant="outline" aria-pressed={mode === 'Rare Editor'} onClick={() => switchTool('Rare Editor')}><Hammer/>Rare editor</Button>
        <Button variant="outline" aria-pressed={mode === 'Item Vault'} onClick={() => switchTool('Item Vault')}><Archive/>Item vault</Button>
      </div>
      {mode === 'Library' && catalog && data && <ItemScout catalog={catalog} craftingData={data} reveal={scoutReveal} selected={item} library={filters} filters={scout} onFilters={updateScout} onLibrary={updateFilters}
        saved={scoutSave} onSave={persistScout}
        onInspect={(record, candidate) => {
          setScout(initialScoutFilters);
          updateFilters({ ...initialItemFilters, mode: catalog!.uniques.includes(record) ? 'unique' : 'base', search: record.name });
          chooseItem(record);
          setVariantIds(current => ({ ...current, [record.id]: candidate.variantId }));
          setToolsOpen(false);
        }}
        onCraft={record => { start({ baseId: record.baseId ?? record.id }); show('Rare Editor'); setToolsOpen(false); }}/>
      }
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
      <ItemVault data={data} focusRequest={vaultFocus} onCreate={() => start({})}
        onEdit={entry => start({ entry, snapshot: entry.snapshot, baseId: String(entry.snapshot.item.baseId) })}
        renderPreview={entry => vault.status === 'conflict' ? <p>Reload to review changed entries before equipping.</p> : <ItemDestination key={entry.id} snapshot={entry.snapshot} entry={entry}/>}/>
    </div>}
    <div hidden={mode !== 'Library'}>
    {decisionPlan && <MatchingItems/>}
    <h2 className="sr-only">Item library</h2>
    {!catalog ? <div className="poe2-items-load" role={loadError ? 'alert' : 'status'}>
      <p>{loadError || 'Loading the local PoE2 item catalog…'}</p>
      {loadError && <Button variant="outline" size="sm" onClick={retryItems}>Retry</Button>}
    </div> : <>
      <div className="poe2-item-library-layout">
      <section className="catalog-picker" aria-label="Item library controls">
        <label className="catalog-query">
          <SearchIcon size={15} aria-hidden="true"/>
          <Input type="search" aria-label="Search names, bases, tags and modifiers" value={filters.search}
            placeholder="Name, base, tag or modifier" maxLength={420}
            aria-invalid={!!plan.error} aria-describedby={plan.error ? 'catalog-query-error' : undefined}
            onKeyDown={event => {
              if (event.key !== 'ArrowDown' && event.key !== 'Enter') return;
              const result = event.currentTarget.closest('.poe2-item-library-layout')
                ?.querySelector<HTMLButtonElement>('.poe2-item-card-select[tabindex="0"]');
              if (result) { event.preventDefault(); result.focus(); }
            }}
            onChange={event => updateFilters({ ...filters, search: event.target.value })} />
        </label>
        <div className="poe2-items-picker-row">
          <div className="poe2-items-toolbar" role="group" aria-label="Catalog collection">
            <Button variant={filters.mode === 'unique' ? 'default' : 'outline'} aria-pressed={filters.mode === 'unique'} onClick={() => updateFilters({ ...initialItemFilters, search: filters.search, mode: 'unique' })}>Uniques <span>{catalog.uniques.length.toLocaleString()}</span></Button>
            <Button variant={filters.mode === 'base' ? 'default' : 'outline'} aria-pressed={filters.mode === 'base'} onClick={() => updateFilters({ ...initialItemFilters, search: filters.search, mode: 'base' })}>Bases <span>{catalog.bases.length.toLocaleString()}</span></Button>
          </div>
          <Button ref={filtersRef} variant="outline" aria-expanded={filtersOpen} aria-controls="catalog-refinements"
            onClick={() => setFiltersOpen(value => !value)}><ListFilter/>Filters
            {activeRefinements.length > 0 && <span className="catalog-filter-count">{activeRefinements.length}</span>}
          </Button>
        </div>
        {plan.error && <p className="catalog-query-error" role="status" id="catalog-query-error">{plan.error}</p>}
        <div id="catalog-refinements" className="poe2-items-filter-panel" hidden={!filtersOpen}>
          <div className="catalog-sidebar-heading"><h3>Browse by type</h3><small>{types.length - 1} types</small></div>
          <div className="catalog-types" role="group" aria-label="Base type">
            {types.map(({ key, icon, count }) => (
              <button type="button" key={key} aria-pressed={filters.category === key}
                title={`${key || 'All'} · ${count}`} aria-label={key || 'All types'}
                onClick={() => updateFilters({ ...filters, category: key, itemClass: '' })}>
                {key && icon ? <img src={icon} alt="" width="28" height="28"/> : <ItemLibraryIcon size={22}/>}
                <span>{key.replace('One Hand ', '1H ').replace('Two Hand ', '2H ') || 'All'}</span><small>{count}</small>
              </button>
            ))}
          </div>
          <div className="poe2-items-filter-grid">
            <label>Required attribute<Select value={filters.attribute} onChange={event => updateFilters({ ...filters, attribute: event.target.value as ItemFilters['attribute'] })}>
              <option value="">Any</option><option value="strength">Strength</option><option value="dexterity">Dexterity</option><option value="intelligence">Intelligence</option>
            </Select></label>
            <label>Item tag<Select value={filters.tag} onChange={event => updateFilters({ ...filters, tag: event.target.value })}>
              <option value="">Any tag</option>{tags.map(tag => <option key={tag} value={tag}>{tag}</option>)}
            </Select></label>
            <label>Maximum required level<Input type="number" min={0} step={1} value={filters.maxLevel} onChange={event => updateFilters({ ...filters, maxLevel: event.target.value })}/></label>
            <label>Rarity<Select value={filters.rarity} onChange={event => updateFilters({ ...filters, rarity: event.target.value })}>
              <option value="">Any rarity</option>{rarities.map(rarity => <option key={rarity} value={rarity}>{rarity}</option>)}
            </Select></label>
            <Button variant="outline" onClick={clearFilters}>Clear filters</Button>
            <Button variant="outline" aria-expanded={help} title="Show query examples" onClick={() => setHelp(open => !open)}><Brackets/>Query examples</Button>
          </div>
          {help && <QueryTools run={search => updateFilters({ ...filters, search })} clear={clearFilters}/>}
        </div>
      </section>
      <div className="catalog-main">
      {scoutWarning && <p className="poe2-items-status" role="status">{scoutWarning}</p>}
      <div className="poe2-items-workspace" data-mobile-detail={mobileDetail}>
        <section className="poe2-items-results" aria-label="Item results">
          <div className="poe2-items-results-header">
            <p className="poe2-items-result-count" role="status">{filtered.length.toLocaleString()} {filters.mode === 'unique' ? 'unique' : 'base'}{filtered.length !== 1 && 's'}</p>
            <div className="poe2-items-display">
              <label className="poe2-items-type-select"><span className="sr-only">Filter by item type</span>
                <Select aria-label="Filter by item type" value={filters.category} onChange={event => updateFilters({ ...filters, category: event.target.value, itemClass: '' })}>
                  {types.map(({ key, count }) => <option key={key} value={key}>{key || 'All types'}{key ? ` · ${count.toLocaleString()}` : ''}</option>)}
                </Select>
              </label>
              <details className="poe2-items-menu poe2-items-view-menu" ref={viewRef} open={sortViewOpen}>
                <summary onClick={event => { event.preventDefault(); setSortViewOpen(value => !value); }} aria-label="Sort & view">{priceOrder ?? 'Sort & view'} <ChevronDown size={14} aria-hidden="true"/></summary>
                {sortViewOpen && <div className="poe2-items-view-popover">
                  <label>Sort items<Select aria-label="Sort items" value={priceOrder ?? catalogOrder}
                    onChange={event => { setOrder(event.target.value as LibraryOrder); setLimit(PAGE_SIZE); setSelectedId(''); }}>
                    {(filters.mode === 'unique' ? [...orders, ...priceOrders] : orders).map(value => <option key={value} value={value}>{value}</option>)}
                  </Select></label>
                  {values && <small role="status">{values.size
                    ? 'Items without comparable prices appear last.'
                    : 'No comparable prices cached for these items.'}</small>}
                  <div role="group" aria-label="Catalog display">
                    <Button size="xs" variant={display === 'art' ? 'default' : 'outline'} aria-pressed={display === 'art'} onClick={() => setDisplay('art')}><Columns2 size={14} aria-hidden="true"/>Gallery</Button>
                    <Button size="xs" variant={display === 'list' ? 'default' : 'outline'} aria-pressed={display === 'list'} onClick={() => setDisplay('list')}><ListChecks size={14} aria-hidden="true"/>List</Button>
                  </div>
                </div>}
              </details>
            </div>
          </div>
          {!!activeRefinements.length && <div className="catalog-active-filters" aria-label="Active item filters">
            <span>Filtered by</span>
            {activeRefinements.map(refinement => <button className="catalog-filter-chip" key={refinement.label} type="button"
              aria-label={`Remove ${refinement.label} filter`} onClick={refinement.clear}>
              {refinement.label}<span aria-hidden="true">×</span>
            </button>)}
            <Button size="xs" variant="ghost" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>}
          {filtered.length ? <div className="poe2-item-grid" data-display={display} key={JSON.stringify(filters)}>
            {pageItems.map((record, index) => {
              const version = resultVariant(record);
              const pinned = scoutSave.candidates.some(row => row.id === record.id && row.variantId === version);
              const preview = previewModifier(record, version);
              return <article className={`poe2-item-card${record.id === item?.id ? ' is-selected' : ''}`} data-rarity={record.rarity} key={record.id}>
              <button className="poe2-item-card-select" type="button" aria-pressed={record.id === item?.id}
                title="Arrow keys to inspect · Enter for actions · S to shortlist" aria-keyshortcuts="S"
                tabIndex={record.id === item?.id || (!index && !pageItems.includes(item)) ? 0 : -1}
                onKeyDown={event => {
                  const move = moveInGallery(event, index);
                  if (move?.pin) toggleShortlist(record);
                  else if (move) chooseItem(pageItems[move.index]);
                }} onClick={event => chooseItem(record, event.detail === 0)}>
                {record.id === item?.id && <Check className="poe2-item-card-mark" size={15} aria-hidden="true"/>}
                <span className="poe2-item-card-art">
                  {record.icon ? <Artwork kind="item" name={record.name} src={record.icon}/> : <CatalogEmblem record={record}/> }
                </span>
                <span className="poe2-item-card-copy">
                  <strong>{record.name}</strong>
                  <CatalogKind record={record}/>
                  {preview && <span className="catalog-card-effect" title={preview.join('')}>
                    {preview.map((part, index) => index % 2 ? <mark key={index}>{part}</mark> : part)}
                  </span>}
                </span>
                <span className="poe2-item-card-foot">
                  {cardPrices.has(record.id) && <UniqueCardPrice row={cardPrices.get(record.id)} rates={cardRates}/>}
                  {record.requirements.level > 0 ? <span>Lv {record.requirements.level}</span>
                    : record.dropLevel !== null ? <span>Drop Lv {record.dropLevel}</span>
                    : !cardPrices.has(record.id) && record.variants.length > 1 && <span>{record.variants.length} variants</span>}
                </span>
              </button>
              <button className="catalog-pin" type="button" aria-pressed={pinned}
                aria-label={(pinned ? 'Remove from shortlist · ' : 'Shortlist · ') + record.name}
                title={pinned ? 'Remove from shortlist (S)' : 'Shortlist this version (S)'}
                tabIndex={-1} disabled={!pinned && scoutSave.candidates.length >= 8}
                onClick={() => toggleShortlist(record)}><Star size={14}/></button>
            </article>;
          })}
          </div> : <div className="poe2-items-empty-results"><h2>No matching items</h2><p>Change a filter or clear the current search.</p></div>}
          {filtered.length > pageItems.length && <Button variant="outline" onClick={() => setLimit(value => value + PAGE_SIZE)}>Show more items</Button>}
        </section>
        <aside key={item?.id} ref={inspectorRef} className="poe2-items-inspector" aria-label="Item inspector">
          <Button className="item-inspector-back" variant="ghost" size="sm" onClick={returnToResults}>Back to results</Button>
          {details}
        </aside>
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
      </div></div>
    </>}
    </div>
  </section>;
}
