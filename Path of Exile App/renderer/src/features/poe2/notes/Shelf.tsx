import { useDeferredValue, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CloseIcon, FileText, Hash, Plus, SearchIcon, Star, Target } from '@/components/ui/icons';
import type { Sources } from '../canvas/types';
import type { Note, NoteLink, Notebook } from './types';
import { tagsOf, filterNotes } from './indexing';
import { Templates } from './Templates.tsx';
import { Transfer } from './Transfer';
import { ExampleReference } from './InlineRef';

type Props = Notebook & {
  data: Sources; query: string; buildId: string;
  onQuery: (value: string) => void; onOpen: (id: string) => void;
  onCreate: (title?: string, body?: string, links?: NoteLink[], buildId?: string) => void;
  onImport: (incoming: Notebook) => void;
  example?: Note; onReference: (link: NoteLink) => void;
};
const date = new Intl.DateTimeFormat(undefined, { day:'numeric', month:'short' });
const compare = (a: Note, b: Note) => Number(b.starred) - Number(a.starred) || b.updated - a.updated;
export const noteTitle = (note: Note) => note.title.trim() || 'Untitled';
function snippet(body: string) {
  return body.slice(0, 300).replace(/(^|\s)#[\p{L}\p{N}_-]+/gu, '$1')
    .replace(/^(?:#{1,6} |[-*] \[[ xX]\] )|\[\[|\]\]|[*_`>]/gm, '')
    .replace(/\s+/g, ' ').trim().slice(0, 120) || body.trim().slice(0, 120) || 'Empty note';
}

export function Shelf({ data, notes, activeId, query, onQuery, onOpen, onCreate, onImport, buildId,
  example, onReference }: Props) {
  const [scope, choose] = useState<'all'|'star'|'build'>('all');
  const search = useDeferredValue(query);
  const rows = useMemo(() => filterNotes(notes, search).filter(note => scope === 'all' ||
    (scope === 'star' ? note.starred : note.buildId === buildId)).sort(compare), [search, scope, notes, buildId]);
  const tags = useMemo(() => {
    const map = new Map<string,number>();
    for (const note of notes) for (const tag of tagsOf(note)) map.set(tag, (map.get(tag) || 0) + 1);
    return [...map].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [notes]);
  return <aside className="journal-shelf" aria-label="Notebook">
    <header>
      <Button size="sm" onClick={() => { choose('all'); onCreate(); }}><Plus size={15}/>New note</Button>
      <Templates data={data} onCreate={(...args) => { choose('all'); onCreate(...args); }}/>
      <Transfer notes={notes} activeId={activeId} onImport={next => { choose('all'); onImport(next); }}/>
    </header>
    <label className="journal-search"><SearchIcon size={15}/><input placeholder="Search notes or #tag" aria-label="Search notes"
      value={query} onChange={event => onQuery(event.target.value)}/>
      {query && <button aria-label="Clear search" onClick={() => onQuery('')}><CloseIcon size={14}/></button>}
    </label>
    <div className="journal-scopes">
      <button aria-pressed={scope === 'all'} onClick={() => choose('all')}>All <span>{notes.length}</span></button>
      <button aria-pressed={scope === 'star'} aria-label="Starred notes" title="Starred notes" onClick={() => choose('star')}><Star size={13}/></button>
      <button aria-pressed={scope === 'build'} onClick={() => choose('build')}><Target size={13}/>This build</button>
    </div>
    <div className="journal-list">{rows.map(row =>
      <button key={row.id} aria-current={activeId === row.id ? 'true' : undefined} onClick={() => onOpen(row.id)}>
        <strong>{row.starred ? <Star size={13} fill="currentColor"/> : <FileText size={13}/>}<span>{noteTitle(row)}</span></strong>
        <span>{snippet(row.body)}</span>
        <footer><time>{row.updated <= 8640000000000000 ? date.format(row.updated) : 'Imported'}</time>
          {row.buildId && <Target size={11}/>}{tagsOf(row).slice(0,2).map(tag => <small key={tag}>#{tag}</small>)}</footer>
      </button>)}
      {example && !query && scope === 'all' ? <section className="journal-example-links">
        <h2>In this example</h2>
        {example.links.map(link => <ExampleReference key={link.alias} link={link} data={data} onSelect={onReference}/>)}
      </section> : !rows.length && <div className="journal-empty">{notes.length ? 'No matching notes.' : 'Start a note or choose a template.'}
        {notes.length > 0 && <Button variant="ghost" size="sm" onClick={() => { choose('all'); onQuery(''); }}>Show all</Button>}</div>}
    </div>
    {tags.length > 0 && <section className="journal-tag-shelf">
      <h3><Hash size={13}/>Tags <span>{tags.length}</span></h3>
      {tags.map(([tag,count]) => <button key={tag} aria-pressed={query === '#' + tag}
        onClick={() => { choose('all'); onQuery(query === '#' + tag ? '' : '#' + tag); }}><span>#{tag}</span><small>{count}</small></button>)}
    </section>}
  </aside>;
}
