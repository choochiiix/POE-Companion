import { useMemo, useState, useDeferredValue } from 'react';
import { ArrowLeftRight, ChevronUp, ChevronDown, Copy } from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import type { Build } from '../platform';
import { useCalculationData } from '../Comparison';
import { useLab } from '../intelligence/lab';
import { evaluateBuild } from '../evaluation';
import { orderedSwapSteps, moveSwap, simulateSwapOrder, swapMarkdown } from './swap-order-model';
import './swap-order.css';

const title=(item:{name?:string}|null)=>item?.name || 'Empty';
export function TargetSwapOrder({current,target}:{current:Build;target:Build}){
 const {data,error}=useCalculationData();
 const {encounter}=useLab();
 const steps=useMemo(()=>orderedSwapSteps(current,target),[current,target]);
 const [order,setOrder]=useState<string[]>([]);
 const [disabled,setDisabled]=useState<string[]>([]);
 const [selected,setSelected]=useState('');
 const [exportText,setExportText]=useState('');
 const ordered=useMemo(()=>[...order.filter(id=>steps.some(row=>row.key===id)),...steps.filter(row=>!order.includes(row.key)).map(row=>row.key)].map(id=>steps.find(row=>row.key===id)!),[steps,order]);
 const request=useMemo(()=>({current,ordered,disabled:new Set(disabled)}),[current,ordered,disabled]);
 const deferred=useDeferredValue(request);
 const comparison=useMemo(()=>data?simulateSwapOrder(deferred.current,deferred.ordered,deferred.disabled,(build,set)=>{
   try{return evaluateBuild({...build,weaponSet:set},data,encounter.penalty,encounter.enemy,undefined,encounter);}catch{return null;}
 }):null,[data,deferred,encounter]);
 const stage=comparison?.stages.find(row=>row.step.key===(selected||ordered[0]?.key));
 const updating=deferred!==request;
 return <section className="swap-order">
   <header><div><h3><ArrowLeftRight size={17}/> Equipment swap order</h3><p>Sequence the target equipment at your current level, skills, passives and campaign state. Shared slots use the active weapon set. Weapon slots use their labeled set.</p></div>
   <Button variant="outline" size="sm" disabled={!comparison||updating} onClick={async()=>{const text=swapMarkdown(comparison!.stages);try{await navigator.clipboard.writeText(text);setExportText('');}catch{setExportText(text);}}}><Copy size={14}/> Copy Markdown</Button></header>
   {!ordered.length?<p>No equipment differences to sequence.</p>:<div className="swap-order-grid">
     <div className="swap-order-list" aria-label="Swap order">
      {ordered.map((step,index)=>{
       const state=comparison?.stages.find(row=>row.step.key===step.key);
       return <div key={step.key} className="swap-order-row" data-selected={(selected||ordered[0]?.key)===step.key}>
        <span className="swap-order-index">{index+1}</span><input type="checkbox" aria-label={'Include '+step.label} checked={!disabled.includes(step.key)} onChange={()=>setDisabled(previous=>previous.includes(step.key)?previous.filter(id=>id!==step.key):[...previous,step.key])}/>
        <button className="swap-order-select" aria-pressed={(selected||ordered[0]?.key)===step.key} onClick={()=>setSelected(step.key)}><strong>{step.label}{step.set?' · Set '+step.set:''}</strong><span>{title(step.current)} → {title(step.target)}</span><small>{updating?'Updating…':state?.state??'Awaiting data'}{state?.unmet!==undefined?' · '+state.unmet+' failures':''}</small></button>
        <Button variant="ghost" size="icon" disabled={index===0} aria-label={'Move '+step.label+' earlier'} onClick={()=>setOrder(moveSwap(ordered.map(row=>row.key),step.key,-1))}><ChevronUp size={14}/></Button>
        <Button variant="ghost" size="icon" disabled={index===ordered.length-1} aria-label={'Move '+step.label+' later'} onClick={()=>setOrder(moveSwap(ordered.map(row=>row.key),step.key,1))}><ChevronDown size={14}/></Button>
       </div>;
      })}
     </div>
     <div className="swap-order-inspect" aria-live="polite">
      {updating?<p>Updating intermediate stages…</p>:stage?<><h4>{stage.step.label} · Set {stage.set}</h4><p>{title(stage.step.current)} → {title(stage.step.target)}</p>
       {stage.step.diff.removed.map((line,index)=><div key={'r'+index} className="swap-order-remove">− {line.text}</div>)}
       {stage.step.diff.added.map((line,index)=><div key={'a'+index} className="swap-order-add">+ {line.text}</div>)}
       {stage.reason?<p>{stage.reason}</p>:<>
        <h4>Requirement evidence</h4><p>{stage.unmet} known failures · {stage.unknown} unknown after swap</p>
        {stage.requirements.length?stage.requirements.map(row=><div className="swap-order-evidence" key={row.sourceId}><strong>{row.change} · {row.slot}</strong><small>{row.before?.status??'Unavailable'} → {row.after?.status??'Unavailable'}</small><span>{row.after?.reasons.join(' ')||row.before?.reasons.join(' ')}</span></div>):<p>No requirement state changes detected.</p>}
        <h4>Resistance evidence</h4><div className="swap-order-resist">{stage.resistances.map(row=><article key={row.type}><strong>{row.type}</strong><span>{row.before.effective}% → {row.after.effective}%</span><small>{row.cap==='unverified'?'Provisional · comparison unavailable':row.cap==='opened'?'Cap opened':row.cap==='restored'?'Cap restored':row.cap==='below'?'Below cap':'Capped'}{row.gapAfter===null?'':' · '+row.gapAfter+' pp gap'}</small></article>)}</div>
       </>}
      </>:<p role="status">{error||'Loading pinned calculation data…'}</p>}
     </div>
   </div>}
   {exportText&&<textarea aria-label="Swap order Markdown" readOnly value={exportText}/>}
 </section>;
}
