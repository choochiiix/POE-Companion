import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Plus, Trash2 } from '@/components/ui/icons';
import type { Poe2DamageType } from '../../../../../calculation-engine/poe2/model.ts';
import type { Poe2CalculationData } from '../calculations-adapter';
import { useLab } from '../intelligence/lab';
import { encounterDamageTypes, parsePenalty, parsePositive, parseScenarioDamage, runDefensiveComparison, type Movement } from './model';
import './defensive-compare.css';
import { MixedThreshold } from './MixedThreshold';

type DraftScenario = { id: string; name: string; raw: Record<Poe2DamageType, string> };
const empty: Record<Poe2DamageType, string> = { physical: '', fire: '', cold: '', lightning: '', chaos: '' };
const initial: DraftScenario[] = [
  { id: 'slam', name: 'Physical hit', raw: { ...empty, physical: '4000' } },
  { id: 'elements', name: 'Mixed elemental hit', raw: { ...empty, fire: '2000', cold: '1000' } },
  { id: 'chaos', name: 'Chaos hit', raw: { ...empty, chaos: '2000' } },
];
const fmt = (value: number | null | undefined) => value == null ? '—' : value.toLocaleString(undefined, { maximumFractionDigits: 2 });

export function DefensiveCompare({ data }: { data?: Poe2CalculationData }) {
  const lab = useLab();
  const entries = [...lab.entries, ...lab.checkpointEntries];
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState('Defensive comparison');
  const [drafts, setDrafts] = useState<DraftScenario[]>(initial);
  const [penalty, setPenalty] = useState(String(lab.encounter.penalty));
  const [movement, setMovement] = useState<Movement>('stationary');
  const [accuracy, setAccuracy] = useState(lab.encounter.accuracy === undefined ? '' : String(lab.encounter.accuracy));
  const [budget, setBudget] = useState('1000');
  const [snapshot, setSnapshot] = useState<{ signature: string; columns: ReturnType<typeof runDefensiveComparison> }>();
  const [error, setError] = useState('');
  const chosen = selected.flatMap(id => entries.filter(entry => entry.id === id));
  const scenarios = drafts.map(row => ({ id: row.id, name: row.name.trim(), damage: parseScenarioDamage(row.raw) }));
  const parsedPenalty = parsePenalty(penalty);
  const parsedAccuracy = accuracy.trim() ? Number(accuracy) : undefined;
  const parsedBudget = parsePositive(budget);
  const valid = chosen.length >= 2 && chosen.length <= 3 && parsedPenalty !== null &&
    (parsedAccuracy === undefined || Number.isFinite(parsedAccuracy) && parsedAccuracy >= 0 && parsedAccuracy <= 1e9) &&
    scenarios.every(row => row.name && row.damage !== null) && Number.isFinite(lab.encounter.enemy) && Math.abs(lab.encounter.enemy) <= 100;
  const signature = JSON.stringify([chosen, scenarios, parsedPenalty, movement, parsedAccuracy, lab.encounter]);
  const report = snapshot?.signature === signature ? snapshot.columns : undefined;
  function run() {
    if (!data || !valid || parsedPenalty === null) return;
    try {
      const columns = runDefensiveComparison(chosen, data, { penalty: parsedPenalty, movement },
        scenarios.map(row => ({ ...row, damage: row.damage! })), lab.encounter.enemy, { ...lab.encounter, accuracy: parsedAccuracy });
      setSnapshot({ signature, columns });
      setError('');
    } catch (error) { setSnapshot(undefined); setError(String(error)); }
  }
  const add = () => setDrafts(previous => [...previous, { id: crypto.randomUUID(), name: 'Scenario ' + (previous.length + 1), raw: { ...empty } }]);
  const update = (id: string, patch: Partial<DraftScenario>) => setDrafts(previous => previous.map(row => row.id === id ? { ...row, ...patch } : row));
  return <details className="defensive-compare">
    <summary>Compare saved defensive setups</summary>
    <div className="defensive-compare-body">
      <div className="defensive-compare-header"><h3>Defensive scenario grid</h3><p>Compare independent landed-hit results under the same explicit conditions.</p></div>
      <div className="defensive-compare-entry-control">
        <label>Add a build or checkpoint<SpringSelect value="" disabled={chosen.length >= 3 || entries.length <= chosen.length} onChange={event => {
          if (event.target.value && chosen.length < 3) setSelected([...chosen.map(entry => entry.id), event.target.value]);
        }}>
          <option value="">Choose a saved setup…</option>
          {entries.filter(entry => !selected.includes(entry.id)).map(entry => <option key={entry.id} value={entry.id}>{entry.name}{entry.id.startsWith('checkpoint:') ? ' · Checkpoint' : ''}</option>)}
        </SpringSelect></label>
        <small>{chosen.length}/3 builds</small>
      </div>
      <div className="defensive-compare-builds">
        {chosen.map(entry => <article key={entry.id}><div><small>{entry.id.startsWith('checkpoint:') ? 'Checkpoint' : 'Build'}</small><strong>{entry.name}</strong>
          <small>Level {String(entry.build.level ?? '—')} · {String(entry.build.ascendancy || entry.build.className || 'Unknown class')}</small></div>
          <Button size="icon-sm" variant="ghost" aria-label={'Remove ' + entry.name} onClick={() => setSelected(previous => previous.filter(id => id !== entry.id))}><Trash2 size={14}/></Button>
        </article>)}
      </div>
      {entries.length < 2 && <p className="defensive-note">Create a named Lab variant or checkpoint to supply a second setup.</p>}
      <div className="defensive-compare-assumptions">
        <label>Scenario set name<Input value={name} maxLength={80} onChange={event => setName(event.target.value)}/></label>
        <label>Campaign penalty (%)<Input type="number" min={-200} max={0} value={penalty} onChange={event => setPenalty(event.target.value)}/></label>
        <label>Movement assumption<SpringSelect value={movement} onChange={event => setMovement(event.target.value as Movement)}>
          <option value="stationary">Stationary</option><option value="moving">Moving</option><option value="build">Each saved build setting</option>
        </SpringSelect></label>
        <label>Enemy accuracy<Input type="number" min={0} max={1e9} placeholder="Unspecified" value={accuracy} onChange={event => setAccuracy(event.target.value)}/></label>
        <label>Post-mitigation budget<Input type="number" min={1} max={1e9} value={budget} onChange={event => setBudget(event.target.value)}/></label>
      </div>
      <p className="defensive-note">Equal movement overrides make that condition common. Saved movement can differ between builds. Enemy accuracy affects only modeled evade chance. Leaving it blank retains each build's saved accuracy context, if any. The shared encounter’s other explicit support/target assumptions are retained. The named scenario set is editable here for this session.</p>
      <div className="defensive-scenarios-heading"><h4>Named landed-hit assumptions</h4><Button size="sm" variant="outline" disabled={drafts.length >= 6} onClick={add}><Plus size={14}/> Add scenario</Button></div>
      <div className="defensive-scenario-scroll" tabIndex={0} aria-label="Editable damage scenario columns">
        <table className="defensive-scenario-table"><thead><tr><th>Scenario</th>{encounterDamageTypes.map(type => <th key={type}>{type}</th>)}<th>Remove</th></tr></thead>
          <tbody>{drafts.map(row => <tr key={row.id}><th><Input aria-label="Scenario name" value={row.name} maxLength={80} onChange={event => update(row.id, { name: event.target.value })}/></th>
            {encounterDamageTypes.map(type => <td key={type}><Input type="number" min={0} max={1e9} step="any" placeholder="0"
              aria-label={row.name + ' ' + type + ' damage'} value={row.raw[type]}
              onChange={event => update(row.id, { raw: { ...row.raw, [type]: event.target.value } })}/></td>)}
            <td><Button size="icon-sm" variant="ghost" aria-label={'Remove scenario ' + row.name} disabled={drafts.length === 1}
              onClick={() => setDrafts(previous => previous.filter(item => item.id !== row.id))}><Trash2 size={14}/></Button></td>
          </tr>)}</tbody></table>
      </div>
      <div className="defensive-compare-actions"><Button onClick={run} disabled={!valid || !data}>Evaluate scenarios</Button>
        <Button variant="outline" onClick={() => { setPenalty(String(lab.encounter.penalty)); setAccuracy(lab.encounter.accuracy === undefined ? '' : String(lab.encounter.accuracy)); }}>Use shared encounter inputs</Button>
        <span role="status">{!data ? 'Waiting for source data.' : !valid ? 'Select two or three builds and enter named hits with positive total damage and valid assumptions.' : report ? 'Results match current assumptions.' : 'Evaluate to calculate current selection.'}</span>
      </div>
      {data && valid && parsedPenalty !== null && <MixedThreshold builds={chosen} data={data}
        scenarios={scenarios.map(row => ({ ...row, damage: row.damage! }))}
        profile={{ penalty: parsedPenalty, movement }} enemy={lab.encounter.enemy}
        encounter={{ ...lab.encounter, accuracy: parsedAccuracy }} budget={parsedBudget}/>}
      {error && <p role="alert">{error}</p>}
      {report && <div className="defensive-results">
        <h4>{name.trim() || 'Defensive comparison'} · landed-hit results</h4>
        <div className="defensive-result-scroll" tabIndex={0} aria-label="Scrollable defensive comparison">
          <table className="defensive-result-table"><thead><tr><th>Scenario</th>{report.map(column => <th key={column.entry.id}>
            {column.entry.name}<small>{'error' in column ? 'Calculation unavailable' : 'Weapon set ' + column.weaponSet + ' · ' + column.diagnostics + ' unresolved effects'}</small>
            {'error' in column ? null : <small>Accuracy {fmt(column.enemyAccuracy)} · {column.conditions?.filter(value => value === 'stationary' || value === 'moving').join(', ') || 'Movement unspecified'}</small>}
          </th>)}</tr></thead>
            <tbody>{scenarios.map((scenario, index) => <tr key={scenario.id}><th>{scenario.name}<small>{Object.entries(scenario.damage ?? {}).map(([type, value]) => fmt(value) + ' ' + type).join(' · ')}</small></th>
              {report.map(column => {
                const hit = column.hits?.[index];
                return <td key={column.entry.id}>{!hit ? <span>Unavailable</span> : <>
                  <strong>{hit.taken !== null ? fmt(hit.taken) : hit.preview !== null ? fmt(hit.preview) : '—'}</strong>
                  <small className={hit.taken !== null ? 'defensive-verified' : 'defensive-provisional'}>{hit.taken !== null ? 'Verified · ' + fmt((1 - hit.taken / hit.raw) * 100) + '% reduction' :
                    hit.preview !== null ? 'Provisional subtotal' : 'Unavailable'}</small>
                  {parsedBudget !== null && hit.taken !== null && <div className="defensive-budget-bar" aria-label={fmt(hit.taken / parsedBudget * 100) + '% of damage budget'} role="img">
                    <span className={hit.taken >= parsedBudget ? 'over' : ''} style={{ width: Math.min(100, hit.taken / parsedBudget * 100) + '%' }}/>
                  </div>}
                  {hit.taken !== null && parsedBudget !== null && <small>{fmt(Math.abs(parsedBudget - hit.taken))} {hit.taken >= parsedBudget ? 'over' : 'below'} budget</small>}
                  {hit.byType && <details><summary>Mitigation by type</summary>
                    {Object.entries(hit.byType).filter(([, part]) => part.raw > 0).map(([type, part]) =>
                      <p key={type}>{type} · {fmt(part.raw)} → {fmt(part.afterDefences)}</p>)}</details>}
                  {hit.taken === null && <details><summary>Why unavailable?</summary><p>{hit.reason}</p></details>}
                </>}</td>;
              })}
            </tr>)}</tbody>
          </table>
        </div>
        <h4>Defences under selected assumptions</h4>
        <div className="defensive-result-scroll"><table className="defensive-result-table"><thead><tr><th>Metric</th>{report.map(column => <th key={column.entry.id}>{column.entry.name}</th>)}</tr></thead>
          <tbody>{report.find(column => column.metrics)?.metrics?.map(metric => <tr key={metric.id}><th>{metric.label}</th>
            {report.map(column => {
              const value = column.metrics?.find(row => row.id === metric.id);
              return <td key={column.entry.id}><strong>{fmt(value?.value)}{value?.value != null ? value.unit : ''}</strong>
                <small className={value?.verified ? 'defensive-verified' : 'defensive-provisional'}>{!value || value.value === null ? 'Unavailable' : value.verified ? 'Verified' : 'Provisional'}</small>
                {value && !value.verified && <details><summary>Evidence limits</summary><p>{value.reason || 'Required calculation evidence is unresolved.'}</p></details>}
              </td>;
            })}</tr>)}</tbody></table></div>
        <p className="defensive-note">Each value is an independent engine result. No cross-build delta or ranking is inferred. Budget bars apply only to verified landed hits, with no Life or Energy Shield routing, avoidance, block, recovery, sustained damage, or survival outcome.</p>
      </div>}
    </div>
  </details>;
}
