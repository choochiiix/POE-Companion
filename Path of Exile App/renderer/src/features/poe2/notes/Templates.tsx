import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { BookMarked, Check, Compass, GitCompareArrows, Hammer, Milestone, NotebookPen, Plus, Shield, Sparkles } from '@/components/ui/icons';
import type { Sources } from '../canvas/types';
import { useLab } from '../intelligence/lab';
import { useTarget } from '../target/useTarget';
import { inlineTokens, parseNote, type Block, type Inline } from './reader-model';
import { makeTemplate, noteTemplates, type TemplateId } from './templates';
import { maxTitle, type NoteLink } from './types';
import './templates.css';

const templateIcons = { journal:NotebookPen, milestone:Milestone, experiment:GitCompareArrows, map:Compass, boss:Shield, craft:Hammer };

function InlinePreview({ tokens }: { tokens: Inline[] }) {
  return <>{tokens.map((token,index) => {
    let content: ReactNode;
    if (token.kind === 'ref') content = <span className="note-template-ref">{token.text}</span>;
    else if (token.kind === 'tag') content = <span className="note-template-tag">#{token.text}</span>;
    else if (token.kind === 'strong') content = <strong><InlinePreview tokens={token.children}/></strong>;
    else if (token.kind === 'em') content = <em><InlinePreview tokens={token.children}/></em>;
    else if (token.kind === 'strike') content = <s><InlinePreview tokens={token.children}/></s>;
    else if (token.kind === 'code') content = <code>{token.text}</code>;
    else if ('text' in token) content = token.text;
    return <Fragment key={index}>{content}</Fragment>;
  })}</>;
}
function PreviewText({ value }: { value: string }) { return <InlinePreview tokens={inlineTokens(value)}/>; }
function PreviewBlocks({ blocks }: { blocks: Block[] }) {
  return <>{blocks.map((block,index) => {
    if (block.kind === 'heading') return block.level === 1 ? <h3 key={index}><PreviewText value={block.text}/></h3> : <h4 key={index}><PreviewText value={block.text}/></h4>;
    if (block.kind === 'paragraph') return <p key={index}><PreviewText value={block.text}/></p>;
    if (block.kind === 'list') { const List = block.ordered ? 'ol' : 'ul'; return <List key={index}>{block.items.map((item,i) => <li key={i} className={item.checked === undefined ? '' : 'note-template-task'}>{item.checked !== undefined && <span className="note-template-check" data-checked={item.checked}>{item.checked && <Check aria-hidden="true"/>}</span>}<span><PreviewText value={item.text}/>{item.children.length > 0 && <PreviewBlocks blocks={item.children}/>}</span></li>)}</List>; }
    if (block.kind === 'quote') return <blockquote key={index}><PreviewBlocks blocks={block.children}/></blockquote>;
    if (block.kind === 'rule') return <hr key={index}/>;
    if (block.kind === 'code') return <pre key={index}>{block.text}</pre>;
    if (block.kind === 'table') return <table key={index}><thead><tr>{block.headings.map((title,i)=><th key={i}>{title}</th>)}</tr></thead><tbody>{block.rows.map((row,i)=><tr key={i}>{row.map((value,j)=><td key={j}>{value}</td>)}</tr>)}</tbody></table>;
    return null;
  })}</>;
}

export function Templates({ data,onCreate }: { data:Sources; onCreate:(title:string,body:string,links:NoteLink[],buildId?:string)=>void }) {
  const lab = useLab();
  const { target } = useTarget();
  const [open,setOpen] = useState(false);
  const [selected,setSelected] = useState<TemplateId>('journal');
  const [titleOverride,setTitleOverride] = useState<string|null>(null);
  const [error,setError] = useState('');
  const active = lab.entries.find(entry=>entry.id===lab.id) ?? { id:lab.id, name:'Current build', build:lab.build };
  const draft = useMemo(() => {
    if (!open) return null;
    try { return { note:makeTemplate(selected,active,data,target) }; }
    catch (reason) { return { error:reason instanceof Error ? reason.message : 'Could not prepare this template.' }; }
  },[open,selected,active.id,active.name,active.build,data,target?.id,target?.name,target?.build]);
  const title = titleOverride ?? draft?.note?.title ?? '';
  const create = () => {
    if (!draft?.note || !title.trim()) return;
    try { onCreate(title.trim(),draft.note.body,draft.note.links,draft.note.buildId); setOpen(false); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not create this note.'); }
  };
  return <Dialog open={open} onOpenChange={value=>{setOpen(value);if(value){setTitleOverride(null);setError('');}}}>
    <DialogTrigger asChild><Button type="button" size="icon-sm" variant="outline" aria-label="Templates" title="Templates"><BookMarked aria-hidden="true"/></Button></DialogTrigger>
    <DialogContent className="note-template-dialog" variant="workspace">
      <header className="note-template-header"><span className="note-template-heading-icon"><Sparkles aria-hidden="true"/></span><div><DialogTitle>New from template</DialogTitle><DialogDescription>Start with a structured note and actual references from your active build.</DialogDescription></div></header>
      <div className="note-template-layout">
        <nav className="note-template-options" aria-label="Note templates">{noteTemplates.map(template=>{const Icon=templateIcons[template.id];return <button type="button" key={template.id} aria-pressed={selected===template.id} onClick={()=>{setSelected(template.id);setTitleOverride(null);setError('');}}><span><Icon aria-hidden="true"/></span><div><strong>{template.name}</strong><small>{template.description}</small></div></button>;})}</nav>
        <section className="note-template-preview" aria-label="Template preview">
          <div className="note-template-title"><label>Note title<Input value={title} maxLength={maxTitle} onChange={event=>setTitleOverride(event.target.value)} placeholder="Enter a title"/></label>{draft?.note && <span>{draft.note.links.length} linked {draft.note.links.length===1?'reference':'references'} · {parseNote(draft.note.body).filter(block=>block.kind==='heading').length} sections</span>}</div>
          <div className="note-template-source"><span><strong>Active build</strong> {active.name}</span>{target && (selected==='experiment'||selected==='milestone'||selected==='craft') && <span><strong>Target</strong> {target.name}</span>}</div>
          <div className="note-template-paper">{draft?.note ? <PreviewBlocks blocks={parseNote(draft.note.body)}/> : <p role="status">{draft?.error ?? 'Loading preview…'}</p>}</div>
        </section>
      </div>
      <footer className="note-template-footer"><p>References use local source identities. You can edit every field after creating the note.</p><Button type="button" size="sm" onClick={create} disabled={!draft?.note || !title.trim()}><Plus aria-hidden="true"/> Create note</Button></footer>
      {error && <p role="alert" className="note-template-error">{error}</p>}
    </DialogContent>
  </Dialog>;
}
