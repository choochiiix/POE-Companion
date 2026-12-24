import { useMemo, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { Artwork } from '../Artwork';
import { gemCard } from '../gem-card';
import { useCalculationData, fmt } from '../Comparison';
import { useLab } from '../intelligence/lab';
import { compareColumns } from '../studio/comparison-board-model';
import type { Build } from '../platform';
import type { SkillRecord } from '../theory-data';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff';
import { currentCurvePart, curveParts, sourceCurves, stageLevel, type Curve } from './power-curve-model';
import './power-curve.css';

type Props = { draft: Build; skill: SkillRecord; group: SkillGroupSave; onStage: (changes: Build, label: string) => void };
const colors = ['var(--chart-1)', 'var(--chart-2)', 'var(--text-secondary)', 'var(--accent)'];
const W = 680, H = 280, L = 62, T = 18, R = 32, B = 42;
const numeric = (value: number | null | undefined) => value === null || value === undefined ? '—' : fmt(value);
function CurveChart({ curve, selected, current, naturalMax, onSelect }: {
  curve: Curve; selected: number; current?: number; naturalMax?: number; onSelect: (level: number) => void;
}) {
  const levels = curve.points.map(point => point.level);
  const minimumLevel = levels[0] ?? 1, maximumLevel = levels.at(-1) ?? 1;
  const values = curve.points.flatMap(point => point.values.filter((value): value is number => value !== null));
  const bottom = Math.min(0, ...values), top = Math.max(1, ...values);
  const x = (level: number) => L + (level - minimumLevel) / Math.max(1, maximumLevel - minimumLevel) * (W - L - R);
  const y = (value: number) => H - B - (value - bottom) / Math.max(1, top - bottom) * (H - T - B);
  const active = curve.points.find(point => point.level === selected);
  function move(event: PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const position = (event.clientX - bounds.left) / bounds.width * W;
    onSelect(levels.reduce((nearest, level) => Math.abs(x(level) - position) < Math.abs(x(nearest) - position) ? level : nearest));
  }
  return <div className="power-chart">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={curve.label + ' by recorded gem level; use level slider below to inspect points'} onPointerDown={move}>
      <rect x={L} y={T} width={W - L - R} height={H - T - B} className="power-chart-grid-bg"/>
      {naturalMax !== undefined && naturalMax >= minimumLevel && naturalMax < maximumLevel && <g>
        <rect x={x(naturalMax)} y={T} width={W - R - x(naturalMax)} height={H - T - B} className="power-chart-natural-zone"/>
        <text x={W - R - 6} y={T + 12} textAnchor="end">Above natural cap</text>
      </g>}
      {[0, .25, .5, .75, 1].map(tick => <g key={tick}>
        <line x1={L} x2={W - R} y1={y(bottom + tick * (top - bottom))} y2={y(bottom + tick * (top - bottom))} className="power-chart-grid-line"/>
        <text x={L - 7} y={y(bottom + tick * (top - bottom)) + 4} textAnchor="end">{fmt(bottom + tick * (top - bottom))}</text>
      </g>)}
      {[...new Set([minimumLevel, ...levels.filter(level => level % 5 === 0), maximumLevel])].map(level =>
        <text key={level} x={x(level)} y={H - B + 18} textAnchor="middle">{level}</text>)}
      <text x={W / 2} y={H - 6} textAnchor="middle">Gem level</text>
      {curve.channels.map((channel, index) => <g key={channel + index} style={{ color: colors[index % colors.length] }}>
        {curve.points.slice(1).map((point, i) => {
          const previous = curve.points[i];
          const a = previous.values[index], b = point.values[index];
          return a !== null && a !== undefined && b !== null && b !== undefined && point.level - previous.level === 1 ?
            <line key={point.level} x1={x(previous.level)} y1={y(a)} x2={x(point.level)} y2={y(b)} className="power-chart-segment"/> : null;
        })}
        {curve.points.map(point => {
          const value = point.values[index];
          return value === null || value === undefined ? null : <circle key={point.level} cx={x(point.level)} cy={y(value)}
            r={selected === point.level ? 5 : 2.7} className="power-chart-point">
            <title>{channel} · Level {point.level}: {fmt(value)}</title>
          </circle>;
        })}
      </g>)}
      {current !== undefined && levels.includes(current) && <line x1={x(current)} x2={x(current)} y1={T} y2={H - B} className="power-chart-current"/>}
      <line x1={x(selected)} x2={x(selected)} y1={T} y2={H - B} className="power-chart-selected"/>
    </svg>
    <div className="power-chart-tooltip"><strong>Level {selected}</strong>
      {curve.channels.map((channel, index) => <span key={channel + index} style={{ color: colors[index % colors.length] }}>
        <small title={channel}>{channel.replace(/_/g, ' ')}</small><b>{numeric(active?.values[index])}</b></span>)}</div>
    {active?.text && <p className="power-curve-source-text">{active.text}</p>}
  </div>;
}

function SourceComparison({ before, after }: { before: Build; after: Build }) {
  const { encounter } = useLab();
  const { data, error } = useCalculationData();
  const valid = encounter.penalty >= -200 && encounter.penalty <= 0 && encounter.enemy >= -100 && encounter.enemy <= 100;
  const comparison = useMemo(() => data && valid ? compareColumns([
    { id: 'current', name: 'Current level', build: before }, { id: 'candidate', name: 'Chosen level', build: after },
  ], data, encounter) : undefined, [data, valid, encounter, before, after]);
  return <section className="power-curve-evaluation"><h4>Modeled level comparison</h4>
    {!comparison ? <p role="status">{error || (valid ? 'Loading local calculation sources…' : 'Check shared encounter inputs.')}</p> :
      <>{comparison.rows.filter(row => ['offence.dps', 'offence.averageHit', 'offence.rate', 'skillManaCost'].includes(row.metric.id)).map(row =>
        <div className="power-curve-eval-row" key={row.metric.id}><strong>{row.metric.name}</strong>
          {row.cells.map((cell, index) => <span key={index}>{numeric(cell.value)}{cell.value !== null && !cell.verified && <small> provisional</small>}</span>)}
          {row.cells[1].difference ? <b>Δ {row.cells[1].difference.delta > 0 ? '+' : ''}{fmt(row.cells[1].difference.delta)}</b> :
            <details><summary>Why blocked?</summary>{row.cells[1].reasons.map(reason => <p key={reason}>{reason}</p>)}</details>}
        </div>)}
        <p>Only these two builds were evaluated in the shared encounter. The source curve itself does not project DPS.</p></>}
  </section>;
}

export function PowerCurve(props: Props) {
  const { skill, group } = props;
  return <CurveEditor key={JSON.stringify([skill.id, group.groupId, group.skillDefinitionId, group.statSetId, group.skillPart])} {...props}/>;
}

function CurveEditor({ draft, skill, group, onStage }: Props) {
  const parts = useMemo(() => curveParts(skill), [skill]);
  const currentPart = currentCurvePart(skill, group);
  const [partId, setPartId] = useState(currentPart?.id ?? '');
  const [curveId, setCurveId] = useState('');
  const [selected, setSelected] = useState<number | undefined>(group.level);
  const [compare, setCompare] = useState(false);
  const chosenPart = parts.find(part => part.id === partId);
  const curves = useMemo(() => chosenPart ? sourceCurves(chosenPart.set) : [], [chosenPart]);
  const levels = chosenPart?.set.levels.map(row => row.level).sort((a, b) => a - b) ?? [];
  const chosenLevel = selected !== undefined && levels.includes(selected) ? selected : levels[0];
  const row = chosenPart?.set.levels.find(row => row.level === chosenLevel);
  const curve = curves.find(row => row.id === curveId) ?? curves.find(row => row.id.startsWith('source:') && row.points.some(point => point.values.length > 1)) ?? curves[0];
  const card = chosenPart && row ? gemCard(skill, row.level, group.quality ?? 0, { skill: chosenPart.definition, set: chosenPart.set, name: chosenPart.set.label || chosenPart.set.id }) : undefined;
  const changes = chosenPart && row ? stageLevel(draft, group, chosenPart, row.level, skill.maxLevel ?? 40) : undefined;
  const changedPart = chosenPart && chosenPart.id !== currentPart?.id;
  const meaningful = changes && (changedPart || chosenLevel !== group.level);
  return <section className="power-curve" aria-label="Gem level source curve">
    <header className="power-curve-header">
      <Artwork kind="skill" name={skill.name} src={skill.icon}/><div><h3>Gem progression · {skill.name}</h3>
        <p>Explore exact source rows at each recorded gem level.</p></div>
      <strong className="power-curve-level">{Number.isInteger(chosenLevel) ? 'Lv. ' + chosenLevel : 'Select part'}</strong>
    </header>
    <div className="power-curve-controls">
      <label>Source grant and stat set<SpringSelect value={partId} onChange={event => {
        setPartId(event.target.value); setCurveId(''); setCompare(false);
      }}><option value="">Choose a source part…</option>
        {parts.map(part => <option key={part.id} value={part.id}>{part.definition.displayName || skill.name} · {part.set.label || part.set.id}</option>)}
      </SpringSelect></label>
      <label>Chart metric<SpringSelect disabled={!curves.length} value={curve?.id ?? ''} onChange={event => setCurveId(event.target.value)}>
        {!curves.length && <option value="">No numeric source series</option>}
        {['Requirements', 'Costs', 'Source stats'].map(category => <optgroup key={category} label={category}>
          {curves.filter(curve => curve.group === category).map(curve => <option key={curve.id} value={curve.id}>{curve.label}</option>)}
        </optgroup>)}
      </SpringSelect></label>
    </div>
    {!chosenPart ? <p className="power-curve-empty">Choose an exact grant and stat set to browse its level rows. No level or part is staged automatically.</p> : <>
      {curve ? <CurveChart curve={curve} selected={chosenLevel} current={group.level} naturalMax={skill.card?.naturalMax} onSelect={level => { setSelected(level); setCompare(false); }}/> :
        <p className="power-curve-empty">No numeric series is recorded for this source part.</p>}
      {levels.length > 0 && <div className="power-curve-scrub">
        <label>Inspect gem level <strong>{chosenLevel}</strong><input type="range" min={0} max={levels.length - 1} step={1}
          aria-valuetext={'Gem level ' + chosenLevel} value={Math.max(0, levels.indexOf(chosenLevel))}
          onChange={event => { setSelected(levels[Number(event.target.value)]); setCompare(false); }}/></label>
        <div className="power-curve-scrub-buttons">
          <Button size="sm" variant="outline" disabled={levels.indexOf(chosenLevel) <= 0} onClick={() => { setSelected(levels[levels.indexOf(chosenLevel) - 1]); setCompare(false); }}>Previous</Button>
          <Button size="sm" variant="outline" disabled={levels.indexOf(chosenLevel) >= levels.length - 1} onClick={() => { setSelected(levels[levels.indexOf(chosenLevel) + 1]); setCompare(false); }}>Next</Button>
        </div>
      </div>}
      {row && card && <>
        <div className="power-curve-facts">
          {card.facts.filter(([label]) => ['Level', 'Level breakdown', 'Cost', 'Reservation', 'Requires', 'Attack damage', 'Attack speed', 'Cast time'].includes(label)).map(([label, value]) =>
            <div key={label}><small>{label}</small><strong>{value}</strong></div>)}
        </div>
        <details className="power-curve-lines" open><summary>Exact level {row.level} source effects · {row.statLines.length}</summary>
          {row.statLines.map((line, index) => <div key={index}><span>{line.text}</span>
            {!!line.sourceIds?.length && <small>{line.sourceIds.join(' · ')}</small>}</div>)}
          {!row.statLines.length && <p>No level-specific translated effect rows.</p>}
        </details>
        {chosenPart.set.staticLines?.length ? <details className="power-curve-lines"><summary>Static source effects</summary>
          {chosenPart.set.staticLines.map((line, index) => <div key={index}>{line.text}</div>)}</details> : null}
        {card.qualityEffects.length > 0 && <details className="power-curve-lines"><summary>Quality text at trial quality</summary>
          {card.qualityEffects.map((line, index) => <div key={index}>{line}</div>)}</details>}
      </>}
      <div className="power-curve-stage">
        <Button disabled={!meaningful} onClick={() => changes && onStage(changes, skill.name + ' · gem level ' + chosenLevel + (changedPart ? ' and source part' : ''))}>
          Stage level {chosenLevel}{changedPart ? ' & part' : ''}</Button>
        <Button variant="outline" disabled={!meaningful} onClick={() => setCompare(value => !value)}>{compare ? 'Close impact' : 'Evaluate chosen level'}</Button>
        <small>Current trial level {group.level ?? 'Unknown'}. Linked supports and other trial inputs are preserved.</small>
      </div>
      {compare && meaningful && changes && <SourceComparison before={draft} after={{ ...draft, ...changes }}/>}
      <p className="power-curve-note">The graph displays only recorded source values. Gaps indicate missing rows or untranslated numeric data; lines connect adjacent measured levels. Costs and requirements are source values before support and build effects. Actual attainable level and skill impact depend on the build and verified calculation rules.</p>
    </>}
  </section>;
}
