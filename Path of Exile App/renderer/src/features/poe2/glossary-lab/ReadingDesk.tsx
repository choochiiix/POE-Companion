import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { BookMarked, Pin, ArrowRight, CompendiumIcon } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { recordSourceLabel } from '../theory-data';
import { sendToNotes } from '../notes/send';
import type { LinkChoice } from '../notes/types';
import { findUsages, glossaryIndex, isTerm, linkedText, type DeskRecord, type GlossaryIndex } from './reading-model';
import './reading-desk.css';

const displayName = (record: DeskRecord) => record.name.replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2');

function noteChoice(record:DeskRecord):LinkChoice|undefined {
  if (isTerm(record)) return {kind:'term',sourceId:record.id,title:displayName(record)};
  if (record.kind==='skill'||record.kind==='support'||record.kind==='unique'||record.kind==='base'||record.kind==='passive')
    return {kind:record.kind,sourceId:record.id,title:displayName(record)};
}

function SourceIcon({record}:{record:DeskRecord}) {
  return record.kind==='skill'||record.kind==='support'||record.kind==='unique'||record.kind==='base'
    ? <Artwork name={displayName(record)} src={record.icon} kind={record.kind==='skill'||record.kind==='support'?record.kind:'item'}/>
    : <span className="glossary-desk-glyph" data-kind={record.kind}><CompendiumIcon size={20}/></span>;
}

function SourceText({text,record,index,onRead,children}:{text:string;record:DeskRecord;index:GlossaryIndex;onRead:(id:string)=>void;children?:ReactNode}) {
  return <div className="glossary-desk-text">{linkedText(text,record,index).map((part,position)=>part.target
    ? <span key={position} className="glossary-desk-reference">
        <button type="button" onClick={()=>onRead(part.target!.id)} aria-label={'Read '+part.target.name} title={part.target.name+' · '+part.target.category}>{part.text}</button>
        <span className="glossary-desk-tooltip" role="tooltip">
          <strong>{displayName(part.target)}</strong><small>{part.evidence==='markup'?'Explicit source link':'Source-linked glossary ID'} · {part.target.category}</small>
          <span>{(part.target.definition||'No definition in local snapshot.').replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g,'$1').slice(0,340)}</span>
        </span>
      </span>
    : <span key={position}>{part.text}</span>)}{children}</div>;
}

export function ReadingDesk({records,current,pins,onRead,onPin,onBrowse}:{records:DeskRecord[];current?:DeskRecord;pins:DeskRecord[];onRead:(id:string)=>void;onPin:(id:string)=>void;onBrowse:(id:string)=>void}) {
  const [termQuery,setTermQuery]=useState('');
  const [textQuery,setTextQuery]=useState('');
  const deferredTermQuery = useDeferredValue(termQuery);
  const deferredTextQuery = useDeferredValue(textQuery);
  const [usageScope,setUsageScope]=useState('all');
  const [limit,setLimit]=useState(24);
  const index=useMemo(()=>glossaryIndex(records),[records]);
  const terms=useMemo(()=>{
    const query=deferredTermQuery.trim().toLocaleLowerCase();
    const candidates = records.filter(record => {
      if (!isTerm(record)) return false;
      if (!query) return !/\bDNT\b/i.test(record.name) && !!record.definition;
      return [displayName(record), record.id, ...record.aliases].some(term =>
        term.toLocaleLowerCase().includes(query));
    });
    const rank = (row: DeskRecord) => {
      const name = displayName(row).toLocaleLowerCase();
      if (query && name === query) return 0;
      if (query && name.startsWith(query)) return 1;
      return row.id.startsWith('keyword:') ? 2 : 3;
    };
    return candidates.sort((a, b) => rank(a) - rank(b) ||
      displayName(a).localeCompare(displayName(b))).slice(0, 20);
  },[records,deferredTermQuery]);
  const active=current??terms[0];
  const entries=active?[active,...pins.filter(pin=>pin.id!==active.id)]:pins;
  const usages=useMemo(()=>active ? findUsages(records,active,deferredTextQuery,index):[],[records,active,deferredTextQuery,index]);
  const filtered=usages.filter(usage=>usageScope==='all'||usageScope==='mechanics'&&isTerm(usage.record)||usageScope==='equipment'&&['unique','base'].includes(usage.record.kind)||usageScope===usage.record.kind);
  const termPending=termQuery.trim().toLocaleLowerCase()!==deferredTermQuery.trim().toLocaleLowerCase();
  const usagePending=textQuery.trim()!==deferredTextQuery.trim();
  const open=(id:string)=>{onRead(id);setLimit(24);setTextQuery('');};
  const capture=(record:DeskRecord,text?:string)=>{
    const choice=noteChoice(record);
    if(choice)sendToNotes(choice,text);
  };
  return <section className="glossary-desk" aria-label="Mechanic reading desk">
    <header className="glossary-desk-header"><div><h2>Reading desk</h2><p>Keep source definitions open while following exact glossary links and checking real text usage.</p></div><small>{pins.length}/3 pinned · local snapshot</small></header>
    <div className="glossary-desk-layout">
      <aside className="glossary-desk-library">
        <label>Find a mechanic<Input aria-label="Find mechanic" type="search" value={termQuery} onChange={event=>setTermQuery(event.target.value)} placeholder="Freeze, Armour Break…"/>{termPending&&<small role="status">Updating mechanics…</small>}</label>
        <div className="glossary-desk-term-list" aria-busy={termPending}>{terms.map(term=><button type="button" key={term.id} aria-current={active?.id===term.id?'page':undefined} onClick={()=>open(term.id)}><span><strong>{displayName(term)}</strong><small>{term.category}</small></span><ArrowRight size={13}/></button>)}</div>
        {!terms.length&&<p className="glossary-desk-empty" role="status">{records.some(isTerm)?'No mechanics match this search.':'No glossary terms in the local snapshot.'}</p>}
      </aside>
      <main className="glossary-desk-stack">
        <div className="glossary-desk-pages">
          {entries.map(record=>{
            const pinned=pins.some(pin=>pin.id===record.id);
            const sections=record.referenceText&&record.referenceText!==record.definition?[['Definition',record.definition],['Source text',record.referenceText]]:[['Definition',record.definition]];
            const links=new Map<string,DeskRecord>();
            for(const id of record.relatedIds){const target=index.byId.get(id);if(target&&target.id!==record.id)links.set(id,target);}
            for(const [,text] of sections)for(const segment of linkedText(text,record,index)){if(segment.target&&segment.target.id!==record.id)links.set(segment.target.id,segment.target);}
            return <article key={record.id} className="glossary-desk-page" data-active={active?.id===record.id}>
              <header><SourceIcon record={record}/><div><small>{active?.id===record.id?'Reading · ':pinned?'Pinned · ':''}{record.category}</small><h3>{displayName(record)}</h3></div>
                <Button size="icon-sm" variant="ghost" aria-label={pinned?'Unpin '+record.name:'Pin '+record.name} aria-pressed={pinned} disabled={!pinned&&pins.length>=3} onClick={()=>onPin(record.id)}><Pin size={15}/></Button>
              </header>
              <div className="glossary-desk-page-tools">
                <Button variant="outline" size="sm" disabled={active?.id===record.id} onClick={()=>open(record.id)}>Find usage</Button>
                <Button variant="ghost" size="sm" onClick={()=>onBrowse(record.id)}>Full record</Button>
                {noteChoice(record)&&<Button variant="outline" size="sm" onClick={()=>capture(record,record.definition.slice(0,3000))}><BookMarked size={14}/>Add to Notes</Button>}
              </div>
              {sections.map(([title,text])=><section className="glossary-desk-section" key={title}><h4>{title}</h4><SourceText record={record} index={index} onRead={open} text={text||'No definition supplied by this local record.'}/></section>)}
              {links.size>0&&<section className="glossary-desk-section"><h4>Source-linked references · {links.size}</h4><div className="glossary-desk-links">{[...links.values()].map(target=><button key={target.id} type="button" onClick={()=>open(target.id)}><span>{displayName(target)}<small>{target.category}</small></span><ArrowRight size={13}/></button>)}</div></section>}
              <footer><small>{record.sourceRefs.length?record.sourceRefs.map(source=>recordSourceLabel(source)).join(' · '):'Pinned local snapshot'}</small><code>{record.id}</code></footer>
            </article>;
          })}
        </div>
        {!entries.length&&<p>Choose a glossary term to begin reading.</p>}
      </main>
    </div>
    {active&&<section className="glossary-desk-usage">
      <header><div><h3>Usage · {displayName(active)}</h3><p>Search for literal phrases in locally available source text. Citations record mentions only.</p></div><small role="status">{usagePending?'Updating matches…':filtered.length.toLocaleString()+' matches'}</small></header>
      <div className="glossary-desk-usage-tools">
        <Input aria-label="Find literal source text" type="search" placeholder={'Find exact text, or leave empty for '+displayName(active)} value={textQuery} onChange={event=>{setTextQuery(event.target.value);setLimit(24);}}/>
        {textQuery&&<Button size="sm" variant="ghost" onClick={()=>{setTextQuery('');setLimit(24);}}>Clear</Button>}
        <SpringSelect aria-label="Usage source type" value={usageScope} onChange={event=>{setUsageScope(event.target.value);setLimit(24);}}>{[['all','All source records'],['mechanics','Mechanics'],['skill','Skills'],['support','Support gems'],['equipment','Equipment'],['passive','Passives']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</SpringSelect>
      </div>
      <div className="glossary-desk-usage-list" aria-busy={usagePending}>{filtered.slice(0,limit).map(usage=><article key={usage.record.id}><header><SourceIcon record={usage.record}/><button type="button" onClick={()=>open(usage.record.id)}><strong>{displayName(usage.record)}</strong><small>{usage.record.category}</small></button><span data-evidence={usage.kind}>{usage.kind==='markup'?'Source markup':usage.kind==='linked-id'?'Linked ID + mention':'Literal mention'}</span></header>
        <SourceText record={usage.record} index={index} onRead={open} text={usage.line}/>
        <footer><small>{recordSourceLabel(usage.record.sourceRefs[0])}</small>{noteChoice(usage.record)&&<Button variant="ghost" size="sm" onClick={()=>capture(usage.record,usage.line.slice(0,3000))}><BookMarked size={13}/>Add citation to Notes</Button>}</footer></article>)}</div>
      {!usagePending&&!filtered.length&&<div className="glossary-desk-empty" role="status"><strong>{textQuery?'No source matches':'No source usage found'}</strong><span>{textQuery?'Try a shorter phrase or another source type.':'This local snapshot has no matching mentions for this reference.'}</span></div>}
      {filtered.length>limit&&<Button variant="outline" size="sm" onClick={()=>setLimit(old=>old+24)}>Show more usage</Button>}
    </section>}
  </section>;
}
