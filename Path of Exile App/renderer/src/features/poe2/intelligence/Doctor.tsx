import {issues,sensitivity,sendGoal} from './audit'
import {Button} from '@/components/ui/button'
import { useMemo, useState } from 'react';
import type { Build } from '../platform';
import { evaluateBuild } from '../evaluation';
import { useCalculationData, fmt } from '../Comparison';

export function Doctor({ build }: { build: Build }) {
  const { data, error } = useCalculationData();
  const [resistanceGoal, setResistanceGoal] = useState(75);
  const result = useMemo(() => {
    if (!data) return undefined;
    try { return evaluateBuild(build, data); } catch { return undefined; }
  }, [build, data]);
  if (!data) return <p role="status">Build Doctor: {error || 'Loading verified local calculation data…'}</p>;
  if (!result) return <p role="status">Build Doctor cannot evaluate this build.</p>;
  return <section className="experiment" aria-label="Build Doctor">
    <p>Partial model · 0% campaign penalty. Confirm missing attributes, reservation and conditional effects separately.</p>
    {issues(build).map((r,i)=><p key={r.id+i}>{r.label} · {r.text}</p>)}
    <label>Resistance goal (%) <input className="ui-input" type="number" min={0} max={90} value={resistanceGoal} onChange={event => setResistanceGoal(Math.max(0, Math.min(90, Number(event.target.value) || 0)))} /></label>
    {Object.entries(result.result.resistances).map(([key,r])=>
      <div className="experiment-actions" key={key}>{key} · {fmt(r.effective)}% {r.effective>=resistanceGoal?'Goal met':resistanceGoal>r.maximum?'Goal exceeds modeled cap':
      <Button size="sm" variant="outline" onClick={()=>sendGoal(key,Math.ceil(resistanceGoal-r.effective))}>Draft +{Math.ceil(resistanceGoal-r.effective)} {key} target</Button>}</div>)}
    <details><summary>Unresolved effects · {result.result.diagnostics.length}</summary>{result.result.diagnostics.map((r,i)=><p key={i}>{r.sourceId} · {r.effect}</p>)}</details>
    <details><summary>Stat sensitivity · independent increments</summary>
    {sensitivity(result).map(({label,before,after})=><p key={label}>{label} · {before===null||after===null?'Unavailable':fmt(before)+' → '+fmt(after)+(after===before?' · no modeled change':' · Δ '+fmt(after-before))}</p>)}
    </details>
  </section>
}
