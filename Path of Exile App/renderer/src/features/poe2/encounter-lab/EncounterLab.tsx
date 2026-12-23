import { useState } from 'react';
import type { Poe2DamageType } from '../../../../../calculation-engine/poe2/model.ts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { SpringSelect } from '@/components/ui/spring-select';
import type { Poe2CalculationData } from '../calculations-adapter';
import { useLab } from '../intelligence/lab';
import { encounterDamageTypes, parsePenalty, parsePositive, runStressTest, sampledThreshold, type Movement } from './model';
import './encounter.css';
import { BreakpointChart } from './BreakpointChart';
import { DefensiveCompare } from './DefensiveCompare';

const display = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 1 });
const names = ['A', 'B'] as const;
const initialSizes = ['500', '1500', '4000'];
type Report = ReturnType<typeof runStressTest>;

export function EncounterLab({ data }: { data?: Poe2CalculationData }) {
  const lab = useLab();
  const [sizes, setSizes] = useState(initialSizes);
  const [penalties, setPenalties] = useState([String(lab.encounter.penalty), '-60']);
  const [movement, setMovement] = useState<Movement[]>(['build', 'stationary']);
  const [types, setTypes] = useState<Poe2DamageType[]>([...encounterDamageTypes]);
  const [budget, setBudget] = useState('1000');
  const [snapshot, setSnapshot] = useState<{ report: Report; signature: string }>();
  const [error, setError] = useState('');
  const amounts = sizes.map(v => parsePositive(v));
  const parsedPenalties = penalties.map(parsePenalty);
  const parsedBudget = parsePositive(budget);
  const valid = amounts.every(v => v !== null) && parsedPenalties.every(v => v !== null)
    && new Set(amounts).size === amounts.length && types.length > 0
    && Number.isFinite(lab.encounter.enemy) && Math.abs(lab.encounter.enemy) <= 100;
  const signature = JSON.stringify([sizes, penalties, movement, types, lab.build, lab.encounter]);
  const report = snapshot?.signature === signature ? snapshot.report : undefined;
  const currentBudget = parsedBudget ?? 0;
  const ranked = report?.map(profile => profile.types.flatMap(({ type, points }) =>
    points.filter(point => point.taken !== null).map(point => ({ ...point, type })))
    .sort((a, b) => (b.taken! / b.raw) - (a.taken! / a.raw))[0]);
  function run() {
    if (!data || !valid) return;
    try {
      const report = runStressTest(lab.build, data, movement.map((state, index) => ({
        movement: state, penalty: parsedPenalties[index]!,
      })), amounts as number[], types, lab.encounter.enemy, lab.encounter);
      setSnapshot({ report, signature });
      setError('');
    } catch (error) {
      setSnapshot(undefined);
      setError(error instanceof Error ? error.message : String(error));
    }
  }
  return <Panel title="Encounter stress lab" description="Test landed hits and compare saved defensive setups." className="encounter-lab">
    <details>
      <summary>Open hit matrix and damage thresholds</summary>
      <p className="encounter-note">All samples use the active build and independent calculation engine. Change campaign penalty or movement locally to see their effects. Nothing is saved to your build.</p>
      <div className="encounter-settings">
        <fieldset>
          <legend>Raw damage samples</legend>
          <div className="encounter-inputs">
            {sizes.map((value, index) => <label key={index}>Hit {index + 1}
              <Input type="number" min={1} max={1e9} value={value} aria-invalid={amounts[index] === null}
                onChange={event => setSizes(previous => previous.map((v, i) => i === index ? event.target.value : v))}/>
            </label>)}
          </div>
          <div className="encounter-types" aria-label="Damage types">
            {encounterDamageTypes.map(type => <label key={type}>
              <input type="checkbox" checked={types.includes(type)} onChange={event => setTypes(previous => event.target.checked
                ? encounterDamageTypes.filter(v => v === type || previous.includes(v))
                : previous.filter(v => v !== type))}/>{type}
            </label>)}
          </div>
        </fieldset>
        <fieldset>
          <legend>Damage budget</legend>
          <label>Post-mitigation damage limit
            <Input type="number" min={1} max={1e9} value={budget} aria-invalid={parsedBudget === null} onChange={event => setBudget(event.target.value)}/>
          </label>
          <p className="encounter-note">A benchmark for damage taken. Life, Energy Shield, damage routing, avoidance and recovery do not determine survival here.</p>
        </fieldset>
      </div>
      <div className="encounter-profiles">
        {names.map((name, index) => <fieldset key={name}>
          <legend>Condition {name}</legend>
          <div className="encounter-inputs">
            <label>Campaign penalty (%)
              <Input type="number" min={-200} max={0} value={penalties[index]} aria-invalid={parsedPenalties[index] === null}
                onChange={event => setPenalties(previous => previous.map((v, i) => i === index ? event.target.value : v))}/>
            </label>
            <label>Movement
              <SpringSelect value={movement[index]} onChange={event => setMovement(previous => previous.map((v, i) => i === index ? event.target.value as Movement : v))}>
                <option value="build">As saved</option><option value="moving">Moving</option><option value="stationary">Stationary</option>
              </SpringSelect>
            </label>
          </div>
        </fieldset>)}
      </div>
      <div className="encounter-actions">
        <Button onClick={run} disabled={!data || !valid}>Run stress test</Button>
        <Button variant="outline" onClick={() => { setPenalties([String(lab.encounter.penalty), String(lab.encounter.penalty)]); setMovement(['build', 'build']); }}>Match current encounter</Button>
        <span className="encounter-note" role="status">{!data ? 'Waiting for local calculation data.' : !valid ? 'Enter three distinct positive hit sizes, valid penalties and at least one damage type.' : !report ? 'Run to calculate the current settings.' : 'Verified samples shown where available.'}</span>
      </div>
      {error && <p role="alert" className="encounter-unavailable">{error}</p>}
      {report && <>
        <div className="encounter-summary">
          {report.map((row, index) => <div key={index}>
            <small>Condition {names[index]} · highest verified damage taken relative to raw hit</small>
            <strong>{ranked?.[index] ? `${ranked[index]!.type} · ${display(ranked[index]!.taken! / ranked[index]!.raw * 100)}%` : 'Unavailable'}</strong>
            <small>{row.types.flatMap(type => type.points).filter(point => point.taken !== null).length}/{row.types.length * sizes.length} samples verified</small>
            <small>{row.life !== null ? `Verified Life ${display(row.life)}` : 'Life unavailable'}</small>
            {row.life !== null && row.life > 0 && <Button size="sm" variant="outline" onClick={() => setBudget(String(row.life))}>Use Life as budget</Button>}
          </div>)}
        </div>
        {parsedBudget === null && <p role="status">Enter a positive damage budget to calculate threshold comparisons.</p>}
        <div className="encounter-hint">Each bar uses the damage budget as its full width. A full bar with a red label reaches or exceeds the budget. Verified values show post-mitigation damage and percentage of raw hit. Provisional engine subtotals omit unresolved effects and are excluded from thresholds and rankings.</div>
        {data && <BreakpointChart build={lab.build} data={data} profiles={report.map(row => row.profile)} budget={parsedBudget}
          enemy={lab.encounter.enemy} encounter={lab.encounter} initialMax={Math.max(...(amounts as number[]))} sampleSizes={amounts as number[]}/>}
        <div className="encounter-matrix">
          {report[0].types.map(({ type }, typeIndex) => <section key={type} className="encounter-type-card">
            <h3>{type}</h3>
            <div className="encounter-columns">
              {report.map((profile, index) => {
                const points = profile.types[typeIndex].points;
                const threshold = parsedBudget === null ? null : sampledThreshold(points, currentBudget);
                return <div key={index}>
                  <h4>Condition {names[index]}</h4>
                  {points.map(point => <div className="encounter-point" key={point.raw}>
                    <div><span>Raw {display(point.raw)}</span>
                      <strong className={point.taken !== null && parsedBudget !== null && point.taken >= currentBudget ? 'encounter-exceeded' : ''}>
                        {point.taken === null ? point.preview === null ? 'Unavailable' : 'Provisional ' + display(point.preview) : `${display(point.taken)} · ${display(point.taken / point.raw * 100)}%`}
                      </strong>
                    </div>
                    {point.taken !== null && parsedBudget !== null ? <div className="encounter-track" aria-label={`${display(point.taken / currentBudget * 100)}% of budget`} role="img">
                      <span className={point.taken >= currentBudget ? 'is-exceeded' : ''} style={{ width: `${Math.min(100, point.taken / currentBudget * 100)}%` }}/>
                    </div> : point.taken === null && <details className="encounter-reason"><summary>{point.preview === null ? 'Why unavailable?' : 'Why provisional?'}</summary><p>{point.reason}</p></details>}
                  </div>)}
                  <p className="encounter-threshold">{threshold ? threshold.reached === undefined
                    ? `Below budget through sampled hit ${display(threshold.below!)}`
                    : threshold.below === undefined ? `Budget reached at smallest sample ${display(threshold.reached)}`
                    : `Sampled crossing: ${display(threshold.below)} – ${display(threshold.reached)} raw`
                    : 'Threshold unavailable'}</p>
                </div>;
              })}
            </div>
          </section>)}
        </div>
      </>}
    </details>
    <DefensiveCompare data={data}/>
  </Panel>;
}
