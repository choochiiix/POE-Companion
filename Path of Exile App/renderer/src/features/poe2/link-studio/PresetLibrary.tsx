import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { BookMarked, Save, Trash2 } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import type { Build } from '../platform';
import type { SkillGem, PoE2SkillGroup } from '../skills-types';
import { supportSockets } from '../skills-model';
import { readLinks, type LinkDraft, type Links } from './model';
import { LinkComparison } from './LinkComparison';
import { maxPresets, precisePresetCheck, readPresets, sourcePresetCanReplace, validatePreset, writePresets, type LinkPreset } from './preset-model';
import './presets.css';

type Props = { current: Links; drafts: LinkDraft[]; skill: SkillGem; gems: SkillGem[]; group?: Record<string,unknown>; build: Build; knownTypes: string[]; active: boolean; full: boolean; targetSaved: boolean; onApply:(preset:LinkPreset,copy:boolean)=>void };
type Settings = NonNullable<PoE2SkillGroup['supportMetadata']>[string];

function PresetGem({ id, preset, gems, onChange }: { id:string; preset:LinkPreset; gems:SkillGem[]; onChange:(id:string,settings:Settings)=>void }) {
  const gem=gems.find(row=>row.id===id);
  const meta=preset.supportMetadata?.[id]??{};
  const grants=gem?.skillDefinitions.filter(row=>row.supportRules)??[];
  const parts=grants.length===1?grants[0].statSets:[];
  const part=meta.statSetId?parts.find(row=>row.id===meta.statSetId):parts.length===1?parts[0]:undefined;
  const levels=part?.levels.map(row=>row.level)??[];
  const update=(changes:Partial<Settings>)=>{
    const next={...meta,...changes};
    for(const key of Object.keys(next) as (keyof Settings)[])if(next[key]===undefined)delete next[key];
    onChange(id,next);
  };
  return <div className="link-preset-gem"><Artwork name={gem?.name??id} src={gem?.icon} kind="support"/><div className="link-preset-gem-name"><strong>{gem?.name??id}</strong><small>{meta.enabled===false?'Disabled':meta.verified===false?'Imported compatibility unverified':`Slot ${supportSockets(preset.supports,preset.supportMetadata).indexOf(id)+1||'?'}`}</small></div>
    <div className="link-preset-settings"><label>Level<Select aria-label={`${gem?.name??id} preset level`} value={meta.level!==undefined&&levels.includes(meta.level)?String(meta.level):''} disabled={!part} onChange={event=>update({level:event.target.value?Number(event.target.value):undefined})}><option value="">Unknown</option>{[...new Set(levels)].sort((a,b)=>a-b).map(value=><option key={value} value={String(value)}>{value}</option>)}</Select></label>
      <label>Quality %<Input type="number" min={0} max={gem?.maxQuality??100} step={1} value={meta.quality??''} placeholder="Unknown" onChange={event=>{const value=event.target.valueAsNumber;if(!event.target.value)update({quality:undefined});else if(Number.isInteger(value)&&value>=0&&value<=(gem?.maxQuality??100))update({quality:value});}}/></label>
      {parts.length>1&&<label>Source part<Select value={meta.statSetId??''} onChange={event=>update({statSetId:event.target.value||undefined,level:undefined})}><option value="">Unknown</option>{parts.map(row=><option key={row.id} value={row.id}>{row.label||row.id}</option>)}</Select></label>}
      <label className="link-preset-enabled"><input type="checkbox" checked={meta.enabled!==false} onChange={event=>update({enabled:event.target.checked})}/> Enabled</label></div>
  </div>;
}

export function PresetLibrary({current,drafts,skill,gems,group,build,knownTypes,active,full,targetSaved,onApply}:Props){
  const [presets,setPresets]=useState(readPresets);
  const [selectedId,setSelectedId]=useState(presets[0]?.id??'');
  const [source,setSource]=useState('current');
  const [name,setName]=useState('');
  const [rename,setRename]=useState(presets[0]?.name??'');
  const [status,setStatus]=useState('');
  const [expanded,setExpanded]=useState(false);
  const preset=presets.find(row=>row.id===selectedId);
  const selectedSource=source==='current'?current:drafts.find(draft=>String(draft.id)===source);
  const check=useMemo(()=>expanded&&preset?precisePresetCheck(preset,skill,group,build,gems,knownTypes):undefined,[expanded,preset,skill,group,build,gems,knownTypes]);
  const replaceAllowed=sourcePresetCanReplace(current,gems);
  const allowed=!!preset&&check?.state==='eligible'&&active&&targetSaved;
  function save(rows:LinkPreset[],message:string){const result=writePresets(rows);setPresets(result.presets);setStatus(result.warning||message);return result.presets;}
  function add(){
    if(!selectedSource||!name.trim()||presets.length>=maxPresets)return;
    const next=validatePreset({ ...readLinks(selectedSource),id:crypto.randomUUID(),name,originSkillId:skill.id,originName:skill.name });
    if(!next){setStatus('This source contains invalid or duplicate saved link metadata.');return;}
    const rows=save([...presets,next],'Socket preset saved.');
    if(rows.some(row=>row.id===next.id)){setSelectedId(next.id);setRename(next.name);setName('');}
  }
  function updateSettings(id:string,settings:Settings){if(!preset)return;save(presets.map(row=>row.id===preset.id?{...row,supportMetadata:{...row.supportMetadata,[id]:settings}}:row),'Preset metadata saved.');}
  return <details className="link-preset-library" onToggle={event=>setExpanded(event.currentTarget.open)}>
    <summary><BookMarked size={16}/><strong>Reusable socket presets</strong><span>{presets.length} saved</span></summary>
    {expanded&&<div className="link-preset-body">
      <div className="link-preset-toolbar"><label>Save from<Select value={source} onChange={event=>setSource(event.target.value)}><option value="current">Current saved links</option>{drafts.map(row=><option key={row.id} value={String(row.id)}>{row.name||'Draft'}</option>)}</Select></label><label>Preset name<Input value={name} maxLength={80} placeholder="e.g. Map clear links" onChange={event=>setName(event.target.value)}/></label><Button variant="outline" disabled={!selectedSource||!name.trim()||presets.length>=maxPresets} onClick={add}><Save size={14}/> Save preset</Button></div>
      {presets.length>0&&<><div className="link-preset-toolbar"><label>Try a saved preset<Select value={selectedId} onChange={event=>{setSelectedId(event.target.value);setRename(presets.find(row=>row.id===event.target.value)?.name??'');}}><option value="">Choose preset</option>{presets.map(row=><option key={row.id} value={row.id}>{row.name} · {row.originName}</option>)}</Select></label>
        {preset&&<><label>Rename<Input value={rename} maxLength={80} onChange={event=>setRename(event.target.value)}/></label><Button variant="ghost" disabled={!rename.trim()||rename.trim()===preset.name} onClick={()=>save(presets.map(row=>row.id===preset.id?{...row,name:rename.trim()}:row),'Preset renamed.')}>Rename</Button><Button variant="ghost" aria-label={`Remove preset ${preset.name}`} onClick={()=>{const rows=save(presets.filter(row=>row.id!==preset.id),'Preset removed.');setSelectedId(rows[0]?.id??'');setRename(rows[0]?.name??'');}}><Trash2 size={14}/> Remove</Button></>}
      </div>{preset&&<div className="link-preset-preview"><div className="link-preset-details"><h4>{preset.name}</h4><p className="link-studio-note">Saved from {preset.originName} · {preset.supports.length} links</p>{preset.supports.map(id=><PresetGem key={id} id={id} preset={preset} gems={gems} onChange={updateSettings}/>)}{!preset.supports.length&&<p>No linked supports in this preset.</p>}</div>
        <div className="link-preset-result"><h4>Try on {skill.name}</h4><div className="link-preset-state" data-state={check?.state}>{check?.state==='eligible'?'Exact compatibility verified':check?.state==='ineligible'?'Source conflict':'Needs review'}</div><ul>{check?.reasons.map(reason=><li key={reason}>{reason}</li>)}</ul>
          <LinkComparison reference={current} candidate={preset} skill={skill} gems={gems} knownTypes={knownTypes} group={group}/>
          {!targetSaved&&<p className="link-studio-note">Select an exact saved skill group with source part and level before applying.</p>}{!replaceAllowed&&<p className="link-studio-note">Existing unknown or imported link settings are retained. Use a new group to keep them intact.</p>}
          <div className="link-preset-actions"><Button disabled={!allowed||!replaceAllowed} onClick={()=>onApply(preset,false)}>Apply · replace current links</Button><Button variant="outline" disabled={!allowed||full} onClick={()=>onApply(preset,true)}>Save as new group</Button></div>
        </div></div>}</>}
      <p role="status" className="link-studio-note">{status||'Presets store exact saved link metadata. Unknown inputs remain unknown until you specify them explicitly.'}</p>
    </div>}
  </details>;
}
