import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { DoctorChoices } from '../decisions/DoctorChoices';
import { availableEquipmentSlots, equipmentPatch, EQUIPMENT_SLOTS, type Poe2EquipmentSlot } from '../character-model';
import { compareItemWithProtection, evaluateSetup, requiredRolls } from '../decisions/compare';
import { pinPlan } from '../decisions/plan';
import { saveGoals, useGoals } from '../decisions/goals';
import { poe2SnapshotVersion } from '../platform';
import { useItems } from '../ItemWorkspace';
import { createDraft, structuredSnapshot } from '../item-editor/item-bridge';
import { Shield } from '@/components/ui/icons';
import type { Build } from '../platform';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation';
import { useCalculationData, fmt } from '../Comparison';
import { openTool } from '../tools';
import { issues, sensitivity } from './audit';
import { Upgrades } from './Upgrades';
import { useLab } from './lab';
import { useProtection } from '../discovery/InteractionChecks';
import './doctor.css';

export function Doctor({ build }: { build: Build }) {
  const { data, error } = useCalculationData();
  const lab = useLab();
  const { encounter, setEncounter } = lab;
  const { data: items } = useItems();
  const { goals } = useGoals(lab.id);
  const { protectedNow } = useProtection(lab.id);
  const [destination, setDestination] = useState<Poe2EquipmentSlot>('ring-one');
  const [notice, report] = useState('');
  const rings = EQUIPMENT_SLOTS.filter(slot => slot.key.startsWith('ring-') && availableEquipmentSlots(build).includes(slot.key));
  const slot = rings.find(r => r.key === destination) ?? rings[0];
  const [resistanceGoal, setResistanceGoal] = useState(75);
  const [inspectChanges, setInspectChanges] = useState(false);
  const result = useMemo(() => {
    if (!data) return undefined;
    try {
      return evaluateBuild(build, data, encounter.penalty, encounter.enemy, undefined, encounter);
    } catch { return undefined; }
  }, [build, data, encounter]);
  const withoutRing = useMemo(() => {
    if (!data) return;
    try {
      return evaluateSetup({ ...build, ...equipmentPatch(build, slot.key, 1, null) }, data, encounter);
    } catch { return; }
  }, [build, data, encounter, slot]);
  function draft(element: string, minimum: number) {
    try {
      const base = items?.catalog.bases.find(row => row.name === 'Iron Ring');
      if (!items || !data || !base) throw Error('Wait for the local ring catalog.');
      const item = structuredSnapshot(items, { ...createDraft(items, base.id, 82), rarity: 'normal' }).item;
      const next = { ...goals, [element]: resistanceGoal };
      const decision = compareItemWithProtection(build, item, slot.key, data, encounter, next, protectedNow);
      if (!decision.build) throw Error(decision.reasons.join(' '));
      const rolls = { ...requiredRolls(decision), [element]: minimum };
      saveGoals(lab.id, next);
      pinPlan({ name: lab.entries.find(row => row.id === lab.id)!.name, buildId: lab.id,
        goals: next, slot: slot.key, item, rolls, baseId: base.id, itemLevel: 82, snapshot: poe2SnapshotVersion,
        set: Number(build.weaponSet ?? 1), encounter, protectInteractions: protectedNow }, build);
      openTool('craftGoal');
    } catch (error) { report(String(error)); }
  }
  const increments = useMemo(() => result && inspectChanges ? sensitivity(result) : [], [result, inspectChanges]);
  if (!data) return <p role="status">Build Doctor · {error || 'Loading local data…'}</p>;
  if (!result) return <p role="status">Build Doctor cannot evaluate this build.</p>;
  const concerns = issues(build, result.result);
  const diagnostics = result.result.diagnostics;
  return <section className="experiment build-doctor" aria-label="Build Doctor">
    <header><h3><Shield size={16}/> Encounter targets</h3>
      <label>Replace <SpringSelect aria-label="Outgoing ring" value={slot.key}
        onChange={e => setDestination(e.target.value as Poe2EquipmentSlot)}>
        {rings.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
      </SpringSelect></label>
    </header>
    <div className="form-grid">
      <label>Campaign resistance penalty (%)
        <Input type="number" min={-200} max={0} value={encounter.penalty}
          onChange={event => setEncounter({ ...encounter, penalty: Number(event.target.value) })}/>
      </label>
      <label>Enemy resistance (%)
        <Input type="number" min={-100} max={100} value={encounter.enemy}
          onChange={event => setEncounter({ ...encounter, enemy: Number(event.target.value) })}/>
      </label>
      <label>Resistance goal (%)
        <Input type="number" min={0} max={90} value={resistanceGoal}
          onChange={event => setResistanceGoal(Math.max(0, Math.min(90, Number(event.target.value) || 0)))}/>
      </label>
    </div>
    <div className="doctor-resistances">
      {Object.entries(result.result.resistances).map(([key, resistance]) => {
        const eligibility = evaluateBuildMetricEligibility(result, 'resistances.' + key);
        const gap = Math.ceil(resistanceGoal - resistance.effective);
        const removed = withoutRing?.result.resistances[key as keyof typeof result.result.resistances];
        const roll = removed && withoutRing && evaluateBuildMetricEligibility(withoutRing, 'resistances.' + key).status === 'eligible'
          ? Math.max(0, Math.ceil(resistanceGoal - removed.uncapped)) : null;
        return <section key={key} data-element={key}>
          <h4>{key} <strong>{fmt(resistance.effective)}%</strong></h4>
          {eligibility.status !== 'eligible' ? <details>
            <summary>Partial · goal unverified</summary>
            <p>{eligibility.reasons.join(' ') || 'Required inputs are unresolved.'}</p>
          </details> : gap <= 0 ? <span className="doctor-met">Goal met</span>
            : resistanceGoal > resistance.maximum ? <span>Goal exceeds cap ({fmt(resistance.maximum)}%)</span>
              : roll === null ? <span>Check requirements after removing {slot.label}.</span>
              : <Button size="sm" variant="outline" onClick={() => draft(key, roll)}>
                {slot.label} · Draft +{roll} {key} target
              </Button>}
        </section>;
      })}
    </div>
    <small>Drafts start with an item level 82 Iron Ring and include the resistance lost when {slot.label} comes off. Recheck the finished item.</small>
    {notice && <p role="alert">{notice}</p>}
    <DoctorChoices life={evaluateBuildMetricEligibility(result, 'resources.life').status === 'eligible' ? result.result.resources.life.value : null}/>
    {concerns.length > 0 && <details open className="doctor-issues">
      <summary>Equipment issues · {concerns.length}</summary>
      <ul>{concerns.map((row, index) => <li key={row.id + index}><strong>{row.label}</strong> {row.text}</li>)}</ul>
    </details>}
    <Upgrades data={data}/>
    {diagnostics.length > 0 && <details>
      <summary>Unresolved effects · {diagnostics.length}</summary>
      <ul>{diagnostics.map((row, index) => <li key={index}><strong>{row.sourceId}</strong> {row.effect}</li>)}</ul>
    </details>}
    <details onToggle={event => setInspectChanges(event.currentTarget.open)}>
      <summary>Stat sensitivity · independent increments</summary>
      <dl>{increments.map(({ label, before, after, trusted }) => <div key={label}>
        <dt>{label}</dt>
        <dd>{!trusted || before === null || after === null ? 'Unverified'
          : after === before ? fmt(before) + ' · unchanged'
          : fmt(before) + ' → ' + fmt(after) + ' (Δ ' + fmt(after - before) + ')'}</dd>
      </div>)}</dl>
    </details>
  </section>;
}
