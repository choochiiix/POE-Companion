import { useEffect, useState, useSyncExternalStore } from 'react';
import { Clock3, Coins, ListChecks, ScanSearch, Swords, Timer, Zap, Pin, CloseIcon, Milestone, BookMarked } from '@/components/ui/icons';
import { Debrief } from './Debrief';
import { DeathLog } from './DeathLog';
import { XPTracker } from './XPTracker';
import { ChartNoAxesCombined } from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { useTool } from '../tools';
import type { Props } from '../platform';
import { RunClock } from './RunClock';
import { SessionBoard } from './SessionBoard';
import { Rotation } from './Rotation';
import { DropCheck } from './DropCheck';
import { LootTally } from './LootTally';
import { clockElapsed, readClockSnapshot, subscribeClock, updateClock } from './run-clock-store';
import { formatClock, splitClock } from './run-clock-model';
import './play.css';

const desks = [
  ['play', 'Run clock', Timer, RunClock],
  ['session', 'Session board', ListChecks, SessionBoard],
  ['loot', 'Loot tally', Coins, LootTally],
  ['triage', 'Drop check', ScanSearch, DropCheck],
  ['rotation', 'Rotation', Zap, Rotation],
  ['xp', 'XP pace', ChartNoAxesCombined, XPTracker],
  ['debrief', 'Debrief', BookMarked, Debrief],
] as const;
type Desk = typeof desks[number][0];

function MiniClock({ show }: { show: () => void }) {
  const { store: {run}, warning } = useSyncExternalStore(subscribeClock, readClockSnapshot);
  const [, tick] = useState(0);
  const [issue, setIssue] = useState('');
  useEffect(() => {
    if (run.status !== 'running') return;
    const timer = window.setInterval(() => tick(t => t + 1), 500);
    return () => window.clearInterval(timer);
  }, [run.status]);
  const active = run.status === 'running' || run.status === 'paused';
  if (!active && !issue && !warning) return null;
  return <aside className="play-mini-clock" data-state={run.status} aria-label="Run status">
    <button className="play-mini-clock-summary" type="button" onClick={show}>
      <Clock3 size={15} aria-hidden="true"/>
      <span className="play-mini-clock-copy"><small>Run clock</small><strong>{active
        ? formatClock(clockElapsed(run),false)
        : 'No active run'}</strong></span>
      {active && <small className="play-mini-clock-stage">{run.status === 'paused' ? 'Paused · ' : 'Running · '}{run.labels[run.splits.length]}</small>}
    </button>
    {run.status === 'running' && <Button variant="outline" size="sm" onClick={() => {
      try { updateClock((value,time,now) => splitClock(value,time,now)); setIssue(''); }
      catch (error) { setIssue(String(error)); }
    }}><Milestone size={14}/> {run.splits.length + 1 === run.labels.length ? 'Finish run' : 'Split'}</Button>}
    {(issue || warning) && <small className="play-mini-clock-notice" role="status">{issue || warning}</small>}
  </aside>;
}

function Pane({ id, visible, pinned }: { id: Desk; visible: boolean; pinned: boolean }) {
  const [visited, visit] = useState(visible);
  if (visible && !visited) visit(true);
  if (!visible && (!visited || id === 'debrief')) return null;
  const View = desks.find(([key]) => key === id)![3];
  return <div hidden={!visible} data-desk={id} style={{ order: pinned ? 2 : 1 }}><View/></div>;
}

export default function Play({active}: Props) {
  const [current, select] = useState<Desk>('play');
  const [side, pin] = useState<Desk>();
  function open(id: Desk) {
    if (id === side) pin(current);
    select(id);
  }
  useTool('play', () => open('play'));
  useTool('session', () => open('session'));
  useTool('loot', () => open('loot'));
  useTool('triage', () => open('triage'));
  useTool('rotation', () => open('rotation'));
  useTool('debrief', () => open('debrief'));
  useTool('xp', () => open('xp'));
  return <section className="play-desk" data-pinned={side}>
    <header>
      <h1><Swords size={23}/>Play Mode</h1>
      {active && current !== 'play' && <MiniClock show={() => open('play')}/>}
      <span className="play-desk-hint"><kbd>Shift</kbd> + click to pin {side ? 'or unpin' : 'a tool'}</span>
    </header>
    <nav className="play-tabs" aria-label="Session tools">{desks.map(([id, title, Icon]) => <div key={id} data-on={current === id} data-side={side === id}>
      <button aria-pressed={current === id} onClick={e => {
        if (e.shiftKey && id !== current) pin(side === id ? undefined : id);
        else open(id);
      }}><Icon size={17}/>{title}</button>
      {current !== id && <button title={side === id ? 'Unpin' : 'Pin alongside'} aria-label={(side === id ? 'Unpin ' : 'Pin ') + title}
        onClick={() => pin(side === id ? undefined : id)}>{side === id ? <CloseIcon size={14}/> : <Pin size={12}/>}</button>}
    </div>)}</nav>
    <nav className="play-picker" aria-label="Session tools">
      <label>Active tool
        <SpringSelect aria-label="Active session tool" value={current}
          onChange={event => open(event.target.value as Desk)}>
          {desks.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </SpringSelect>
      </label>
      <label>Pinned below
        <SpringSelect aria-label="Pinned session tool" value={side ?? ''}
          onChange={event => pin(event.target.value ? event.target.value as Desk : undefined)}>
          <option value="">None</option>
          {desks.filter(([id]) => id !== current).map(([id, title]) =>
            <option key={id} value={id}>{title}</option>)}
        </SpringSelect>
      </label>
    </nav>
    <DeathLog/>
    <div className="play-decks" data-dual={!!side}>
      {desks.map(([id]) => <Pane key={id} id={id} pinned={id === side} visible={id === current || id === side}/>)}
    </div>
  </section>;
}
