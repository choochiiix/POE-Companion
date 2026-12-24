import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { SpringSelect } from '@/components/ui/spring-select';
import { Archive } from '@/components/ui/icons';
import { EquipmentSummary } from '../EquipmentCard';
import { EQUIPMENT_SLOTS, getEquippedItem, type Poe2ItemRecord } from '../character-model';
import { weaponSetsFor } from '../weaponSets';
import { useLab } from '../intelligence/lab';
import { Comparison, useCalculationData } from '../Comparison';
import { evaluateBuild } from '../evaluation';
import type { Build } from '../platform';
import { applyGearSet, GearLockerStore, positionKey, sameGear, type GearPosition } from './locker-model';
import './locker-style.css';

let sessionLocker: GearLockerStore | undefined;
export function GearLocker({ build, catalog, catalogReady }: { build: Build; catalog: Poe2ItemRecord[]; catalogReady: boolean }) {
  const lab = useLab();
  const [store] = useState(() => sessionLocker ??= new GearLockerStore());
  const [open, show] = useState(false);
  const [name, rename] = useState('');
  const [id, choose] = useState('');
  const [selected, select] = useState<string[]>([]);
  const [compareSet, compare] = useState(1);
  const [comparisonOpen, showComparison] = useState(false);
  const [notice, report] = useState<{text:string;error?:boolean}>();
  const saved = store.sets.find(set => set.id === id);
  const { data, error } = useCalculationData(open && Boolean(saved));
  const owner = lab.entries.find(entry => entry.id === lab.id)?.name ?? 'Character';
  const sets = weaponSetsFor(build);
  const active = sets.find(set => set === build.weaponSet) ?? 1;
  const currentItem = (row: GearPosition) => getEquippedItem(build,row.slot,row.set??1);
  const changed = saved?.positions.filter(row => !sameGear(currentItem(row),row.item) && (!row.set || sets.includes(row.set)))??[];
  const chosen = changed.filter(row => selected.includes(positionKey(row)));
  const stale = JSON.stringify(lab.build)!==JSON.stringify(build);
  const encounterOkay = Number.isFinite(lab.encounter.penalty) && lab.encounter.penalty>=-200 && lab.encounter.penalty<=0 &&
    Number.isFinite(lab.encounter.enemy) && lab.encounter.enemy>=-100 && lab.encounter.enemy<=100;
  const candidate = useMemo(() => {
    if(!open||!saved||!catalogReady||!selected.length)return {};
    try {return {build:applyGearSet(build,saved,selected,catalog)};}
    catch(error){return {error:String(error)};}
  },[open,saved,build,selected,catalog,catalogReady]);
  const validation = useMemo(()=>{
    if(!candidate.build||!data||!encounterOkay)return;
    try{
      return weaponSetsFor(candidate.build).map(set=>{
        const result=evaluateBuild({...candidate.build,weaponSet:set},data,lab.encounter.penalty,lab.encounter.enemy,undefined,lab.encounter);
        const unmet=result.result.requirements.filter(row=>row.status!=='met'&&(row.sourceId.startsWith('equipment:')||row.sourceId.startsWith('weapon-set-'+set+':')));
        return {set,legality:result.legality.equipment,issues:unmet.map(row=>[row.sourceId,...row.reasons,...Object.entries(row.deficits).map(([attr,n])=>attr+' short by '+n)].join(' · '))};
      });
    }catch{return;}
  },[candidate.build,data,lab.encounter,encounterOkay]);
  const permitted=!!candidate.build&&!!validation&&validation.every(row=>row.legality==='verified'&&!row.issues.length)&&!stale&&chosen.length===selected.length;

  function pick(nextId: string){
    choose(nextId);report(undefined);compare(active);showComparison(false);
    const row=store.sets.find(set=>set.id===nextId);
    select(row?.positions.filter(position=>!sameGear(currentItem(position),position.item)&&(!position.set||sets.includes(position.set))).map(positionKey)??[]);
  }
  function save(){
    if(stale)return;
    try{const row=store.save(name,owner,build);rename('');pick(row.id);report({text:'Current outfit saved, including available weapon sets.'});}
    catch(error){report({text:String(error),error:true});}
  }
  function create(){
    if(!permitted||!saved||!candidate.build)return;
    try{
      if(JSON.stringify(lab.build)!==JSON.stringify(build))throw Error('Active character changed. Review this outfit again.');
      const next=applyGearSet(lab.build,saved,selected,catalog);
      if(JSON.stringify(next)!==JSON.stringify(candidate.build))throw Error('Outfit inputs changed. Review again.');
      if(!lab.create((owner+' · '+saved.name).slice(0,120),next))throw Error('Gear variant could not be saved.');
      show(false);select([]);report({text:'Created a separate build variant.'});
    }catch(error){report({text:String(error),error:true});}
  }
  return <>
    <Button size="sm" variant="outline" onClick={()=>{show(true);if(id)pick(id);report(undefined)}}><Archive size={15}/> Gear locker <small>{store.sets.length}</small></Button>
    <Dialog open={open} onOpenChange={show}>
      <DialogContent className="experiment-dialog gear-locker-dialog">
        <DialogTitle>Gear locker</DialogTitle>
        <DialogDescription>Save the exact equipped outfit, including available alternate weapon sets. Try selected changes in a separate build variant.</DialogDescription>
        <section className="gear-locker-save">
          <div><strong>{owner}</strong><small>Save armor, accessories and {sets.length} weapon sets, including empty slots.</small></div>
          <Input maxLength={120} value={name} onChange={event=>rename(event.target.value)} aria-label="Gear set name" placeholder="Name current outfit"/>
          <Button disabled={!name.trim()||store.sets.length>=24||stale} onClick={save}>Save outfit</Button>
        </section>
        {store.warning&&<p role="alert">{store.warning}</p>}
        <SpringSelect aria-label="Stored Gear set" value={id} onChange={event=>pick(event.target.value)}>
          <option value="">Choose saved outfit · {store.sets.length}/24</option>
          {store.sets.map(set=><option key={set.id} value={set.id}>{set.name} · {set.owner}</option>)}
        </SpringSelect>
        {saved&&<>
          <div className="gear-locker-summary"><div><strong>{saved.name}</strong><small>{new Date(saved.saved).toLocaleString()} · {saved.positions.filter(row=>row.item).length} equipped positions</small></div>
            <span>{changed.length} changed · {chosen.length} selected</span>
            <Button variant="outline" size="sm" onClick={()=>select(changed.map(positionKey))}>Select changes</Button>
            <Button variant="ghost" size="sm" onClick={()=>select([])}>Clear selection</Button>
          </div>
          <div className="gear-locker-rows">
            <div className="gear-locker-grid gear-locker-labels"><span>Position</span><span>Current gear</span><span>Stored gear</span></div>
            {saved.positions.map(row=>{
              const key=positionKey(row);
              const selectable=changed.includes(row);
              const label=EQUIPMENT_SLOTS.find(slot=>slot.key===row.slot)?.label??row.slot;
              const item=currentItem(row);
              return <article key={key} className="gear-locker-grid" data-selected={selected.includes(key)}>
                <label><input type="checkbox" checked={selected.includes(key)} disabled={!selectable} aria-label={'Try '+label+(row.set?' set '+row.set:'')} onChange={event=>select(old=>event.target.checked?[...old,key]:old.filter(id=>id!==key))}/><span>{label}{row.set?' · Set '+row.set:''}<small>{row.set&&!sets.includes(row.set)?'Unavailable on current character':selectable?row.item?'Different gear':'Clear slot':'Matching'}</small></span></label>
                {item?<EquipmentSummary item={item}/>:<small>Empty</small>}
                {row.item?<EquipmentSummary item={row.item}/>:<small>Empty</small>}
              </article>;
            })}
          </div>
          {candidate.error&&<p role="alert">{candidate.error}</p>}
          {stale&&<p role="alert">The active character changed. Reopen this locker to review the latest equipment.</p>}
          {candidate.build&&<>
            <details className="gear-locker-comparison" open={comparisonOpen} onToggle={event=>showComparison(event.currentTarget.open)}>
              <summary>Calculated comparison on selected weapon set</summary>
              <SpringSelect aria-label="Compare active weapon set" value={String(compareSet)} onChange={event=>compare(Number(event.target.value))}>
                {sets.map(set=><option key={set} value={set}>Set {set}</option>)}
              </SpringSelect>
              {comparisonOpen&&<Comparison before={{...build,weaponSet:compareSet}} after={{...candidate.build,weaponSet:compareSet}}/>}
            </details>
            <section className="gear-locker-validation">
              <strong>Compatibility check · every available weapon set</strong>
              {validation?validation.map(row=><div key={row.set} data-verified={row.legality==='verified'&&!row.issues.length}><b>Set {row.set} · {row.legality==='verified'&&!row.issues.length?'Verified equipment':'Review required'}</b>{row.issues.map(issue=><small key={issue}>{issue}</small>)}{row.legality!=='verified'&&<small>Equipment legality: {row.legality}</small>}</div>):<small>{error||(!encounterOkay?'Review encounter inputs.':data?'Compatibility evidence unavailable.':'Loading independent calculation evidence…')}</small>}
            </section>
          </>}
          {!catalogReady&&<small role="status">Waiting for validated equipment source records.</small>}
          <div className="gear-locker-actions">
            <Button variant="outline" onClick={()=>show(false)}>Close</Button>
            <Button disabled={!permitted} onClick={create}>Create gear variant</Button>
          </div>
        </>}
        {notice&&<p role={notice.error?'alert':'status'}>{notice.text}</p>}
      </DialogContent>
    </Dialog>
  </>;
}
