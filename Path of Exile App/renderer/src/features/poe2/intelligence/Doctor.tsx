import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Shield, Target } from '@/components/ui/icons';
import type { Build } from '../platform';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation';
import { useCalculationData, fmt } from '../Comparison';
import { issues, sensitivity, sendGoal } from './audit';
import { Upgrades } from './Upgrades';
import { useLab } from './lab';
import './doctor.css';

export function Doctor({ build }: { build: Build }) {
  const { data, error } = useCalculationData();
  const lab = useLab();
  const { encounter, setEncounter } = lab;
  const [resistanceGoal, setResistanceGoal] = useState(75);
  const [inspectChanges, setInspectChanges] = useState(false);
  const result = useMemo(() => {
    if (!data) return undefined;
    try {
      return evaluateBuild(build, data, encounter.penalty, encounter.enemy, undefined, encounter);
    } catch { return undefined; }
  }, [build, data, encounter]);
  const increments = useMemo(() => result && inspectChanges ? sensitivity(result) : [], [result, inspectChanges]);
  if (!data) return <p role="status">Build Doctor · {error || 'Loading local data…'}</p>;
  if (!result) return <p role="status">Build Doctor cannot evaluate this build.</p>;
  const concerns = issues(build, result.result);
  const diagnostics = result.result.diagnostics;
  return <section className="experiment build-doctor" aria-label="Build Doctor">
    <header><h3><Shield size={16}/> Encounter targets</h3>
      <Button size="sm" variant="outline" onClick={() => lab.sendRing(80, 30, 15)}>
        <Target size={14}/> Draft resistance and life ring target
      </Button>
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
        return <section key={key} data-element={key}>
          <h4>{key} <strong>{fmt(resistance.effective)}%</strong></h4>
          {eligibility.status !== 'eligible' ? <details>
            <summary>Partial · goal unverified</summary>
            <p>{eligibility.reasons.join(' ') || 'Required inputs are unresolved.'}</p>
          </details> : gap <= 0 ? <span className="doctor-met">Goal met</span>
            : resistanceGoal > resistance.maximum ? <span>Goal exceeds cap ({fmt(resistance.maximum)}%)</span>
              : <Button size="sm" variant="outline" onClick={() => sendGoal(key, gap)}>
                Draft +{gap} {key} target
              </Button>}
        </section>;
      })}
    </div>
    <small>Check missing attributes, reservation and conditional effects separately.</small>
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
