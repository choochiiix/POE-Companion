import { memo,useMemo,useState,useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { Archive,ChartNoAxesCombined,GitCompareArrows,Save,Trash2 } from '@/components/ui/icons';
import { clockElapsed,readClockSnapshot,subscribeClock } from './run-clock-store';
import { formatClock,formatDelta,routeKey } from './run-clock-model';
import { captureRun,compareJournalRuns,journalTrend,maxJournalRuns,removeRun,routeGroups,type SavedRun } from './run-journal-model';
import { readJournal,subscribeJournal,updateJournal } from './run-journal-store';
import './run-journal.css';

const date=(at:number)=>new Date(at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
const routeName=(labels:readonly string[])=>`${labels[0]}${labels.length>1?` → ${labels.at(-1)}`:''} · ${labels.length} ${labels.length===1?'split':'splits'}`;
const runLabel=(run:SavedRun)=>`${date(run.recordedAt)} · ${routeName(run.labels)} · ${formatClock(run.elapsed)}${run.complete?'':' (partial)'}`;
const value=(time:number|undefined)=>time===undefined?'—':formatClock(time);
const deltaClass=(delta:number|null)=>delta===null?'':delta<0?'run-journal-ahead':delta>0?'run-journal-behind':'run-journal-even';

function CompareRuns({a,b,history}:{a:SavedRun;b:SavedRun;history:readonly SavedRun[]}){
 const comparison=compareJournalRuns(a,b,history);
 return <section className="run-journal-compare-report" aria-label="Stored run comparison">
   <div className="run-journal-compare-top"><div><small>Run A</small><strong>{formatClock(a.elapsed)}</strong><span>{a.complete?'Complete':'Partial snapshot'}</span></div><div><small>Run B</small><strong>{formatClock(b.elapsed)}</strong><span>{b.complete?'Complete':'Partial snapshot'}</span></div><div><small>Total difference B − A</small><strong className={deltaClass(comparison.totalDelta)}>{comparison.totalDelta===null?'—':formatDelta(comparison.totalDelta)}</strong><span>{comparison.identical?'Identical route':'Different routes'}</span></div></div>
   {!comparison.identical&&<p className="run-journal-note">Routes differ. Rows are shown by split position; paired time changes are unavailable. Gold segment differences use each run's own route history.</p>}
   <div className="run-journal-compare-scroll"><table><thead><tr><th scope="col">Split{comparison.identical?'':' A / B'}</th><th scope="col">A cumulative</th><th scope="col">B cumulative</th><th scope="col">A segment</th><th scope="col">B segment</th><th scope="col">Segment Δ</th><th scope="col">Cumulative Δ</th><th scope="col">A vs gold</th><th scope="col">B vs gold</th></tr></thead><tbody>{comparison.rows.map((row,index)=><tr key={index}><th scope="row">{comparison.identical?row.left?.label:<>{row.left?.label??'—'}<small>{row.right?.label??'—'}</small></>}</th><td>{value(row.left?.time)}</td><td>{value(row.right?.time)}</td><td>{value(row.left?.segment)}</td><td>{value(row.right?.segment)}</td><td className={deltaClass(row.segmentDelta)}>{row.segmentDelta===null?'—':formatDelta(row.segmentDelta)}</td><td className={deltaClass(row.cumulativeDelta)}>{row.cumulativeDelta===null?'—':formatDelta(row.cumulativeDelta)}</td><td className={row.leftGold===0?'run-journal-gold':''}>{row.leftGold===null?'—':row.leftGold===0?'Gold':formatDelta(row.leftGold)}</td><td className={row.rightGold===0?'run-journal-gold':''}>{row.rightGold===null?'—':row.rightGold===0?'Gold':formatDelta(row.rightGold)}</td></tr>)}</tbody></table></div>
   <p className="run-journal-note">Gold is the fastest recorded individual segment of the identical split list in this journal, including completed segments from saved partial runs.</p>
 </section>;
}

export const RunJournal = memo(function RunJournal(){
 const {store:{run}}=useSyncExternalStore(subscribeClock,readClockSnapshot);
 const {save,warning}=useSyncExternalStore(subscribeJournal,readJournal);
 const [route,setRoute]=useState('');
 const [compareA,setCompareA]=useState('');
 const [compareB,setCompareB]=useState('');
 const [status,setStatus]=useState('');
 const groups=useMemo(()=>routeGroups(save.runs),[save.runs]);
 const selected=groups.find(row=>row.key===route)??groups.find(row=>row.key===routeKey(run.labels))??groups[0];
 const history=selected?.rows??[];
 const trend=selected?journalTrend(save.runs,selected.labels):null;
 const all=[...save.runs].sort((a,b)=>b.recordedAt-a.recordedAt);
 const b=all.find(row=>row.id===compareB)??history[0]??all[0];
 const a=all.find(row=>row.id===compareA)??history.find(row=>row.id!==b?.id)??all.find(row=>row.id!==b?.id);
 const remember=()=>{
   try{const current=readClockSnapshot().store.run;const id=crypto.randomUUID();updateJournal(value=>captureRun(value,current,clockElapsed(current),Date.now(),id));setRoute(routeKey(current.labels));setCompareB(id);setCompareA('');setStatus('Run snapshot saved to history.');}
   catch(error){setStatus(error instanceof Error?error.message:'Could not save the run snapshot.');}
 };
 const remove=(row:SavedRun)=>{if(!window.confirm(`Remove this saved ${row.complete?'run':'partial run snapshot'} from the journal?`))return;try{updateJournal(value=>removeRun(value,row.id));setStatus('Saved run removed.');}catch(error){setStatus(error instanceof Error?error.message:'Could not remove this run.');}};
 const maxTrend=trend?.complete.length?Math.max(...trend.complete.map(row=>row.elapsed),1):1;
 return <section className="run-journal" aria-label="Run journal">
   <header><div><span className="run-clock-kicker"><Archive aria-hidden="true"/> Personal history</span><h3>Run journal</h3><p>Save split snapshots to compare progress over time.</p></div><Button type="button" size="sm" disabled={!run.splits.length||save.runs.length>=maxJournalRuns} onClick={remember}><Save aria-hidden="true"/> Save run snapshot</Button></header>
   <p className="run-journal-note">{save.runs.length}/{maxJournalRuns} saved · History is independent of clock personal bests.</p>
   {status&&<p role="status" aria-live="polite" className="run-journal-status">{status}</p>}{warning&&<p role="status" className="run-journal-warning">{warning}</p>}
   {!all.length?<div className="run-journal-empty"><ChartNoAxesCombined aria-hidden="true"/><strong>Your history starts here.</strong><p>Record a split in the clock, then save the snapshot to start comparing runs.</p></div>:<>
     <label className="run-journal-route">History route<SpringSelect aria-label="Run journal route" value={selected?.key??''} onChange={event=>{setRoute(event.target.value);setCompareA('');setCompareB('');}}>{groups.map(row=><option key={row.key} value={row.key}>{routeName(row.labels)} · {row.rows.length} saved</option>)}</SpringSelect></label>
     {selected&&<p className="run-journal-note">Selected route: {selected.labels.join(' → ')}</p>}
     {trend&&<section className="run-journal-trend" aria-label="Completed run trend"><header><h4><ChartNoAxesCombined aria-hidden="true"/> Identical-route trend</h4><small>{trend.complete.length} completed runs{trend.complete.length > 10 && ' · Last 10 shown'}</small></header><div className="run-journal-trend-summary"><div><small>Fastest saved</small><strong>{trend.fastest===null?'—':formatClock(trend.fastest)}</strong></div><div><small>Latest completed</small><strong>{trend.latest?formatClock(trend.latest.elapsed):'—'}</strong></div><div><small>Latest − first</small><strong className={deltaClass(trend.change)}>{trend.change===null?'—':formatDelta(trend.change)}</strong></div></div>{trend.complete.length?<div className="run-journal-bars">{trend.complete.slice(-10).map(row=><button type="button" key={row.id} aria-label={`Compare completed run ${date(row.recordedAt)}, ${formatClock(row.elapsed)}`} aria-pressed={b?.id===row.id} onClick={()=>{setCompareB(row.id);if(a?.id===row.id)setCompareA('');}}><span>{date(row.recordedAt)}</span><i><b style={{width:`${Math.max(2,row.elapsed/maxTrend*100)}%`}} data-best={row.elapsed===trend.fastest}/></i><strong>{formatClock(row.elapsed)}</strong></button>)}</div>:<p className="run-journal-note">Save a completed run on this route to start a finish-time trend.</p>}</section>}
     <details className="run-journal-history"><summary>Saved snapshots · {history.length}</summary><div className="run-journal-history-list">{history.map(row=><article key={row.id}><button type="button" className="run-journal-history-choice" aria-pressed={b?.id===row.id} onClick={()=>{setCompareB(row.id);if(a?.id===row.id)setCompareA('');}}><span><strong>{date(row.recordedAt)}</strong><small>{row.complete?'Completed run':'Partial snapshot'} · {row.splits.length}/{row.labels.length} splits</small></span><strong>{formatClock(row.elapsed)}</strong></button><Button type="button" size="icon-xs" variant="ghost" title="Remove saved run" aria-label={`Remove run saved ${date(row.recordedAt)}`} onClick={()=>remove(row)}><Trash2 aria-hidden="true"/></Button></article>)}</div></details>
     {all.length>=2?<section className="run-journal-comparison"><header><h4><GitCompareArrows aria-hidden="true"/> Compare saved runs</h4><p>Choose any two snapshots, including different routes.</p></header><div className="run-journal-compare-inputs"><label>Run A<SpringSelect aria-label="Compare saved run A" value={a?.id??''} onChange={event=>setCompareA(event.target.value)}>{all.map(row=><option key={row.id} value={row.id}>{runLabel(row)}</option>)}</SpringSelect></label><label>Run B<SpringSelect aria-label="Compare saved run B" value={b?.id??''} onChange={event=>setCompareB(event.target.value)}>{all.map(row=><option key={row.id} value={row.id}>{runLabel(row)}</option>)}</SpringSelect></label></div>{a&&b&&a.id!==b.id?<CompareRuns a={a} b={b} history={save.runs}/>:<p className="run-journal-note">Select two different snapshots for comparison.</p>}</section>:<p className="run-journal-note">Save another run snapshot to compare split times.</p>}
   </>}
 </section>;
});
