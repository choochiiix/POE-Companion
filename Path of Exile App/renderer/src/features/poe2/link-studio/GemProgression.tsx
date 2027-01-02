import { useMemo, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select } from '@/components/ui/select';
import { ChartNoAxesCombined, Copy } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { gemCard, gemParts } from '../gem-card';
import type { SkillGem, SkillLevelData } from '../skills-types';
import { levelChanges, observedSegments, progressionTracks, type ProgressTrack } from './progression-model';

const fmt = (value?: number) => value === undefined ? '—' : value.toLocaleString(undefined, { maximumFractionDigits: 6 });

function ProgressChart({ track, levels, a, b, onA, onB }: {
  track: ProgressTrack; levels: number[]; a: number; b: number;
  onA: (level: number) => void; onB: (level: number) => void;
}) {
  const [marker, setMarker] = useState<'A' | 'B'>('B');
  const [hover, setHover] = useState<number>();
  const active = marker === 'A' ? a : b;
  const choose = marker === 'A' ? onA : onB;
  const min = levels[0]; const max = levels.at(-1)!;
  const segments = observedSegments(track, min, max);
  const values = [...track.values.values()];
  const low = Math.min(...values); const high = Math.max(...values);
  const x = (level: number) => 52 + (level - min) / Math.max(1, max - min) * 570;
  const y = (value: number) => high === low ? 95 : 18 + (high - value) / (high - low) * 154;
  const inspect = hover ?? active;
  const reading = track.values.get(inspect);
  const pointLabel = (level: number) => 'Level ' + level + ' / ' +
    (track.values.has(level) ? fmt(track.values.get(level)) : 'No recorded value');
  function pointAt(event: PointerEvent<SVGSVGElement>) {
    const transform = event.currentTarget.getScreenCTM();
    if (!transform) return active;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
    return levels.reduce((best, level) => Math.abs(x(level) - point.x) < Math.abs(x(best) - point.x) ? level : best);
  }
  return <div className="gem-progression-plot">
    <div className="progression-scrub">
      <div role="group" aria-label="Marker to move">
        {(['A', 'B'] as const).map(id => <button key={id} type="button" aria-pressed={marker === id}
          onClick={() => setMarker(id)}><i/>{id} <strong>Lv {id === 'A' ? a : b}</strong></button>)}
      </div>
      <span>{pointLabel(inspect)}</span>
    </div>
    <div className="progression-surface" role="slider" tabIndex={0}
      aria-label={'Gem level ' + marker + ' for ' + track.name} aria-valuemin={min} aria-valuemax={max}
      aria-valuenow={active} aria-valuetext={pointLabel(active)}
      onKeyDown={event => {
        const index = levels.indexOf(active);
        const step = event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1
          : event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : 0;
        if (!step && event.key !== 'Home' && event.key !== 'End') return;
        event.preventDefault();
        setHover(undefined);
        choose(event.key === 'Home' ? min : event.key === 'End' ? max : levels[index + step] ?? active);
      }}>
      <svg onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.parentElement?.focus({ preventScroll: true });
        setHover(undefined);
        choose(pointAt(event));
      }} onPointerMove={event => {
        if (!event.isPrimary) return;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) choose(pointAt(event));
        else if (event.pointerType === 'mouse') setHover(pointAt(event));
      }} onPointerLeave={() => setHover(undefined)} role="img" aria-label={`${track.name} by source gem level, ${fmt(low)} to ${fmt(high)}; missing levels break the line`} viewBox="0 0 660 205">
        {[low, (low + high) / 2, high].filter((value, i, rows) => rows.indexOf(value) === i).map(value => <g key={value}>
          <line x1="52" x2="622" y1={y(value)} y2={y(value)} className="progression-gridline"/>
          <text x="45" y={y(value) + 4} textAnchor="end">{fmt(value)}</text>
        </g>)}
        <line className="progression-axis" x1="52" y1="174" x2="622" y2="174"/>
        {[min, Math.round((min + max) / 2), max].filter((value, i, rows) => rows.indexOf(value) === i).map(level => <text key={level} textAnchor="middle" x={x(level)} y="193">L{level}</text>)}
        {[a, b].map((level, index) => <line key={index} x1={x(level)} x2={x(level)} y1="10" y2="174" className={`progression-marker marker-${index}`}/>)}
        {segments.map((segment, index) => <g key={index}>
          <polyline fill="none" points={segment.map(row => `${x(row.level)},${y(row.value)}`).join(' ')} className="progression-series"/>
          {segment.map(row => <circle key={row.level} cx={x(row.level)} cy={y(row.value)} r={row.level === a || row.level === b ? 5 : 2.5} className="progression-point"><title>Level {row.level} · {fmt(row.value)}</title></circle>)}
        </g>)}
        {reading !== undefined && <circle className="progression-cursor" cx={x(inspect)} cy={y(reading)} r="6"/>}
      </svg>
    </div>
    <div className="progression-legend">Select A or B, then drag the chart or use the arrow keys. Gaps indicate missing values.</div>
  </div>;
}

function resourceText(values?: Record<string, number>) {
  return Object.entries(values ?? {}).map(([key, value]) => `${fmt(value)} ${key}`).join(' · ') || '—';
}

function LevelCard({ label, gem, part, level, metric }: {
  label: string; gem: SkillGem; part: ReturnType<typeof gemParts>[number]; level: number; metric?: ProgressTrack;
}) {
  const row = part.set.levels.find(entry => entry.level === level);
  const card = gemCard(gem, level, 0, part);
  return <section className="progression-level-card">
    <header><span>{label}</span><strong>Level {level}</strong></header>
    <div className="progression-level-value"><b>{fmt(metric?.values.get(level))}</b><small>{metric?.name ?? 'No numeric source track'}</small></div>
    <dl><div><dt>Costs</dt><dd>{resourceText(row?.costs)}</dd></div><div><dt>Reservation</dt><dd>{resourceText(row?.reservations)}</dd></div>
      <div><dt>Requirements</dt><dd>{card.facts.find(([name]) => name === 'Requires')?.[1] ?? (row?.requiredLevel === 0 ? 'Character level 0 in source' : '—')}</dd></div></dl>
    <details><summary>Level effect text</summary>{card.effects.length ? <ul>{card.effects.map(line => <li key={line}>{line}</li>)}</ul> : <p>Effect text unavailable.</p>}</details>
  </section>;
}

export function GemProgression({ gem, current, editing, onApply }: { gem: SkillGem; current: number; editing: boolean; onApply: (level: number) => void }) {
  const parts = useMemo(() => gemParts(gem).filter(part => part.set.levels.length), [gem]);
  const [open, setOpen] = useState(false);
  const [selectedPart, setSelectedPart] = useState(0);
  const [selectedTrack, setSelectedTrack] = useState('');
  const [a, setA] = useState(0);
  const [b, setB] = useState(0);
  const [status, setStatus] = useState('');
  const part = parts[selectedPart] ?? parts[0];
  const levels = useMemo(() => [...new Set(part?.set.levels.map(row => row.level) ?? [])].sort((x,y) => x-y), [part]);
  const tracks = useMemo(() => part ? progressionTracks(part.set) : [], [part]);
  const track = tracks.find(row => row.id === selectedTrack) ?? tracks[0];
  if (!part || !levels.length) return null;
  const levelA = levels.includes(a) ? a : levels.includes(current) ? current : levels[0];
  const natural = gem.card?.naturalMax ?? gem.maxLevel ?? levels.at(-1)!;
  const levelB = levels.includes(b) ? b : levels.includes(natural) ? natural : levels.at(-1)!;
  const changes = track ? levelChanges(track, part.set.levels) : [];
  const valueA = track?.values.get(levelA); const valueB = track?.values.get(levelB);
  const delta = valueA !== undefined && valueB !== undefined ? valueB - valueA : undefined;
  const applyLimit = gem.maxLevel ?? 40;
  const canApply = levelB >= 1 && levelB <= applyLimit;

  function copy() {
    const text = [`${gem.name} · ${part.name}`, `A: level ${levelA} · ${fmt(valueA)}`, `B: level ${levelB} · ${fmt(valueB)}`,
      `Source track: ${track?.name ?? 'Unavailable'}`, `Change: ${fmt(delta)}`, ...gemCard(gem, levelB, 0, part).facts.map(([name,value]) => `${name}: ${value}`),
      ...gemCard(gem, levelB, 0, part).effects].join('\n');
    navigator.clipboard?.writeText(text).then(() => setStatus('Copied level comparison.')).catch(() => setStatus('Clipboard unavailable. Select and copy the displayed values.'));
    if (!navigator.clipboard) setStatus('Clipboard unavailable. Select and copy the displayed values.');
  }

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button variant="ghost" size="xs" className="progression-trigger"><ChartNoAxesCombined size={15}/> Gem progression</Button></DialogTrigger>
    <DialogContent className="experiment-dialog gem-progression-dialog">
      <header className="link-studio-heading"><Artwork name={gem.name} src={gem.icon} kind={gem.kind === 'support' ? 'support' : 'skill'}/>
        <div><DialogTitle>Gem progression · {gem.name}</DialogTitle><DialogDescription>Compare recorded gem values at zero quality. Your level stays unchanged until you apply it.</DialogDescription></div></header>
      <div className="gem-progression-controls">
        <label>Skill part<Select value={String(selectedPart)} onChange={event => { setSelectedPart(Number(event.target.value)); setSelectedTrack(''); setA(0); setB(0); }}>{parts.map((entry,index) => <option key={`${entry.skill.id}:${entry.set.id}`} value={String(index)}>{entry.name}</option>)}</Select></label>
        <label>Source statistic<Select value={track?.id ?? ''} onChange={event => setSelectedTrack(event.target.value)} disabled={!tracks.length}>{!tracks.length && <option value="">No numeric statistics</option>}{tracks.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</Select></label>
        <label>Level A<Select value={String(levelA)} onChange={event => setA(Number(event.target.value))}>{levels.map(level => <option key={level} value={String(level)}>{level}</option>)}</Select></label>
        <label>Level B<Select value={String(levelB)} onChange={event => setB(Number(event.target.value))}>{levels.map(level => <option key={level} value={String(level)}>{level}</option>)}</Select></label>
      </div>
      {track ? <><div className="progression-chart-heading"><h3>{track.name}</h3><span>{track.values.size} recorded values · {changes.length} observed changes</span></div>
        {track.detail && <p className="link-studio-note">Example source effect · {track.detail}. The chart uses raw source units; rendered effect text is below.</p>}
        <ProgressChart key={selectedPart + track.id} track={track} levels={levels} a={levelA} b={levelB} onA={setA} onB={setB}/></> : <p>No numeric per-level source data for this part.</p>}
      <div className="progression-comparison"><LevelCard label="A" gem={gem} part={part} level={levelA} metric={track}/>
        <div className="progression-delta"><span>B − A</span><strong>{delta !== undefined && delta > 0 ? '+' : ''}{fmt(delta)}</strong><small>Source value change</small></div>
        <LevelCard label="B" gem={gem} part={part} level={levelB} metric={track}/></div>
      <div className="experiment-actions"><Button disabled={!canApply} onClick={() => { onApply(levelB); setOpen(false); }}>{editing ? `Apply level ${levelB} to group` : `Use level ${levelB} in gem preview`}</Button><Button variant="outline" onClick={copy}><Copy size={14}/> Copy comparison</Button><span role="status">{status}</span></div>
      <p className="link-studio-note">Applying level B keeps quality and support links unchanged. Only recorded levels are shown.</p>
      {track && <details className="progression-breakpoints" open><summary>Breakpoints · {changes.length} changes</summary>
        {changes.length ? <div className="progression-breakpoint-list">{changes.map(change => <button key={change.after} type="button" onClick={() => {setA(change.before);setB(change.after);}}><strong>L{change.before} → L{change.after}</strong><span>{fmt(change.from)} → {fmt(change.to)}{change.gap ? ' · source gap' : ''}</span></button>)}</div> : <p>No changes among the available values.</p>}
      </details>}
      <details className="progression-breakpoints"><summary>All source levels · {levels.length} rows</summary><div className="experiment-scroll"><table><thead><tr><th>Level</th><th>{track?.name ?? 'Statistic'}</th><th>Cost</th><th>Reservation</th><th>Required level</th></tr></thead><tbody>{part.set.levels.map((row: SkillLevelData) => <tr key={row.level}><th><button type="button" className="progression-level-pick" onClick={() => setB(row.level)}>L{row.level}</button></th><td>{fmt(track?.values.get(row.level))}</td><td>{resourceText(row.costs)}</td><td>{resourceText(row.reservations)}</td><td>{fmt(row.requiredLevel)}</td></tr>)}</tbody></table></div></details>
    </DialogContent>
  </Dialog>;
}
