import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Check, NotebookPen } from '@/components/ui/icons';
import { useLab } from '../intelligence/lab';
import { readLiveNotebook, writeLiveNotebook } from './bridge';
import { notebookTags } from './indexing';
import { captureTagChoices, prepareQuickCapture, type CaptureDestination } from './quick-capture-model';
import type { LinkChoice, Notebook } from './types';
import './quick-capture.css';

const empty:Notebook={notes:[],activeId:''};

export function QuickCapture() {
  const lab=useLab();
  const [open,setOpen]=useState(false);
  const [book,setBook]=useState<Notebook>(empty);
  const [destination,choose]=useState<CaptureDestination>('new');
  const [body,edit]=useState('');
  const [title,rename]=useState('');
  const [tags,tag]=useState('');
  const [task,toggleTask]=useState(false);
  const [includeBuild,include]=useState(false);
  const [buildRef,setBuildRef]=useState<LinkChoice>();
  const [error,fail]=useState('');
  const [warning,warn]=useState('');
  const [status,report]=useState('');
  const [recent,captured]=useState(false);
  const text=useRef<HTMLTextAreaElement>(null);
  const activeBuild=lab.entries.find(row=>row.id===lab.id);
  const buildName=activeBuild?.name??'Active build';

  const show=useCallback(()=>{
    if(open)return;
    try{
      const live=readLiveNotebook();
      setBook(live);warn(live.warning??'');fail('');report('');
      if(destination!=='new'&&destination!=='journal'&&!live.notes.some(note=>'append:'+note.id===destination)){
        choose('new');fail('The previous destination is unavailable. Choose a note.');
      }
      setBuildRef({kind:'build',sourceId:lab.id,title:buildName});
      setOpen(true);
    }catch(error){fail(String(error));setOpen(true);}
  },[open,destination,lab.id,buildName]);

  useEffect(()=>{
    function shortcut(event:KeyboardEvent){
      if(event.ctrlKey&&event.shiftKey&&!event.altKey&&!event.metaKey&&!event.repeat&&(event.code==='KeyJ'||event.key.toLowerCase()==='j')){
        event.preventDefault();
        if(!open)show();
      }
    }
    window.addEventListener('keydown',shortcut,true);
    return()=>window.removeEventListener('keydown',shortcut,true);
  },[open,show]);
  useEffect(()=>{
    if(!recent)return;
    const timer=window.setTimeout(()=>captured(false),2500);
    return()=>window.clearTimeout(timer);
  },[recent]);

  const isNew=destination==='new'||destination==='journal';
  const journal=destination==='journal';
  const selected=book.notes.find(note=>'append:'+note.id===destination);
  const popular=useMemo(()=>notebookTags(book.notes),[book.notes]);
  const tagChoices=captureTagChoices(tags,popular);
  const sorted=[...book.notes].sort((a,b)=>Number(b.id===book.activeId)-Number(a.id===book.activeId)||b.updated-a.updated);
  const valid=Boolean(body.trim()&&(isNew||selected));

  function save(){
    if(!valid)return;
    try{
      fail('');report('');
      // Refresh the shared bridge at the moment of capture so another note's
      // unflushed editor text is part of this transaction.
      const latest=readLiveNotebook();
      setBook(latest);
      const reference=journal||includeBuild?buildRef:undefined;
      if((journal||includeBuild)&&(!reference||!lab.entries.some(row=>row.id===reference.sourceId)))
        throw Error('The selected build reference is no longer available. Reopen Quick Capture.');
      const result=prepareQuickCapture(latest,{destination,title,body,tags,task,build:reference});
      const issue=writeLiveNotebook(result.notebook);
      const persisted=readLiveNotebook();
      const accepted=persisted.notes.some(note=>note.id===result.note.id&&note.body===result.note.body&&note.updated===result.note.updated);
      if(!accepted)throw Error(issue||'The note capture could not be retained.');
      report('Captured in '+(result.note.title||'Untitled note')+'.');
      setBook(persisted);edit('');tag('');rename('');captured(true);
      warn(issue??persisted.warning??'');
      if(!issue&&!persisted.warning)setOpen(false);
    }catch(error){fail(error instanceof Error?error.message:String(error));}
  }

  const defaultTitle=journal?'Build journal · '+(buildRef?.title??buildName):'Use the first line';

  return <>
    <Button type="button" variant="ghost" size="icon-sm" aria-label="Quick capture note" title="Quick capture · Ctrl+Shift+J" onClick={show}>
      {recent?<Check size={16} aria-hidden="true"/>:<NotebookPen size={16} aria-hidden="true"/>}
      <span className="utility-label">Quick note</span>
    </Button>
    <span className="sr-only" role="status">{status}</span>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="quick-capture-dialog" onOpenAutoFocus={event=>{event.preventDefault();text.current?.focus()}}>
        <DialogTitle>Quick capture</DialogTitle>
        <DialogDescription>Jot down an idea or task while staying in your current workspace.</DialogDescription>
        <form className="quick-capture-form" onSubmit={event=>{event.preventDefault();save()}}>
          <div className="quick-capture-top">
            <div role="group" aria-label="Capture type" className="quick-capture-types">
              <Button type="button" size="sm" variant={task?'outline':'default'} aria-pressed={!task} onClick={()=>toggleTask(false)}>Idea</Button>
              <Button type="button" size="sm" variant={task?'default':'outline'} aria-pressed={task} onClick={()=>toggleTask(true)}>Task</Button>
            </div>
            <small>Ctrl+Enter to capture</small>
          </div>
          <label>Capture text<textarea ref={text} rows={5} maxLength={4000} value={body}
            aria-label="Quick capture text" placeholder={task?'One task per line…':'An idea, reminder, or quick observation…'}
            onChange={event=>edit(event.target.value)}
            onKeyDown={event=>{if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();save()}}}/></label>
          <small className="quick-capture-count">{body.length}/4000</small>
          <label>Tags<Input maxLength={500} value={tags} placeholder="#upgrade #next-session" onChange={event=>tag(event.target.value)}/></label>
          {tagChoices.length>0&&<div className="quick-capture-tags" role="group" aria-label="Notebook tags">
            {tagChoices.map(({name,count,selected,next})=><button key={name} type="button" aria-pressed={selected}
              aria-label={'#'+name} disabled={next.length>500} onClick={()=>tag(next)}
              title={'#'+name+' in '+count+(count===1?' note':' notes')}>
              {selected&&<Check size={12} aria-hidden="true"/>}<span>#{name}</span>
            </button>)}
          </div>}
          <label>Destination<SpringSelect aria-label="Quick capture destination" value={destination} onChange={event=>{
            const next=event.target.value as CaptureDestination;choose(next);rename('');fail('');if(next==='journal')include(true);
          }}>
            <option value="new">Create new note</option>
            <option value="journal">New active-build journal</option>
            {sorted.length>0&&<optgroup label="Append to existing note">{sorted.map(note=><option key={note.id} value={'append:'+note.id}>
              {(note.title||'Untitled note')+(note.id===book.activeId?' · Open':'')}</option>)}</optgroup>}
          </SpringSelect></label>
          {isNew?<label>Title<Input maxLength={160} value={title} placeholder={defaultTitle} onChange={event=>rename(event.target.value)}/></label>:
            <small>Append to {selected?.title||'Untitled note'} · Existing text and references are retained.</small>}
          <label className="quick-capture-build"><input type="checkbox" checked={journal||includeBuild} disabled={journal||!buildRef}
            onChange={event=>include(event.target.checked)}/>
            <span><strong>Include active build</strong><small>{buildRef?.title??buildName}</small></span></label>
          {error&&<p role="alert" className="quick-capture-error">{error}</p>}
          {warning&&<p role="alert" className="quick-capture-warning">{warning}</p>}
          {status&&<p role="status" className="quick-capture-status">{status}</p>}
          <div className="quick-capture-actions">
            <Button type="button" variant="outline" onClick={()=>setOpen(false)}>Close</Button>
            <Button type="submit" disabled={!valid}><NotebookPen size={16} aria-hidden="true"/> {isNew?'Create note':'Append capture'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}
