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
  const result = useMemo(() => {
    try { return { plan: targetProgression(current, target) }; }
    catch (error) { return { error: error instanceof Error ? error.message : String(error) }; }
  }, [current, target]);
  if (!result.plan) return <section className="target-progression"><h3>Level and campaign route</h3><p role="status">{result.error ?? 'Progression unavailable.'}</p></section>;
  const plan = result.plan;
  const identityRows = [
    { label: 'Level', current: plan.before.level, target: plan.after.level },
    { label: 'Class', current: plan.before.className, target: plan.after.className },
    { label: 'Ascendancy', current: plan.before.ascendancy, target: plan.after.ascendancy },
  ];
  return <section className="target-progression" aria-label="Target level and campaign progression">
    <header className="target-progression-header"><div><span className="target-progression-kicker"><Milestone aria-hidden="true"/> Progression</span><h3>Level and campaign route</h3><p>Compare captured character levels and modeled permanent reward states.</p></div><Button size="sm" variant="outline" type="button" onClick={() => openTool('projection')}>Open level projection <ArrowRight aria-hidden="true"/></Button></header>
    <div className="target-progression-identity"><div className="target-progression-identity-head"><span>Character</span><span>Current</span><span>Target</span></div>{identityRows.map(row => <div key={row.label}><span>{row.label}</span><strong>{row.current ?? 'Unknown'}</strong><strong className={row.target !== null && row.current !== null && row.current !== row.target ? 'target-progression-changed' : ''}>{row.target ?? 'Unknown'}</strong></div>)}</div>
    <div className="target-progression-level-note"><span>{plan.levelDelta === null ? 'Captured level gap unavailable.' : plan.levelDelta > 0 ? `${plan.levelDelta} ${plan.levelDelta === 1 ? 'level' : 'levels'} to the target snapshot.` : plan.levelDelta < 0 ? `The target was captured ${Math.abs(plan.levelDelta)} ${plan.levelDelta === -1 ? 'level' : 'levels'} earlier.` : 'Current and target captured levels match.'}</span>{plan.before.className !== null && plan.after.className !== null && plan.before.className !== plan.after.className && <span className="target-progression-warning">Classes differ. Review the target identity.</span>}{plan.before.ascendancy !== null && plan.after.ascendancy !== null && plan.before.ascendancy !== plan.after.ascendancy && <span className="target-progression-warning">Ascendancy differs. Review the target choice.</span>}</div>
    <div className="target-progression-summary"><div><strong>{plan.toAcquire}</strong><span>To acquire</span></div><div><strong>{plan.choices}</strong><span>Choice differences</span></div><div><strong>{plan.verify + plan.review}</strong><span>Needs review</span></div><div><strong>{plan.matched}</strong><span>Matched</span></div></div>
    {plan.next && <div className="target-progression-next"><div><span className="target-progression-kicker"><ListChecks aria-hidden="true"/> Next campaign step</span><strong>{plan.next.act} · {plan.next.reward.title}</strong><p>{plan.next.instruction}</p></div><Button size="sm" type="button" onClick={() => openTool('campaign')}>Open campaign planner <ArrowRight aria-hidden="true"/></Button></div>}
    <div className="target-progression-route-header"><div><h4>Permanent rewards by act</h4><p>Acquired counts reflect recorded rewards, including exclusive choices as one reward.</p></div><Button type="button" size="xs" variant="outline" aria-pressed={all} onClick={() => setAll(value => !value)}>{all ? 'Show outstanding only' : 'Show all rewards'}</Button></div>
    <div className="target-progression-act-list">{plan.acts.map(act => {
      const rows = all ? act.rewards : act.rewards.filter(row => row.action !== 'matched');
      return <details key={act.id} open={plan.next?.act === act.title || undefined}><summary><span><strong>{act.title}</strong><small>{act.outstanding ? `${act.outstanding} to review` : 'Recorded states match'}</small></span><span className="target-progression-act-count"><span>{act.current.present}/{act.current.total} <small>current</small></span><ArrowRight aria-hidden="true"/><span>{act.target.present}/{act.target.total} <small>target</small></span></span></summary>
        {rows.length ? <div className="target-progression-reward-list">{rows.map(row => <article key={row.reward.title}><header><strong>{row.reward.title}</strong><span data-action={row.action}>{row.action === 'matched' ? <Check aria-hidden="true"/> : row.action === 'verify' || row.action === 'review' ? <CircleAlert aria-hidden="true"/> : null}{actions[row.action]}</span></header><div className="target-progression-reward-states"><div><small>Current</small><p>{row.current}</p></div><ArrowRight aria-hidden="true"/><div><small>Target</small><p>{row.target}</p></div></div>{row.action !== 'matched' && <p>{row.instruction}</p>}</article>)}</div> : <p className="target-progression-empty">No outstanding recorded reward differences.</p>}
      </details>;
    })}</div>
    {!plan.next && <Button type="button" size="sm" variant="outline" onClick={() => openTool('campaign')}>Review campaign planner <ArrowRight aria-hidden="true"/></Button>}
    <p className="target-progression-note">Unknown rewards remain unresolved. Act rewards do not establish quest completion, and different captured levels do not establish build legality.</p>
  </section>;
}
