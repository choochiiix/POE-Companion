import { useMemo, useState } from 'react';
import { contagionWindow } from '../../../../calculation-engine/poe2/contagion-window.ts';
import { Input } from '@/components/ui/input';
import { evaluateBuild, evaluateBuildMetricEligibility } from './evaluation';

type Evaluation = ReturnType<typeof evaluateBuild>;
const format = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 4 });

function applicationTimes(value: string): number[] | undefined {
  if (!/^\s*\d+(?:\s*,\s*\d+)*\s*$/.test(value)) return undefined;
  const parsed = value.split(',').map(Number);
  return parsed.every(Number.isSafeInteger) ? parsed : undefined;
}

/** Shows selected Contagion's independently gated DoT metric and a clearly
 * conditional overlap/window calculation. No hit or automatic recast rate is implied. */
export function DotWindow({ evaluation }: { evaluation: Evaluation }) {
  const effectWindow = evaluation.input.effectWindow;
  const dot = evaluation.result.dot;
  const source = effectWindow?.source.kind === 'debuff' && effectWindow.id === 'ContagionPlayer'
    ? effectWindow.source : undefined;
  const eligibility = evaluateBuildMetricEligibility(evaluation, 'offence.dotPerSecond');
  const [windowMs, setWindowMs] = useState('5000');
  const [times, setTimes] = useState('0');
  const parsedTimes = applicationTimes(times);
  const observation = Number(windowMs);
  const selected = !!dot && dot.skillId === evaluation.context.skillId &&
    dot.level === effectWindow?.level && dot.quality === effectWindow?.quality;
  const productionAvailable = eligibility.status === 'eligible' && selected && !!dot;
  const scenarioRate = productionAvailable ? dot?.perSecond : undefined;
  const scenario = useMemo(() => source && parsedTimes && scenarioRate !== undefined &&
    Number.isSafeInteger(observation) && observation > 0 ? contagionWindow({
      perSecond: scenarioRate,
      durationMs: source.durationMs,
      observationMs: observation,
      applications: parsedTimes.map(timeMs => ({ timeMs, actorId: 'player', strength: 1 })),
      refreshPolicy: 'equal-strength-nonstacking',
      immune: false,
      interrupted: false,
    }) : undefined, [source, observation, parsedTimes?.join(','), scenarioRate]);

  if (!source || effectWindow?.id !== 'ContagionPlayer') return null;

  return <section className="poe2-calc-breakdown" aria-label="Contagion damage over time">
    <h3>Contagion damage over time</h3>
    {productionAvailable ? <>
      <p role="status">Production result · {format(dot!.perSecond)} Chaos/s for {format(dot!.durationMs)} ms per application.</p>
      <p>Selected level {dot!.level}, quality {dot!.quality}. This is initial non-ailment damage over time after the supplied target Chaos resistance. It excludes Decay, spread, and other effects.</p>
    </> : <>
      <p role="status">Selected Contagion DoT is unavailable ({eligibility.status}).</p>
      {eligibility.reasons.map((reason, index) => <p key={index}>{reason}</p>)}
    </>}
    <p>This is a pure DoT skill. Its damage does not create a hit or hit DPS.</p>

    {productionAvailable && <details className="poe2-calc-breakdown">
      <summary>Conditional application window</summary>
      <p>This scenario assumes one equal-strength, nonstacking Contagion effect per entered application time. Intervals are half-open, and damage stops at the observation-window endpoint. No spread or automatic cast cadence is assumed.</p>
      <p>Uses the selected per-application rate after target Chaos resistance. The separate Chaos debuff scenario checks source values and prior spreads before mitigation.</p>
      <p>Multiple actors, unequal-strength replacement, unknown refresh rules, immunity, target death, and interruption are not modeled.</p>
      <div className="poe2-calc-scenario">
        <label>Observation window (ms)
          <Input type="number" min="1" step="1" value={windowMs}
            onChange={event => setWindowMs(event.target.value)} />
        </label>
        <label>Application times (ms)
          <Input inputMode="numeric" value={times} placeholder="0, 2000"
            onChange={event => setTimes(event.target.value)} />
        </label>
      </div>
      {scenario ? <p role="status">
        {format(scenario.perSecond)} Chaos/s while active · {format(scenario.activeMs)} ms active ·
        {' '}{format(scenario.damage)} Chaos in the window · {format(scenario.averagePerSecond)} average Chaos/s.
        {' '}Base Decay buildup is separate ({format(source.decayPerMinute / 60)}/s).
      </p> : <p role="status">Enter a positive whole-millisecond window and comma-separated whole application times inside it.</p>}
    </details>}
  </section>;
}
