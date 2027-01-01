import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { Input } from '@/components/ui/input';
import type { Poe2DamageType } from '../../../../calculation-engine/poe2/index.ts';
import { useLab } from './intelligence/lab';
import { evaluateBuild, evaluateBuildMetricEligibility, sweep } from './evaluation';
import { evaluateLandedHitSurvival } from './combat-survival';
import { Comparison, fmt } from './Comparison';
import type { Poe2CalculationData } from './calculations-adapter';

const key = 'poe-companion.poe2.scenario.v1';
type Preset = [number, Poe2DamageType, number, number];
let session: Preset | undefined;

export function Combat({ data, amount, type, penalty, restore, evaluation: providedEvaluation }: {
  data?: Poe2CalculationData;
  amount: number;
  type: Poe2DamageType;
  penalty: number;
  restore: (amount: number, type: Poe2DamageType, penalty: number) => void;
  evaluation?: ReturnType<typeof evaluateBuild>;
}) {
  const lab = useLab();
  const [open, toggle] = useState(false);
  const [target, choose] = useState('');
  const [message, say] = useState('');
  const [additionalType, chooseAdditionalType] = useState<Poe2DamageType>('fire');
  const [additionalAmount, setAdditionalAmount] = useState('');
  const res = String(lab.encounter.enemy);
  const set = (value: string) => lab.setEncounter({ ...lab.encounter, enemy: Number(value) });
  const other = lab.entries.find(entry => entry.id === target && entry.id !== lab.id);
  const enemy = res.trim() ? Number(res) : NaN;
  const extra = additionalAmount.trim() ? Number(additionalAmount) : undefined;
  const secondType = additionalType === type ? (type === 'fire' ? 'cold' : 'fire') : additionalType;
  const damageMix = { [type]: amount,
    ...(extra !== undefined ? { [secondType]: extra } : {}) };
  const mixTotal = Object.values(damageMix).reduce((sum, value) => sum + value, 0);
  const validMix = Number.isFinite(mixTotal) && mixTotal <= 1e9 &&
    (extra === undefined || Number.isFinite(extra) && extra >= 0 && extra <= 1e9);
  const curves = useMemo(() => {
    if (!open || !data || !validMix || !Number.isFinite(amount) || amount < 0 || amount > 1e9 ||
      !Number.isFinite(penalty) || !(enemy >= -100 && enemy <= 100)) return;
    try {
      return [lab.build, ...(other ? [other.build] : [])].map((build, index) => {
        const evaluation = index === 0 && providedEvaluation
          ? providedEvaluation
          : evaluateBuild(build, data, penalty, enemy, undefined, lab.encounter);
        return {
          ...evaluation,
          points: amount > 0 ? sweep(evaluation, type, amount) : [],
          survival: evaluateLandedHitSurvival(evaluation, damageMix),
        };
      });
    } catch {
      return;
    }
  }, [open, data, lab.build, other, amount, type, penalty, enemy, lab.encounter, providedEvaluation,
    additionalType, additionalAmount, validMix]);

  function load() {
    try {
      const value: unknown = session ?? JSON.parse(localStorage.getItem(key) ?? 'null');
      if (!Array.isArray(value) || value.length !== 4 ||
        !['physical', 'cold', 'fire', 'lightning', 'chaos'].includes(value[1]) ||
        ![value[0], value[2], value[3]].every(Number.isFinite) || value[0] <= 0 || value[0] > 1e9 ||
        value[2] < -200 || value[2] > 0 || Math.abs(value[3]) > 100) throw Error();
      setAdditionalAmount('');
      restore(value[0], value[1], value[2]);
      lab.setEncounter({ penalty: value[2], enemy: value[3] });
      say('Preset restored.');
    } catch {
      say('No valid preset available.');
    }
  }

  return <details className="experiment" onToggle={event => toggle(event.currentTarget.open)}>
    <summary>Combat Sandbox · compare landed hits</summary>
    <p>Companion TypeScript subset v2. Uses the hit above and campaign penalty. No avoidance,
      recovery or sustain. Encounter settings are shared with Character and comparisons.</p>
    <label>Enemy fire, cold, lightning and chaos resistance (%)
      <Input type="number" min="-100" max="100" value={res} onChange={event => set(event.target.value)} />
    </label>
    <label>Compare with
      <SpringSelect value={other?.id ?? ''} onChange={event => choose(event.target.value)}>
        <option value="">Active only</option>
        {lab.entries.filter(entry => entry.id !== lab.id).map(entry =>
          <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </SpringSelect>
    </label>
    <div className="poe2-calc-scenario">
      <small>The second type is a temporary scenario. Presets and the chart use single-type hits.</small>
      <label>Additional damage type
        <SpringSelect value={secondType} onChange={event => chooseAdditionalType(event.target.value as Poe2DamageType)}>
          {['physical', 'fire', 'cold', 'lightning', 'chaos'].filter(value => value !== type).map(value =>
            <option key={value} value={value}>{value[0]!.toUpperCase() + value.slice(1)}</option>)}
        </SpringSelect>
      </label>
      <label>Additional raw damage (leave blank for one type)
        <Input type="number" min="0" max="1000000000" step="any" value={additionalAmount}
          aria-invalid={!validMix} onChange={event => setAdditionalAmount(event.target.value)} />
      </label>
    </div>
    <div className="experiment-actions">
      <Button disabled={!curves || extra !== undefined || amount <= 0} onClick={() => {
        session = [amount, type, penalty, enemy];
        try {
          localStorage.setItem(key, JSON.stringify(session));
          say('Scenario preset saved.');
        } catch {
          say('Preset saved for this session only.');
        }
      }}>Save preset</Button>
      <Button variant="outline" onClick={load}>Load preset</Button>
      <Button variant="outline" onClick={() => {
        restore(1000, 'physical', 0);
        lab.setEncounter({ penalty: 0, enemy: 0 });
        setAdditionalAmount('');
        say('');
      }}>Reset scenario</Button>
    </div>
    <p role="status">{message}</p>
    {!curves ? <p>Supply a finite hit mix totaling 0 to 1,000,000,000, valid penalty and enemy resistance
      between −100 and 100 with local data loaded.</p> : <>
      {curves.map((row, index) => {
        const { result, input } = row;
        const hitEligible = evaluateBuildMetricEligibility(row, 'offence.averageHit').status === 'eligible';
        const outcome = row.survival;
        return <details key={index}>
          <summary>{index ? `B · ${other?.name}` : `A · ${lab.entries.find(entry => entry.id === lab.id)?.name}`}
            {' '}· set {input.weaponSet} · {result.offence?.skillName ?? 'No modeled skill'}
            {' '}· average hit {fmt(hitEligible ? result.offence?.averageHit : null)}</summary>
          {row.points.some(point => !point.trusted) && <p>Incoming-hit values are withheld unless Armour
            and every applicable resistance are verified. {row.points.find(point => !point.trusted)?.reason}</p>}
          {hitEligible && result.offence && Object.entries(result.offence.damage).map(([damageType, damage]) =>
            <p key={damageType}>{damageType} · {fmt(damage.min)}–{fmt(damage.max)} · mean {fmt(damage.average)}</p>)}
          <section aria-label={index ? 'Build B landed-hit survival' : 'Build A landed-hit survival'}>
            <h4>Landed hit · {Object.entries(outcome.rawByType).filter(([, value]) => value !== undefined)
              .map(([damageType, value]) => `${damageType} ${fmt(value)}`).join(' + ')} raw</h4>
            {outcome.mitigation && <details className="metric-evidence">
              <summary>Mitigation by type · {fmt(outcome.taken)} damage taken</summary>
              {Object.entries(outcome.mitigation).map(([key, part]) => {
                const stage = part.stages;
                if (!stage) return null;
                const resistance = key === 'physical' ? undefined : result.resistances[key as Exclude<Poe2DamageType, 'physical'>];
                return <div key={key}>
                  <strong>{key} · {fmt(part.raw)} raw</strong>
                  {resistance && <p>Resistance {fmt(resistance.uncapped)}% after penalty · maximum {fmt(resistance.maximum)}%
                    {' '}· effective {fmt(stage.resistance)}%</p>}
                  <p>Applicable defence {fmt(stage.appliedDefence)} → {fmt(stage.armourPercent)}% reduction at this size
                    {' '}+ {fmt(stage.flatReduction)}% additional · limited to {fmt(stage.reductionCap)}%</p>
                  <p>{stage.immune ? 'Immune' : `${fmt(part.raw)} × (1 − ${fmt(stage.reductionPercent)}%) × (1 − ${fmt(stage.resistance)}%) × ${fmt(stage.takenMultiplier)}`}
                    {' '}→ {Number(stage.beforeRounding.toFixed(6))} → {fmt(part.afterDefences)} taken</p>
                </div>;
              })}
            </details>}
            {outcome.trusted ? <>
              <dl>
                <div><dt>Damage taken after mitigation</dt><dd>{fmt(outcome.taken)}</dd></div>
                {Object.entries(outcome.takenByType)
                  .filter(([damageType]) => outcome.rawByType[damageType as Poe2DamageType] !== undefined)
                  .map(([damageType, taken]) => <div key={damageType}>
                    <dt>{damageType} taken</dt><dd>{fmt(taken)}</dd>
                  </div>)}
                <div><dt>Life before</dt><dd>{fmt(outcome.lifeBefore)}</dd></div>
                <div><dt>Life lost</dt><dd>{fmt(outcome.lifeLost)}</dd></div>
                <div><dt>Life remaining</dt><dd>{fmt(outcome.lifeRemaining)}</dd></div>
                <div><dt>Overkill</dt><dd>{fmt(outcome.overkill)}</dd></div>
                <div><dt>Result</dt><dd>{outcome.survives ? 'Survives' : 'Lethal'}</dd></div>
              </dl>
              {outcome.boundary ? <p><strong>Survival boundary:</strong> Largest survivable integer hit
                {' '}{fmt(outcome.boundary.largestSurvivableIntegerHit)}; first lethal integer hit
                {' '}{fmt(outcome.boundary.firstLethalIntegerHit)}. At those adjacent hits, damage taken is
                {' '}{fmt(outcome.boundary.takenBelow)} then {fmt(outcome.boundary.takenAt)}. Incoming damage is
                scaled in the shown type proportions. Damage taken per type is rounded to the nearest integer by the forward engine, and death occurs at zero Life.</p>
                : <p><strong>Survival boundary unavailable:</strong> {outcome.boundaryReason}</p>}
            </> : <p role="status"><strong>Survival withheld.</strong>
              {' '}{outcome.reasons.join(' ') || outcome.boundaryReason}</p>}
          </section>
          <p>{result.diagnostics.length} unresolved effects · partial model</p>
        </details>;
      })}
      {(['taken', 'reduction'] as const).map(field => {
        const values = curves.flatMap(row => row.points.flatMap(point =>
          point[field] === null ? [] : [point[field]]));
        if (!values.length) return <p key={field}>No verified {field} values are available for this hit and campaign state.</p>;
        const min = Math.min(0, ...values);
        const max = Math.max(1, ...values);
        return <figure key={field} style={{ margin: '12px 0' }}>
          <figcaption>{field === 'taken' ? 'Damage taken' : 'Reduction %'} · {fmt(min)} to {fmt(max)} · dashed B</figcaption>
          <svg viewBox="0 0 320 94" width="100%" role="img" aria-label={field + ' by raw hit, selected hit marked'}>
            <path d="M5 5V89H315" stroke="currentColor" opacity=".4" fill="none" />
            {curves.map((row, index) => {
              const xy = row.points.map((point, pointIndex) => [
                5 + pointIndex * 310 / 19,
                point[field] === null ? null : 89 - 84 * (point[field]! - min) / (max - min),
              ]);
              const [x, y] = xy[amount > 5e8 ? 19 : 9]!;
              return y === null ? null : <g key={index} color={index ? '#ffc48c' : '#75e4d2'}>
                <polyline stroke="currentColor" strokeWidth="2" strokeDasharray={index ? '5 4' : undefined}
                  fill="none" points={xy.map(point => point.join(',')).join(' ')} />
                <circle cx={x!} cy={y} r="3" fill="currentColor" />
              </g>;
            })}
          </svg>
          <small>Raw {type} hit · {fmt(curves[0]!.points[0]?.raw)} – {fmt(curves[0]!.points[19]?.raw)}</small>
        </figure>;
      })}
      {amount > 0 && curves[0]!.points.length > 0 && <details>
        <summary>Hit table · damage and reduction</summary>
        <div className="experiment-scroll"><table><thead><tr><th>Raw</th><th>A</th>{other && <th>B</th>}</tr></thead>
          <tbody>{curves[0]!.points.map((point, pointIndex) => <tr key={pointIndex}>
            <th>{point.raw === amount ? '● ' : ''}{fmt(point.raw)}</th>
            {curves.map((row, index) => <td key={index}>
              {fmt(row.points[pointIndex]?.taken)} / {fmt(row.points[pointIndex]?.reduction)}%</td>)}
          </tr>)}</tbody></table></div>
      </details>}
      {other && <>
        {curves.length > 1 && <p>
          {curves[0]!.survival.boundary && curves[1]!.survival.boundary
            ? `The first lethal raw hit moves from ${fmt(curves[0]!.survival.boundary.firstLethalIntegerHit)} to ${fmt(curves[1]!.survival.boundary.firstLethalIntegerHit)}. `
            : 'A verified boundary is not available for both builds. '}
          Life is {fmt(curves[0]!.result.resources.life.value)} in A and {fmt(curves[1]!.result.resources.life.value)} in B.
          {' '}at the entered hit, damage taken is {fmt(curves[0]!.survival.taken)} and {fmt(curves[1]!.survival.taken)}.
          {' '}The Life, Armour and resistance rows below show the changed defensive totals behind the shift.
        </p>}
        <Comparison context={lab.entries.find(entry => entry.id === lab.id)?.name + " to " + other.name + "."} before={lab.build} after={other.build} penalty={penalty} enemy={enemy} />
      </>}
    </>}
  </details>;
}
