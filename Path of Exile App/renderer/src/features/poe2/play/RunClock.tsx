import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowDownToLine, ArrowRight, Copy, Gauge, Milestone, RotateCcw, RouteIcon, Star, Undo2 } from '@/components/ui/icons';
import { campaignSplits, changeRoute, clockRows, endgameSplits, formatClock, formatDelta, pauseClock, personalBest, resetClock, routeKey, runCsv, runSummary, splitClock, startClock, undoSplit, type ClockStore } from './run-clock-model';
import { clockElapsed, readClockSnapshot, subscribeClock, updateClock } from './run-clock-store';
import { RunJournal } from './RunJournal';
import './run-clock.css';

const statusLabel = { idle:'Ready',running:'Running',paused:'Paused',finished:'Finished' } as const;

export function RunClock() {
  const { store, warning } = useSyncExternalStore(subscribeClock, readClockSnapshot);
  const { run } = store;
  const [tick, setTick] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [routeText, setRouteText] = useState(run.labels.join('\n'));
  const [copyFallback, setCopyFallback] = useState('');
  const labelsKey = routeKey(run.labels);
  useEffect(() => { setRouteText(run.labels.join('\n')); }, [labelsKey]);
  useEffect(() => {
    if (run.status !== 'running') return;
    const timer = window.setInterval(() => setTick(value => value + 1), 100);
    return () => window.clearInterval(timer);
  }, [run.status]);
  // The clock store supplies the elapsed time from a monotonic anchor; tick just requests a render.
  void tick;
  const elapsed = clockElapsed(run);
  const pb = personalBest(store);
  const reference = run.reference ?? (run.status === 'idle' ? pb : undefined);
  const rows = clockRows(reference ? { ...run, reference } : run);
  const finished = run.status === 'finished';
  const activeIndex = run.splits.length;
  const next = run.labels[activeIndex];
  const currentSegment = elapsed - (run.splits.at(-1) ?? 0);
  const lastDelta = activeIndex > 0 ? rows[activeIndex - 1]?.delta : undefined;
  const newRecord = finished && (!run.reference || run.elapsed < run.reference.time);
  const execute = (update: (store:ClockStore, elapsed:number, now:number)=>ClockStore, done?:string) => {
    try { updateClock(update); setFeedback(done ?? ''); setCopyFallback(''); return true; }
    catch (error) { setFeedback(error instanceof Error ? error.message : 'Could not update the clock.'); return false; }
  };
  function exportCsv() {
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([runCsv(run)], {type:'text/csv;charset=utf-8'}));
    link.href = url;
    link.download = 'poe2-run-splits.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFeedback('Run splits downloaded.');
  }
  async function copySummary() {
    const summary = runSummary(run,elapsed);
    setCopyFallback('');
    try { await navigator.clipboard.writeText(summary); setFeedback('Run summary copied.'); }
    catch { setCopyFallback(summary); setFeedback('Clipboard unavailable. Select the summary below to copy.'); }
  }
  return <section className="run-clock" aria-label="Run clock">
    <header className="run-clock-header"><div><span className="run-clock-kicker"><Gauge aria-hidden="true"/> Run clock</span><h2>Speedrun splits</h2><p>Track your campaign route or create your own splits.</p></div><span className="run-clock-state" data-state={run.status}><i/>{statusLabel[run.status]}</span></header>
    <div className="run-clock-board">
      <div className="run-clock-time"><small>Total elapsed</small><strong aria-label={`Elapsed ${formatClock(elapsed,false)}`}>{formatClock(elapsed).slice(0,-2)}<span>{formatClock(elapsed).slice(-2)}</span></strong></div>
      <div className="run-clock-comparison"><div><small>Personal best · this route</small><strong>{pb ? formatClock(pb.time) : '—'}</strong></div><div><small>{finished ? 'Final delta' : 'Last split vs PB'}</small><strong className={lastDelta === undefined ? '' : lastDelta < 0 ? 'run-clock-ahead' : lastDelta > 0 ? 'run-clock-behind' : ''}>{lastDelta === undefined ? '—' : formatDelta(lastDelta)}</strong></div></div>
      <div className="run-clock-stage"><div><span>{finished ? 'Route completed' : `Split ${activeIndex + 1} of ${run.labels.length}`}</span><strong>{finished ? 'Finish' : next}</strong></div><div><span>Current segment</span><strong>{finished ? formatClock(rows.at(-1)?.segment ?? 0) : formatClock(currentSegment)}</strong></div></div>
      <div className="run-clock-progress" role="img" aria-label={`${run.splits.length} of ${run.labels.length} splits complete`}>{run.labels.map((label,index) => <span key={index} title={label} data-state={index < activeIndex ? 'complete' : index === activeIndex ? 'active' : 'upcoming'}/>)}</div>
      {newRecord && <div className="run-clock-record" role="status"><Star aria-hidden="true"/> {run.reference ? 'New personal best' : 'First recorded best for this route'}</div>}
    </div>
    <div className="run-clock-actions">
      {run.status === 'idle' && <Button size="sm" type="button" onClick={() => execute((value,_elapsed,now) => startClock(value,now))}>Start run <ArrowRight aria-hidden="true"/></Button>}
      {run.status === 'running' && <><Button size="sm" type="button" onClick={() => execute((value,time,now) => splitClock(value,time,now))}><Milestone aria-hidden="true"/> {activeIndex + 1 === run.labels.length ? 'Finish run' : 'Lap / split'}</Button><Button size="sm" variant="outline" type="button" onClick={() => execute((value,time) => pauseClock(value,time))}>Pause</Button></>}
      {run.status === 'paused' && <Button size="sm" type="button" onClick={() => execute((value,_elapsed,now) => startClock(value,now))}>Resume <ArrowRight aria-hidden="true"/></Button>}
      {finished && <Button size="sm" type="button" onClick={() => execute(resetClock,'Fresh run ready. Personal best retained.')}>Fresh run <ArrowRight aria-hidden="true"/></Button>}
      <Button size="sm" variant="outline" type="button" disabled={!run.splits.length} onClick={() => execute((value,time,now) => undoSplit(value,time,now),'Last split undone.') }><Undo2 aria-hidden="true"/> Undo split</Button>
      <Button size="sm" variant="ghost" type="button" disabled={run.status === 'idle'} onClick={() => setConfirmReset(true)}><RotateCcw aria-hidden="true"/> Reset</Button>
    </div>
    {confirmReset && <section className="run-clock-confirm" aria-label="Confirm run reset"><div><strong>Reset the current run?</strong><p>Elapsed time and splits will be cleared. Personal best records stay saved.</p></div><div><Button size="sm" type="button" variant="outline" onClick={() => setConfirmReset(false)}>Keep run</Button><Button size="sm" type="button" variant="destructive" onClick={() => { if (execute(resetClock,'Run reset.')) setConfirmReset(false); }}>Reset run</Button></div></section>}
    <section className="run-clock-splits" aria-label="Split times"><header><h3><RouteIcon aria-hidden="true"/> Route splits</h3><span>{activeIndex}/{run.labels.length} complete</span></header><div className="run-clock-table"><table><thead><tr><th scope="col">Split</th><th scope="col">Time</th><th scope="col">Segment</th><th scope="col">vs PB</th></tr></thead><tbody>{rows.map((row,index) => <tr key={index} data-row={index === activeIndex && !finished ? 'active' : row.time !== undefined ? 'complete' : 'upcoming'}>
      <th scope="row"><span>{row.label}</span>{row.best !== undefined && <small>PB {formatClock(row.best)}</small>}</th>
      <td>{row.time !== undefined ? formatClock(row.time) : index === activeIndex && run.status !== 'idle' ? formatClock(elapsed) : '—'}</td><td>{row.segment !== undefined ? formatClock(row.segment) : index === activeIndex && run.status !== 'idle' ? formatClock(currentSegment) : '—'}</td><td className={row.delta === undefined ? '' : row.delta < 0 ? 'run-clock-ahead' : row.delta > 0 ? 'run-clock-behind' : ''}>{row.delta === undefined ? '—' : formatDelta(row.delta)}</td>
    </tr>)}</tbody></table></div></section>
    <details className="run-clock-route"><summary>Customize split route</summary><div className="run-clock-route-body"><p>{run.status === 'idle' ? 'Choose a preset or enter one split per line. Personal best records match the identical ordered list.' : 'Begin a fresh run to change the route. The active run’s split list stays fixed.'}</p><div><Button size="xs" variant="outline" type="button" disabled={run.status !== 'idle'} onClick={() => setRouteText(campaignSplits.join('\n'))}>Campaign preset</Button><Button size="xs" variant="outline" type="button" disabled={run.status !== 'idle'} onClick={() => setRouteText(endgameSplits.join('\n'))}>Campaign + Endgame</Button></div><label>Split names<textarea rows={6} value={routeText} disabled={run.status !== 'idle'} onChange={event => setRouteText(event.target.value)}/></label><Button size="sm" type="button" disabled={run.status !== 'idle'} onClick={() => execute(value => changeRoute(value,routeText.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)),'Split route saved.')}>Apply split route</Button></div></details>
    <div className="run-clock-export"><Button size="sm" variant="outline" type="button" onClick={() => void copySummary()}><Copy aria-hidden="true"/> Copy summary</Button><Button size="sm" variant="outline" type="button" onClick={exportCsv}><ArrowDownToLine aria-hidden="true"/> Export splits CSV</Button></div>
    {feedback && <p role="status" aria-live="polite" className="run-clock-feedback">{feedback}</p>}{warning && <p role="status" className="run-clock-warning">{warning}</p>}
    {copyFallback && <label className="run-clock-copy">Run summary<textarea readOnly rows={5} value={copyFallback} onFocus={event => event.currentTarget.select()}/></label>}
    <RunJournal/>
    <p className="run-clock-note">The timer keeps running as you navigate. Splits and personal bests are stored independently of character builds.</p>
  </section>;
}
