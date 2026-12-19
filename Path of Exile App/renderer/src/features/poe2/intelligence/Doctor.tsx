import {issues,sensitivity,sendGoal} from './audit'
import {Button} from '@/components/ui/button'
import { useMemo, useState } from 'react';
import type { Build } from '../platform';
import { evaluateBuild } from '../evaluation';
import { evaluateBuildMetricEligibility } from '../evaluation';
import { useCalculationData, fmt } from '../Comparison';
import {Upgrades} from './Upgrades'
import {useLab} from './lab';

export function Doctor({ build }: { build: Build }) {
  const { data, error } = useCalculationData();
  const lab=useLab();
  const [resistanceGoal, setResistanceGoal] = useState(75);
  const result = useMemo(() => {
    if (!data) return undefined;
    try { return evaluateBuild(build, data,lab.encounter.penalty,lab.encounter.enemy,undefined,lab.encounter); } catch { return undefined; }
  }, [build, data, lab.encounter]);
  if (!data) return <p role="status">Build Doctor: {error || 'Loading verified local calculation data…'}</p>;
  if (!result) return <p role="status">Build Doctor cannot evaluate this build.</p>;
  return <section className="experiment" aria-label="Build Doctor">
    <Upgrades data={data}/>
    <h3>Encounter targets</h3>
    <label>Campaign resistance penalty <input className="ui-input" type="number" min={-200} max={0} value={lab.encounter.penalty} onChange={event=>lab.setEncounter({...lab.encounter,penalty:Number(event.target.value)})}/></label>
    <label>Enemy resistance <input className="ui-input" type="number" min={-100} max={100} value={lab.encounter.enemy} onChange={event=>lab.setEncounter({...lab.encounter,enemy:Number(event.target.value)})}/></label>
    <Button size="sm" variant="outline" onClick={()=>lab.sendRing(80,30,15)}>Draft resistance and life ring target</Button>
    <p>Companion TypeScript subset v2 · {lab.encounter.penalty}% campaign penalty. Confirm missing attributes, reservation and conditional effects separately.</p>
    {issues(build,result.result).map((r,i)=><p key={r.id+i}>{r.label} · {r.text}</p>)}
    <label>Resistance goal (%) <input className="ui-input" type="number" min={0} max={90} value={resistanceGoal} onChange={event => setResistanceGoal(Math.max(0, Math.min(90, Number(event.target.value) || 0)))} /></label>
    {Object.entries(result.result.resistances).map(([key,r])=>{
      const metricId=`resistances.${key}`;
      const eligibility=evaluateBuildMetricEligibility(result,metricId);
      const trusted=eligibility.status==='eligible';
      const reasons=eligibility.reasons.join(' ');
      return <div className="experiment-actions" key={key}>{key} · {fmt(r.effective)}% {!trusted?`Partial result · target cannot be verified. ${reasons??''}`:r.effective>=resistanceGoal?'Goal met':resistanceGoal>r.maximum?'Goal exceeds modeled cap':
      <Button size="sm" variant="outline" onClick={()=>sendGoal(key,Math.ceil(resistanceGoal-r.effective))}>Draft +{Math.ceil(resistanceGoal-r.effective)} {key} target</Button>}</div>;
    })}
    <details><summary>Unresolved effects · {result.result.diagnostics.length}</summary>{result.result.diagnostics.map((r,i)=><p key={i}>{r.sourceId} · {r.effect}</p>)}</details>
    <details><summary>Stat sensitivity · independent increments</summary>
    {sensitivity(result).map(({label,before,after,trusted})=><p key={label}>{label} · {!trusted||before===null||after===null?'Not verified for the current inputs':fmt(before)+' → '+fmt(after)+(after===before?' · no modeled change':' · Δ '+fmt(after-before))}</p>)}
    </details>
  </section>
}
