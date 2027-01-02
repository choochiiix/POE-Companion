import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Archive, ArrowLeft, Check, ChevronRight, CircleAlert, CloseIcon, Expand, Star,
  ItemLibraryIcon, SlidersHorizontal } from '@/components/ui/icons';
import { PickerSearch } from './PickerSearch';
import { SpringSelect } from '@/components/ui/spring-select';
import { Artwork } from '../Artwork';
import { ItemCard } from '../ItemCard';
import { ItemLoading, useItemDataDemand, useItems } from '../ItemWorkspace';
import { EQUIPMENT_SLOTS, getEquippedItem, isRecord, type Poe2CharacterClass, type Poe2EquipmentSlot, type Poe2ItemRecord } from '../character-model';
import { replacementPatch } from '../decisions/compare';
import { itemProperties, itemRequirements } from '../item-card-model';
import { createDraft, type ExactDraft } from '../item-editor/item-bridge';
import { useItemVault } from '../item-vault/provider';
import type { Build } from '../platform';
import { choiceItem, effectLines, equipmentTypes, filterChoices, levelGroups, sourceRows, vaultCopy, type Choice, type LevelScope, type Source } from './equipment-choices';
import { editableDesign } from './custom-equipment';
import { useWorkshopEquipment } from './workshop-equipment';
import { CustomizeEquipment } from './CustomizeEquipment';
import './equipment-picker.css';

type Props = {
  build: Build;
  slot: Poe2EquipmentSlot;
  set: 1 | 2 | 3;
  level: number;
  characterClass?: Poe2CharacterClass;
  requirements: (item: Poe2ItemRecord) => string[];
  equip: (item: Poe2ItemRecord) => void;
};

const sources = ['Uniques', 'Workshop', 'Vault'] as const;
const labels = { Bases: 'Base items', Uniques: 'Item Library', Workshop: 'Crafting Workshop', Vault: 'Item Vault' };

function EquipBar({ context, item, action, reason }: {
  context: Props; item?: Poe2ItemRecord; action: string; reason?: string;
}) {
  const { build, slot, set, requirements, equip } = context;
  const [confirm, ask] = useState<Poe2ItemRecord>();
  const warnings = reason ? [reason] : item ? requirements(item) : [];
  const removal = item && !warnings.length ? replacementPatch(build, slot, set, item).removed : '';
  const replacing = getEquippedItem(build, slot, set);
  const confirming = !!removal && item === confirm;
  return <footer className="ep-equip">
    <div role="status" className="ep-outcome" data-warning={!!(warnings.length || removal)}>
      {warnings.length || removal ? <CircleAlert size={16}/> : <Check size={16}/>}
      <span>{warnings.length ? warnings.join(' ') : removal
        ? 'Also removes ' + removal + ' from the off hand in set ' + set + '.'
        : replacing ? 'Replaces ' + replacing.name : item?.crafted ? 'Base requirements met' : 'Requirements met'}</span>
    </div>
    {confirming && <Button variant="ghost" onClick={() => ask(undefined)}>Cancel</Button>}
    <Button disabled={!!warnings.length || !item} onClick={() => {
      if (!item || warnings.length) return;
      if (removal && !confirming) ask(item);
      else equip(item);
    }}>{confirming ? 'Confirm swap' : action}</Button>
  </footer>;
}

function Preview({ row, item, imported, children }: {
  row: Choice; item?: Poe2ItemRecord; imported: boolean; children?: ReactNode;
}) {
  const shown = item ?? row.base;
  const properties = itemProperties(isRecord(shown?.baseStats) ? shown.baseStats : {});
  const requires = itemRequirements(isRecord(shown?.requirements) ? shown.requirements : {});
  const { implicit, explicit } = effectLines(item ?? {});
  const name = item?.name ?? row.name;
  const rarity = String(shown?.rarity ?? 'Normal');
  const kind = row.base?.category ?? row.record?.itemClass;
  const baseName = row.base?.name;
  const sockets = Array.isArray(item?.sockets) ? item.sockets.filter(isRecord) : [];
  return <div className="ep-preview" data-rarity={rarity} data-copy={imported}>
    <div className="ep-hero">
      <Artwork name={name} kind="item" src={row.icon}/>
      <div className="ep-identity">
        <span className="ep-kicker">{rarity} {kind}</span>
        <h3>{name}</h3>
        {baseName && !name.includes(baseName) && <span>{baseName}</span>}
        {requires && <span>Requires {requires}</span>}
      </div>
    </div>
    {properties.length > 0 && <dl className="ep-properties" aria-label="Base properties">
      {properties.map(p => <div key={p.label}><dt>{p.label}</dt><dd>{p.value}</dd></div>)}
    </dl>}
    {implicit.length > 0 && <div className="ep-implicit">{implicit.map((text, i) => <p key={i}>{text}</p>)}</div>}
    {children}
    {explicit.length > 0 && <div className="ep-explicit">{explicit.map((text, i) => <p key={i}>{text}</p>)}</div>}
    {sockets.length > 0 && <div className="ep-sockets">{sockets.map((socket, i) =>
      <p key={i}>{String(socket.name ?? socket.id)}</p>)}</div>}
    {rarity === 'Unique' && <small className="ep-source-note">Library ranges are preserved. Exact rolls may be unknown.</small>}
  </div>;
}

export function EquipmentPicker(context: Props) {
  useItemDataDemand();
  const { catalog, data } = useItems();
  const { slot, set, build, level } = context;
  const definition = EQUIPMENT_SLOTS.find(row => row.key === slot)!;
  const equipped = getEquippedItem(build, slot, set);
  const bow = getEquippedItem(build, 'main-hand', set)?.itemClass === 'Bow';
  const vault = useItemVault();
  const workshop = useWorkshopEquipment();
  const starterClass = !equipped && level === 1 && slot === 'main-hand' && !getEquippedItem(build, 'off-hand', set)
    ? context.characterClass : undefined;
  const rows = useMemo(() => catalog && sourceRows(slot, catalog.bases, catalog.uniques, workshop, vault.entries, bow, starterClass),
    [catalog, slot, workshop, vault.entries, bow, starterClass]);
  const currentDraft = useMemo(() => data && editableDesign(data, equipped), [data, equipped]);
  const [baseId, selectBase] = useState(equipped?.baseId);
  const [importId, selectImport] = useState<string>();
  const [variantId, selectVariant] = useState('');
  const [source, changeSource] = useState<Source>('Bases');
  const [baseQuery, searchBases] = useState('');
  const [query, searchImports] = useState('');
  const [baseType, setBaseType] = useState('');
  const [importType, setImportType] = useState('');
  const [baseLevels, setBaseLevels] = useState<LevelScope>('all');
  const [importLevels, setImportLevels] = useState<LevelScope>('all');
  const [scope, matchBase] = useState('');
  const [detail, showDetail] = useState(false);
  const [fullCard, setFullCard] = useState(false);
  const [designing, design] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, ExactDraft>>({});
  const [error, report] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const listing = useRef<HTMLDivElement>(null);
  const baseMode = source === 'Bases';
  const saved = useMemo(() => new Map(vault.entries.map(entry => [entry.id, entry])), [vault.entries]);
  const category = baseMode ? baseType : importType;
  const range = baseMode ? baseLevels : importLevels;
  const matches = useMemo(() => {
    if (!rows) return [];
    // The saved label can differ from the in-game name. Keep both searchable and visible.
    const choices = source === 'Vault' ? rows.Vault.map(row => {
      const name = row.item?.name;
      return name && !row.name.includes(name) && name !== row.base?.name
        ? { ...row, detail: name + ' · ' + row.detail } : row;
    }) : rows[source];
    return filterChoices(choices, baseMode ? baseQuery : query, '', undefined, baseMode ? '' : scope);
  }, [rows, source, baseMode, baseQuery, query, scope]);
  const categories = useMemo(() => {
    const types = equipmentTypes(matches, level);
    // Keep the active filter visible even if a new search has no items of that type.
    if (category && !types.some(row => row.name === category)) types.push({ name: category, levels: levelGroups([], level) });
    return types;
  }, [matches, level, category]);
  const levels = categories.find(row => row.name === category)!.levels;
  const results = levels[range];
  const selected = results.find(row => row.id === (baseMode ? baseId : importId)) ?? results[0];
  const record = selected?.record;
  const selectedId = selected?.id;
  useEffect(() => {
    if (designing) return;
    listing.current?.querySelector<HTMLElement>('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
  }, [selectedId, results, designing, detail]);
  useEffect(() => {
    if (catalog && window.matchMedia('(min-width: 761px)').matches) focusPane('.ep-search input');
  }, [catalog]);
  const entry = source === 'Vault' && selected && saved.get(selected.id);
  const copy = useMemo(() => entry && data ? vaultCopy(entry, data) : undefined, [entry, data]);
  const item = useMemo(() => selected && (copy?.item ?? choiceItem(selected, variantId)),
    [copy, selected, variantId]);
  const reason = source === 'Vault' && vault.status === 'conflict'
    ? 'Your Vault has changed. Reload before using this copy.' : source === 'Vault' && !data ? 'Waiting for the Item Vault.' : selected?.reason || copy?.reason;
  const draft = baseId ? drafts[baseId] : undefined;
  const base = selected?.base;
  const customBlock = !base?.modPool.length ? 'No modifier pool for this base' :
    base.itemClass.startsWith('HeistEquipment') ? 'Heist gear has no editable character modifiers' : '';
  const canResume = currentDraft && currentDraft.baseId === base?.id && !drafts[currentDraft.baseId];
  const scopedName = scope && rows?.Bases.find(row => row.id === scope)?.name;
  const sameBase = (key: Source, id: string) => rows?.[key].filter(row => row.base?.id === id).length ?? 0;
  const count = (key: Source) => scope ? sameBase(key, scope) : rows?.[key].length ?? 0;

  function focusPane(selector: string) {
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }));
  }
  function resetResults() {
    listing.current?.scrollTo(0, 0);
    selectVariant(''); report(''); showDetail(false); setFullCard(false);
  }
  function navigate(next: Source, filter = '') {
    changeSource(next); setImportType(''); setImportLevels('all'); matchBase(filter); searchImports(''); selectImport(undefined);
    resetResults();
    focusPane('.ep-search input');
  }
  function openImports() {
    if (!base) return;
    selectBase(base.id);
    const match = sources.find(key => sameBase(key, base.id));
    navigate(match ?? 'Uniques', match ? base.id : '');
  }
  function choose(row: Choice, reveal = true) {
    if (baseMode) selectBase(row.id);
    else selectImport(row.id);
    report(''); selectVariant(''); showDetail(reveal); setFullCard(false);
    if (reveal && window.matchMedia('(max-width: 760px)').matches) focusPane('.ep-inspect');
  }
  function customize(resume?: ExactDraft) {
    if (!base || !data) return;
    try {
      if (!drafts[base.id]) {
        const initial = resume ?? createDraft(data, base.id, 100);
        setDrafts({ ...drafts, [base.id]: initial });
      }
      selectBase(base.id); design(true); report('');
    } catch (e) { report(e instanceof Error ? e.message : 'Unable to customize this base.'); }
  }
  const sourceSummary = base && [
    [sameBase('Uniques', base.id), 'unique'], [sameBase('Workshop', base.id), 'craft'],
    [sameBase('Vault', base.id), 'saved item'],
  ].filter(([n]) => n).map(([n, text]) => n + ' ' + text + (n === 1 ? '' : 's')).join(' · ');

  return <>
    <header className="ep-head">
      <DialogTitle>Choose {definition.label}</DialogTitle>
      {definition.weapon && <span>Set {['I', 'II', 'III'][set - 1]}</span>}
      <DialogDescription className="sr-only">Browse bases, customize rolls or import an item. Review it before equipping.</DialogDescription>
      {equipped && <span className="ep-current">Equipped · <b>{equipped.name}</b></span>}
      <div>Character level <b>{level}</b></div>
    </header>
    <div className="ep-content" ref={root}>
      {!rows ? <ItemLoading/> : designing && draft && data && baseId ?
        <CustomizeEquipment data={data} draft={draft}
          update={next => setDrafts({ ...drafts, [baseId]: next })}
          back={() => { design(false); showDetail(true); focusPane('.ep-customize'); }}
          footer={(item, reason) => <EquipBar context={context} item={item} reason={reason} action="Equip custom item"/>}/>
        : <div className="ep-split" data-detail={detail}>
          <section className="ep-index" aria-label={baseMode ? 'Equipment bases' : 'Import equipment'}
            onKeyDown={event => {
              if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
              const start = (event.target as HTMLElement).closest('.ep-row, .ep-search');
              if (!start || !results.length) return;
              event.preventDefault();
              const index = start.matches('.ep-search') ? 0 : results.indexOf(selected!) +
                (event.key === 'ArrowDown' ? 1 : -1);
              const next = Math.max(0, Math.min(index, results.length - 1));
              choose(results[next], false);
              const target = listing.current?.children[next] as HTMLElement;
              target?.focus({ preventScroll: true }); target?.scrollIntoView({ block: 'nearest' });
            }}>
            <div className="ep-controls">
              <div className="ep-list-head">
                {baseMode ? <>
                  <h3>Base items <small>{results.length}</small></h3>
                  {rows.Vault.length > 0 && <button type="button" className="ep-vault-link"
                    aria-label="Browse Item Vault" onClick={() => navigate('Vault')}>
                    <Archive size={15}/>Vault {rows.Vault.length}
                  </button>}
                  <button type="button" onClick={() => navigate('Uniques')}>Import <ChevronRight size={14}/></button>
                </> : <>
                  <button type="button" onClick={() => navigate('Bases')}><ArrowLeft size={15}/> Base items</button>
                  <h3>Import item</h3>
                </>}
              </div>
              {!baseMode && <div className="ep-sources" role="group" aria-label="Import from">
                {sources.map(key => <button type="button" key={key} aria-pressed={source === key}
                  aria-label={labels[key]} onClick={() => navigate(key, scope)}>
                  {key} <span>{count(key)}</span>
                </button>)}
              </div>}
              {!baseMode && scope && <button type="button" className="ep-scope" aria-label="Show all bases for this slot"
                onClick={() => navigate(source)}>{scopedName} only <CloseIcon size={14}/></button>}
              <PickerSearch label={baseMode ? 'Search items' : 'Search imports'}
                text={baseMode ? baseQuery : query} placeholder={baseMode ? 'Base name, type or implicit' : source === 'Vault' ? 'Label, item name or base' : 'Name or base type'}
                update={text => { (baseMode ? searchBases : searchImports)(text); resetResults(); }}/>
              {(categories.length > 2 || category) && <div className="ep-kinds">
                <SpringSelect aria-label={baseMode ? 'Base type' : 'Import type'} value={category}
                  onChange={event => {
                    (baseMode ? setBaseType : setImportType)(event.target.value);
                    resetResults();
                  }}>
                  {categories.map(({ name, levels }) => {
                    const group = levels[range];
                    const image = name && (group.find(row => row.icon)?.icon ?? levels.all.find(row => row.icon)?.icon);
                    const count = group.length + (group.length === 1 ? ' item' : ' items');
                    return <option key={name} value={name} data-image={image || undefined} data-image-size="contain"
                      data-meta={range === 'next' && levels.nextLevel ? count + ' at Lv. ' + levels.nextLevel : count}>
                      {name || 'All types'}
                    </option>;
                  })}
                </SpringSelect>
              </div>}
              {(matches.length > 0 || range !== 'all') && <div className="ep-levels" role="group" aria-label="Filter by required level">
                {(['all', 'current', 'next'] as const).map(key => {
                  const label = key === 'all' ? 'All levels' : key === 'current' ? 'Up to Lv. ' + level :
                    levels.nextLevel ? 'Next at Lv. ' + levels.nextLevel : 'Next level';
                  return <button type="button" key={key} aria-pressed={range === key}
                    disabled={!levels[key].length && range !== key && key !== 'all'}
                    title={key === 'next' ? 'Only items at the next required level in these results' :
                      key === 'current' ? 'Required level only. Check attributes in the preview.' : 'Show every required level'}
                    onClick={() => {
                      (baseMode ? setBaseLevels : setImportLevels)(key);
                      resetResults();
                    }}>
                    {label} <span>{levels[key].length} {levels[key].length === 1 ? 'item' : 'items'}</span>
                  </button>;
                })}
              </div>}
            </div>
            <div className="ep-rows" ref={listing} aria-label={labels[source]}>
              {results.map(row => <button key={row.id} type="button" className="ep-row"
                tabIndex={selected === row ? 0 : -1} aria-pressed={selected === row}
                title={row.name + ' · ' + row.detail}
                onClick={() => choose(row)} data-unique={source === 'Uniques'}>
                <Artwork kind="item" src={row.icon} name={row.name}/>
                <span><strong>
                  {source === 'Vault' && saved.get(row.id)?.favorite &&
                    <Star size={13} aria-label="Favorite" fill="currentColor"/>}
                  {row.name}
                </strong><small>{row.detail}</small>
                  {row.starterClass && <small className="ep-starter"><Star size={12} fill="currentColor" aria-hidden/>{row.starterClass} starter</small>}
                </span>
                <small data-high={row.level > level}>{row.reason ? <CircleAlert size={15} aria-label={row.reason}/> :
                  typeof row.item?.itemLevel === 'number' ? <>
                    <span>iLvl {row.item.itemLevel}</span>
                    {row.level > 1 && <span>Req. {row.level}</span>}
                  </> : 'Lv. ' + Math.max(1, row.level)}</small>
              </button>)}
              {!selected && <div className="ep-empty">
                {baseMode || query || category || range !== 'all' ? 'No items match these filters.' : scope ?
                  'No matching items for this base.' : source === 'Workshop' ?
                    'No Workshop items for this slot. Start a craft in the Workshop to see it here.' :
                    'No compatible items in the ' + labels[source] + '.'}
                <Button variant="outline" onClick={() => {
                  if (baseMode) {
                    setBaseType(''); setBaseLevels('all'); searchBases(''); resetResults();
                    focusPane('.ep-search input');
                  } else if (range !== 'all') { setImportLevels('all'); resetResults(); }
                  else if (query || scope || category) navigate(source);
                  else navigate('Bases');
                }}>{!baseMode && range !== 'all' ? 'Show all levels' : baseMode || query || category ? 'Clear filters' : scope ? 'Show all bases' : 'Back to base items'}</Button>
              </div>}
            </div>
          </section>
          {selected ? <section className="ep-inspect" aria-label="Item preview" tabIndex={-1}>
            <button type="button" className="ep-back" onClick={() => {
              showDetail(false); focusPane('.ep-row[aria-pressed=true]');
            }}><ArrowLeft size={16}/>{baseMode ? 'Base items' : labels[source]}</button>
            <div key={source + selected.id} className="ep-scroll">
              {entry && data && <div className="ep-card-tools">
                <span>{entry.label}</span>
                <Button size="sm" variant="outline" aria-pressed={fullCard} onClick={() => setFullCard(!fullCard)}>
                  <Expand size={14}/>Full item card
                </Button>
              </div>}
              {entry && data && fullCard ? <ItemCard data={data} snapshot={entry.snapshot} source="Item Vault"/> :
              <Preview row={selected} item={item} imported={!baseMode}>
                {source === 'Uniques' && record && record.variants.length > 1 &&
                  <label className="ep-variant">Variant
                    <SpringSelect value={variantId || record.variantId} aria-label="Unique variant"
                      onChange={e => selectVariant(e.target.value)}>
                      {record.variants.map(variant => <option key={variant.id} value={variant.id}>{variant.label}</option>)}
                    </SpringSelect>
                  </label>}
                {(source === 'Workshop' || source === 'Vault') && <div className="ep-origin">
                  {labels[source]}{source === 'Workshop' && ' · ' + selected.detail}
                  {typeof item?.itemLevel === 'number' && ' · Item level ' + item.itemLevel}
                  {typeof item?.quality === 'number' && item.quality > 0 && ' · Quality +' + item.quality + '%'}
                </div>}
              </Preview>}
              {baseMode && base && <div className="ep-paths">
                {canResume && <button type="button" onClick={() => customize(currentDraft)}>
                  <SlidersHorizontal size={21}/>
                  <span><strong>Edit equipped item</strong><small>{equipped?.name} · Item level {currentDraft.itemLevel}</small></span>
                  <ChevronRight size={17}/>
                </button>}
                <button type="button" className="ep-customize" disabled={!data || !!customBlock}
                  onClick={() => customize()}>
                  <SlidersHorizontal size={21}/>
                  <span><strong>{drafts[base.id] ? 'Continue customizing' : canResume ? 'Start a fresh item' : 'Customize item'}</strong>
                    <small>{customBlock || 'Choose modifiers, tiers and exact rolls'}</small></span>
                  <ChevronRight size={17}/>
                </button>
                <button type="button" onClick={openImports}>
                  <ItemLibraryIcon size={21}/>
                  <span><strong>Import item</strong>
                    <small>{sourceSummary ? sourceSummary + ' on this base' : 'Browse uniques, Workshop and Vault for this slot'}</small></span>
                  <ChevronRight size={17}/>
                </button>
                {!data && <ItemLoading/>}
                {error && <p role="alert">{error}</p>}
              </div>}
            </div>
            <EquipBar context={context} item={item} reason={reason}
              action={baseMode ? 'Equip base' : source === 'Uniques' ? 'Equip unique' : 'Equip copy'}/>
          </section> : <div className="ep-empty-preview">{equipped ? 'Currently equipped · ' + equipped.name : definition.label + ' is empty'}</div>}
        </div>}
    </div>
  </>;
}
