import { useDeferredValue, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { ArrowRight, GitFork, Milestone, ShieldCheck, CircleAlert } from '@/components/ui/icons';
import { Comparison, fmt, useCalculationData } from '../Comparison';
import { EQUIPMENT_SLOTS, getEquippedItem, isRecord } from '../character-model';
import type { Build } from '../platform';
import { useLab } from '../intelligence/lab';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility, shift } from '../evaluation';
import type { Poe2ItemRequirementInput } from '../../../../../calculation-engine/poe2/model';
import { projectedBuild, projectionRequirements, projectionTransition } from './projection-model';
import { ProjectionItinerary } from './projection-itinerary-panel';
import './projection.css';

type Evaluation = ReturnType<typeof evaluateBuild>;
type Gate = ReturnType<typeof comparisonGate>;
const currentLevel = (build: Build) => typeof build.level === 'number' && Number.isInteger(build.level) && build.level >= 1 && build.level <= 100 ? build.level : null;
const getSet = (build: Build) => build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
const metricRows: readonly { id: string; label: string; value: (evaluation: Evaluation) => number | null; percentage?: boolean }[] = [
  { id: 'resources.life', label: 'Life', value: evaluation => evaluation.result.resources.life.value },
  { id: 'resources.mana', label: 'Mana', value: evaluation => evaluation.result.resources.mana.value },
  { id: 'resources.spirit', label: 'Spirit', value: evaluation => evaluation.result.resources.spirit.value },
  { id: 'resources.armour', label: 'Armour', value: evaluation => evaluation.result.resources.armour.value },
  { id: 'attributes.strength', label: 'Strength', value: evaluation => evaluation.result.attributes.strength.value },
  { id: 'attributes.dexterity', label: 'Dexterity', value: evaluation => evaluation.result.attributes.dexterity.value },
  { id: 'attributes.intelligence', label: 'Intelligence', value: evaluation => evaluation.result.attributes.intelligence.value },
  { id: 'resistances.fire', label: 'Fire resistance', value: evaluation => evaluation.result.resistances.fire.effective, percentage: true },
  { id: 'resistances.cold', label: 'Cold resistance', value: evaluation => evaluation.result.resistances.cold.effective, percentage: true },
  { id: 'resistances.lightning', label: 'Lightning resistance', value: evaluation => evaluation.result.resistances.lightning.effective, percentage: true },
  { id: 'offence.averageHit', label: 'Average hit', value: evaluation => evaluation.result.offence?.averageHit ?? null },
  { id: 'offence.dps', label: 'Hits model DPS', value: evaluation => evaluation.result.offence?.dps ?? null },
];

function MetricCard({ row, before, after, gate }: { row: typeof metricRows[number]; before: Evaluation; after: Evaluation; gate: Gate }) {
  const a = row.value(before), b = row.value(after);
  const aStatus = evaluateBuildMetricEligibility(before, row.id);
  const bStatus = evaluateBuildMetricEligibility(after, row.id);
  const delta = gate.canCompareMetric(row.id) ? shift(a, b, Boolean(row.percentage))?.delta : undefined;
  const format = (value: number | null) => `${fmt(value)}${value !== null && row.percentage ? '%' : ''}`;
  return <article className="projection-metric">
    <h4>{row.label}</h4><div><span title={aStatus.reasons.join(' ')}>{format(a)}{a !== null && aStatus.status !== 'eligible' && <small>Provisional</small>}</span><ArrowRight aria-hidden="true"/><strong title={bStatus.reasons.join(' ')}>{format(b)}{b !== null && bStatus.status !== 'eligible' && <small>Provisional</small>}</strong></div>
    <small className={delta === undefined ? 'projection-muted' : delta > 0 ? 'projection-gain' : delta < 0 ? 'projection-loss' : 'projection-muted'}>{delta === undefined ? 'Delta gated' : `${delta > 0 ? '+' : ''}${fmt(delta)}${row.percentage ? ' pp' : ''}`}</small>
  </article>;
}

function namedRequirement(input: Poe2ItemRequirementInput, build: Build, gemNames: Map<string, string>) {
  if (input.kind === 'active-gem' || input.kind === 'support-gem') return gemNames.get(input.itemId ?? '') ?? input.itemId ?? 'Unknown gem';
  const slot = EQUIPMENT_SLOTS.find(row => row.key === input.slot);
  const item = slot ? getEquippedItem(build, slot.key, getSet(build)) : null;
  return `${slot?.label ?? input.slot} · ${String(item?.name ?? item?.baseType ?? input.itemId ?? 'Unknown equipment')}`;
}

function skillName(build: Build, index: number, names: Map<string, string>) {
  const row = Array.isArray(build.poe2Skills) ? build.poe2Skills[index] : null;
  return isRecord(row) ? String(names.get(String(row.skillId)) ?? row.name ?? row.skillId ?? 'Unknown gem') : 'Unknown gem';
}

function ProjectionContent() {
  const lab = useLab();
  const capturedLevel = currentLevel(lab.build);
  const [level, setLevel] = useState(capturedLevel ?? 1);
  const [targetId, setTargetId] = useState('');
  const [gear, setGear] = useState(false);
  const [skills, setSkills] = useState(false);
  const [status, setStatus] = useState('');
  const [fullPreview, setFullPreview] = useState(false);
  const [nameFilter, setNameFilter] = useState<'all' | 'blocked' | 'gems' | 'gear'>('all');
  const activeName = lab.entries.find(entry => entry.id === lab.id)?.name ?? 'Current build';
  const sources = [...lab.entries.filter(entry => entry.id !== lab.id), ...lab.checkpointEntries,
    ...lab.milestones.map((milestone, index) => ({ id: `projection-milestone:${index}:${milestone.id}`, name: `${milestone.name} · Milestone Lv ${milestone.level}`, build: milestone.build }))];
  const donor = sources.find(entry => entry.id === targetId);
  const candidate = useMemo(() => {
    try { return { build: projectedBuild(lab.build, level, donor?.build, { gear, skills }) }; }
    catch (error) { return { error: error instanceof Error ? error.message : String(error) }; }
  }, [lab.build, level, donor?.build, gear, skills]);
  const deferredCandidate = useDeferredValue(candidate.build);
  const evaluatedLevel = deferredCandidate ? currentLevel(deferredCandidate) ?? level : level;
  const { data, error } = useCalculationData();
  const gemNames = useMemo(() => new Map<string, string>(isRecord(data?.skills) && Array.isArray(data.skills.gems) ? data.skills.gems.filter(isRecord).flatMap(row => typeof row.id === 'string' && typeof row.name === 'string' ? [[row.id, row.name] as const] : []) : []), [data]);
  const before = useMemo(() => {
    if (!data) return null;
    try { return evaluateBuild(lab.build, data, lab.encounter.penalty, lab.encounter.enemy, undefined, lab.encounter); } catch { return null; }
  }, [data, lab.build, lab.encounter]);
  const after = useMemo(() => {
    if (!data || !deferredCandidate) return null;
    try { return evaluateBuild(deferredCandidate, data, lab.encounter.penalty, lab.encounter.enemy, undefined, lab.encounter); } catch { return null; }
  }, [data, deferredCandidate, lab.encounter]);
  const gate = before && after && deferredCandidate ? comparisonGate(lab.build, deferredCandidate, before, after) : null;
  const requirements = after ? projectionRequirements(after.input.equipment ?? [], after.result.requirements, evaluatedLevel) : null;
  const transition = deferredCandidate ? projectionTransition(lab.build, deferredCandidate, capturedLevel ?? 1, evaluatedLevel) : null;
  const filteredRequirements = requirements?.rows.filter(row => nameFilter === 'all' || nameFilter === 'blocked' && row.result?.status !== 'met' || nameFilter === 'gems' && row.input.kind !== undefined && row.input.kind !== 'equipment' || nameFilter === 'gear' && (row.input.kind === undefined || row.input.kind === 'equipment')) ?? [];
  const nextMarker = requirements?.markers.find(marker => marker.level > level);
  const create = () => {
    if (!candidate.build) return;
    try { if (lab.create(`${activeName.slice(0, 175)} · Lv ${level}`, candidate.build)) setStatus(`Created level ${level} projection variant.`); }
    catch (reason) { setStatus(reason instanceof Error ? reason.message : String(reason)); }
  };
  return <section className="projection-surface" aria-label="Level projection editor">
    <header className="projection-header"><div><span className="projection-kicker"><Milestone aria-hidden="true"/> Leveling projection</span><h2>Plan your next level</h2><p>Project {activeName} at a different character level and stage a target gear or skill snapshot.</p></div><Button type="button" size="sm" disabled={!candidate.build} onClick={create}><GitFork aria-hidden="true"/> Create level {level} variant</Button></header>
    <div className="projection-level-panel">
      <div className="projection-level-overview"><div><small>Current level</small><strong>{capturedLevel ?? '—'}</strong></div><ArrowRight aria-hidden="true"/><div className="projection-target-level"><small>Target level</small><strong>{level}</strong></div>{nextMarker && <button className="projection-next-marker" type="button" onClick={() => setLevel(nextMarker.level)}>Next requirement <strong>Level {nextMarker.level}</strong></button>}</div>
      <label className="projection-range-label"><span>Target character level</span><input type="range" min={1} max={100} step={1} value={level} onChange={event => { setLevel(Number(event.target.value)); setStatus(''); }}/></label>
      <div className="projection-track" aria-hidden="true"><div className="projection-track-progress" style={{ width: `${(level - 1) / 99 * 100}%` }}/>{requirements?.markers.map(marker => <span key={marker.level} className="projection-track-marker" data-reached={marker.level <= level} style={{ left: `${(marker.level - 1) / 99 * 100}%` }}/>)}</div>
      <div className="projection-ticks"><span>1</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
      <div className="projection-quick-levels" role="group" aria-label="Jump to a target level">{[1, 20, 40, 60, 80, 100].map(value => <Button key={value} type="button" size="xs" variant={level === value ? 'default' : 'outline'} onClick={() => setLevel(value)}>Lv {value}</Button>)}{capturedLevel !== null && <Button type="button" size="xs" variant="outline" onClick={() => setLevel(capturedLevel)}>Current</Button>}</div>
      <div className="projection-source"><label>Target loadout source<SpringSelect aria-label="Projection loadout source" value={donor?.id ?? ''} onChange={event => { const value = event.target.value; setTargetId(value); setGear(Boolean(value)); setSkills(Boolean(value)); }}><option value="">Current build · level only</option>{sources.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</SpringSelect></label><label><input type="checkbox" disabled={!donor} checked={Boolean(donor && gear)} onChange={event => setGear(event.target.checked)}/> Use target equipment</label><label><input type="checkbox" disabled={!donor} checked={Boolean(donor && skills)} onChange={event => setSkills(event.target.checked)}/> Use target gems and links</label></div>
      <p className="projection-muted">Level changes keep your current class, allocated passives, campaign reward states, active weapon set and calculation configuration. Target equipment and gems are staged as captured, including unmet requirements.</p>
    </div>
    {candidate.error && <p role="alert" className="projection-alert">{candidate.error}</p>}
    {status && <p role="status" className="projection-gain">{status}</p>}
    {lab.warning && <p role="status" className="projection-alert">{lab.warning}</p>}
    {error && <p role="alert" className="projection-alert">{error}</p>}
    {!after && !error && <p role="status" className="projection-muted">{data ? 'Projection calculation unavailable for these captured inputs.' : 'Loading local calculation inputs…'}</p>}
    {candidate.build !== deferredCandidate && <p role="status" className="projection-muted">Updating projection to level {level}…</p>}
    {requirements && deferredCandidate && <div className="projection-requirements">
      <header><div><h3>Requirement unlocks</h3><p>Level {evaluatedLevel} · active weapon set {getSet(deferredCandidate)} · enabled gems</p></div><div className="projection-counts"><span><b>{requirements.reached}</b> level reached</span><span><b>{requirements.future}</b> later</span><span><b>{requirements.unknown}</b> unknown</span></div></header>
      <div className="projection-marker-list" aria-label="Known requirement levels">{requirements.markers.map(marker => <button key={marker.level} type="button" data-reached={marker.level <= evaluatedLevel} onClick={() => setLevel(marker.level)} aria-label={`Jump to requirement level ${marker.level}, ${marker.rows.length} entries`}><strong>Lv {marker.level}</strong><span>{marker.rows.length} {marker.rows.length === 1 ? 'entry' : 'entries'}</span></button>)}</div>
      <p className="projection-muted">Markers come from the canonical requirement inputs. Reaching a level does not establish attributes, sockets, weapon compatibility or legal passives.</p>
      <div className="projection-filter" role="group" aria-label="Filter projected requirements">{([['all', 'All'], ['blocked', 'Unmet / unknown'], ['gear', 'Gear'], ['gems', 'Gems & supports']] as const).map(([id, title]) => <Button key={id} size="xs" type="button" variant={nameFilter === id ? 'default' : 'outline'} onClick={() => setNameFilter(id)}>{title}</Button>)}</div>
      <div className="projection-requirement-list">{filteredRequirements.length ? filteredRequirements.map((row, index) => <article key={`${row.input.sourceId}:${index}`}><span className={`projection-req-icon ${row.result?.status === 'met' ? 'projection-gain' : 'projection-alert-color'}`}>{row.result?.status === 'met' ? <ShieldCheck aria-hidden="true"/> : <CircleAlert aria-hidden="true"/>}</span><div><strong>{namedRequirement(row.input, deferredCandidate, gemNames)}</strong><small>{row.input.kind === 'active-gem' ? 'Active gem' : row.input.kind === 'support-gem' ? 'Support gem' : 'Equipment'} · {row.requiredLevel === null ? 'Level unknown' : `Requires level ${row.requiredLevel}`} · {row.result?.status ?? 'unknown'}</small>{row.result?.reasons.length ? <small>{row.result.reasons.join(' · ')}</small> : null}</div><span className={row.levelState === 'future' ? 'projection-alert-color' : row.levelState === 'reached' ? 'projection-gain' : 'projection-muted'}>{row.levelState === 'future' ? `Lv ${row.requiredLevel}` : row.levelState === 'reached' ? 'Level reached' : 'Level unknown'}</span></article>) : <p className="projection-muted">No requirements match this view.</p>}</div>
    </div>}
    {requirements && deferredCandidate && <ProjectionItinerary key={`${lab.id}:${targetId}:${gear}:${skills}`} requirements={requirements} name={input => namedRequirement(input, deferredCandidate, gemNames)} level={evaluatedLevel} activeName={activeName} targetName={donor?.name ?? 'Current loadout'} gear={Boolean(donor && gear)} skills={Boolean(donor && skills)} weaponSet={getSet(deferredCandidate)} jump={setLevel}/>}
    {transition && deferredCandidate && <details className="projection-transitions"><summary>Loadout transitions · {transition.equipment.changes.length} equipment changes · {transition.skills.comparable ? transition.skills.changed.length + transition.skills.unmatchedAfter.length + transition.skills.unmatchedBefore.length : 'unknown'} gem group changes</summary>
      <div className="projection-transition-grid"><section><h4>Equipment</h4>{transition.equipment.changes.length ? transition.equipment.changes.map((change,i) => <p key={i}><strong>{EQUIPMENT_SLOTS.find(slot => slot.key === change.slot)?.label ?? change.slot}{change.weaponSet ? ` · Set ${change.weaponSet}` : ''}</strong><span>{String(getEquippedItem(lab.build, change.slot, change.weaponSet ?? 1)?.name ?? change.beforeId ?? 'Empty')} → {String(getEquippedItem(deferredCandidate, change.slot, change.weaponSet ?? 1)?.name ?? change.afterId ?? 'Empty')}{change.changedFields.length ? ` · ${change.changedFields.join(', ')}` : ''}</span></p>) : <p className="projection-muted">No captured equipment changes.</p>}</section><section><h4>Gems and links</h4>{transition.skills.comparable ? <>{transition.skills.changed.map((row,i) => <p key={`changed-${i}`}><strong>{skillName(lab.build, row.beforeIndex, gemNames)} → {skillName(deferredCandidate, row.afterIndex, gemNames)}</strong><span>{row.changes.map(change => `${change.field}: ${String(change.before ?? 'unknown')} → ${String(change.after ?? 'unknown')}`).join(' · ')}</span></p>)}{transition.skills.unmatchedBefore.map(row => <p key={`old-${row.index}`}>Outgoing or unmatched · {skillName(lab.build, row.index, gemNames)}</p>)}{transition.skills.unmatchedAfter.map(row => <p key={`new-${row.index}`}>Incoming or unmatched · {skillName(deferredCandidate, row.index, gemNames)}</p>)}{!transition.skills.changed.length && !transition.skills.unmatchedBefore.length && !transition.skills.unmatchedAfter.length && <p className="projection-muted">No captured skill changes.</p>}</> : <p className="projection-muted">{transition.skills.reason}</p>}</section></div>
    </details>}
    {before && after && gate && deferredCandidate && <section className="projection-preview"><header><div><h3>Canonical preview</h3><p>Current level {capturedLevel ?? 'unknown'} → target level {evaluatedLevel}</p></div><span className="projection-kicker">Independent engine</span></header>{gate.reason && <p className="projection-alert" role="status">{gate.reason}</p>}<div className="projection-metrics">{metricRows.map(row => <MetricCard key={row.id} row={row} before={before} after={after} gate={gate}/>)}</div><details onToggle={event => setFullPreview(event.currentTarget.open)}><summary>Full modeled comparison and diagnostics</summary>{fullPreview && <Comparison before={lab.build} after={deferredCandidate}/>}</details></section>}
    <p className="projection-muted">This projection is a saved-build experiment, not a leveling legality guarantee. No passive points, campaign rewards or gear are granted automatically.</p>
  </section>;
}

export function Projection() {
  const lab = useLab();
  return <ProjectionContent key={lab.id}/>;
}
