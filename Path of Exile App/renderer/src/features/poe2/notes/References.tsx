import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, FileText, Link2, MoveUpRight, Plus, Target } from '@/components/ui/icons';
import type { Sources } from '../canvas/types';
import { backlinks, usedLinks, tagsOf, unresolvedAliases, bindNoteAlias } from './indexing';
import { InlineRef, ReferenceDetail } from './InlineRef';
import { BuildLinks } from './BuildLinks';
import { PriceCheck } from './PriceCheck';
import { ToCanvas } from './ToCanvas';
import { ToTrial } from './ToTrial';
import { ToVault } from './ToVault';
import { ToTree } from './ToTree';
import { noteTitle } from './Shelf';
import type { Note, NoteLink } from './types';

type Props = {
  note: Note; notes: Note[]; data: Sources; selected?: NoteLink;
  onOpen: (id: string) => void; onSelect: (link?: NoteLink) => void;
  onTag: (tag: string) => void; onAppend: (link: NoteLink) => void; onChange: (note: Note) => void;
};
export function References({ note, notes, data, selected, onOpen, onTag, onSelect, onAppend, onChange }: Props) {
  const unresolved = useMemo(() => unresolvedAliases(note), [note]);
  const [repair, setRepair] = useState('');
  const [failure, setFailure] = useState('');
  function bind(alias: string, target: Note) {
    try { onChange(bindNoteAlias(note, alias, target)); setRepair(''); setFailure(''); onSelect(); }
    catch (error) { setFailure(String(error)); }
  }
  const links = useMemo(() => usedLinks(note).filter(link => link.kind !== 'tag'), [note]);
  const tags = useMemo(() => tagsOf(note), [note]);
  const reverse = useMemo(() => backlinks(notes, selected || {
    kind:'note',sourceId:note.id,title:noteTitle(note),
  }).filter(row => row.id !== note.id), [notes, note, selected]);
  const backlinkTarget = selected ?? { kind: 'note', sourceId: note.id };
  function mention(row: Note) {
    const aliases = usedLinks(row).filter(link => link.kind === backlinkTarget.kind && link.sourceId === backlinkTarget.sourceId).map(link => '[[' + link.alias + ']]');
    return row.body.split(/\r?\n/).find(line => aliases.some(alias => line.includes(alias)))?.trim().slice(0,110) || 'Linked note';
  }
  const target = selected?.kind === 'note' ? notes.find(row => row.id === selected.sourceId) : undefined;
  return <aside className="journal-dock" aria-label="Note references">
    {selected ? <>
      <div className="journal-dock-head"><Button variant="ghost" size="sm" onClick={() => onSelect()}>
        <ArrowLeft size={14}/>All links</Button>
        <Button variant="outline" size="sm" onClick={() => onAppend(selected)}><Plus size={13}/>Append</Button></div>
      {selected.kind === 'note' ? <div className="journal-linked-note">
        <h3>{target ? noteTitle(target) : selected.title}</h3>
        {target ? <><p>{target.body.slice(0,420)}</p><Button size="sm" onClick={() => onOpen(target.id)}>Open note <MoveUpRight size={14}/></Button></>
          : <><small>The linked note is missing. Its original identity is preserved.</small><NoteTarget notes={notes} alias={selected.alias} onBind={target => bind(selected.alias,target)}/></>}
      </div> : selected.kind === 'tag' ? <h3>#{selected.sourceId}</h3>
        : <ReferenceDetail key={selected.kind + selected.sourceId} link={selected} data={data} onSelect={onSelect}/>}
    </> : <>
      <section className="journal-citations">
        <h3><Link2 size={15}/>In this note <span>{links.length}</span></h3>
        <div>{links.map(link => <InlineRef key={link.alias} data={data} link={link} onSelect={onSelect}/>)}</div>
        {!links.length && <p>Type <kbd>[[</kbd> to link notes, or <kbd>@</kbd> for game references.</p>}
        {tags.length > 0 && <div>{tags.map(tag => <button key={tag} onClick={() => onTag(tag)}>#{tag}</button>)}</div>}
      </section>
      {!!unresolved.length && <section className="journal-unresolved"><h3>Unresolved aliases <span>{unresolved.length}</span></h3>{unresolved.map(alias => <div key={alias}><button className="journal-repair-toggle" onClick={() => setRepair(repair === alias ? '' : alias)} aria-expanded={repair === alias}><span>[[{alias}]]</span><Link2 size={14}/></button>{repair === alias && <NoteTarget notes={notes} alias={alias} onBind={target => bind(alias,target)}/>}</div>)}</section>}
      {(links.length > 0 || tags.length > 0) && <div className="journal-bridges">
        <ToCanvas note={note} data={data}/>
        {links.some(row => row.kind === 'unique' || row.kind === 'base') && <ToVault note={note} data={data}/>}
        {links.some(row => row.kind === 'skill' || row.kind === 'support') && <ToTrial note={note} data={data}/>}
        {links.some(row => row.kind === 'passive') && <ToTree note={note} data={data}/>}
      </div>}
      <BuildLinks note={note} data={data} onSelect={onSelect}/>
      <PriceCheck note={note} data={data}/>
    </>}
    {failure && <p role="alert">{failure}</p>}
    <section className="journal-backlinks">
      <h3><Target size={14}/>{selected ? 'Other mentions' : 'Links here'} <span>{reverse.length}</span></h3>
      {!reverse.length ? <p>{selected ? 'No other note mentions this source.' : 'Link this note from another page to see it here.'}</p>
        : reverse.map(row => <button key={row.id} onClick={() => onOpen(row.id)}><FileText size={14}/><span><strong>{noteTitle(row)}</strong><small>{mention(row)}</small></span><MoveUpRight size={13}/></button>)}
    </section>
  </aside>;
}

function NoteTarget({ notes, alias, onBind }: { notes: Note[]; alias: string; onBind: (target: Note) => void }) {
  const [query, setQuery] = useState(alias);
  const [chosen,setChosen] = useState('');
  const normalized = query.trim().toLowerCase();
  const rows = notes.filter(note => [note.id,note.title,note.body].some(value => value.toLowerCase().includes(normalized))).slice(0,40);
  const target = rows.find(note => note.id === chosen);
  return <div className="journal-note-target">
    <label>Find target note<input value={query} onChange={event => {setQuery(event.target.value);setChosen('')}} placeholder="Title, text or ID"/></label>
    <select aria-label="Choose target note" value={target?.id ?? ''} onChange={event => setChosen(event.target.value)}>
      <option value="">Choose a notebook page</option>{rows.map(note => <option key={note.id} value={note.id}>{noteTitle(note)} · {note.id.slice(-8)}</option>)}
    </select>
    <Button size="sm" variant="outline" disabled={!target} onClick={() => {if(target)onBind(target)}}><Link2 size={14}/>Bind alias to note</Button>
  </div>;
}
