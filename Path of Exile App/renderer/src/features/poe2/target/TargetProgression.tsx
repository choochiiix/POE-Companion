import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowRight, Milestone, ListChecks, Check, CircleAlert } from '@/components/ui/icons';
import type { Build } from '../platform';
import { openTool } from '../tools';
import { targetProgression, type ProgressionAction } from './progression-model';
import './progression.css';

const actions: Record<ProgressionAction, string> = { matched: 'Matched', acquire: 'Acquire reward', verify: 'Verify state', choice: 'Choice differs', review: 'Review conflict' };

export function TargetProgression({ current, target }: { current: Build; target: Build }) {
  const [all, setAll] = useState(false);
  const [selectedAct, setSelectedAct] = useState('');
  const result = useMemo(() => {
    try { return { plan: targetProgression(current, target) }; }
    catch (error) { return { error: error instanceof Error ? error.message : String(error) }; }
  }, [current, target]);
  if (!result.plan) return <section className="target-progression"><h3>Level and campaign route</h3><p role="status">{result.error ?? 'Progression unavailable.'}</p></section>;
  const plan = result.plan;
  const act = plan.acts.find(row => row.id === selectedAct) ?? plan.acts.find(row => row.title === plan.next?.act) ?? plan.acts[0];
  const rows = act ? all ? act.rewards : act.rewards.filter(row => row.action !== 'matched') : [];
  const currentClass = plan.before.className ?? 'Unknown class';
  const targetClass = plan.after.className ?? 'Unknown class';
  const identity = (className: string, ascendancy: string | null) => [className, ascendancy && ascendancy !== 'None' ? ascendancy : null].filter(Boolean).join(' · ');
  return <section className="target-progression" aria-label="Target level and campaign progression">
    <header className="target-progression-header"><div><h3>Level and campaign route</h3><p>Captured levels and permanent reward differences.</p></div><Button size="sm" variant="outline" type="button" onClick={() => openTool('projection')}>Level projection <ArrowRight aria-hidden="true"/></Button></header>
    <div className="target-progression-overview">
      <div className="target-progression-level-panel">
        <div className="target-progression-level-pair"><div><small>Current</small><strong>{plan.before.level ?? '—'}</strong><span>{identity(currentClass, plan.before.ascendancy)}</span><span className="target-progression-identity-note">Ascendancy: {plan.before.ascendancy ?? 'Unknown'}</span></div><ArrowRight aria-hidden="true"/><div><small>Target</small><strong>{plan.after.level ?? '—'}</strong><span>{identity(targetClass, plan.after.ascendancy)}</span><span className="target-progression-identity-note">Ascendancy: {plan.after.ascendancy ?? 'Unknown'}</span></div></div>
        <div className="target-level-scale" aria-label={`Current level ${plan.before.level ?? 'unknown'}, target level ${plan.after.level ?? 'unknown'}`}><div className="target-level-line">{plan.before.level !== null && plan.after.level !== null && <span style={{left:`${(Math.min(plan.before.level,plan.after.level)-1)/99*100}%`, width:`${Math.abs(plan.after.level-plan.before.level)/99*100}%`}}/>}</div>{[1,25,50,75,100].map(value => <span key={value} className="target-level-label" style={{left:`${(value-1)/99*100}%`}}>{value}</span>)}{plan.before.level !== null && <i className="target-level-marker" data-marker="current" style={{left:`${(plan.before.level-1)/99*100}%`}}/>}{plan.after.level !== null && <i className="target-level-marker" data-marker="target" style={{left:`${(plan.after.level-1)/99*100}%`}}/>}</div>
        <div className="target-progression-level-note"><span>{plan.levelDelta === null ? 'Level gap unknown.' : plan.levelDelta > 0 ? `${plan.levelDelta} ${plan.levelDelta === 1 ? 'level' : 'levels'} to the target snapshot.` : plan.levelDelta < 0 ? `Target captured ${Math.abs(plan.levelDelta)} ${plan.levelDelta === -1 ? 'level' : 'levels'} earlier.` : 'Captured levels match.'}</span>{plan.before.className !== null && plan.after.className !== null && plan.before.className !== plan.after.className && <span className="target-progression-warning">Different classes.</span>}{plan.before.ascendancy !== null && plan.after.ascendancy !== null && plan.before.ascendancy !== plan.after.ascendancy && <span className="target-progression-warning">Different ascendancies.</span>}</div>
      </div>
      <div className="target-progression-reward-overview"><div className="target-progression-summary"><div><strong>{plan.toAcquire}</strong><span>To acquire</span></div><div><strong>{plan.choices}</strong><span>Choice differences</span></div><div><strong>{plan.verify + plan.review}</strong><span>Needs review</span></div><div><strong>{plan.matched}</strong><span>Matched</span></div></div>
        {plan.next && <div className="target-progression-next"><div><span className="target-progression-kicker"><ListChecks aria-hidden="true"/> Next campaign step</span><strong>{plan.next.act} · {plan.next.reward.title}</strong><p>{plan.next.instruction}</p></div><Button size="sm" type="button" onClick={() => openTool('campaign')}>Campaign planner <ArrowRight aria-hidden="true"/></Button></div>}
      </div>
    </div>
    <div className="target-progression-route-header"><div><h4>Campaign route</h4><p>Recorded acquisitions, current → target.</p></div><Button type="button" size="xs" variant="outline" aria-pressed={all} onClick={() => setAll(value => !value)}>{all ? 'Outstanding only' : 'Show all rewards'}</Button></div>
    <div className="target-progression-route" role="group" aria-label="Choose campaign act">{plan.acts.map(row => <button key={row.id} type="button" className="target-progression-act-tile" aria-pressed={act?.id === row.id} onClick={() => setSelectedAct(row.id)}><span className="target-act-emblem" data-complete={row.outstanding === 0}>{row.outstanding === 0 ? <Check aria-hidden="true"/> : row.short}</span><strong>{row.title}</strong><span className="target-act-pair"><span>{row.current.present}</span><ArrowRight aria-hidden="true"/><span>{row.target.present}</span><small>/{row.target.total}</small></span><small>{row.outstanding ? `${row.outstanding} to review` : 'Recorded states match'}</small></button>)}</div>
    {act && <section className="target-progression-act-detail" aria-label={`${act.title} rewards`}><header><h4>{act.title} · permanent rewards</h4><span>{act.current.unknown} current unknown · {act.target.unknown} target unknown</span></header>{rows.length ? <div className="target-progression-reward-list">{rows.map(row => <article key={row.reward.title}><div className="target-reward-title"><strong>{row.reward.title}</strong><span data-action={row.action}>{row.action === 'matched' ? <Check aria-hidden="true"/> : row.action === 'verify' || row.action === 'review' ? <CircleAlert aria-hidden="true"/> : null}{actions[row.action]}</span></div><div className="target-progression-reward-states"><div><small>Current</small><p>{row.current}</p></div><ArrowRight aria-hidden="true"/><div><small>Target</small><p>{row.target}</p></div></div>{row.action !== 'matched' && <p className="target-reward-instruction">{row.instruction}</p>}</article>)}</div> : <p className="target-progression-empty">No outstanding recorded reward differences.</p>}</section>}
    {!plan.next && <Button type="button" size="sm" variant="outline" onClick={() => openTool('campaign')}>Review campaign planner <ArrowRight aria-hidden="true"/></Button>}
    <p className="target-progression-note">Unknown rewards need confirmation. Recorded acquisitions do not establish quest completion or build legality.</p>
  </section>;
}
