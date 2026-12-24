import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { EquipmentSummary, EquipmentCard } from '../EquipmentCard';
import { ItemLoading, useItemDataDemand, useItems } from '../ItemWorkspace';
import { useItemVault } from '../item-vault/provider';
import { useLab } from '../intelligence/lab';
import { useCalculationData, fmt } from '../Comparison';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation';
import { getEquippedItem, type Poe2EquipmentSlot } from '../character-model';
import { weaponSetsFor } from '../weaponSets';
import { referenceSnapshot, sourceLineFeedback } from '../paste-inbox/model';
import { modifierDiff } from '../gear-board/swap-model';
import { dropCandidate, dropSlots, parseSingleDrop } from './drop-check-model';
import './drop-check.css';

type Evaluation = ReturnType<typeof evaluateBuild>;
const metrics: { id: string; label: string; read: (evaluation: Evaluation) => number | null; points?: boolean }[] = [
  ...(['life','mana','energyShield','armour','evasion','spirit'] as const).map((key,index)=>({
    id:'resources.'+key,label:['Life','Mana','Energy Shield','Armour','Evasion','Spirit'][index],
    read:(evaluation:Evaluation)=>evaluation.result.resources[key].value,
  })),
  ...(['fire','cold','lightning','chaos'] as const).map(key=>({
    id:'resistances.'+key,label:key[0].toUpperCase()+key.slice(1)+' resistance',
    read:(evaluation:Evaluation)=>evaluation.result.resistances[key].effective,points:true,
  })),
  ...(['strength','dexterity','intelligence'] as const).map(key=>({
    id:'attributes.'+key,label:key[0].toUpperCase()+key.slice(1),
    read:(evaluation:Evaluation)=>evaluation.result.attributes[key].value,
  })),
];

export function DropCheck() {
  useItemDataDemand();
  const { data, catalog } = useItems();
  const vault = useItemVault();
  const lab = useLab();
  const text = useRef<HTMLTextAreaElement>(null);
  const [raw, edit] = useState('');
  const [slot, choose] = useState<Poe2EquipmentSlot>();
  const [saved, markSaved] = useState('');
  const [notice, report] = useState<{ text: string; error?: boolean }>();
  const review = useMemo(()=>catalog?parseSingleDrop(raw,catalog):undefined,[raw,catalog]);
  const item = review?.parsed?.instance;
  const slots = useMemo(()=>dropSlots(review,data),[review,data]);
  const destination = slots.find(row=>row.key===slot)??slots[0];
  const set = weaponSetsFor(lab.build).find(set=>set===lab.build.weaponSet)??1;
  const before = destination ? getEquippedItem(lab.build,destination.key,set) : null;
  const {data:calculations,error:calculationError}=useCalculationData(Boolean(item&&destination));
  const validEncounter=Number.isFinite(lab.encounter.penalty)&&lab.encounter.penalty>=-200&&lab.encounter.penalty<=0&&
    Number.isFinite(lab.encounter.enemy)&&lab.encounter.enemy>=-100&&lab.encounter.enemy<=100;
  const candidate=useMemo(()=>{
    if(!review||!data||!destination)return {};
    try{return {build:dropCandidate(lab.build,review,destination.key,data)}}
    catch(error){return {error:String(error)}}
  },[review,data,destination,lab.build]);
  const pair=useMemo(()=>{
    if(!candidate.build||!calculations||!validEncounter)return;
    try {
      const evaluate=(build:typeof lab.build)=>evaluateBuild(build,calculations,lab.encounter.penalty,lab.encounter.enemy,undefined,lab.encounter);
      return {before:evaluate(lab.build),after:evaluate(candidate.build)}
    } catch{return}
  },[candidate.build,calculations,lab.build,lab.encounter,validEncounter]);
  const requiredSource=destination?(destination.weapon?'weapon-set-'+set+':'+destination.key:'equipment:'+destination.key):'';
  const requirement=pair?.after.result.requirements.find(row=>row.sourceId===requiredSource);
  const legality=pair?.after.legality.equipment;
  const gate=pair&&candidate.build?comparisonGate(lab.build,candidate.build,pair.before,pair.after,validEncounter):undefined;
  const traitRows=pair?metrics.map(metric=>{
    const current=metric.read(pair.before),next=metric.read(pair.after);
    const delta=current!==null&&next!==null&&gate?.canCompareMetric(metric.id)?next-current:null;
    return {...metric,current,next,delta};
  }):[];
  const differences=item?modifierDiff(before,item):undefined;
  const lines=useMemo(()=>review?sourceLineFeedback(review):[],[review]);
  const unresolved=lines.filter(line=>line.status==='unresolved'||line.status==='unreviewed');
  const canSave=Boolean(review?.parsed&&data&&vault.status!=='loading'&&vault.status!=='conflict'&&saved!==raw);
  const sameBuild=Boolean(candidate.build&&JSON.stringify(candidate.build)===JSON.stringify(lab.build));
  const canTry=Boolean(candidate.build&&requirement?.status==='met'&&legality==='verified'&&!sameBuild);
  const requiredLevel=item?.requirements.level;
  const characterLevel=pair?.after.input.character?.level??(typeof lab.build.level==='number'?lab.build.level:undefined);
  const levelGap=typeof requiredLevel==='number'&&typeof characterLevel==='number'?Math.max(0,requiredLevel-characterLevel):undefined;

  function change(value:string) {
    edit(value);choose(undefined);report(undefined);markSaved('');
  }
  function save() {
    if(!canSave||!review?.parsed)return;
    const result=vault.create(referenceSnapshot(review),'clipboard',review.parsed.instance.name.slice(0,120));
    if(result.ok){markSaved(raw);report({text:'Saved independent reference to Item Vault.'});}
    else report({text:result.error,error:true});
  }
  function tryOn() {
    if(!canTry||!candidate.build||!review||!destination||!data||!item)return;
    try {
      const next=dropCandidate(lab.build,review,destination.key,data);
      if(JSON.stringify(next)!==JSON.stringify(candidate.build))throw Error('Active build changed. Review the comparison again.');
      if(!lab.create(('Drop · '+item.name).slice(0,120),next))throw Error('The trial variant could not be saved. Review Lab storage status.');
      report({text:'Created and selected separate drop trial variant.'});
    } catch(error){report({text:String(error),error:true})}
  }

  function metricValue(value:number|null,evaluation:Evaluation,id:string) {
    if(value===null)return '—';
    return fmt(value)+(evaluateBuildMetricEligibility(evaluation,id).status==='eligible'?'':' · provisional');
  }

  return <section className="drop-check" aria-label="Drop check">
    <header className="drop-check-header"><div><h2>Drop check</h2><p>Paste one English equipment text. Inspect source traits and a proposed slot against the active build.</p></div>
      <span>{lab.entries.find(entry=>entry.id===lab.id)?.name} · Set {set}</span></header>
    <div className="drop-check-grid">
      <section className="drop-intake">
        <div className="drop-panel-heading"><h3>Item text</h3>{raw&&<Button size="sm" variant="ghost" onClick={()=>{change('');text.current?.focus()}}>New drop</Button>}</div>
        <textarea ref={text} aria-label="Single drop English item text" rows={7}
          placeholder="Copy an item in-game, then paste its English item text here." value={raw} onChange={event=>change(event.target.value)}/>
        {!catalog&&<ItemLoading/>}
        {review?.error&&<p role="alert">{review.error}</p>}
        {item&&review?.parsed&&<>
          <div className="drop-source"><EquipmentSummary item={{...item,icon:review.parsed.record.icon}}/>
            <small>Pinned source · {review.parsed.record.baseType??review.parsed.record.name}</small>
            <small>{item.modifiers.length} accepted modifier lines · {review.parsed.unknown.length} unresolved</small>
            <small>{item.rarity} · {item.itemLevel!==undefined?'Item level '+item.itemLevel:'Item level unavailable'}</small>
          </div>
          <div className="drop-use-level"><div><small>Minimum source level</small><strong>{requiredLevel??'—'}</strong></div>
            <div><small>Current character</small><strong>{characterLevel??'—'}</strong></div>
            <div><small>Level gap</small><strong>{levelGap??'—'}</strong></div></div>
          {review.parsed.record.variants.length>0&&<details><summary>Catalog variants · {review.parsed.record.variants.length}</summary>
            <p>Exact pasted variant remains unverified.</p>{review.parsed.record.variants.map(variant=><small key={variant.id}>{variant.label} · </small>)}</details>}
          <Button disabled={!canSave} onClick={save}>{saved===raw?'Saved to Item Vault':'Keep reference in Item Vault'}</Button>
          <details className="drop-full-card"><summary>Full item reference</summary><EquipmentCard item={item} source="Clipboard"/></details>
        </>}
        {!!unresolved.length&&<details open><summary>{unresolved.length} unresolved source lines</summary>
          <div className="drop-evidence-lines">{unresolved.map(line=><p key={line.number}><strong>Line {line.number}</strong> · {line.text}<small>{line.reason}</small></p>)}</div></details>}
        {vault.warning&&<p role="alert">{vault.warning}</p>}
      </section>

      <section className="drop-comparison" aria-label="Drop comparison">
        <div className="drop-panel-heading"><h3>Compare with equipped</h3><small>Weapon set {set}</small></div>
        {!item?<p>Paste a recognized item to compare its available equipment slots.</p>:!slots.length?
          <p role="status">{data?'No verified equipment destination from the pinned source.':'Loading equipment source…'}</p>:<>
          <div className="drop-slots" role="group" aria-label="Drop comparison slot">
            {slots.map(row=>{
              const equipped=getEquippedItem(lab.build,row.key,set);
              return <button type="button" key={row.key} aria-pressed={destination?.key===row.key} onClick={()=>choose(row.key)}>
                <strong>{row.label}</strong><small>{equipped?String(equipped.name??equipped.baseType):'Empty slot'}</small></button>;
            })}
          </div>
          <div className="drop-pair">
            <div><small>Equipped · {destination?.label}</small>{before?<EquipmentSummary item={before}/>:<p>Empty slot</p>}</div>
            <div><small>Pasted reference</small><EquipmentSummary item={{...item,icon:review?.parsed?.record.icon}}/></div>
          </div>
          {differences&&<div className="drop-diff">
            <section><h4>Added source traits · {differences.added.length}</h4>{differences.added.length?<ul>{differences.added.map((line,index)=><li key={index}>{line.text}</li>)}</ul>:<p>None added.</p>}</section>
            <section><h4>Current lines absent · {differences.removed.length}</h4>{differences.removed.length?<ul>{differences.removed.map((line,index)=><li key={index}>{line.text}</li>)}</ul>:<p>None absent from recognized lines.</p>}</section>
            <details><summary>{differences.unchanged.length} retained source traits</summary><ul>{differences.unchanged.map((line,index)=><li key={index}>{line.text}</li>)}</ul></details>
          </div>}
          {candidate.error&&<p role="alert">{candidate.error}</p>}
          {candidate.build&&!pair&&<p role="status">{!validEncounter?'Review current encounter inputs.':calculationError||(calculations?'Comparison unavailable.':'Checking source requirements…')}</p>}
          {pair&&<>
            <div className="drop-verdict">
              <div data-tone="gain"><strong>{traitRows.filter(row=>row.delta!==null&&row.delta>0).length}</strong><small>Verified increases</small></div>
              <div data-tone="loss"><strong>{traitRows.filter(row=>row.delta!==null&&row.delta<0).length}</strong><small>Verified decreases</small></div>
              <div><strong>{traitRows.filter(row=>row.delta===null).length}</strong><small>Blocked traits</small></div>
            </div>
            <div className="drop-trait-table"><table><thead><tr><th>Build trait</th><th>Equipped</th><th>Drop</th><th>Change</th></tr></thead>
              <tbody>{traitRows.map(row=><tr key={row.id}><th>{row.label}</th>
                <td>{metricValue(row.current,pair.before,row.id)}</td><td>{metricValue(row.next,pair.after,row.id)}</td>
                <td data-tone={row.delta===null?'blocked':row.delta>0?'gain':row.delta<0?'loss':undefined}>{row.delta===null?'Blocked':(row.delta>0?'+':'')+fmt(row.delta)+(row.points?' pp':'')}</td></tr>)}</tbody>
            </table></div>
            <div className="drop-requirements">
              <h4>Candidate requirements</h4>
              {requirement?.status==='met'?<p>Item requirements met.</p>:<p role="alert">{requirement?
                [...requirement.reasons,...Object.entries(requirement.deficits).map(([key,value])=>key+' short by '+value)].join(' ')||'Status: '+requirement.status:
                'Selected slot requirements could not be resolved.'}</p>}
              {legality!=='verified'&&<p role="alert">{legality==='illegal'?'Resulting equipment combination is illegal. Review other hand and requirements.':'Resulting equipment combination remains unverified.'}</p>}
              {levelGap!==undefined&&levelGap>0&&<small>Source minimum level is {requiredLevel}; other requirements still require review.</small>}
              {sameBuild&&<p>The same source copy is already equipped in this slot.</p>}
              <Button variant="outline" disabled={!canTry} onClick={tryOn}>Try as new build variant</Button>
            </div>
          </>}
        </>}
        {notice&&<p role={notice.error?'alert':'status'} className="drop-notice">{notice.text}</p>}
      </section>
    </div>
  </section>;
}
