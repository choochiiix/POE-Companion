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
import { CharacterIcon, ChevronDown, Plus } from '@/components/ui/icons';
import { Panel } from '@/components/ui/panel';
import { SpringSelect } from '@/components/ui/spring-select';
import type { Props } from './platform';
import { weaponSetsFor } from './weaponSets';
import { calculatePoe2, type Poe2CalculationInput } from '../../../../calculation-engine/poe2/index.ts';
import { adaptPoe2Build, candidatePoe2Requirement, type Poe2CalculationData } from './calculations-adapter';
import Calculations from './Calculations';
import {
  equipmentItems,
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
import { MilestoneTransition } from './intelligence/MilestoneTransition';
import type { MilestoneSnapshot } from './intelligence/milestone-transition';
import { EquipmentCard, EquipmentSummary } from './EquipmentCard';
import type { Poe2CampaignRewardId } from '../../../../calculation-engine/poe2/model.ts';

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

const campaignRewardControls: readonly { id: Poe2CampaignRewardId; label: string }[] = [
  { id: 'act1.beira.cold-resistance', label: 'Act 1 · Beira · +10% Cold Resistance' },
  { id: 'act1.king-in-mists.spirit', label: 'Act 1 · King in the Mists · +30 Spirit' },
  { id: 'act1.candlemass.life', label: 'Act 1 · Candlemass · +20 maximum Life' },
  { id: 'act2.sisters.lightning-resistance', label: 'Act 2 · Sisters of Garukhan · +10% Lightning Resistance' },
  { id: 'act3.blackjaw.fire-resistance', label: 'Act 3 · Blackjaw · +10% Fire Resistance' },
  { id: 'act3.ignagduk.spirit', label: 'Act 3 · Ignagduk · +30 Spirit' },
  { id: 'act4.hinekora.mana', label: 'Act 4 · Eye of Hinekora · +5% maximum Mana' },
  { id: 'act5.mysterious-vial.life', label: 'Act 5 · Mysterious Vial · +5% maximum Life' },
  { id: 'act5.heart-of-the-blight.spirit', label: 'Act 5 · Heart of the Blight · +40 Spirit' },
  { id: 'endgame.vorana.elemental-resistance', label: 'Endgame · Vorana · +5% elemental Resistances' },
  { id: 'endgame.uhtred.spirit', label: 'Endgame · Uhtred · +10 Spirit' },
  { id: 'endgame.medved.life-mana', label: 'Endgame · Medved · +5% maximum Life and Mana' },
];

const campaignChoices = [
  { key: 'tawhoa', label: 'Act 4 · Tawhoa', attribute: 'act4.tawhoa.dexterity', resistance: 'act4.tawhoa.lightning-resistance', attributeLabel: '+5 Dexterity', resistanceLabel: '+5% Lightning Resistance' },
  { key: 'tasalio', label: 'Act 4 · Tasalio', attribute: 'act4.tasalio.intelligence', resistance: 'act4.tasalio.cold-resistance', attributeLabel: '+5 Intelligence', resistanceLabel: '+5% Cold Resistance' },
  { key: 'ngamahu', label: 'Act 4 · Ngamahu', attribute: 'act4.ngamahu.strength', resistance: 'act4.ngamahu.fire-resistance', attributeLabel: '+5 Strength', resistanceLabel: '+5% Fire Resistance' },
] as const;

function MilestoneComparison({ before, after }: { before: MilestoneSnapshot; after: MilestoneSnapshot }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={event => setOpen(event.currentTarget.open)}><summary>Compare previous milestone</summary>{open && <MilestoneTransition before={before} after={after}/>}</details>;
}

export default function Character({ build, patch, active }: Props) {
  const lab = useLab();
  const [labOpen, setLabOpen] = useState(false);
  const [variantName, setVariantName] = useState('');
  const [checkpointName, setCheckpointName] = useState('');
  const [milestoneName, setMilestoneName] = useState('');
  const [milestoneLevel, setMilestoneLevel] = useState('');
  const [milestoneNotes, setMilestoneNotes] = useState('');
  const [milestoneMoveStatus, setMilestoneMoveStatus] = useState('');
  const [compareId, setCompareId] = useState('');
  useEffect(()=>{setLevelDraft(undefined);setCompareId(lab.id==='working'?'':'working');setMilestoneName('');setMilestoneLevel('');setMilestoneNotes('');setMilestoneMoveStatus('')},[lab.id]);
  const [archiveDraft, setArchiveDraft] = useState<{ raw: string; names: string[] }>();
  const [characterData, setCharacterData] = useState<Poe2CharacterData | null>(null);
  const [catalog, setCatalog] = useState<Poe2ItemRecord[]>([]);
  const [loadState, setLoadState] = useState({ character: 'loading', items: 'loading' });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<Poe2EquipmentSlot | null>(null);
  const [itemQuery, setItemQuery] = useState('');
  const [levelDraft, setLevelDraft] = useState<string>();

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

  function saveCampaignReward(id: Poe2CampaignRewardId, value: string, alternative?: Poe2CampaignRewardId) {
    if (!active) return;
    const calculation = isRecord(build.calculation) ? build.calculation : {};
    const previous = isRecord(calculation.campaignRewards) ? calculation.campaignRewards : {};
    const next: Record<string, unknown> = { ...previous };
    if (value === 'present' || value === 'absent') next[id] = value;
    else delete next[id];
    if (alternative) {
      if (value === 'present') next[alternative] = 'absent';
      else if (value === 'absent') next[alternative] = 'present';
      else delete next[alternative];
    }
    const nextCalculation: Record<string, unknown> = { ...calculation };
    if (Object.keys(next).length) nextCalculation.campaignRewards = next;
    else delete nextCalculation.campaignRewards;
    patch({ calculation: nextCalculation });
  }

  return (
    <section className="poe2-character" hidden={!active} aria-label="PoE 2 Character">
      <header className="poe2-character-heading">
        <div>
          <p className="poe2-character-kicker">PATH OF EXILE 2 · {characterData?.patch ?? '1.0.0 Hotfix 9'}</p>
          <h1>Character</h1>
        </div>
        <div className="poe2-character-tools">
          <PasteItem build={build} />
          <Button variant="outline" aria-expanded={labOpen} aria-controls="character-lab"
            onClick={() => setLabOpen(open => !open)}>Build Lab <ChevronDown aria-hidden="true" /></Button>
        </div>
      </header>

      <Panel id="character-lab" hidden={!labOpen} title="Build Lab">
        <div className="poe2-build-lab-actions experiment-actions">
          <label>New variant name<Input value={variantName} maxLength={200} onChange={event => setVariantName(event.target.value)} placeholder="e.g. Resistance upgrade" /></label>
          <Button type="button" size="sm" onClick={() => { try { lab.create(variantName, build); setVariantName(''); } catch (error) { window.alert(error instanceof Error ? error.message : 'Could not create variant.'); } }}>Create from current</Button>
          {lab.id !== 'working' && <>
            <label>Checkpoint name<Input value={checkpointName} maxLength={200} onChange={event => setCheckpointName(event.target.value)} placeholder="Before changes" /></label>
            <Button type="button" size="sm" variant="outline" onClick={() => { try { lab.checkpoint(checkpointName); setCheckpointName(''); } catch (error) { window.alert(error instanceof Error ? error.message : 'Could not checkpoint.'); } }}>Checkpoint</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => { const name = window.prompt('Rename this variant', lab.entries.find(entry => entry.id === lab.id)?.name); if (name !== null && name !== undefined) try { lab.rename(lab.id, name); } catch (error) { window.alert(error instanceof Error ? error.message : 'Could not rename.'); } }}>Rename</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => { if (window.confirm('Delete this variant? The Working Character is not affected.')) lab.remove(lab.id); }}>Delete variant</Button>
            {lab.checkpoints.map(checkpoint => <Button key={checkpoint.id} type="button" size="sm" variant="outline" onClick={() => { try { lab.restoreCheckpoint(lab.id, checkpoint.id); } catch (error) { window.alert(error instanceof Error ? error.message : 'Could not restore checkpoint.'); } }}>Copy checkpoint: {checkpoint.name}</Button>)}
          </>}
          <Button type="button" size="sm" variant="outline" onClick={() => { const blob = new Blob([lab.archive()], { type: 'application/json' }); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'poe2-build-lab.json'; anchor.click(); URL.revokeObjectURL(url); }}>Export lab archive</Button>
          <label>Import lab archive<Input type="file" accept="application/json,.json" onChange={async event => { const file = event.target.files?.[0]; if (!file) return; const input=event.currentTarget;setArchiveDraft(undefined);try { if(file.size>5_000_000)throw Error('Archive exceeds 5 MB.');const raw = await file.text(); setArchiveDraft({ raw, names: lab.previewArchive(raw).names }); } catch (error) { window.alert(error instanceof Error ? error.message : 'Invalid archive.'); } input.value = ''; }} /></label>
        </div>
        {archiveDraft && <div role="group" aria-label="Archive import preview"><p>Ready to import {archiveDraft.names.length} variants: {archiveDraft.names.join(', ') || 'none'}.</p><Button type="button" size="sm" onClick={() => { try { lab.importArchive(archiveDraft.raw); setArchiveDraft(undefined); } catch (error) { window.alert(error instanceof Error ? error.message : 'Import failed.'); } }}>Confirm import as separate variants</Button><Button type="button" size="sm" variant="outline" onClick={() => setArchiveDraft(undefined)}>Cancel import</Button></div>}
        <details><summary>Compare builds</summary>
          <label>Compare active build with <SpringSelect aria-label="Comparison baseline" value={compareId} onChange={event => setCompareId(event.target.value)}><option value="">Select a baseline</option>{[...lab.entries.filter(entry => entry.id !== lab.id), ...lab.checkpointEntries].map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</SpringSelect></label>
          {[...lab.entries, ...lab.checkpointEntries].find(entry => entry.id === compareId) && <Comparison before={[...lab.entries, ...lab.checkpointEntries].find(entry => entry.id === compareId)!.build} after={build}/>}
        </details>
        {lab.id !== 'working' && <details><summary>Notes and progression milestones</summary>
          <label>Variant notes<textarea maxLength={4000} value={lab.notes} onChange={event => lab.setNotes(event.target.value)} rows={3}/></label>
          <div><label>Milestone name<Input maxLength={200} value={milestoneName} onChange={event => setMilestoneName(event.target.value)}/></label><label>Target level<Input type="number" min={1} max={100} value={milestoneLevel} onChange={event => setMilestoneLevel(event.target.value)}/></label><label>Notes / goals<Input maxLength={4000} value={milestoneNotes} onChange={event => setMilestoneNotes(event.target.value)}/></label><Button type="button" size="sm" variant="outline" onClick={() => { try { lab.addMilestone(milestoneName, Number(milestoneLevel), milestoneNotes); setMilestoneName(''); setMilestoneLevel(''); setMilestoneNotes(''); } catch (error) { window.alert(error instanceof Error ? error.message : 'Could not add milestone.'); } }}>Add milestone snapshot</Button></div>
          <p role="status" aria-live="polite">{milestoneMoveStatus}</p><ol>{lab.milestones.map((milestone, index) => <li key={milestone.id} tabIndex={-1}><strong>{milestone.name}</strong> · Target level {milestone.level} · Captured level {typeof milestone.build.level === 'number' && Number.isInteger(milestone.build.level) && milestone.build.level >= 1 && milestone.build.level <= 100 ? milestone.build.level : 'unknown'}<p>{milestone.notes || 'No notes'}</p><label><input type="checkbox" checked={milestone.done.length > 0} onChange={event => lab.updateMilestone(milestone.id, { done: event.target.checked ? ['Reviewed'] : [] })}/> Reviewed</label>{index > 0 && <MilestoneComparison before={lab.milestones[index - 1]!} after={milestone}/>}{([-1, 1] as const).map(direction => <Button key={direction} type="button" size="sm" variant="outline" aria-label={`Move ${milestone.name} ${direction === -1 ? 'earlier' : 'later'}`} disabled={direction === -1 ? index === 0 : index === lab.milestones.length - 1} onClick={event => { const row = event.currentTarget.closest('li'); setMilestoneMoveStatus(''); const result = lab.moveMilestone(milestone.id, direction); if (result) { if (result === 'saved') setMilestoneMoveStatus(`${milestone.name} moved to position ${index + direction + 1} of ${lab.milestones.length}.`); requestAnimationFrame(() => row?.focus()); } }}>{direction === -1 ? 'Move earlier' : 'Move later'}</Button>)}<Button type="button" size="sm" variant="outline" onClick={() => { const label = `${lab.entries.find(entry => entry.id === lab.id)?.name} · ${milestone.name}`.slice(0, 200); lab.create(label, milestone.build); }}>Test milestone in new variant</Button></li>)}</ol>
          <p>Milestones retain the build snapshot and notes. They never grant levels, points, or auto-allocate.</p>
        </details>}
        <details><summary>Build Doctor and sensitivity</summary><Doctor build={build} /></details>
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
        <Panel className="poe2-profile">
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
              <h2>{identity.className}</h2>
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
              <dl className="poe2-character-base-stats" aria-label="Starting attributes">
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

        <Panel title="Weapon sets">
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
          </div>
          <div className="poe2-weapon-summary">
            {(['main-hand', 'off-hand'] as const).map(slot => {
              const item = getEquippedItem(build, slot, identity.weaponSet);
              return (
                <div key={slot} className="poe2-weapon-summary-slot">
                  <span>{slot === 'main-hand' ? 'Main hand' : 'Off hand'}</span>
                  {item ? <EquipmentSummary item={item} /> : <span>Unequipped</span>}
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      <Panel title="Equipment">
        {loadState.items && loadState.items !== 'loading' && (
          <div className="poe2-character-inline-error" role="status">
            <span>The item list did not load. Existing equipment is still shown. {loadState.items}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => setLoadAttempt(value => value + 1)}>
              Retry
            </Button>
          </div>
        )}
        <div className="poe2-equipment-grid" data-filled={EQUIPMENT_SLOTS.some(slot => getEquippedItem(build, slot.key, identity.weaponSet))}>
          {EQUIPMENT_SLOTS.map(slot => {
            const item = getEquippedItem(build, slot.key, identity.weaponSet);
            const choose = () => { setSelectedSlot(slot.key); setItemQuery(''); };
            if (!item) return (
              <button type="button" key={slot.key} className="poe2-empty-slot" disabled={!catalog.length}
                aria-label={`Choose item for ${slot.label}`} onClick={choose}>
                <Plus size={15} aria-hidden="true" />{slot.label}
                {slot.weapon && <small>Set {identity.weaponSet}</small>}
              </button>
            );
            return (
              <article className="poe2-equipment-slot" key={slot.key}>
                <div className="poe2-equipment-slot-heading">
                  <span>{slot.label}</span>
                  {slot.weapon && <small>Set {identity.weaponSet}</small>}
                </div>
                <EquipmentCard item={item} source="Equipped"/>
                {!itemEligibleForSlot(item, slot.key) && (
                  <small className="poe2-item-warning">This item does not match this slot's source eligibility.</small>
                )}
                {requirementWarnings(item, slot.key).map(reason => (
                  <small className="poe2-item-warning" key={reason}>{reason}</small>
                ))}
                <div className="poe2-equipment-actions">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!catalog.length}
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
        </div>
      </Panel>

      <details className="poe2-rewards">
        <summary>Campaign rewards</summary>
        <p>Leave a reward unknown when you have not confirmed it. Missing states do not count as absent or completed.</p>
        <div className="poe2-character-campaign-rewards">
          {campaignRewardControls.map(({ id, label }) => {
            const calculation = isRecord(build.calculation) ? build.calculation : {};
            const rewards = isRecord(calculation.campaignRewards) ? calculation.campaignRewards : {};
            const state = rewards[id];
            return <label key={id}>{label}
              <SpringSelect aria-label={label} value={state === 'present' || state === 'absent' ? state : 'unknown'}
                onChange={event => saveCampaignReward(id, event.target.value)}>
                <option value="unknown">Unknown</option><option value="present">Present</option><option value="absent">Absent</option>
              </SpringSelect>
            </label>;
          })}
          {campaignChoices.map(choice => {
            const calculation = isRecord(build.calculation) ? build.calculation : {};
            const rewards = isRecord(calculation.campaignRewards) ? calculation.campaignRewards : {};
            const selected = rewards[choice.attribute] === 'present' ? 'attribute'
              : rewards[choice.resistance] === 'present' ? 'resistance' : 'unknown';
            const label = `${choice.label} reward choice`;
            return <label key={choice.key}>{label}
              <SpringSelect aria-label={label} value={selected} onChange={event => {
                const value = event.target.value;
                if (value === 'attribute') saveCampaignReward(choice.attribute, 'present', choice.resistance);
                else if (value === 'resistance') saveCampaignReward(choice.resistance, 'present', choice.attribute);
                else saveCampaignReward(choice.attribute, 'unknown', choice.resistance);
              }}>
                <option value="unknown">Unknown</option>
                <option value="attribute">{choice.attributeLabel}</option>
                <option value="resistance">{choice.resistanceLabel}</option>
              </SpringSelect>
            </label>;
          })}
        </div>
      </details>

      {characterData?.excludedClasses && characterData.excludedClasses.length > 0 && (
        <p className="poe2-character-source-note">
          Unreleased class records are excluded from selection: {characterData.excludedClasses.map(row => row.name).join(', ')}.
        </p>
      )}

      <Calculations build={build} patch={patch} active={active} />

      <Dialog open={active && selectedSlot !== null} onOpenChange={open => { if (!open) setSelectedSlot(null); }}>
        <DialogContent variant="workspace" className="poe2-character-picker">
          <DialogHeader>
            <DialogTitle>Choose {EQUIPMENT_SLOTS.find(row => row.key === selectedSlot)?.label ?? 'equipment'}</DialogTitle>
            <DialogDescription>
              Results are filtered by the source-derived eligible slots for this PoE 2 item.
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
