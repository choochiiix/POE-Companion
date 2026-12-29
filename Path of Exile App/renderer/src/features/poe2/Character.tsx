import { CaptureItem } from './ItemWorkspace';
import { useEffect, useMemo, useRef, useState } from 'react';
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
import { ChevronDown, Pencil, Plus } from '@/components/ui/icons';
import { Panel } from '@/components/ui/panel';
import { SpringSelect } from '@/components/ui/spring-select';
import type { Props } from './platform';
import { weaponSetsFor } from './weaponSets';
import { candidatePoe2Requirement } from './calculations-adapter';
import Calculations, { useCharacterEvaluation } from './Calculations';
import { offhandIssue, replacementPatch } from './decisions/compare';
import { gearBoardRows } from './gear-board/model';
import { GearLocker } from './gear-board/GearLocker';
import {
  equipmentItems,
  availableEquipmentSlots,
  equipmentPatch,
  EQUIPMENT_SLOTS,
  getEquippedItem,
  isRecord,
  itemEligibleForSlot,
  itemStableId,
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
import { requirementMessages } from './gear-board/requirements';
import { CampaignPlanner } from './campaign/CampaignPlanner';
import { focusSection, useTool } from './tools';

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
  return lines.slice(0, 3);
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
  const [editing, edit] = useState(false);
  const sheet = useCharacterEvaluation({ build, active });
  const calculationData = sheet.data;
  const characterData = calculationData?.characters as Poe2CharacterData | undefined;
  const catalog = useMemo(() => equipmentItems(calculationData?.items), [calculationData]);
  const board = useMemo(() => gearBoardRows(build, catalog), [build, catalog]);
  const pickerOrigin = useRef<{ trigger: HTMLElement; slot: Poe2EquipmentSlot } | null>(null);
  const [picker, pick] = useState<{ slot: Poe2EquipmentSlot; owner: string; build: Props['build'] }>();
  const selectedSlot = picker?.owner === lab.id && picker.build === build ? picker.slot : null;
  function setSelectedSlot(slot: Poe2EquipmentSlot | null) {
    if (slot && document.activeElement instanceof HTMLElement)
      pickerOrigin.current = { trigger: document.activeElement, slot };
    pick(slot ? { slot, owner: lab.id, build } : undefined);
    setItemQuery('');
  }
  const [itemQuery, setItemQuery] = useState('');
  const [levelDraft, setLevelDraft] = useState<string>();
  const labEntryName = lab.entries.find(entry => entry.id === lab.id)?.name ?? 'Working Character';

  useEffect(() => {
    if (!active || (picker && !selectedSlot)) pick(undefined);
    if (!active) setLevelDraft(undefined);
  }, [active, selectedSlot, picker]);

  const classes = characterData?.classes ?? [];
  const identity = useMemo(() => {
    const normalized = normalizeCharacterIdentity(build, classes);
    const available = weaponSetsFor(build as Props['build']);
    return available.includes(normalized.weaponSet) ? normalized : { ...normalized, weaponSet: 1 as const };
  }, [build, classes]);
  const currentClass = classes.find(row => row.name === identity.className);
  const ascendancies = currentClass?.ascendancies ?? [];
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
  const availableSlots = useMemo(() => new Set(availableEquipmentSlots(build)), [build]);
  const calculationInput = sheet.evaluated?.input;
  const currentCalculation = sheet.evaluated?.result;
  const chooseSet = (set: 1 | 2 | 3) => {
    if (active && weaponSetsFor(build).includes(set)) patch({ weaponSet: set });
  };

  function requirementWarnings(item: Poe2ItemRecord, slot: Poe2EquipmentSlot, candidate = false): string[] {
    let requirement = currentCalculation?.requirements.find(row => row.slot === slot &&
      row.itemId === (item.baseId ?? item.itemId ?? item.id));
    if (slot === 'off-hand') {
      const reason = offhandIssue(getEquippedItem(build, 'main-hand', board.set), item);
      if (reason) return [reason];
    }
    if (candidate) {
      if (!calculationInput) return ['Requirements could not be resolved from the current character data.'];
      try { requirement = candidatePoe2Requirement(calculationInput, build, calculationData, item, slot); }
      catch { return ['Requirements could not be resolved from the current character data.']; }
    }
    if (!requirement) return ['Item requirements are unavailable from the current calculation inputs.'];
    return requirementMessages(requirement);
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
    if (active) patch({ className, ascendancy: '' });
  }

  function changeLevel(value: string) {
    setLevelDraft(value);
    if (!value.trim()) return;
    const level = Number(value);
    if (active && Number.isInteger(level) && level >= 1 && level <= 100) patch({ level });
  }

  function finishLevelEdit() {
    const level = Number(levelDraft);
    if (levelDraft && Number.isInteger(level) && level >= 1 && level <= 100) {
      if (active) patch({ level });
    }
    setLevelDraft(undefined);
  }

  function chooseEquipment(item: Poe2ItemRecord | null) {
    if (!selectedSlot || !active) return;
    if (!availableSlots.has(selectedSlot) || lab.build !== build) return;
    if (item && requirementWarnings(item, selectedSlot, true).length) return;
    const change = item ? replacementPatch(build, selectedSlot, identity.weaponSet, item) :
      { changes: equipmentPatch(build, selectedSlot, identity.weaponSet, null) };
    if (change.removed && !window.confirm('This change unequips ' + change.removed +
      ' from the off hand in set ' + identity.weaponSet + '. Equip anyway?')) return;
    patch(change.changes);
    setSelectedSlot(null);
    setItemQuery('');
  }

  function removeEquipment(slot: Poe2EquipmentSlot) {
    if (!active || build !== lab.build) return;
    let changes = equipmentPatch(build, slot, board.set, null);
    const off = getEquippedItem(build, 'off-hand', board.set);
    if (slot === 'main-hand' && off && offhandIssue(null, off)) {
      if (!window.confirm('This also removes ' + itemName(off) + ' from the off hand. Continue?')) return;
      changes = equipmentPatch({ ...build, ...changes }, 'off-hand', board.set, null);
    }
    patch(changes);
  }

  useTool('lab', () => { setLabOpen(true); focusSection('#character-lab'); }, active);
  useTool('stats', () => focusSection('.poe2-calculations'), active);
  useTool('stress', () => focusSection('.encounter-lab > details', true), active && !!characterData);
  useTool('campaign', () => focusSection('.campaign-planner', true), active);

  return (
    <section className="poe2-character" data-gear-view={gearView} hidden={!active} aria-label="PoE 2 Character">
      <header className="poe2-character-heading">
        <div className="sheet-identity">
          <h1>{labEntryName}</h1>
          <span>{characterData ? [identity.className, identity.ascendancy].filter(Boolean).join(' · ') :
            sourceClassName || 'Warrior'}</span>
          <label>Level
                <Input
                  aria-label="Character level"
                  disabled={!characterData}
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
        <div className="poe2-character-tools">
          <Button variant="ghost" aria-expanded={editing} aria-controls="character-profile"
            onClick={() => edit(value => !value)}><Pencil size={14}/>Edit profile</Button>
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

      {sheet.sourceIssues.length > 0 && (
        <div className="poe2-character-alert" role="alert">
          <span>Some character data is unavailable. {sheet.sourceIssues.join(' · ')}</span>
          <Button variant="outline" size="sm" onClick={sheet.retry}>Retry</Button>
        </div>
      )}
          {identityNeedsReview && (
            <div className="poe2-character-review" role="status">
              <span>The saved character values do not match the selectable class or weapon-set rules.</span>
              <Button type="button" variant="outline" size="sm" onClick={() => { if (active) patch(identity); }}>
                Apply {identity.className} profile
              </Button>
            </div>
          )}

      <Panel id="character-profile" hidden={!editing}>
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
                  onChange={event => { if (active) patch({ ascendancy: event.target.value }); }}
                >
                  <option value="">Not selected</option>
                  {ascendancies.map(row => <option key={row.id} value={row.name}>{row.name}</option>)}
                </SpringSelect>
              </label>
            </div>
            {startingStats.length > 0 && (
              <dl className="poe2-character-base-stats" aria-label="Class base attributes">
                <div><dt>Attributes</dt><dd>Base · Total</dd></div>
                {startingStats.map(([stat, value]) => (
                  <div key={stat}><dt>{stat}</dt><dd>{value} · {currentCalculation?.attributes[stat as keyof typeof currentCalculation.attributes]?.value ?? '—'}</dd></div>
                ))}
              </dl>
            )}

        {currentClass?.description && <details className="poe2-character-description">
          <summary>Class story</summary>{currentClass.description}
        </details>}
      </Panel>

      <section className="character-gear" aria-label="Equipment">
        <header className="gear-heading">
          <h2>Equipment</h2>
          <span className="gear-board-count">{board.occupied}/{board.capacity} equipped</span>
          <div className="poe2-weapon-set-list" role="group" aria-label="Active weapon set">
            {weaponSetsFor(build).map(set => (
              <Button key={set} size="sm" variant="ghost" aria-label={'Set ' + set}
                aria-pressed={board.set === set} onClick={() => chooseSet(set)}>
                Set {['I', 'II', 'III'][set - 1]}
              </Button>
            ))}
          </div>
          <GearLocker build={build} catalog={catalog} catalogReady={!!calculationData?.items}/>
          <div role="group" aria-label="Equipment display">
            {(['Outfit','Cards'] as const).map(mode => <Button key={mode} size="sm" variant="ghost"
              aria-pressed={mode === gearView} onClick={() => setGearView(mode)}>{mode}</Button>)}
          </div>
        </header>
        {sheet.loading && <p className="sr-only" role="status">Loading item data…</p>}
        {gearView === 'Outfit' ? <GearBoard key={lab.id + ':' + board.set} board={board}
          build={build} sheet={sheet} onPick={setSelectedSlot}
          onRemove={removeEquipment} active={active}/>
          : <div className="poe2-equipment-grid" data-filled={EQUIPMENT_SLOTS.some(slot => getEquippedItem(build, slot.key, identity.weaponSet))}>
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
              <article className="poe2-equipment-slot" data-card-slot={slot.key} key={slot.key}>
                <div className="poe2-equipment-slot-heading">
                  <span>{slot.label}</span>
                  {!availableSlots.has(slot.key) && <small>Inactive · requires Unfurled Finger (34785)</small>}
                  {slot.weapon && <small>Set {identity.weaponSet}</small>}
                </div>
                <EquipmentCard item={item} source="Equipped"/>
                {Array.isArray(item.allowedSlots) && !itemEligibleForSlot(item, slot.key) && (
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
                    onClick={() => removeEquipment(slot.key)}
                  >
                    Remove
                  </Button>
                </div>
                <CaptureItem source="equipped" item={item}/>
              </article>
            );
          })}
        </div>}
      </section>
      <nav className="poe2-character-nav" aria-label="Character sections">
        <Button size="sm" variant="ghost" onClick={() => focusSection('.character-gear')}>Equipment</Button>
        <Button size="sm" variant="ghost" onClick={() => focusSection('.campaign-planner', true)}>Campaign</Button>
        <Button size="sm" variant="ghost" onClick={() => focusSection('.poe2-calculations')}>Calculations</Button>
      </nav>
      <CampaignPlanner/>

      <Calculations build={build} sheet={sheet} active={active} />

      <Dialog open={active && selectedSlot !== null} onOpenChange={open => { if (!open) setSelectedSlot(null); }}>
        <DialogContent variant="workspace" className="poe2-character-picker" onCloseAutoFocus={event => {
          const origin = pickerOrigin.current;
          if (!origin || !active) return;
          event.preventDefault();
          const replacement = document.querySelector<HTMLButtonElement>(
            '[data-card-slot="' + origin.slot + '"] .poe2-equipment-actions button',
          );
          (origin.trigger.isConnected ? origin.trigger : replacement)?.focus();
          pickerOrigin.current = null;
        }}>
          <DialogHeader>
            <DialogTitle>Choose {EQUIPMENT_SLOTS.find(row => row.key === selectedSlot)?.label ?? 'equipment'}</DialogTitle>
            <DialogDescription>
              Items for this slot are listed below. Check hand and attribute requirements before equipping.
            </DialogDescription>
          </DialogHeader>
          <label className="poe2-item-search">
            <span>Search items</span>
            <Input
              type="search"
              value={itemQuery}
              onChange={event => setItemQuery(event.target.value)}
              placeholder="Name, base or item class"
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
              const removed = selectedSlot === 'main-hand' &&
                replacementPatch(build, selectedSlot, board.set, item).removed;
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
                    {removed && <small className="poe2-item-warning">Unequips {removed} from the off hand.</small>}
                    {requiredLevel > 0 && <small>Requires level {requiredLevel}</small>}
                    {statLines.map((line, index) => <small className="poe2-item-stat" key={`${index}:${line}`}>{line}</small>)}
                    {requirementsUnmet && candidateRequirementWarnings.map((reason, index) => (
                      <small className="poe2-item-warning" key={`${index}:${reason}`}>{reason}</small>
                    ))}
                  </span>
                  <span className="poe2-item-result-action">
                    {requirementsUnmet ? 'Cannot equip' : equipped?.id === item.id ? 'Equipped' : 'Equip'}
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
