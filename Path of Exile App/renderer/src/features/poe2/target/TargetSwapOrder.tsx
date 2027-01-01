import { useMemo, useState, useDeferredValue } from 'react';
import { ArrowLeftRight, ChevronUp, ChevronDown, Copy } from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import type { Build } from '../platform';
import { useCalculationData } from '../Comparison';
import { InteractionChecks } from '../discovery/InteractionChecks';
import { useLab } from '../intelligence/lab';
import { evaluateBuild } from '../evaluation';
import { MetricChange } from '../MetricEvidence';
import { gemRequirement } from '../intelligence/progression';
import type { SkillsSnapshot } from '../skills-types';
import { orderedSwapSteps, stageDependencyEvidence, stageGuideSkill, moveSwap, simulateSwapOrder, swapMarkdown,
  explainTwoStepSwapOrders, type StageDependency } from './swap-order-model';
import { dependencyChecklist } from './dependency-checklist-model';
import './swap-order.css';

const title=(item:{name?:string}|null)=>item?.name || 'Empty';
export function TargetSwapOrder({current,target}:{current:Build;target:Build}){
 const {data,error}=useCalculationData();
 const {id,encounter}=useLab();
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
 const alternate=useMemo(()=>data&&deferred.ordered.length===2
   ?simulateSwapOrder(deferred.current,[...deferred.ordered].reverse(),deferred.disabled,(build,set)=>{
     try{return evaluateBuild({...build,weaponSet:set},data,encounter.penalty,encounter.enemy,undefined,encounter);}catch{return null;}
   }):null,[data,deferred,encounter]);
 const explanation=comparison&&alternate?explainTwoStepSwapOrders(comparison.stages,alternate.stages):undefined;
 const [includeLink, setIncludeLink] = useState(false);
 const linked = useMemo(() => {
   if (!includeLink || !data || !comparison) return;
   const preview = stageGuideSkill(comparison.draft, target);
   if (!preview) return;
   try {
     const result = evaluateBuild(preview.build, data, encounter.penalty, encounter.enemy, undefined, encounter);
     const gems = (data.skills as SkillsSnapshot).gems;
     const required = gemRequirement(preview.link, new Map(gems.map(gem => [gem.id, gem])));
     const level = preview.build.level;
     const checks = stageDependencyEvidence(result, '').filter(check => check.kind !== 'level');
     checks.unshift(required == null || typeof level !== 'number'
       ? { kind: 'level', state: 'check-in-game', reason: 'The saved gem or character level is unresolved.' }
       : { kind: 'level', state: level >= required ? 'ready' : 'needs-prerequisite',
           reason: 'Requires character level ' + required + '. You are level ' + level + '.' });
     return { ...preview, checks, name: gems.find(gem => gem.id === preview.link.skillId)?.name ?? String(preview.link.skillId) };
   } catch { return; }
 }, [includeLink, data, comparison, target, encounter]);
 const stage=comparison?.stages.find(row=>row.step.key===(selected||ordered[0]?.key));
 const updating=deferred!==request;
 const dependencies=useMemo(()=>dependencyChecklist((comparison?.stages??[]).filter(stage => stage.state !== 'disabled').flatMap(stage=>{
   const step=stage.step.label+(stage.step.set?' · Set '+stage.step.set:'');
   const evidence:StageDependency[]=stage.dependencies??(['equipment','level','gem','passive','Spirit'] as const).map(kind=>({
     kind,state:'check-in-game',reason:stage.reason??'Evaluation data is unavailable for this stage.',
   }));
   return evidence.map(dependency=>({
     id:dependency.kind+':'+stage.step.key,label:dependency.kind==='Spirit'?'Spirit reservation':dependency.kind==='gem'?'Skill and gem requirements':dependency.kind==='passive'?'Passive allocation':dependency.kind==='level'?'Item and character level':'Equipment slot',
     kind:dependency.kind,stage:step,ready:dependency.state==='ready',
     ...(dependency.state==='needs-prerequisite'?{prerequisite:dependency.reason}:{}),
     reason:dependency.actual?dependency.reason+' · '+dependency.actual:dependency.reason,
   }));
 })),[comparison]);
 const selectedIndex=Math.max(0,ordered.findIndex(row=>row.key===(selected||ordered[0]?.key)));
 return <section className="swap-order">
   <header><div><h3><ArrowLeftRight size={17}/> Equipment swap order</h3><p>Sequence the target equipment at your current level, skills, passives and campaign state. Shared slots use the active weapon set. Weapon slots use their labeled set.</p></div>
   <div><Button variant="outline" size="sm" disabled={ordered.length<2||updating} onClick={()=>{
     const index=Math.min(selectedIndex,ordered.length-2); const next=ordered.map(row=>row.key);
     [next[index],next[index+1]]=[next[index+1],next[index]]; setOrder(next);
   }}>Inspect other order for this pair</Button>
   <Button variant="outline" size="sm" disabled={!comparison||updating} onClick={async()=>{const text=swapMarkdown(comparison!.stages);try{await navigator.clipboard.writeText(text);setExportText('');}catch{setExportText(text);}}}><Copy size={14}/> Copy Markdown</Button></div></header>
   {comparison?.stages.some(row => row.breaksSequence) && <p className="swap-order-warning" role="alert">This order creates a requirement failure partway through. Reorder the steps and check each intermediate character state.</p>}
   {explanation && <p className="swap-order-explanation" aria-live="polite">{explanation}</p>}
   {!ordered.length?<p>No equipment differences to sequence.</p>:<div className="swap-order-grid">
     <div className="swap-order-list" aria-label="Swap order">
      {ordered.map((step,index)=>{
       const state=comparison?.stages.find(row=>row.step.key===step.key);
       return <div key={step.key} className="swap-order-row" data-selected={(selected||ordered[0]?.key)===step.key}>
        <span className="swap-order-index">{index+1}</span><input type="checkbox" aria-label={'Include '+step.label} checked={!disabled.includes(step.key)} onChange={()=>setDisabled(previous=>previous.includes(step.key)?previous.filter(id=>id!==step.key):[...previous,step.key])}/>
        <button className="swap-order-select" aria-pressed={(selected||ordered[0]?.key)===step.key} onClick={()=>setSelected(step.key)}><strong>{step.label}{step.set?' · Set '+step.set:''}</strong><span>{title(step.current)} → {title(step.target)}</span><small>{updating?'Updating…':state?.state??'Awaiting data'}{state?.unmet!==undefined?' · '+state.unmet+' failures':''}{state?.breaksSequence?' · Breaks sequence':''}</small></button>
        <Button variant="ghost" size="icon" disabled={index===0} aria-label={'Move '+step.label+' earlier'} onClick={()=>setOrder(moveSwap(ordered.map(row=>row.key),step.key,-1))}><ChevronUp size={14}/></Button>
        <Button variant="ghost" size="icon" disabled={index===ordered.length-1} aria-label={'Move '+step.label+' later'} onClick={()=>setOrder(moveSwap(ordered.map(row=>row.key),step.key,1))}><ChevronDown size={14}/></Button>
       </div>;
      })}
     </div>
     <div className="swap-order-inspect" aria-live="polite">
      {updating?<p>Updating intermediate stages…</p>:stage?<><h4>{stage.step.label} · Set {stage.set}</h4><p>{title(stage.step.current)} → {title(stage.step.target)}</p>
       {stage.build && <InteractionChecks build={stage.build} buildId={id}/>}
       {stage.breaksSequence && <p className="swap-order-warning" role="alert">This step opens a requirement failure. Total unmet requirements · {stage.beforeUnmet} → {stage.unmet}. The sequence is unsafe at this point, even if later steps recover.</p>}
       {stage.step.diff.removed.map((line,index)=><div key={'r'+index} className="swap-order-remove">− {line.text}</div>)}
       {stage.step.diff.added.map((line,index)=><div key={'a'+index} className="swap-order-add">+ {line.text}</div>)}
       {stage.reason?<p>{stage.reason}</p>:<>
        <h4>Requirement evidence</h4><p>{stage.unmet} known failures · {stage.unknown} unknown after swap</p>
        {stage.requirements.length?stage.requirements.map(row=><div className="swap-order-evidence" key={row.sourceId}><strong>{row.change} · {row.slot}</strong><small>{row.before?.status??'Unavailable'} → {row.after?.status??'Unavailable'}</small><span>{row.after?.reasons.join(' ')||row.before?.reasons.join(' ')}</span></div>):<p>No requirement state changes detected.</p>}
        <h4>Resistance evidence</h4><div className="swap-order-resist">{stage.resistances.map(row=><article key={row.type}><strong>{row.type}</strong><span>{row.before.effective}% → {row.after.effective}%</span><small>{row.cap==='unverified'?'Provisional · comparison unavailable':row.cap==='opened'?'Cap opened':row.cap==='restored'?'Cap restored':row.cap==='below'?'Below cap':'Capped'}{row.gapAfter===null?'':' · '+row.gapAfter+' pp gap'}</small></article>)}</div>
        {stage.beforeEvaluation&&stage.afterEvaluation&&<details className="swap-order-metric-details"><summary>Why did Life and Cold change?</summary>
          <MetricChange before={stage.beforeEvaluation} after={stage.afterEvaluation} metricId="resources.life"/>
          <MetricChange before={stage.beforeEvaluation} after={stage.afterEvaluation} metricId="resistances.cold"/>
        </details>}
       </>}
      </>:<p role="status">{error||'Loading pinned calculation data…'}</p>}
     </div>
   </div>}
   <div className="swap-order-dependencies">
     <label><input type="checkbox" checked={includeLink} onChange={event => setIncludeLink(event.target.checked)}/>
       Stage the guide’s selected skill link after the included gear changes</label>
     {includeLink && !updating && (linked ? <>
       <p>Next · {linked.name} · Set {linked.set}. This preview keeps your level, passives, campaign and other skill groups. Skipped gear stays unchanged.</p>
       {comparison?.stages.some(row => row.state === 'blocked') && <p className="swap-order-warning">Blocked swaps were skipped. Resolve those prerequisites first.</p>}
       {linked.checks.map(check => <article key={check.kind} data-state={check.state}>
         <strong>{check.kind}</strong><span>{check.state === 'ready' ? 'Ready now' : check.state === 'needs-prerequisite' ? 'Needs a prerequisite' : 'Check in game'}</span>
         <small>{check.reason} {check.actual}</small>
       </article>)}
       <InteractionChecks build={linked.build} buildId={id}/>
     </> : <p role="status">Check in game · Select one active skill in this weapon set on the guide and resolve any ambiguous links first.</p>)}
   </div>
   {!!dependencies.length&&<details className="swap-order-dependencies"><summary>Dependency checklist · Ready now / Needs a prerequisite / Check in game</summary>
     <p>Each row comes from the canonical evaluation after that exact equipment stage. Unknown evidence stays marked for in-game review.</p>
     {dependencies.map(row=><article key={row.id} data-state={row.state}><strong>{row.label}</strong><span>{row.state==='ready'?'Ready now':row.state==='needs-prerequisite'?'Needs a prerequisite':'Check in game'}</span><small>{row.stage} · {row.prerequisite??row.reason}</small></article>)}
   </details>}
   {exportText&&<textarea aria-label="Swap order Markdown" readOnly value={exportText}/>}
 </section>;
}
