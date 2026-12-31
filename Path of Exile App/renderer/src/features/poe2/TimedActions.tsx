import { useMemo, useState } from 'react';
import { evaluateTimedActionWindow } from '../../../../calculation-engine/poe2/action-window.ts';
import { Input } from '@/components/ui/input';
import { timedActionFacts, type TimedActionEvaluation } from './timed-action-facts.ts';

const show = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 });

export function TimedActions({ evaluation }: { evaluation: TimedActionEvaluation }) {
  const facts = useMemo(() => timedActionFacts(evaluation), [evaluation]);
  const [windowSeconds, setWindowSeconds] = useState('4');
  const [manualMana, setStartingMana] = useState<string>();
  const [manaPerSecond, setManaPerSecond] = useState('0');
  if (facts.status === 'blocked') return <section className="poe2-calc-breakdown" data-testid="timed-actions-window">
    <h3>Resource-limited action window</h3>
    <p>This result is unavailable for the current evaluation.</p>
    <ul>{facts.reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul>
    {evaluation.context.skillId?.endsWith('/SkillGemSpark') &&
      <p>Spark projectile contact and repeat timing remain unresolved, so the engine does not count extra hits.</p>}
  </section>;

  const startingMana = manualMana ?? String(facts.manaCapacity);
  const seconds = Number(windowSeconds);
  const start = Number(startingMana);
  const recovery = Number(manaPerSecond);
  const validScenario = windowSeconds.trim() !== '' && startingMana.trim() !== '' && manaPerSecond.trim() !== '' &&
    Number.isFinite(seconds) && seconds >= 0.1 && seconds <= 120 && Number.isFinite(start) &&
    start >= 0 && start <= facts.manaCapacity && Number.isFinite(recovery) && recovery >= 0 && recovery <= 10_000;
  const result = validScenario ? evaluateTimedActionWindow({ windowMs: seconds * 1000,
    intervalMs: facts.intervalMs, manaCapacity: facts.manaCapacity, startingMana: start,
    releaseDelayMs: facts.releaseDelayMs, manaPerSecond: recovery,
    manaCost: facts.manaCost, damagePerAction: facts.damagePerAction,
    actor: 'player', target: 'selected target', action: facts.skillName, part: evaluation.context.skillPart?.toString() ?? '1',
    cause: 'one selected skill activation' }) : undefined;

  return <section className="poe2-calc-breakdown" data-testid="timed-actions-window" aria-label="Resource-limited action window">
    <h3>Resource-limited action window · {facts.skillName}</h3>
    <p>Action starts are scheduled every {show(facts.intervalMs)} ms in the half-open window
      {' '}[0, {validScenario ? show(seconds * 1000) : '…'} ms). Payment occurs at start. Release and impact occur
      after {show(facts.releaseDelayMs)} ms. An action still casting at the endpoint is paid but adds no window damage.
      {' '}At equal times, a previous cast lands before the next start.</p>
    <p>Build values · {show(facts.damagePerAction)} damage per use ({facts.hitsPerUse} verified hit{facts.hitsPerUse === 1 ? '' : 's'} on one target)
      {' '}· {show(facts.manaCost)} upfront Mana · {show(facts.manaCapacity)} maximum Mana.</p>
    <div className="poe2-calc-scenario">
      <label>Window (seconds)<Input aria-label="Action window seconds" data-testid="action-window-seconds"
        type="number" min="0.1" max="120" step="0.1" value={windowSeconds}
        onChange={event => setWindowSeconds(event.target.value)} /></label>
      <label>Starting Mana<Input aria-label="Action window starting Mana" data-testid="action-window-starting-mana"
        type="number" min="0" max={facts.manaCapacity} step="1" value={startingMana}
        onChange={event => setStartingMana(event.target.value)} /></label>
      <label>Scenario Mana recovery / second<Input aria-label="Action window Mana recovery per second"
        data-testid="action-window-mana-recovery" type="number" min="0" max="10000" step="0.1"
        value={manaPerSecond} onChange={event => setManaPerSecond(event.target.value)} /></label>
    </div>
    {result ? <>
      <p role="status" data-testid="action-window-summary">
        {result.paidUses} paid start{result.paidUses === 1 ? '' : 's'} · {result.completedUses} completed use{result.completedUses === 1 ? '' : 's'}
        {result.unfinishedUses ? ` · ${result.unfinishedUses} still casting at the endpoint` : ''}
        {' '}· {result.unaffordableUses} unaffordable attempt{result.unaffordableUses === 1 ? '' : 's'}
        {result.firstUnaffordableAtMs === null ? '' : ` · first blocked at ${show(result.firstUnaffordableAtMs)} ms`}
        {' '}· {show(result.damage)} damage · {show(result.averagePerSecond)}/s window average · {show(result.finalMana)} Mana remaining
      </p>
      <details>
        <summary>Timeline · {result.events.length} ordered events</summary>
        <ol data-testid="action-window-timeline">
          {result.events.map(event => <li key={event.sequence}>
            {show(event.timeMs)} ms · {event.phase === 'payment' && event.outcome === 'unaffordable' ? 'payment blocked' : event.phase}
            {event.phase === 'payment' && ` · ${event.mana === undefined ? 'Unknown' : show(event.mana)} Mana after payment`}
            {event.phase === 'impact' && ` · ${event.damage === undefined ? 'Unknown' : show(event.damage)} damage`}
            {` · ${event.actor} → ${event.target} · ${event.action} part ${event.part} · ${event.cause}`}
          </li>)}
        </ol>
      </details>
      <ul>{facts.limitations.map(row => <li key={row}>{row}</li>)}</ul>
    </> : <p role="status">Enter a window from 0.1 to 120 seconds, starting Mana within the evaluated pool, and nonnegative recovery.</p>}
  </section>;
}
