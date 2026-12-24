import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { GitFork, LockKeyhole } from '@/components/ui/icons';
import { orbName } from '../../../../../crafting-engine/poe2/workshop.ts';
import { CraftArt } from '../CurrencyPicker';
import { CraftCard } from '../WorkshopItem';
import { rarityLabel, type Library, type SessionState } from '../workshop-model';
import {
  branchCosts, liveBranchCount, MAX_BENCH_BRANCHES, MAX_BRANCH_NAME,
  MAX_CHECKPOINTS, type BranchCheckpoint,
} from './branch-model';
import { HistoryDiff, RouteDiff } from './branch-comparison';
import './branch-bench.css';

interface Props {
  current: SessionState;
  sessions: readonly SessionState[];
  library: Library;
  checkpoints: readonly BranchCheckpoint[];
  checkpointId: string;
  onSelectCheckpoint: (id: string) => void;
  onFreeze: (name: string, step: number) => void;
  onBranch: (id: string, name: string) => void;
  onResume: (session: SessionState) => void;
}

const number = (value: number) => new Intl.NumberFormat().format(value);

function ItemColumn({ row, baseline, library, active, onResume }: {
  row: SessionState;
  baseline: BranchCheckpoint;
  library: Library;
  active: boolean;
  onResume: (session: SessionState) => void;
}) {
  const frozen = row.id === baseline.id;
  const { session } = row;
  const costs = branchCosts(baseline, row);
  const total = Object.values(session.spentById).reduce((sum, value) => sum + value, 0);
  const extra = Object.values(costs.costs).reduce((sum, value) => sum + value, 0);
  return <div className="bb-column">
    <header>
      <div><small>{frozen ? 'Frozen checkpoint' : active ? 'Current Workshop session' : 'Independent branch'}</small>
        <h3>{row.label}</h3></div>
      {frozen ? <LockKeyhole size={17} aria-label="Frozen checkpoint"/> :
        <Button size="sm" variant={active ? 'secondary' : 'outline'} onClick={() => onResume(row)}>
          {active ? 'Return to Workshop' : 'Resume branch'}
        </Button>}
    </header>
    <div className="bb-facts">
      <span>Step <b>{number(session.step)}</b></span><span>Total spend <b>{number(total)}</b></span>
      {!frozen && costs.commonPoint && <span>Since checkpoint <b>{number(extra)}</b></span>}
      {session.item.pending && <span>Well decision pending</span>}
      {session.item.forgemark && <span>Forgemark pending</span>}
      {session.item.siphon?.stage === 'incubating' && <span>Siphoner incubating</span>}
    </div>
    <small>{session.activeOmens.length ? 'Armed: ' + session.activeOmens.join(' · ') : 'No Omens armed'}</small>
    {!costs.commonPoint && <p className="bb-notice">History moved before or diverged from this checkpoint. Showing total spending.</p>}
    {session.item.special?.destroyed ? <p className="bb-notice">Item destroyed by an action in this branch.</p>
      : <CraftCard engine={session.engine} item={session.item}/>}
    <div className="bb-costs">
      <h4>{frozen ? 'Inherited materials' : costs.commonPoint ? 'Additional materials' : 'Total materials'}</h4>
      {Object.entries(frozen ? session.spentById : costs.costs).map(([id, amount]) => <span key={id}>
        <CraftArt entry={library.get(id)} size={21}/><span>{library.get(id)?.name ?? orbName(id)}</span><b>×{number(amount)}</b>
      </span>)}
      {!Object.keys(frozen ? session.spentById : costs.costs).length && <small>No recorded currency spent.</small>}
    </div>
  </div>;
}

export function BranchBench({ current, sessions, library, checkpoints, checkpointId, onSelectCheckpoint, onFreeze, onBranch, onResume }: Props) {
  const [name, setName] = useState('');
  const [step, setStep] = useState(String(current.session.step));
  const [branchName, setBranchName] = useState('');
  const [leftId, setLeft] = useState('');
  const [rightId, setRight] = useState('');
  const [compareMode, setCompareMode] = useState<'routes' | 'history'>('history');
  const checkpoint = checkpoints.find(row => row.id === checkpointId) ?? checkpoints.at(-1);
  const branches = checkpoint?.branchIds.flatMap(id => sessions.filter(s => s.id === id)) ?? [];
  const compareRows = checkpoint ? [checkpoint.baseline, ...branches] : [];
  const left = compareRows.find(row => row.id === leftId) ?? checkpoint?.baseline;
  const right = compareRows.find(row => row.id === rightId && row.id !== left?.id)
    ?? branches.find(row => row.id === current.id && row.id !== left?.id)
    ?? compareRows.find(row => row.id !== left?.id);
  const activeCount = liveBranchCount(checkpoints, sessions);
  const stepValue = Number(step);
  const canFreeze = checkpoints.length < MAX_CHECKPOINTS && step !== '' && Number.isInteger(stepValue) &&
    stepValue >= 0 && stepValue <= current.session.step;

  return <section className="branch-bench" aria-label="Crafting branch bench">
    <section className="bb-freeze">
      <div><small>Current Workshop</small><h3>{current.label}</h3>
        <span>{current.session.item.base.name} · {rarityLabel[current.session.item.rarity]} · Step {current.session.step}</span>
      </div>
      <p>Freeze an exact moment, then open named routes from the same item, history, armed Omens and random stream. Each branch is a separate Workshop tab.</p>
      <div className="bb-form">
        <label>Checkpoint name<Input maxLength={MAX_BRANCH_NAME} value={name} placeholder={'Checkpoint ' + (checkpoints.length + 1)}
          onChange={e => setName(e.target.value)}/></label>
        <label>Freeze at step<Input type="number" min={0} max={current.session.step} value={step} onChange={e => setStep(e.target.value)}/></label>
        <Button disabled={!canFreeze} onClick={() => {
          onFreeze(name.trim() || 'Checkpoint ' + (checkpoints.length + 1), stepValue); setName(''); setLeft(''); setRight(''); setCompareMode('routes');
        }}><LockKeyhole/>Freeze checkpoint</Button>
      </div>
      <small>{checkpoints.length} / {MAX_CHECKPOINTS} frozen checkpoints · {activeCount} / {MAX_BENCH_BRANCHES} live bench branches. Kept for this Workshop session.</small>
    </section>
    <div className="bb-routes" role="group" aria-label="Comparison mode">
      <Button size="sm" variant={compareMode === 'history' ? 'secondary' : 'outline'} onClick={() => setCompareMode('history')}>Current branch history</Button>
      <Button size="sm" disabled={!checkpoint} variant={compareMode === 'routes' ? 'secondary' : 'outline'} onClick={() => setCompareMode('routes')}>Frozen routes</Button>
    </div>
    {compareMode === 'history' && <HistoryDiff key={current.id} current={current} library={library} onFreezeStep={value => setStep(String(value))}/>}
    {checkpoint ? <>
      <section className="bb-freeze bb-selected">
        <label>Frozen checkpoint<SpringSelect aria-label="Frozen checkpoint" value={checkpoint.id} onChange={e => {
          onSelectCheckpoint(e.target.value); setLeft(''); setRight(''); setBranchName('');
        }}>{checkpoints.map(row =>
          <option key={row.id} value={row.id}>{row.label + ' · step ' + row.baseline.session.step}</option>
        )}</SpringSelect></label>
        <div className="bb-meta"><LockKeyhole size={15}/><span>{checkpoint.sourceLabel} · seed {checkpoint.baseline.seed} · step {checkpoint.baseline.session.step}</span></div>
        <div className="bb-form bb-route">
          <label>New route name<Input maxLength={MAX_BRANCH_NAME} value={branchName} placeholder={'Route ' + (branches.length + 1)}
            onChange={e => setBranchName(e.target.value)}/></label>
          <Button disabled={activeCount >= MAX_BENCH_BRANCHES} onClick={() =>
            onBranch(checkpoint.id, branchName.trim() || 'Route ' + (branches.length + 1))
          }><GitFork/>Open new route</Button>
        </div>
        {activeCount >= MAX_BENCH_BRANCHES && <small>Branch limit reached. Close a finished route using the Workshop's existing Clear item action.</small>}
        <div className="bb-routes">
          {branches.map(row => <Button key={row.id} variant={row.id === current.id ? 'secondary' : 'outline'} size="sm" onClick={() => onResume(row)}>
            <span>{row.label}</span><small>Step {row.session.step}</small></Button>)}
          {!branches.length && <small>No routes yet. Open one to try a different crafting path.</small>}
        </div>
      </section>
      {compareMode === 'routes' && <section className="bb-comparison">
        <div className="bb-compare-head"><h3>Compare outcomes</h3><small>Recorded amounts include inherited history and any route changes.</small></div>
        <div className="bb-columns">
          <label>First comparison<SpringSelect aria-label="First comparison" value={left?.id ?? ''} onChange={e => setLeft(e.target.value)}>
            {compareRows.map(row => <option key={row.id} value={row.id}>{row.label + (row.id === checkpoint.id ? ' · Frozen' : '')}</option>)}
          </SpringSelect></label>
          {right ? <label>Second comparison<SpringSelect aria-label="Second comparison" value={right.id} onChange={e => setRight(e.target.value)}>
            {compareRows.filter(row => row.id !== left?.id).map(row => <option key={row.id} value={row.id}>{row.label + (row.id === checkpoint.id ? ' · Frozen' : '')}</option>)}
          </SpringSelect></label> : <div className="bb-empty">Create a route to compare it with the checkpoint.</div>}
          {left && <ItemColumn row={left} baseline={checkpoint} library={library} active={left.id === current.id} onResume={onResume}/>}
          {right && <ItemColumn row={right} baseline={checkpoint} library={library} active={right.id === current.id} onResume={onResume}/>}
        </div>
        {left && right && <RouteDiff left={left} right={right} library={library}/>}
      </section>}
    </> : <p className="bb-empty">Freeze a checkpoint to begin a side-by-side crafting experiment.</p>}
  </section>;
}
