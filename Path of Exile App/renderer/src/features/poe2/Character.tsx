import { CaptureItem } from './ItemWorkspace';
import { useEffect, useMemo, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { CharacterIcon, ChevronDown, Plus, Shield, Sword } from '@/components/ui/icons';
import { Panel } from '@/components/ui/panel';
import { SpringSelect } from '@/components/ui/spring-select';
import type { Props } from './platform';
import { weaponSetsFor } from './weaponSets';
import { calculatePoe2, type Poe2CalculationInput } from '../../../../calculation-engine/poe2/index.ts';
import { adaptPoe2Build, candidatePoe2Requirement, type Poe2CalculationData } from './calculations-adapter';
import Calculations from './Calculations';
import {
  equipmentItems,
  availableEquipmentSlots,
  equipmentPatch,
  EQUIPMENT_SLOTS,
  getEquippedItem,
  isRecord,
  itemEligibleForSlot,
  itemStableId,
  characterPortrait,
  normalizeCharacterIdentity,
  type Poe2CharacterClass,
  type Poe2CharacterData,
  type Poe2EquipmentSlot,
  type Poe2ItemRecord,
} from './character-model';
import './character.css';
import { useLab } from './intelligence/lab';
import { PasteItem } from './PasteItem';
import { Doctor } from './intelligence/Doctor';
import { Comparison } from './Comparison';
import { ProgressionRoadmap } from './intelligence/ProgressionRoadmap';
import { EquipmentCard, EquipmentSummary } from './EquipmentCard';
import { GearBoard } from './gear-board/GearBoard';
import { CampaignPlanner } from './campaign/CampaignPlanner';
import { focusSection, useTool } from './tools';

type ItemLibraryData = { bases?: unknown[]; uniques?: unknown[] };

function isCharacterData(value: unknown): value is Poe2CharacterData {
  return isRecord(value) && value.game === 'poe2' && Array.isArray(value.classes) &&
    value.classes.every(row => isRecord(row) && typeof row.name === 'string' &&
      typeof row.treeIndex === 'number' && Array.isArray(row.ascendancies));
}

function isItemLibrary(value: unknown): value is ItemLibraryData {
  return isRecord(value) && Array.isArray(value.bases) && Array.isArray(value.uniques);
}

function itemName(item: Poe2ItemRecord): string {
  return typeof item.name === 'string' ? item.name :
    typeof item.baseType === 'string' ? item.baseType : 'Unnamed item';
}

function itemStatLines(item: Poe2ItemRecord | null): string[] {
  if (!item) return [];
  const lines = [

    ...(Array.isArray(item.implicit) ? item.implicit : []),
    ...(Array.isArray(item.explicit) ? item.explicit : []),
  ].map(value => typeof value === 'string' ? value :
    isRecord(value) && value.text !== value.id && typeof value.text === 'string' ? value.text : '')
    .map(value => value.trim()).filter(Boolean);
  return [...new Set(lines)].slice(0, 3);
}

function startingAttributes(characterClass: Poe2CharacterClass | undefined): Array<[string, number]> {
  const stats = characterClass?.baseStats;
  if (!stats) return [];
  return ['strength', 'dexterity', 'intelligence'].flatMap(key => {
    const value = stats[key];
    return typeof value === 'number' && Number.isFinite(value)
      ? [[key, value] as [string, number]]
      : [];
  });
}

function requirementLevel(item: Poe2ItemRecord): number {
  const requirements = isRecord(item.requirements) ? item.requirements : {};
  return typeof requirements.level === 'number' && Number.isFinite(requirements.level)
    ? Math.max(0, requirements.level)
    : 0;
}

export default function Character({ build, patch, active }: Props) {
  const lab = useLab();
  const [gearView, setGearView] = useState<'Outfit' | 'Cards'>('Outfit');
  const [labOpen, setLabOpen] = useState(false);
  const [variantName, setVariantName] = useState('');
  const [checkpointName, setCheckpointName] = useState('');
  const [compareId, setCompareId] = useState('');
  useEffect(()=>{setLevelDraft(undefined);setCompareId(lab.id==='working'?'':'working')},[lab.id]);
  const [archiveDraft, setArchiveDraft] = useState<{ raw: string; names: string[] }>();
  const [characterData, setCharacterData] = useState<Poe2CharacterData | null>(null);
  const [catalog, setCatalog] = useState<Poe2ItemRecord[]>([]);
  const [loadState, setLoadState] = useState({ character: 'loading', items: 'loading' });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<Poe2EquipmentSlot | null>(null);
  const [itemQuery, setItemQuery] = useState('');
  const [levelDraft, setLevelDraft] = useState<string>();
  const labEntryName = lab.entries.find(entry => entry.id === lab.id)?.name ?? 'Working Character';

  useEffect(() => {
    if (!active) return;
    let current = true;
    setLoadState({ character: 'loading', items: 'loading' });

    fetchJson<unknown>('/poe2/character/classes.json').then(value => {
      if (!current) return;
      if (!isCharacterData(value)) throw new Error('The local Character snapshot has an invalid schema.');
      setCharacterData(value);
      setLoadState(previous => ({ ...previous, character: '' }));
    }).catch(error => {
      if (!current) return;
      setLoadState(previous => ({ ...previous, character: String(error?.message ?? error) }));
    });

    fetchJson<unknown>('/poe2/items/items.json').then(value => {
      if (!current) return;
      if (!isItemLibrary(value)) throw new Error('The local item catalog has an invalid schema.');
      setCatalog(equipmentItems(value));
      setLoadState(previous => ({ ...previous, items: '' }));
    }).catch(error => {
      if (!current) return;
      setLoadState(previous => ({ ...previous, items: String(error?.message ?? error) }));
    });

    return () => { current = false; };
  }, [active, loadAttempt]);

  useEffect(() => {
    if (!active) {
      setSelectedSlot(null);
      setItemQuery('');
      setLevelDraft(undefined);
    }
  }, [active]);

  const classes = characterData?.classes ?? [];
  const identity = useMemo(() => {
    const normalized = normalizeCharacterIdentity(build, classes);
    const available = weaponSetsFor(build as Props['build']);
    return available.includes(normalized.weaponSet) ? normalized : { ...normalized, weaponSet: 1 as const };
  }, [build, classes]);
  const currentClass = classes.find(row => row.name === identity.className);
  const ascendancies = currentClass?.ascendancies ?? [];
  const portrait = characterPortrait(currentClass, identity.ascendancy);
  const startingStats = startingAttributes(currentClass);
  const sourceClassName = typeof build.className === 'string' ? build.className : '';
  const sourceAscendancy = typeof build.ascendancy === 'string' ? build.ascendancy : '';
  const validClass = classes.find(row => row.name === sourceClassName);
  const identityNeedsReview = Boolean(characterData) && Boolean(
    (sourceClassName && !validClass) ||
    (sourceAscendancy && !validClass?.ascendancies.some(row => row.name === sourceAscendancy)) ||
    (build.weaponSet === 3 && !weaponSetsFor(build as Props['build']).includes(3)) ||
    (build.level !== undefined && identity.level !== build.level),
  );
  const calculationData = useMemo<Poe2CalculationData>(() => ({
    ...(characterData ? { characters: characterData } : {}),
    items: { bases: catalog },
  }), [characterData, catalog]);
  const availableSlots = useMemo(() => new Set(availableEquipmentSlots(build)), [build]);
  const calculationInput = useMemo<Poe2CalculationInput | undefined>(() => {
    try { return adaptPoe2Build(build, calculationData); } catch { return undefined; }
  }, [build, calculationData]);
  const currentCalculation = useMemo(() => {
    try { return calculationInput ? calculatePoe2(calculationInput) : undefined; } catch { return undefined; }
  }, [calculationInput]);

  function requirementWarnings(item: Poe2ItemRecord, slot: Poe2EquipmentSlot, candidate = false): string[] {
    let requirement = currentCalculation?.requirements.find(row => row.slot === slot &&
      row.itemId === (item.baseId ?? item.itemId ?? item.id));
    if (candidate) {
      if (!calculationInput) return ['Requirements could not be resolved from the current character data.'];
      try { requirement = candidatePoe2Requirement(calculationInput, build, calculationData, item, slot); }
      catch { return ['Requirements could not be resolved from the current character data.']; }
    }
    if (!requirement) return ['Item requirements are unavailable from the current calculation inputs.'];
    if (requirement.status === 'met') return [];
    return requirement.reasons.length ? [...requirement.reasons] : [`Requirement status: ${requirement.status}.`];
  }

  const eligibleItems = useMemo(() => selectedSlot
    ? catalog.filter(item => itemEligibleForSlot(item, selectedSlot))
    : [], [catalog, selectedSlot]);
  const filteredItems = useMemo(() => {
    const query = itemQuery.trim().toLocaleLowerCase();
    const results = query
      ? eligibleItems.filter(item => [itemName(item), item.baseType, item.itemClass,
        item.family, ...(Array.isArray(item.tags) ? item.tags : [])]
        .some(value => typeof value === 'string' && value.toLocaleLowerCase().includes(query)))
      : eligibleItems;
    return results.slice(0, 80);
  }, [eligibleItems, itemQuery]);

  function changeClass(className: string) {
    if (!classes.some(row => row.name === className)) return;
    if (active) patch({ ...identity, className, ascendancy: '' });
  }

  function changeLevel(value: string) {
    setLevelDraft(value);
    if (!value.trim()) return;
    const level = Number(value);
    if (active && Number.isInteger(level) && level >= 1 && level <= 100) patch({ ...identity, level });
  }

  function finishLevelEdit() {
    const level = Number(levelDraft);
    if (levelDraft && Number.isInteger(level) && level >= 1 && level <= 100) {
      if (active) patch({ ...identity, level });
    }
    setLevelDraft(undefined);
  }

  function chooseEquipment(item: Poe2ItemRecord | null) {
    if (!selectedSlot || !active) return;
    patch(equipmentPatch(build, selectedSlot, identity.weaponSet, item));
    setSelectedSlot(null);
    setItemQuery('');
  }

  useTool('lab', () => { setLabOpen(true); focusSection('#character-lab'); }, active);
  useTool('stats', () => focusSection('.poe2-calculations'), active);
  useTool('stress', () => focusSection('.encounter-lab > details', true), active && !!characterData);
  useTool('campaign', () => focusSection('.campaign-planner', true), active);

  return (
    <section className="poe2-character" data-gear-view={gearView} hidden={!active} aria-label="PoE 2 Character">
      <header className="poe2-character-heading">
        <h1>Character</h1>
        <nav className="poe2-character-nav" aria-label="Character sections">
          <Button type="button" size="sm" variant="ghost" onClick={() => focusSection('#character-profile')}>Profile</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => focusSection('.character-gear')}>Equipment</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => focusSection('.campaign-planner', true)}>Campaign</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => focusSection('.poe2-calculations')}>Calculations</Button>
        </nav>
        <div className="poe2-character-tools">
          <PasteItem build={build} />
          <Button variant="outline" aria-expanded={labOpen} aria-controls="character-lab"
            onClick={() => setLabOpen(open => !open)}>Build Lab <ChevronDown aria-hidden="true" /></Button>
        </div>
      </header>

      <Panel id="character-lab" hidden={!labOpen} title="Build Lab">
        <div className="poe2-lab-create">
          <div><strong>{labEntryName}</strong><small>{lab.entries.length} saved variants · edits stay in this workspace</small></div>
          <label>New variant name<Input value={variantName} maxLength={200} onChange={event => setVariantName(event.target.value)} placeholder="e.g. Resistance upgrade" /></label>
          <Button type="button" size="sm" onClick={() => { try { lab.create(variantName, build); setVariantName(''); } catch (error) { window.alert(error instanceof Error ? error.message : 'Could not create variant.'); } }}>Create variant</Button>
        </div>
        {lab.id !== 'working' && <section className="poe2-lab-current">
          <div><strong>Selected variant</strong><small>Checkpoint or rename this build before experimenting.</small></div>
          <label>Checkpoint name<Input value={checkpointName} maxLength={200} onChange={event => setCheckpointName(event.target.value)} placeholder="Before changes" /></label>
          <Button type="button" size="sm" variant="outline" onClick={() => { try { lab.checkpoint(checkpointName); setCheckpointName(''); } catch (error) { window.alert(error instanceof Error ? error.message : 'Could not checkpoint.'); } }}>Save checkpoint</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => { const name = window.prompt('Rename this variant', labEntryName); if (name !== null && name !== undefined) try { lab.rename(lab.id, name); } catch (error) { window.alert(error instanceof Error ? error.message : 'Could not rename.'); } }}>Rename</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => { if (window.confirm('Delete this variant? The Working Character is not affected.')) lab.remove(lab.id); }}>Delete</Button>
        </section>}
        {lab.id !== 'working' && lab.checkpoints.length > 0 && <details className="poe2-lab-checkpoints">
          <summary>Saved checkpoints · {lab.checkpoints.length}</summary>
          <div>{lab.checkpoints.map(checkpoint => <Button key={checkpoint.id} type="button" size="sm" variant="outline" onClick={() => { try { lab.restoreCheckpoint(lab.id, checkpoint.id); } catch (error) { window.alert(error instanceof Error ? error.message : 'Could not restore checkpoint.'); } }}>Copy {checkpoint.name}</Button>)}</div>
        </details>}
        <details className="poe2-lab-archive">
          <summary>Import or export Lab archive</summary>
          <div>
            <Button type="button" size="sm" variant="outline" onClick={() => { const blob = new Blob([lab.archive()], { type: 'application/json' }); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'poe2-build-lab.json'; anchor.click(); URL.revokeObjectURL(url); }}>Export archive</Button>
            <label>Import archive<Input type="file" accept="application/json,.json" onChange={async event => { const file = event.target.files?.[0]; if (!file) return; const input = event.currentTarget; setArchiveDraft(undefined); try { if (file.size > 5_000_000) throw Error('Archive exceeds 5 MB.'); const raw = await file.text(); setArchiveDraft({ raw, names: lab.previewArchive(raw).names }); } catch (error) { window.alert(error instanceof Error ? error.message : 'Invalid archive.'); } input.value = ''; }} /></label>
          </div>
        </details>
        {archiveDraft && <div className="poe2-lab-import-preview" role="status">
          <p>Ready to import {archiveDraft.names.length} variants: {archiveDraft.names.join(', ') || 'none'}.</p>
          <Button type="button" size="sm" onClick={() => { try { lab.importArchive(archiveDraft.raw); setArchiveDraft(undefined); } catch (error) { window.alert(error instanceof Error ? error.message : 'Import failed.'); } }}>Import as separate variants</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setArchiveDraft(undefined)}>Cancel</Button>
        </div>}
        <details className="poe2-lab-compare">
          <summary>Compare builds</summary>
          <label>Baseline<SpringSelect aria-label="Comparison baseline" value={compareId} onChange={event => setCompareId(event.target.value)}><option value="">Select a baseline</option>{[...lab.entries.filter(entry => entry.id !== lab.id), ...lab.checkpointEntries].map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</SpringSelect></label>
          {[...lab.entries, ...lab.checkpointEntries].find(entry => entry.id === compareId) && <Comparison before={[...lab.entries, ...lab.checkpointEntries].find(entry => entry.id === compareId)!.build} after={build}/>}
        </details>
        <ProgressionRoadmap/>
        <details className="poe2-lab-doctor"><summary>Build Doctor and sensitivity</summary><Doctor build={build} /></details>
      </Panel>

      {loadState.character && loadState.character !== 'loading' && (
        <div className="poe2-character-alert" role="alert">
          <span>Character data is unavailable: {loadState.character}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => setLoadAttempt(value => value + 1)}>
            Retry
          </Button>
        </div>
      )}

      <div className="poe2-character-top">
        <Panel id="character-profile" className="poe2-profile">
          <div className="poe2-character-identity">
            <div
              className={`poe2-character-portrait${portrait ? ' has-portrait' : ''}`}
              role="img"
              aria-label={`${portrait?.name ?? identity.className} portrait`}
              style={portrait ? {
                backgroundImage: `url("${portrait.url}")`,
                backgroundSize: portrait.size,
                backgroundPosition: portrait.position,
              } : undefined}
            >
              {!portrait && <><CharacterIcon size={28} aria-hidden="true" /><span>Portrait unavailable</span></>}
            </div>
            <div className="poe2-profile-name">
              <div className="poe2-profile-title"><small>Character profile</small><h2>{identity.ascendancy || identity.className}{identity.ascendancy && <span>{identity.className}</span>}</h2></div>
              {currentClass?.description && <details className="poe2-character-description"><summary>Class story</summary>{currentClass.description}</details>}
            </div>
            <div className="poe2-character-fields">
            <label>
                <span>Class</span>
                <SpringSelect
                  aria-label="PoE 2 character class"
                  value={identity.className}
                  disabled={!classes.length}
                  onChange={event => changeClass(event.target.value)}
                >
                  {classes.map(row => <option key={row.name} value={row.name}>{row.name}</option>)}
                </SpringSelect>
              </label>
              <label>
                <span>Ascendancy</span>
                <SpringSelect
                  aria-label="PoE 2 character ascendancy"
                  value={identity.ascendancy}
                  disabled={!currentClass || !ascendancies.length}
                  onChange={event => { if (active) patch({ ...identity, ascendancy: event.target.value }); }}
                >
                  <option value="">Not selected</option>
                  {ascendancies.map(row => <option key={row.id} value={row.name}>{row.name}</option>)}
                </SpringSelect>
              </label>
              <label>
                <span>Level</span>
                <Input
                  aria-label="Character level"
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  value={levelDraft ?? identity.level}
                  onChange={event => changeLevel(event.target.value)}
                  onBlur={finishLevelEdit}
                />
              </label>
            </div>
            {startingStats.length > 0 && (
              <dl className="poe2-character-base-stats" aria-label="Class base attributes">
                {startingStats.map(([stat, value]) => (
                  <div key={stat}><dt>{stat}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            )}
          </div>
          {identityNeedsReview && (
            <div className="poe2-character-review" role="status">
              <span>The saved character values do not match the selectable class or weapon-set rules.</span>
              <Button type="button" variant="outline" size="sm" onClick={() => { if (active) patch(identity); }}>
                Apply {identity.className} profile
              </Button>
            </div>
          )}
        </Panel>

        <Panel className="poe2-weapon-panel">
          <header className="panel-heading poe2-weapon-heading"><h2>Weapon sets</h2>
          <div className="poe2-weapon-set-list" role="group" aria-label="Active weapon set">
            {([1, 2, 3] as const).map(set => (
              <Button
                key={set}
                type="button"
                variant={identity.weaponSet === set ? 'default' : 'outline'}
                aria-pressed={identity.weaponSet === set}
                disabled={!weaponSetsFor(build as Props['build']).includes(set)}
                onClick={() => { if (active) patch({ ...identity, weaponSet: set }); }}
              >
                Set {set}
              </Button>
            ))}
          </div></header>
          <div className="poe2-weapon-summary">
            {(['main-hand', 'off-hand'] as const).map(slot => {
              const item = getEquippedItem(build, slot, identity.weaponSet);
              const source = item ? catalog.find(row=>itemStableId(row)===itemStableId(item)) ??
                catalog.find(row=>itemStableId(row)===item.baseId) : undefined;
              const slotLabel = slot === 'main-hand' ? 'Main hand' : 'Off hand';
              const EmptyIcon = slot === 'main-hand' ? Sword : Shield;
              return (
                <button type="button" key={slot} className="poe2-weapon-summary-slot" data-filled={Boolean(item)}
                  aria-label={'Edit ' + slotLabel.toLowerCase() + ' in active set'} disabled={!catalog.length}
                  onClick={()=>{setSelectedSlot(slot);setItemQuery('')}}>
                  <span className="poe2-weapon-slot-label">{slotLabel}</span>
                  {item ? <EquipmentSummary item={{...item,icon:item.icon??source?.icon}} /> :
                    <span className="poe2-weapon-empty"><EmptyIcon size={32} aria-hidden="true"/><span>Empty slot</span></span>}
                </button>
              );
            })}
          </div>
        </Panel>
      </div>

      <Panel className="character-gear">
        <header className="panel-heading gear-heading"><h2>Equipment</h2>
          <div role="group" aria-label="Equipment display">
            {(['Outfit','Cards'] as const).map(mode => <Button key={mode} size="sm" variant="ghost"
              aria-pressed={mode === gearView} onClick={() => setGearView(mode)}>{mode}</Button>)}
          </div>
        </header>
        {loadState.items && loadState.items !== 'loading' && (
          <div className="poe2-character-inline-error" role="status">
            <span>The item list did not load. Existing equipment is still shown. {loadState.items}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => setLoadAttempt(value => value + 1)}>
              Retry
            </Button>
          </div>
        )}
        {gearView === 'Outfit' ? <GearBoard build={build} onPick={slot => {
          setSelectedSlot(slot); setItemQuery('');
        }}/> : <div className="poe2-equipment-grid" data-filled={EQUIPMENT_SLOTS.some(slot => getEquippedItem(build, slot.key, identity.weaponSet))}>
          {EQUIPMENT_SLOTS.map(slot => {
            const item = getEquippedItem(build, slot.key, identity.weaponSet);
            if (!item && !availableSlots.has(slot.key)) return null;
            const choose = () => { if (availableSlots.has(slot.key)) { setSelectedSlot(slot.key); setItemQuery(''); } };
            if (!item) return (
              <button type="button" key={slot.key} className="poe2-empty-slot" disabled={!catalog.length || !availableSlots.has(slot.key)}
                aria-label={`Choose item for ${slot.label}`} onClick={choose}>
                {availableSlots.has(slot.key) ? <Plus size={15} aria-hidden="true" /> : null}{slot.label}
                {!availableSlots.has(slot.key) && <small>Requires Unfurled Finger (34785)</small>}
                {slot.weapon && <small>Set {identity.weaponSet}</small>}
              </button>
            );
            return (
              <article className="poe2-equipment-slot" key={slot.key}>
                <div className="poe2-equipment-slot-heading">
                  <span>{slot.label}</span>
                  {!availableSlots.has(slot.key) && <small>Inactive · requires Unfurled Finger (34785)</small>}
                  {slot.weapon && <small>Set {identity.weaponSet}</small>}
                </div>
                <EquipmentCard item={item} source="Equipped"/>
                {!itemEligibleForSlot(item, slot.key) && (
                  <small className="poe2-item-warning">This item cannot be equipped in this slot.</small>
                )}
                {requirementWarnings(item, slot.key).map(reason => (
                  <small className="poe2-item-warning" key={reason}>{reason}</small>
                ))}
                <div className="poe2-equipment-actions">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!catalog.length || !availableSlots.has(slot.key)}
                    onClick={choose}
                  >
                    Change item
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove ${slot.label}`}
                    onClick={() => { if (active) patch(equipmentPatch(build, slot.key, identity.weaponSet, null)); }}
                  >
                    Remove
                  </Button>
                </div>
                <CaptureItem source="equipped" item={item}/>
              </article>
            );
          })}
        </div>}
      </Panel>

      <CampaignPlanner/>

      <Calculations build={build} patch={patch} active={active} />

      <Dialog open={active && selectedSlot !== null} onOpenChange={open => { if (!open) setSelectedSlot(null); }}>
        <DialogContent variant="workspace" className="poe2-character-picker">
          <DialogHeader>
            <DialogTitle>Choose {EQUIPMENT_SLOTS.find(row => row.key === selectedSlot)?.label ?? 'equipment'}</DialogTitle>
            <DialogDescription>
              Only compatible items are shown.
            </DialogDescription>
          </DialogHeader>
          <label className="poe2-item-search">
            <span>Search items</span>
            <Input
              type="search"
              value={itemQuery}
              onChange={event => setItemQuery(event.target.value)}
              placeholder="Name, base or item class"
              autoFocus
            />
          </label>
          <p className="poe2-item-result-count" aria-live="polite">
            {itemQuery.trim() ? `${filteredItems.length} of ${eligibleItems.length} eligible items` : `${eligibleItems.length} eligible items`}
          </p>
          <div className="poe2-item-results" aria-label="Eligible items">
            {filteredItems.map(item => {
              const id = itemStableId(item);
              const requiredLevel = requirementLevel(item);
              const candidateRequirementWarnings = selectedSlot ? requirementWarnings(item, selectedSlot, true) : [];
              const requirementsUnmet = candidateRequirementWarnings.length > 0;

              const equipped = selectedSlot ? getEquippedItem(build, selectedSlot, identity.weaponSet) : null;
              const statLines = itemStatLines(item);
              const equippedLines = itemStatLines(equipped);
              return (
                <button
                  type="button"
                  className="poe2-item-result"
                  key={id}
                  disabled={!id || requirementsUnmet}
                  title={candidateRequirementWarnings.join(', ')}
                  onClick={() => chooseEquipment(item)}
                >
                  <span className="poe2-item-result-copy">
                    <EquipmentSummary item={item} />
                    {requiredLevel > 0 && <small>Requires level {requiredLevel}</small>}
                    {statLines.map((line, index) => <small className="poe2-item-stat" key={`${index}:${line}`}>{line}</small>)}
                    {requirementsUnmet && candidateRequirementWarnings.map((reason, index) => (
                      <small className="poe2-item-warning" key={`${index}:${reason}`}>{reason}</small>
                    ))}
                  </span>
                  <span className="poe2-item-result-action">
                    {requirementsUnmet ? 'Requirements unmet' : equipped?.id === item.id ? 'Equipped' : 'Equip'}
                    {equipped && itemStableId(equipped) !== itemStableId(item) && equippedLines.length > 0 && (
                      <small className="poe2-item-delta" title={equippedLines.join(' · ')}>
                        Equipped: {equippedLines[0]}{equippedLines.length > 1 ? ` (+${equippedLines.length - 1})` : ''}
                      </small>
                    )}
                  </span>
                </button>
              );
            })}
            {filteredItems.length === 0 && (
              <p className="poe2-item-empty">
                {eligibleItems.length ? 'No items match this search.' : 'No source items are eligible for this slot.'}
              </p>
            )}
            {eligibleItems.length > filteredItems.length && (
              <p className="poe2-item-result-limit">Showing {filteredItems.length} results. Add a search term to narrow the list.</p>
            )}
          </div>
          <DialogFooter>
            <span>{eligibleItems.length} eligible catalog items</span>
            <Button type="button" variant="outline" onClick={() => setSelectedSlot(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
