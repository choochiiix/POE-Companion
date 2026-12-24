import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ChartNoAxesCombined, Clock3, Gauge, Pencil, Plus, Trash2, Timer } from '@/components/ui/icons';
import { useLab } from '../intelligence/lab';
import { maxSnapshots, observedPace, paused, putSnapshot, removeSnapshot, togglePause, xpTrend, type XPPeriod, type XPSnapshot } from './xp-model';
import { readXPSnapshot, subscribeXP, updateXP } from './xp-store';
import './xp.css';

const number=(value:number,precision=1)=>value.toLocaleString(undefined,{maximumFractionDigits:precision});
const dateLabel=(at:number)=>new Date(at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
const localInput=(at:number)=>new Date(at-new Date(at).getTimezoneOffset()*60000).toISOString().slice(0,19);
const duration=(minutes:number|null)=>minutes===null?'—':minutes<1?`${Math.round(minutes*60)}s`:minutes<60?`${number(minutes)}m`:`${Math.floor(Math.round(minutes)/60)}h ${Math.round(minutes)%60}m`;
const periodLabels: Record<XPPeriod,string>={all:'All', '15m':'15 min','1h':'1 hour','4h':'4 hours'};
const position=(row:XPSnapshot)=>`Lv ${row.level}${row.percent===undefined?'':` · ${number(row.percent,2)}%`}`;

function TrendChart({rows,mode,onMode,selected,onSelect}:{rows:XPSnapshot[];mode:'progress'|'xp';onMode:(mode:'progress'|'xp')=>void;selected:string;onSelect:(id:string)=>void}) {
  const chart=xpTrend(rows,mode);
  const active=chart.points.find(point=>point.row.id===selected)??chart.points.at(-1);
  const axis=(value:number)=>mode==='xp'?number(value,0):`${number(value,1)}`;
  return <section className="xp-trend"><header><div><h3>Observed trend</h3><p>{mode==='xp'?'Manually recorded cumulative XP':'Character level + recorded progress %'}</p></div><div role="group" aria-label="XP chart mode"><Button type="button" size="xs" variant={mode==='progress'?'default':'outline'} aria-pressed={mode==='progress'} onClick={()=>onMode('progress')}>Levels</Button><Button type="button" size="xs" variant={mode==='xp'?'default':'outline'} aria-pressed={mode==='xp'} onClick={()=>onMode('xp')}>Total XP</Button></div></header>
    {chart.points.length ? <><div className="xp-chart"><div className="xp-chart-y" aria-hidden="true"><span>{axis(chart.max)}</span><span>{axis((chart.max+chart.min)/2)}</span><span>{axis(chart.min)}</span></div><div className="xp-chart-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H100 M0 50H100 M0 100H100" className="xp-chart-grid"/><polyline points={chart.points.map(point=>`${point.x},${point.y}`).join(' ')} className="xp-chart-line"/></svg>{chart.points.map(point=><button key={point.row.id} type="button" className="xp-chart-dot" aria-label={`${dateLabel(point.row.at)}, ${position(point.row)}${mode==='xp'?`, ${number(point.value,0)} XP`:''}`} aria-pressed={active?.row.id===point.row.id} style={{left:`${point.x}%`,top:`${point.y}%`}} onMouseEnter={()=>onSelect(point.row.id)} onFocus={()=>onSelect(point.row.id)} onClick={()=>onSelect(point.row.id)}/>)}</div><div aria-hidden="true"/><div className="xp-chart-x"><span>{dateLabel(chart.start)}</span>{chart.end!==chart.start&&<span>{dateLabel(chart.end)}</span>}</div></div>{active&&<div className="xp-chart-detail"><span>{dateLabel(active.row.at)}</span><strong>{position(active.row)}{active.row.xp!==undefined?` · ${number(active.row.xp,0)} XP`:''}</strong></div>}</> : <div className="xp-chart-empty"><ChartNoAxesCombined aria-hidden="true"/><strong>No {mode==='xp'?'exact XP':'level percentage'} snapshots in this period.</strong><span>Capture comparable readings to see your trend.</span></div>}
  </section>;
}

function XPTrackerContent(){
  const lab=useLab();
  const {log,warning}=useSyncExternalStore(subscribeXP,()=>readXPSnapshot(lab.id));
  const latest=log.snapshots.at(-1);
  const [period,setPeriod]=useState<XPPeriod>('all');
  const [plot,setPlot]=useState<'progress'|'xp'>('progress');
  const [selected,setSelected]=useState('');
  const [editing,setEditing]=useState<string|null>(null);
  const [stamp,setStamp]=useState(()=>localInput(Date.now()));
  const [lvl,setLvl]=useState(String(latest?.level??lab.build.level??1));
  const [pct,setPct]=useState('');
  const [total,setTotal]=useState('');
  const [status,setStatus]=useState('');
  const activeName=lab.entries.find(entry=>entry.id===lab.id)?.name??'Current build';
  const pace=observedPace(log,period);
  const isPaused=paused(log);
  const write=(update:Parameters<typeof updateXP>[1],message:string)=>{try{updateXP(lab.id,update);setStatus(message);return true;}catch(error){setStatus(error instanceof Error?error.message:'Could not save this XP log.');return false;}};
  const resetForm=()=>{setEditing(null);setStamp(localInput(Date.now()));setPct('');setTotal('');};
  const save=()=>{
    const at=new Date(stamp).getTime();
    if(!Number.isFinite(at)||at>Date.now()+60000){setStatus('Use an observed timestamp, no later than now.');return;}
    if(!lvl.trim()||(!pct.trim()&&!total.trim())){setStatus('Enter a level and either a percentage or exact total XP.');return;}
    const row={id:editing??crypto.randomUUID(),at,level:Number(lvl),...(pct.trim()?{percent:Number(pct)}:{}),...(total.trim()?{xp:Number(total)}:{})};
    if(write(value=>putSnapshot(value,row),editing?'Snapshot updated.':'Snapshot captured.')){setSelected(row.id);resetForm();}
  };
  const edit=(row:XPSnapshot)=>{setEditing(row.id);setStamp(localInput(row.at));setLvl(String(row.level));setPct(row.percent===undefined?'':String(row.percent));setTotal(row.xp===undefined?'':String(row.xp));setStatus('Editing captured snapshot.');};
  return <section className="xp-tracker" aria-label="XP pace tracker">
    <header className="xp-header"><div><span className="xp-kicker"><Gauge aria-hidden="true"/> Leveling pace</span><h2>XP tracker</h2><p>{activeName} · Manual snapshots</p></div><Button size="sm" type="button" variant="outline" aria-pressed={isPaused} onClick={()=>write(value=>togglePause(value,Date.now()),isPaused?'Pace resumed.':'Pace paused.')}><Timer aria-hidden="true"/>{isPaused?'Resume pace':'Pause pace'}</Button></header>
    <div className="xp-hero"><div className="xp-level"><span>Latest observed level</span><strong>{latest?.level??'—'}</strong><small>{latest?.percent===undefined?'Progress % unrecorded':`${number(latest.percent,2)}% to next level`}</small><progress aria-label="Latest recorded level percentage" value={latest?.percent??0} max={100}/>{latest?.xp!==undefined&&<small>{number(latest.xp,0)} cumulative XP</small>}</div><div className="xp-stat-grid"><div><span>Observed minutes / level</span><strong>{duration(pace.minutesPerLevel)}</strong><small>{pace.progress===null?'Need percentage readings':`${pace.progress>=0?'+':''}${number(pace.progress,2)} level units over ${duration(pace.progressMinutes)}`}</small></div><div><span>ETA · current level</span><strong>{duration(pace.eta)}</strong><small>{pace.eta===null?'Need progress on the same level':`${pace.sameLevelSamples} captures on level ${pace.latest?.level}`}</small></div><div><span>Exact XP / hour</span><strong>{pace.xpPerHour===null?'—':number(pace.xpPerHour,0)}</strong><small>{pace.exactDelta===null?'Need cumulative XP readings':`${pace.exactDelta>=0?'+':''}${number(pace.exactDelta,0)} recorded XP`}</small></div><div><span>Observed active time</span><strong>{duration(pace.observedActive/60000)}</strong><small>{pace.rows.length} snapshots{isPaused?' · Pace paused':''}</small></div></div></div>
    <div className="xp-period"><span>Period ending at latest capture</span><div role="group" aria-label="XP observation period">{(Object.keys(periodLabels) as XPPeriod[]).map(value=><Button type="button" key={value} size="xs" variant={value===period?'default':'outline'} aria-pressed={value===period} onClick={()=>setPeriod(value)}>{periodLabels[value]}</Button>)}</div></div>
    <TrendChart rows={pace.rows} mode={plot} onMode={setPlot} selected={selected} onSelect={setSelected}/>
    <form className="xp-capture" onSubmit={event=>{event.preventDefault();save();}}><header><h3>{editing?'Edit snapshot':'Capture progress'}</h3><span>Percentage or exact total XP, or both</span></header><div className="xp-capture-fields"><label className="xp-timestamp">Timestamp<div><Input aria-label="Snapshot timestamp" type="datetime-local" step={1} value={stamp} onChange={event=>setStamp(event.target.value)}/><Button type="button" size="sm" variant="outline" onClick={()=>setStamp(localInput(Date.now()))}><Clock3 aria-hidden="true"/>Now</Button></div></label><label>Level<Input aria-label="Character level" required type="number" min={1} max={100} step={1} value={lvl} onChange={event=>setLvl(event.target.value)}/></label><label>Progress %<Input aria-label="Current level progress percent" type="number" min={0} max={100} step="any" value={pct} onChange={event=>setPct(event.target.value)} placeholder="e.g. 34.5"/></label><label>Total XP<Input aria-label="Total cumulative character XP" type="number" min={0} step={1} value={total} onChange={event=>setTotal(event.target.value)} placeholder="Optional exact total"/></label></div><div className="xp-form-actions"><Button type="submit" size="sm" disabled={!editing&&log.snapshots.length>=maxSnapshots}><Plus aria-hidden="true"/>{editing?'Save changes':'Add snapshot'}</Button>{editing&&<Button type="button" size="sm" variant="outline" onClick={resetForm}>Cancel edit</Button>}</div></form>
    {status&&<p className="xp-feedback" role="status" aria-live="polite">{status}</p>}{warning&&<p className="xp-warning" role="status">{warning}</p>}
    <section className="xp-history"><header><h3>Snapshot log</h3><span>{log.snapshots.length}/{maxSnapshots}</span></header>{log.snapshots.length?<div className="xp-log-table"><table><thead><tr><th scope="col">Captured</th><th scope="col">Level / progress</th><th scope="col">Total XP</th><th scope="col">Actions</th></tr></thead><tbody>{[...log.snapshots].reverse().map(row=><tr key={row.id} data-selected={row.id===selected}><th scope="row">{dateLabel(row.at)}</th><td>{position(row)}</td><td>{row.xp===undefined?'—':number(row.xp,0)}</td><td><div className="xp-row-actions"><Button type="button" size="icon-xs" variant="ghost" title="Edit snapshot" aria-label={`Edit snapshot ${dateLabel(row.at)}`} onClick={()=>edit(row)}><Pencil/></Button><Button type="button" size="icon-xs" variant="ghost" title="Remove snapshot" aria-label={`Remove snapshot ${dateLabel(row.at)}`} onClick={()=>{if(window.confirm('Remove this XP snapshot?')){write(value=>removeSnapshot(value,row.id),'Snapshot removed.');if(editing===row.id)resetForm();}}}><Trash2/></Button></div></td></tr>)}</tbody></table></div>:<p className="xp-muted">Capture your first observed level percentage or cumulative XP to begin.</p>}</section>
    {log.pauses.length>0&&<details className="xp-pauses"><summary>Excluded pause time · {log.pauses.length} intervals</summary>{log.pauses.map((row,index)=><p key={index}>{dateLabel(row.start)} → {row.end===null?'Paused now':dateLabel(row.end)}{row.end!==null?` · ${duration((row.end-row.start)/60000)}`:''}</p>)}</details>}
    <p className="xp-muted">Exact XP/hour uses your cumulative XP readings. Level pace uses observed bar progress, including changes between levels. ETA uses readings on the latest level only. No pinned character XP curve is available for automatic conversion or future scaling.</p>
  </section>;
}
export function XPTracker(){const lab=useLab();return <XPTrackerContent key={lab.id}/>;}
