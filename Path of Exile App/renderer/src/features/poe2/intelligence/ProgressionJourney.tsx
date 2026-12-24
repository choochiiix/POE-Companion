import { useEffect, type RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, ArrowRight } from '@/components/ui/icons';
import { journeyStep, journeySummary } from './progression-journey';
import type { progressionPlan } from './progression';

type Stage = ReturnType<typeof progressionPlan>[number];

function change(value: number | null) {
  if (value === null) return 'Unavailable';
  return `${value > 0 ? '+' : ''}${value}`;
}

export function ProgressionJourney({ plan, activeIndex, stageKey, playing, setPlaying, selectIndex, timelineRef }: {
  plan: Stage[]; activeIndex: number; stageKey: (stage: Stage) => string; playing: boolean;
  setPlaying: (value: boolean) => void; selectIndex: (index: number, playback?: boolean) => void; timelineRef: RefObject<HTMLOListElement | null>;
}) {
  const active = plan[activeIndex];
  const previous = plan[activeIndex - 1];
  const nextIndex = journeyStep(activeIndex, plan.length, 1);
  const previousIndex = journeyStep(activeIndex, plan.length, -1);
  const summary = active ? journeySummary(active, previous) : null;
  useEffect(() => {
    if (!playing) return;
    if (nextIndex === null) { setPlaying(false); return; }
    const timer = window.setTimeout(() => {
      if (document.hidden || !timelineRef.current?.offsetParent) { setPlaying(false); return; }
      selectIndex(nextIndex, true);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [playing, nextIndex, selectIndex, setPlaying, timelineRef]);
  useEffect(() => {
    const timeline = timelineRef.current;
    const row = timeline?.children[activeIndex] as HTMLElement | undefined;
    if (!timeline || !row || !timeline.offsetParent) return;
    const outer = timeline.getBoundingClientRect(), inner = row.getBoundingClientRect();
    const shift = inner.left < outer.left ? inner.left - outer.left - 6 : inner.right > outer.right ? inner.right - outer.right + 6 : 0;
    if (shift) timeline.scrollBy({ left: shift, behavior: 'auto' });
  }, [activeIndex, timelineRef]);
  if (!active) return null;
  const play = () => {
    if (playing) { setPlaying(false); return; }
    if (nextIndex === null && plan.length > 1) selectIndex(0, true);
    setPlaying(true);
  };
  return <section className="progression-journey" aria-label="Milestone journey playback">
    <header className="progression-journey-header"><div><h4>Build journey</h4><p className="progression-muted" role="status" aria-live="polite">Stage {activeIndex + 1} of {plan.length} · {active.milestone.name}</p></div><div className="progression-journey-controls"><Button type="button" size="sm" variant="outline" aria-label="Previous milestone" disabled={previousIndex === null} onClick={() => { if (previousIndex !== null) selectIndex(previousIndex); }}><ChevronLeft aria-hidden="true"/> Previous</Button><Button type="button" size="sm" aria-pressed={playing} disabled={plan.length < 2} onClick={play}>{playing ? 'Pause journey' : nextIndex === null ? 'Play from start' : 'Play journey'}</Button><Button type="button" size="sm" variant="outline" aria-label="Next milestone" disabled={nextIndex === null} onClick={() => { if (nextIndex !== null) selectIndex(nextIndex); }}>Next <ChevronRight aria-hidden="true"/></Button></div></header>
    <ol ref={timelineRef} className="progression-timeline progression-joined-timeline" aria-label="Milestones in saved order">{plan.map((stage, index) => <li key={stageKey(stage)} tabIndex={-1} data-passed={index < activeIndex}><button type="button" className="progression-station" aria-pressed={index === activeIndex} onClick={() => selectIndex(index)}><span className="progression-station-level">{stage.milestone.level}</span><strong>{stage.milestone.name}</strong><small>Captured level {stage.capture.level ?? 'unknown'}</small><small>{stage.completed === stage.tasks.length ? 'Complete' : `${stage.completed}/${stage.tasks.length} steps`}</small><progress aria-label={`${stage.milestone.name} completion`} max={stage.tasks.length} value={stage.completed}/></button></li>)}</ol>
    {summary && previous ? <div className="progression-journey-changes"><header><div><span className="progression-kicker">Transition</span><strong>{previous.milestone.name} <ArrowRight aria-hidden="true"/> {active.milestone.name}</strong></div><span className="progression-muted">Captured level {previous.capture.level ?? 'unknown'} → {active.capture.level ?? 'unknown'} · target {change(summary.targetLevel)}</span></header><div className="progression-journey-stats"><div><small>Captured levels</small><strong>{change(summary.level)}</strong></div><div><small>Equipment slots</small><strong>{summary.gearPartial ? `${summary.gear} known` : summary.gear}</strong></div><div><small>Passive allocations</small><strong>{summary.passives ? `+${summary.passives.added} / −${summary.passives.removed}` : 'Unavailable'}</strong>{summary.passives && summary.passives.changes > 0 && <small>{summary.passives.changes} options changed</small>}</div><div><small>Gem groups</small><strong>{summary.gems ? `${summary.gems.changed} changed` : 'Unavailable'}</strong>{summary.gems && <small>{summary.gems.incoming} incoming · {summary.gems.outgoing} outgoing (unmatched)</small>}</div><div><small>Campaign records</small><strong>{summary.campaign ?? 'Unavailable'}</strong><small>Reward states changed</small></div></div><p className="progression-muted">Recorded snapshot changes. Open the comparison in this milestone for the captured details and gated metrics.</p></div> : <div className="progression-journey-changes"><span className="progression-kicker">Starting snapshot</span><strong>{active.milestone.name} · captured level {active.capture.level ?? 'unknown'}</strong><p className="progression-muted">Later snapshots show the gear, passive, gem and campaign changes from the preceding milestone.</p></div>}
  </section>;
}
