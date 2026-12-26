import { useRef, useState } from 'react';
import { Popover } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { SupportCombatContextFields } from '../SupportCombatContextFields';
import { TargetCullingContext } from '../TargetCullingContext';
import { useLab } from '../intelligence/lab';
import { type Encounter, type EncounterDraft, parseDraft, presetDraft, signature, toDraft } from './encounter-dial-model';
import './encounter-dial.css';

type TrialTarget = {
  value: Encounter | undefined;
  onChange: (value: Encounter | undefined) => void;
};

export function EncounterDial({ trial }: { trial?: TrialTarget }) {
  const lab = useLab();
  // An empty trial override follows the Lab. Edits in a trial never write shared state.
  const live = trial?.value ?? lab.encounter;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => toDraft(live));
  const [selectedPreset, setSelectedPreset] = useState('');
  const [previous, setPrevious] = useState<Encounter>();
  const [notice, setNotice] = useState('');
  const openedFrom = useRef(signature(live));
  const parsed = parseDraft(draft);
  const liveSignature = signature(live);
  const changes = parsed && signature(parsed) !== liveSignature;
  const staleLive = openedFrom.current !== liveSignature;
  const knownConditions = Object.values(live.supportCombat ?? {}).filter(value => value !== undefined).length +
    Number(live.targetInCullingRange !== undefined) + Number(live.noOtherTargets !== undefined);
  const numeric = (field: keyof Pick<EncounterDraft, 'penalty' | 'enemy' | 'accuracy' | 'evasion' | 'distanceMeters'>, value: string) => {
    setDraft(current => ({ ...current, [field]: value }));
    setSelectedPreset('');
    setNotice('');
  };
  function refresh() {
    setDraft(toDraft(live));
    openedFrom.current = liveSignature;
    setSelectedPreset('');
    setNotice('');
  }
  function apply() {
    if (!parsed || staleLive || !changes) return;
    setPrevious(structuredClone(live));
    if (trial) trial.onChange(parsed);
    else lab.setEncounter(parsed);
    openedFrom.current = signature(parsed);
    setNotice(trial ? 'Target applied to this trial only.' : 'Draft applied to the shared encounter.');
  }
  function restore() {
    if (!previous) return;
    if (trial) trial.onChange(previous);
    else lab.setEncounter(previous);
    openedFrom.current = signature(previous);
    setDraft(toDraft(previous));
    setPrevious(undefined);
    setSelectedPreset('');
    setNotice(trial ? 'Previous trial target restored.' : 'Previous shared encounter restored.');
  }
  function followLab() {
    if (!trial) return;
    trial.onChange(undefined);
    openedFrom.current = signature(lab.encounter);
    setDraft(toDraft(lab.encounter));
    setPrevious(undefined);
    setSelectedPreset('');
    setNotice('Matching the current Lab encounter.');
  }
  return <Popover.Root open={open} onOpenChange={value => {
    if (value) refresh();
    setOpen(value);
  }}>
    <Popover.Trigger asChild>
      <Button variant="outline" className="encounter-dial-trigger">
        <span className="encounter-dial-dot" aria-hidden="true"/>
        <span>{trial ? (trial.value ? 'Trial target' : 'Lab target') : 'Encounter'}</span><small>{live.penalty}% penalty · {live.enemy}% {trial ? 'enemy res.' : 'enemy'}{knownConditions ? ' · ' + knownConditions + ' conditions' : ''}</small>
      </Button>
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content className="encounter-dial-popover" side="bottom" align="end" sideOffset={8} collisionPadding={12}
        aria-label={trial ? 'Trial encounter settings' : 'Shared encounter settings'} onEscapeKeyDown={event => {
          if (document.querySelector('.spring-dropdown select[aria-expanded="true"]')) event.preventDefault();
        }}>
        <header className="encounter-dial-header">
          <div><h3>{trial ? 'Trial encounter' : 'Encounter dial'}</h3><p>{trial
            ? 'Use this target for support advice and both sides of this comparison. Changes stay in the trial.'
            : 'These settings are shared by Experiment, Character and other comparison tools.'}</p></div>
          <Popover.Close asChild><Button size="sm" variant="ghost" aria-label="Close encounter settings">Close</Button></Popover.Close>
        </header>
        <div className="encounter-dial-live">
          <span><i aria-hidden="true"/> {trial ? (trial.value ? 'Trial only' : 'Following Lab') : 'Live'}</span><strong>{live.penalty}% penalty · {live.enemy}% enemy resistance</strong>
          <small>{knownConditions} explicit conditional inputs</small>
        </div>
        <div className="encounter-dial-draft-heading"><h4>Draft settings</h4><span>{parsed ? changes ? 'Unapplied changes' : trial ? 'Matches trial' : 'Matches live' : 'Invalid input'}</span></div>
        <label className="encounter-dial-preset">Load saved encounter into draft
          <SpringSelect value={selectedPreset} onChange={event => {
            setSelectedPreset(event.target.value);
            const preset = lab.encounterPresets.find(row => row.id === event.target.value);
            if (preset) { setDraft(current => presetDraft(current, preset)); setNotice('Preset loaded into draft. Apply to use it.'); }
          }}>
            <option value="">Choose a preset…</option>
            {lab.encounterPresets.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </SpringSelect>
        </label>
        {!lab.encounterPresets.length && <p className="encounter-dial-note">Save encounter presets in Character → Calculations.</p>}
        <div className="encounter-dial-core">
          <label>Campaign resistance penalty (%)<Input type="number" min={-200} max={0} step="any" value={draft.penalty}
            aria-invalid={draft.penalty.trim() === '' || !(Number(draft.penalty) >= -200 && Number(draft.penalty) <= 0)}
            onChange={event => numeric('penalty', event.target.value)}/></label>
          <label>Enemy elemental/chaos resistance (%)<Input type="number" min={-100} max={100} step="any" value={draft.enemy}
            aria-invalid={draft.enemy.trim() === '' || !(Number(draft.enemy) >= -100 && Number(draft.enemy) <= 100)}
            onChange={event => numeric('enemy', event.target.value)}/></label>
        </div>
        <details className="encounter-dial-section">
          <summary>Attack and hit-rating context</summary>
          <div className="encounter-dial-core">
            <label>Enemy accuracy<Input type="number" min={0} max={1e9} step="any" placeholder="Unknown" value={draft.accuracy} onChange={event => numeric('accuracy', event.target.value)}/></label>
            <label>Target evasion<Input type="number" min={0} max={1e9} step="any" placeholder="Unknown" value={draft.evasion} onChange={event => numeric('evasion', event.target.value)}/></label>
            <label>Attack distance (m)<Input type="number" min={0} max={1000} step="any" placeholder="Unknown" value={draft.distanceMeters} onChange={event => numeric('distanceMeters', event.target.value)}/></label>
          </div>
          <p className="encounter-dial-note">Blank fields leave context unresolved or use any saved build value.</p>
        </details>
        <details className="encounter-dial-section">
          <summary>Target prerequisites</summary>
          <div className="encounter-dial-core"><TargetCullingContext value={draft.targetInCullingRange} noOtherTargets={draft.noOtherTargets}
            onChange={targetInCullingRange => { setDraft(current => ({ ...current, targetInCullingRange })); setSelectedPreset(''); }}
            onNoOtherTargetsChange={noOtherTargets => { setDraft(current => ({ ...current, noOtherTargets })); setSelectedPreset(''); }}/></div>
        </details>
        <div className="encounter-dial-section">
          <SupportCombatContextFields value={draft.supportCombat ?? {}} onChange={supportCombat => {
            setDraft(current => ({ ...current, supportCombat })); setSelectedPreset('');
          }}/>
        </div>
        <div className="encounter-dial-actions">
          <Button disabled={!parsed || !changes || staleLive} onClick={apply}>{trial ? 'Apply to trial' : 'Apply to shared encounter'}</Button>
          {trial?.value && <Button variant="outline" onClick={followLab}>Follow Lab</Button>}
          <Button variant="outline" onClick={refresh}>Reset draft</Button>
          {previous && <Button variant="ghost" onClick={restore}>Restore previous</Button>}
        </div>
        <p role="status" className="encounter-dial-note">{staleLive ? 'The shared encounter changed elsewhere. Reset the draft to the latest live settings.' :
          !parsed ? 'Check numeric ranges. Penalty −200 to 0, resistance −100 to 100, ratings 0–1 billion, distance 0–1,000 m.' : notice || 'Draft edits do not affect calculations until applied.'}</p>
        <p className="encounter-dial-note">Presets retain supported resistance and condition inputs. Imported reference fields remain inactive.</p>
        <Popover.Arrow className="encounter-dial-arrow"/>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>;
}
