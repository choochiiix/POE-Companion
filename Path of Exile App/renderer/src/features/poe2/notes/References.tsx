import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, FileText, Link2, MoveUpRight, Plus, Target } from '@/components/ui/icons';
import type { Sources } from '../canvas/types';
import { backlinks, usedLinks, tagsOf } from './indexing';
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
  onTag: (tag: string) => void; onAppend: (link: NoteLink) => void;
};
export function References({ note, notes, data, selected, onOpen, onTag, onSelect, onAppend }: Props) {
  const links = useMemo(() => usedLinks(note).filter(link => link.kind !== 'tag'), [note]);
  const tags = useMemo(() => tagsOf(note), [note]);
  const reverse = useMemo(() => backlinks(notes, selected || {
    kind:'note',sourceId:note.id,title:noteTitle(note),
  }).filter(row => row.id !== note.id), [notes, note, selected]);
  const target = selected?.kind === 'note' ? notes.find(row => row.id === selected.sourceId) : undefined;
  return <aside className="journal-dock" aria-label="Note references">
    {selected ? <>
      <div className="journal-dock-head"><Button variant="ghost" size="sm" onClick={() => onSelect()}>
        <ArrowLeft size={14}/>All links</Button>
        <Button variant="outline" size="sm" onClick={() => onAppend(selected)}><Plus size={13}/>Append</Button></div>
      {selected.kind === 'note' ? <div className="journal-linked-note">
        <h3>{target ? noteTitle(target) : selected.title}</h3>
        {target ? <><p>{target.body.slice(0,420)}</p><Button size="sm" onClick={() => onOpen(target.id)}>Open note <MoveUpRight size={14}/></Button></>
          : <small>The linked note is missing. Its original identity is preserved.</small>}
      </div> : selected.kind === 'tag' ? <h3>#{selected.sourceId}</h3>
        : <ReferenceDetail key={selected.kind + selected.sourceId} link={selected} data={data} onSelect={onSelect}/>}
    </> : <>
      <section className="journal-citations">
        <h3><Link2 size={15}/>In this note <span>{links.length}</span></h3>
        <div>{links.map(link => <InlineRef key={link.alias} data={data} link={link} onSelect={onSelect}/>)}</div>
        {!links.length && <p>Type <kbd>@</kbd> in the editor to link gems, uniques, currency, passives or other notes.</p>}
        {tags.length > 0 && <div>{tags.map(tag => <button key={tag} onClick={() => onTag(tag)}>#{tag}</button>)}</div>}
      </section>
      {(links.length > 0 || tags.length > 0) && <div className="journal-bridges">
        <ToCanvas note={note} data={data}/>
        {links.some(row => row.kind === 'unique' || row.kind === 'base') && <ToVault note={note} data={data}/>}
        {links.some(row => row.kind === 'skill' || row.kind === 'support') && <ToTrial note={note} data={data}/>}
        {links.some(row => row.kind === 'passive') && <ToTree note={note} data={data}/>}
      </div>}
      <BuildLinks note={note} data={data} onSelect={onSelect}/>
      <PriceCheck note={note} data={data}/>
    </>}
    <section className="journal-backlinks">
      <h3><Target size={14}/>{selected ? 'Other mentions' : 'Links here'} <span>{reverse.length}</span></h3>
      {!reverse.length ? <p>{selected ? 'No other note mentions this source.' : 'Link this note with @ in another note to see it here.'}</p>
        : reverse.map(row => <button key={row.id} onClick={() => onOpen(row.id)}><FileText size={14}/><span>{noteTitle(row)}</span><MoveUpRight size={13}/></button>)}
    </section>
  </aside>;
}
