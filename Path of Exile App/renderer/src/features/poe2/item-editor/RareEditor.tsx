import { beltImplicit, itemImplicits } from '../../../../../crafting-engine/poe2/belt.ts';
import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { affixLimit, eligibleMods, maxSocketCount, type Affix, type ModRecord } from '../../../../../crafting-engine/poe2/engine.ts';
import { canApplyQuality, qualityCap, qualityNames } from '../../../../../crafting-engine/poe2/quality.ts';
import { getAugmentSpecialRule } from '../../../../../crafting-engine/poe2/augment-special.ts';
import { minimumSockets, socketTargetClass, socketEffectProblem } from '../../../../../crafting-engine/poe2/augments.ts';
import { augmentTarget, conflictsWithLimit } from '../augments';
import { Artwork } from '../Artwork';
import { ItemCard } from '../ItemCard';
import { ForgeVariants } from './ForgeVariants';
import { DraftComparison } from './DraftComparison';
import { TierSwitch } from './TierSwitch';
import { forgeAffixes, rollPosition } from './forge-model';
import { emptyHistory, presetRoll, recordDraft, stepDraft, type RollPreset } from './draft-lab-model';
import './draft-lab.css';
import { createDraft, displayModText, minimumRoll, resolveDraft, structuredSnapshot, type ExactDraft,
  type ItemData, type StoredItemSnapshot } from './item-bridge';

type Props = {
  data: ItemData; initial?: ExactDraft; baseId?: string; label?: string; canUpdate: boolean;
  onSave: (snapshot: StoredItemSnapshot, label: string, mode: 'new'|'update') =>
    {ok:true}|{ok:false;error:string};
  renderPreview: (snapshot: StoredItemSnapshot) => ReactNode;
  onCancel:()=>void; onDirty:(dirty:boolean)=>void;
};
type Roll = ExactDraft['modifiers'][number];

export default function RareEditor(p: Props) {
  const bases = useMemo(() => p.data.catalog.bases.filter(b => b.modPool.length && b.allowedSlots.length &&
    !/heistequipment|flask|charm|waystone|currency|gem|soulcore|socketable/i.test(b.itemClass)), [p.data]);
  const [query, search] = useState('');
  const [category, filter] = useState('');
  const [raw, setRaw] = useState(() => p.initial ?? (p.baseId && bases.some(b => b.id === p.baseId)
    ? createDraft(p.data, p.baseId, 100) : undefined));
  const [baseline, setBaseline] = useState(raw);
  const [history, setHistory] = useState(emptyHistory);
  const [label, rename] = useState(p.label ?? '');
  const [dirty, mark] = useState(false);
  const [pending, confirm] = useState<string>();
  const [error, fail] = useState('');
  const [notice, report] = useState('');
  const [invalid, setInvalid] = useState<Record<string,string>>({});
  const [term, find] = useState('');
  const [kind, group] = useState('prefix');
  const [replacement, replace] = useState('');
  const [augmentQuery, searchAugment] = useState('');
  const [socket, selectSocket] = useState(0);
  const [basePage, pageBases] = useState(0);
  const [page, paginate] = useState(0);
  const resolved = useMemo(() => raw && resolveDraft(p.data, raw), [p.data, raw]);
  const snapshot = useMemo(() => raw && structuredSnapshot(p.data, raw), [p.data, raw]);
  const item = resolved?.item, engine = resolved?.engine;
  const sourceAffixes = useMemo(() => raw ? forgeAffixes(p.data, raw) : [], [p.data, raw]);
  const bad = !!Object.keys(invalid).length;
  const matches = bases.filter(b => (!category || b.itemClass === category) &&
    [b.name,b.itemClass,b.category,...b.implicit.map(i => i.text)].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const pool = useMemo(() => {
    if (!engine || !item) return [];
    const level = (m:ModRecord) => engine.requiredItemLevelById.get(m.id) ?? m.levelRange?.min ?? m.requiredLevel ?? 0;
    return eligibleMods(engine,{...item,modifiers:item.modifiers.filter(m=>m.id!==replacement)})
      .map(row=>row.mod).filter(m=>m.affixType===kind && m.id!==replacement &&
        [m.id,m.name,m.text,engine.familyById.get(m.id),...m.tags,...m.groups].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
      .sort((a,b)=>level(b)-level(a)||a.id.localeCompare(b.id));
  },[engine,item,replacement,kind,term]);
  function changed(value:boolean) { mark(value); p.onDirty(value); report(''); }
  function reset(id:string) {
    try {
      const next = id === 'new' ? undefined : id ? createDraft(p.data,id,100) : p.initial ??
        (p.baseId && bases.some(b=>b.id===p.baseId) ? createDraft(p.data,p.baseId,100) : undefined);
      setRaw(next); setBaseline(next); setHistory(emptyHistory);
      if(id==='new'){search('');filter('');pageBases(0);}
      rename(id ? '' : p.label ?? ''); setInvalid({}); fail(''); replace(''); selectSocket(0);
      changed(!!id && id!=='new'); confirm(undefined); paginate(0);
    } catch(e) { fail(String(e)); confirm(undefined); }
  }
  function update(next:ExactDraft) {
    try {
      resolveDraft(p.data,next);
      if (raw && JSON.stringify(raw) !== JSON.stringify(next)) setHistory(previous => recordDraft(previous, raw));
      setRaw(next); changed(true); fail(''); replace(''); paginate(0); return true;
    } catch(e) { fail(String(e)); return false; }
  }
  function numberField(key:string,value:number,min:number,max:number,apply:(n:number)=>boolean,locked=false) {
    const change = (text:string) => {
      changed(true);
      const next = {...invalid};
      if (!/^-?\d+$/.test(text) || Number(text)<min || Number(text)>max) next[key]=text;
      else if (apply(Number(text))) delete next[key];
      else next[key]=text;
      setInvalid(next);
    };
    return <label key={key}>{key}
      <Input type="number" aria-label={key} min={min} max={max} disabled={locked} aria-invalid={key in invalid}
        value={invalid[key]??value} onChange={e=>change(e.target.value)}/>
      {key in invalid && <small>Enter an integer from {min} to {max}.</small>}
      {key.includes(' · ') && <input type="range" aria-label={key+' slider'} disabled={locked}
        min={min} max={max} value={value} onChange={e=>change(e.target.value)}/>}
    </label>;
  }
  function restoreStep(direction: 'undo' | 'redo') {
    if (!raw) return;
    const step = stepDraft(history, raw, direction);
    if (!step) return;
    try {
      resolveDraft(p.data, step.next);
      setHistory(step.history); setRaw(step.next); setInvalid({}); changed(true); fail(''); replace(''); paginate(0);
    } catch (error) { fail(String(error)); }
  }

  function rolls(line:Pick<ModRecord,'stats'|'id'>, roll:Roll, implicit=false) {
    if (!raw) return null;
    const field = implicit ? 'implicitRolls' : 'modifiers';
    const index = raw[field]?.findIndex(candidate => candidate === roll) ?? -1;
    const affix = sourceAffixes.find(candidate => candidate.field === field && candidate.index === index);
    if (!affix) return null;
    const locked = Boolean(affix.locked);
    function applyPreset(mode: RollPreset) {
      if (locked || !raw) return;
      try {
        const values = presetRoll(line, mode).values;
        update({...raw, [field]:raw[field]!.map(m=>m===roll?{...m,values}:m)});
      } catch (error) { fail(String(error)); }
    }
    return <div className="draft-roll-inspector">
      {affix.locked && <small className="draft-lab-muted">{affix.locked}</small>}
      {!locked && affix.stats.some(stat => stat.min !== stat.max) && <div className="item-actions draft-roll-presets">
        {(['minimum','midpoint','maximum'] as const).map(mode => <Button key={mode} size="xs" variant="ghost" disabled={bad}
          aria-label={'Set ' + line.id + ' rolls to ' + mode} onClick={() => applyPreset(mode)}>{mode === 'minimum' ? 'Min' : mode === 'midpoint' ? 'Mid' : 'Max'}</Button>)}
      </div>}
      {affix.stats.map(stat => {
        const value = stat.current;
        const position = rollPosition(stat, value);
        const key = line.id+' · '+stat.id;
        if (position === null) return <small key={key} className="draft-lab-muted">{stat.id} · {value} fixed</small>;
        return <div className="draft-roll-field" key={key}>
          <div className="draft-roll-meta"><small>{stat.min}–{stat.max} source range</small><strong>{Math.round(position)}%</strong></div>
          <div className="draft-lab-track" aria-hidden="true"><span style={{width:position+'%'}}/></div>
          {numberField(key,value,stat.min,stat.max,next=>update({...raw,[field]:raw[field]!.map(m=>m===roll?{...m,values:{...m.values,[stat.id]:next}}:m)}),locked)}
        </div>;
      })}
    </div>;
  }
  function save(action:'new'|'update') {
    if(!snapshot||bad)return;
    const result=p.onSave(snapshot,label.trim()||String(snapshot.item.name),action);
    if(result.ok){setBaseline(raw);changed(false);report('Saved to Item Vault.');fail('');}else fail(result.error);
  }
  const index=Math.min(socket,(raw?.sockets.length??0)-1);
  const augments=item?p.data.augments.flatMap(row=>{
    const special = getAugmentSpecialRule(row.id);
    if ((special && (special.placement !== 'ordinary' || special.kind === 'modifier-conversion')) ||
        socketEffectProblem(item.base, row.id)) return [];
    const target=augmentTarget(row,socketTargetClass(item.base),item.base.tags);
    return target?.effects.length && [row.name,...target.effects].join(' ').toLowerCase().includes(augmentQuery.toLowerCase())
      ? [{row,target}]:[];
  }):[];
  return <section className="item-design" aria-label="Rare item editor">
    <div className="item-actions"><h2>Rare Editor</h2>
      <Button variant="outline" onClick={()=>dirty?confirm('new'):reset('new')}>New draft</Button>
      <Button variant="outline" onClick={()=>dirty?confirm(''):reset('')}>Reset draft</Button>
      <Button variant="outline" disabled={!history.undo.length} onClick={()=>restoreStep('undo')}>Undo draft edit</Button>
      <Button variant="outline" disabled={!history.redo.length} onClick={()=>restoreStep('redo')}>Redo</Button>
      <Button variant="ghost" onClick={p.onCancel}>Close editor</Button>
    </div>
    <div className="item-columns"><div>
      <section className="item-box">
        <h3>Equipment base</h3>
        <div className="item-fields">
          <Input type="search" aria-label="Search bases" placeholder="Name, class or implicit" value={query} onChange={e=>{search(e.target.value);pageBases(0)}}/>
          <SpringSelect aria-label="Base class" value={category} onChange={e=>{filter(e.target.value);pageBases(0)}}>
            <option value="">All classes</option>
            {[...new Set(bases.map(b=>b.itemClass))].sort().map(c=><option key={c} value={c}>{c}</option>)}
          </SpringSelect>
        </div>
        <div className="item-results">{matches.slice(basePage*60,basePage*60+60).map(b=>
          <Button key={b.id} data-item-rarity="Normal" variant="ghost" aria-pressed={raw?.baseId===b.id}
            onClick={()=>dirty?confirm(b.id):reset(b.id)}>
            <Artwork kind="item" name={b.name} src={b.icon}/>
            <span>{b.name} · {b.itemClass} · Drop {b.dropLevel??'?'}
              <small>{b.allowedSlots.join(' / ')} · {b.implicit.map(line=>line.text).join(' · ')||'No implicit'}</small>
            </span></Button>)}</div>
        <div className="item-actions">
          {basePage>0&&<Button variant="outline" onClick={()=>pageBases(basePage-1)}>Previous bases</Button>}
          {(basePage+1)*60<matches.length&&<Button variant="outline" onClick={()=>pageBases(basePage+1)}>More bases</Button>}
        </div>
        <small>{matches.length?'Choose a base to start a new rare.':'No compatible bases found.'}</small>
        {raw&&item&&numberField('Item level',raw.itemLevel,Math.max(1,item.base.dropLevel??1),100,n=>{
          const rolls = raw.implicitRolls?.map(roll => {
            if (!roll.id.startsWith('BeltImplicitCharmSlots')) return roll;
            const definition = beltImplicit(n);
            if (roll.id === definition.id) return roll;
            return { id: definition.id, values: { local_charm_slots: 1 } };
          });
          return update({...raw,itemLevel:n, ...(rolls && { implicitRolls: rolls })});
        })}
        {raw && raw.rarity!=='rare' && <Button onClick={()=>update({...raw,rarity:'rare'})}>Design as rare</Button>}
      </section>
      {raw&&item&&engine&&<>
        <DraftComparison data={p.data} raw={raw} baseline={baseline} onBaseline={()=>setBaseline(raw)}
          onRestore={()=>{if(baseline&&update(baseline))setInvalid({})}}/>
        {itemImplicits(item).length>0&&<section className="item-box"><h3>Implicits</h3>
          {itemImplicits(item).map((line,i)=><div key={line.id}>{line.text}{rolls(line,raw.implicitRolls![i],true)}</div>)}</section>}
        {['prefix','suffix'].map(type=>{
          const list=raw.modifiers.filter(m=>engine.byId.get(m.id)?.affixType===type);
          const cap=affixLimit(item,type as Affix);
          return <section className="item-box" key={type}><h3>{type==='prefix'?'Prefixes':'Suffixes'} · {list.length}/{cap}</h3>
            {list.map(m=>{
              const line=engine.byId.get(m.id)!, locked=raw.fracturedId===m.id;
              const lockReason=sourceAffixes.find(affix=>affix.field==='modifiers'&&affix.index===raw.modifiers.indexOf(m))?.locked;
              const protectedRoll=!!lockReason;
              return <div className="item-roll" key={m.id}>
                <strong>{locked?'Locked · ':''}{displayModText(line,m.values)}</strong>
                <small>{m.id} · {engine.familyById.get(m.id)??line.groups.join(', ')} · Tier {line.tier??'unknown'}</small>
                {rolls(line,m)}
                <TierSwitch line={line} roll={m} engine={engine} item={item} disabled={bad||protectedRoll}
                  onReplace={next=>update({...raw,modifiers:raw.modifiers.map(row=>row===m?next:row)})}/>
                <div className="item-actions">
                  <Button size="sm" variant="outline" disabled={bad||protectedRoll} onClick={()=>{replace(m.id);group(type);find('');paginate(0)}}>Replace</Button>
                  <Button size="sm" variant="ghost" disabled={bad||protectedRoll} onClick={()=>update({...raw,modifiers:raw.modifiers.filter(r=>r!==m)})}>Remove</Button>
                  {locked?<Button size="sm" disabled={bad||lockReason!=='Fracture locked'} onClick={()=>{const {fracturedId,...rest}=raw;update(rest)}}>Unlock fracture</Button>:
                    <Button size="sm" variant="outline" disabled={bad||protectedRoll||!!raw.fracturedId||raw.rarity!=='rare'} onClick={()=>update({...raw,fracturedId:m.id})}>Lock fracture</Button>}
                </div></div>;
            })}
            {Array.from({length:Math.max(0,cap-list.length)},(_,i)=><small key={i}>Empty {type}</small>)}
          </section>;
        })}
        <section className="item-box">
          <h3>{replacement?'Replace '+replacement:'Eligible affixes'}</h3>
          <small>Minimum rolls by default. Ordered by required item level. Full groups and conflicts are excluded. Fracture locks are design controls only.</small>
          <div className="item-actions">{['prefix','suffix'].map(k=><Button key={k} variant={kind===k?'default':'outline'}
            onClick={()=>{group(k);replace('');paginate(0)}}>{k==='prefix'?'Prefixes':'Suffixes'}</Button>)}</div>
          <Input type="search" aria-label="Search affixes" placeholder="Modifier, tag or family" value={term} onChange={e=>{find(e.target.value);paginate(0)}}/>
          <div className="item-results">{pool.slice(page*24,page*24+24).map(m=>
            <Button key={m.id} variant="ghost" disabled={bad||m.stats.some(s=>s.min===null||s.max===null)}
              onClick={()=>{try{const next=minimumRoll(m);update({...raw,modifiers:replacement?raw.modifiers.map(r=>r.id===replacement?next:r):[...raw.modifiers,next]})}catch(e){fail(String(e))}}}>
              {m.text||m.name} · {m.id} · Tier {m.tier??'?'} · iLvl {engine.requiredItemLevelById.get(m.id)??m.levelRange?.min??m.requiredLevel??'?'}
            </Button>)}</div>
          {!pool.length&&<p>No matches. Check item level, family conflicts and open slots.</p>}
          {page>0&&<Button onClick={()=>paginate(page-1)}>Previous affixes</Button>}
          {(page+1)*24<pool.length&&<Button onClick={()=>paginate(page+1)}>More affixes</Button>}
        </section>
        <section className="item-box">
          <h3>Quality & sockets</h3>
          <small>Changing quality type resets the percentage. Caster skill effects and local ordering are partial.</small>
          <SpringSelect aria-label="Quality type" value={raw.qualityType} disabled={bad} onChange={e=>update({...raw,qualityType:e.target.value,quality:0})}>
            <option value="">No quality</option>
            {qualityNames.filter(name=>!canApplyQuality(engine,{...item,quality:0},name)).map(name=><option value={name} key={name}>{name}</option>)}
          </SpringSelect>
          {raw.qualityType&&numberField('Quality %',raw.quality,0,qualityCap(item),n=>update({...raw,quality:n}))}
          <label>Socket count · max {maxSocketCount(item)}
            <SpringSelect aria-label="Socket count" disabled={bad} value={raw.sockets.length} onChange={e=>{
              const n=Number(e.target.value);
              if(raw.sockets.slice(n).some(Boolean)){fail('Remove occupied augments before reducing sockets.');return;}
              update({...raw,sockets:Array.from({length:n},(_,i)=>raw.sockets[i]??null)});
            }}>{Array.from({length:maxSocketCount(item)-minimumSockets(item)+1},(_,i)=>i+minimumSockets(item))
              .map(n=><option key={n} value={n}>{n}</option>)}</SpringSelect></label>
          {index>=0&&<>
            <SpringSelect aria-label="Socket position" value={index} onChange={e=>selectSocket(Number(e.target.value))}>
              {item.sockets.map((s,i)=><option key={i} value={i}>{(i+1)+' · '+(s?.name??'Empty')}</option>)}
            </SpringSelect>
            <Input aria-label="Search compatible augments" placeholder="Augment name or effect" value={augmentQuery} onChange={e=>searchAugment(e.target.value)}/>
            <small>Per-item limits only. Bonded effects are references.</small>
            <div className="item-results">{augments.slice(0,50).map(({row,target})=>
              <Button key={row.id} variant="ghost" disabled={!!item.sockets[index]?.socketBound||item.sockets.some((s,i)=>i!==index&&!!s&&conflictsWithLimit(row,s))}
                onClick={()=>update({...raw,sockets:raw.sockets.map((s,i)=>i===index?{id:row.id}:s)})}>
                {row.name} · {target.effects.join(' · ')} {target.bonded.length?'Bonded · '+target.bonded.join(' · '):''}
              </Button>)}</div>
            {augments.length>50&&<small>First 50 matches. Refine the search to see others.</small>}
            {!augments.length&&<small>No compatible augments found.</small>}
            <Button variant="outline" disabled={!item.sockets[index]||item.sockets[index]?.socketBound} onClick={()=>update({...raw,sockets:raw.sockets.map((s,i)=>i===index?null:s)})}>Remove augment</Button>
          </>}
        </section>
      </>}
    </div><aside>
      {error&&<p role="alert">{error}</p>}
      {bad&&<p role="alert">Correct the highlighted values before saving or previewing.</p>}
      {notice&&<p role="status">{notice}</p>}
      {snapshot?<section className="item-box item-preview-box">
        <ItemCard snapshot={snapshot} data={p.data}/>
        <div className="item-save">
        <label>Vault label<Input maxLength={120} value={label} placeholder={String(snapshot.item.name)} onChange={e=>{rename(e.target.value);changed(true)}}/></label>
        <div className="item-actions">
          <Button disabled={bad} onClick={()=>save('new')}>Save as new</Button>
          {raw&&<ForgeVariants raw={raw} data={p.data} baseline={snapshot} label={label} disabled={bad} onSave={p.onSave}/>}
          {p.canUpdate&&<Button variant="outline" disabled={bad||raw?.baseId!==p.initial?.baseId} onClick={()=>save('update')}>Update vault entry</Button>}
        </div>
        </div>
        {!bad&&p.renderPreview(snapshot)}
      </section>:<p>Choose an equipment base to see its requirements and design a rare.</p>}
    </aside></div>
    <Dialog open={pending!==undefined} onOpenChange={open=>{if(!open)confirm(undefined)}}>
      <DialogContent><DialogTitle>Reset this draft?</DialogTitle><DialogDescription>Unsaved rolls, sockets and quality will be discarded.</DialogDescription>
        <Button onClick={()=>confirm(undefined)}>Keep editing</Button><Button variant="outline" onClick={()=>reset(pending!)}>Reset design</Button>
      </DialogContent>
    </Dialog>
  </section>;
}
