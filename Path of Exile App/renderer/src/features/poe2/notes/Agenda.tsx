import { Fragment, useMemo, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { ArrowRight, BookMarked, Check, ListChecks, SearchIcon } from '@/components/ui/icons';
import { useLab } from '../intelligence/lab';
import type { Note } from './types';
import { inlineTokens, type Inline } from './reader-model';
import { agendaNote, agendaMatches, changeAgendaTask, type AgendaNote, type AgendaTask } from './agenda-model';
import './agenda-style.css';

function TaskText({ tokens }: { tokens: Inline[] }) {
  return <>{tokens.map((token, index) => {
    let content: ReactNode;
    if (token.kind === 'text') content = token.text;
    else if (token.kind === 'code') content = <code>{token.text}</code>;
    else if (token.kind === 'ref') content = <span className="agenda-inline-ref" title={'Reference: ' + token.text}>{token.text}</span>;
    else if (token.kind === 'tag') content = <span className="agenda-inline-tag">#{token.text}</span>;
    else if (token.kind === 'link') content = <a href={token.url} target="_blank" rel="noreferrer">{token.text}</a>;
    else if (token.kind === 'strong') content = <strong><TaskText tokens={token.children}/></strong>;
    else if (token.kind === 'em') content = <em><TaskText tokens={token.children}/></em>;
    else if (token.kind === 'strike') content = <s><TaskText tokens={token.children}/></s>;
    return <Fragment key={index}>{content}</Fragment>;
  })}</>;
}

function NoteProgress({ done, total }: { done: number; total: number }) {
  return <div className="agenda-note-progress" aria-label={done + ' of ' + total + ' tasks completed'}>
    <span>{done}/{total}</span><i><b style={{ width: (total ? done / total * 100 : 0) + '%' }}/></i>
  </div>;
}

type Props = { notes: Note[]; onOpen: (id: string) => void; onChange: (note: Note) => void };
type Scope = 'open' | 'done' | 'all';

export function Agenda({ notes, onOpen, onChange }: Props) {
  const lab = useLab();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [build, setBuild] = useState('');
  const [noteId, setNoteId] = useState('');
  const [scope, setScope] = useState<Scope>('open');
  const [limit, setLimit] = useState(120);
  const cache = useRef(new Map<string, { body: string; row: AgendaNote }>());
  const builds = useMemo(() => new Map([...lab.entries, ...lab.checkpointEntries].map(entry => [entry.id, entry.name])), [lab.entries, lab.checkpointEntries]);
  const indexed = useMemo(() => {
    const next = new Map<string, { body: string; row: AgendaNote }>();
    const rows = notes.map(note => {
      const prior = cache.current.get(note.id);
      const row = prior?.body === note.body ? { ...prior.row, note } : agendaNote(note);
      next.set(note.id, { body: note.body, row });
      return row;
    }).filter(row => row.tasks.length);
    cache.current = next;
    return rows.sort((a,b) => Number(b.note.starred) - Number(a.note.starred) || b.note.updated - a.note.updated || a.note.title.localeCompare(b.note.title));
  }, [notes]);
  const tags = useMemo(() => [...new Set(indexed.flatMap(row => row.tags))].sort((a,b) => a.localeCompare(b)), [indexed]);
  const buildIds = useMemo(() => [...new Set(indexed.flatMap(row => row.note.buildId ? [row.note.buildId] : []))], [indexed]);
  const total = indexed.reduce((count, row) => count + row.tasks.length, 0);
  const done = indexed.reduce((count, row) => count + row.done, 0);
  const percent = total ? Math.round(done / total * 100) : 0;
  const filtered = useMemo(() => indexed.map(row => ({
    ...row,
    visible: row.tasks.filter(task => agendaMatches(row, task, query, tag, build, row.note.buildId ? builds.get(row.note.buildId) : undefined)),
  })).filter(row => row.visible.length), [indexed, query, tag, build, builds]);
  const selected = noteId ? filtered.filter(row => row.note.id === noteId) : filtered;
  const selectedTasks = selected.flatMap(row => row.visible.map(task => ({ row, task })));
  const visible = selectedTasks.filter(({ task }) => scope === 'all' || (scope === 'done' ? task.done : !task.done));
  const groups = new Map<string, { row: AgendaNote; tasks: AgendaTask[] }>();
  for (const item of visible.slice(0, limit)) {
    const group = groups.get(item.row.note.id) ?? { row: item.row, tasks: [] };
    group.tasks.push(item.task);
    groups.set(item.row.note.id, group);
  }

  function resetPagination() { setLimit(120); }

  function toggle(note: Note, task: AgendaTask) {
    const next = changeAgendaTask(note, task);
    if (next !== note) onChange(next);
  }

  function noteBuildName(note: Note) {
    return !note.buildId ? 'Unlinked note' : builds.get(note.buildId) ?? 'Unavailable build';
  }

  return <section className="notes-agenda" aria-label="Notebook task agenda">
    <header className="agenda-heading">
      <div><span>All notes</span><h2>Tasks</h2></div>
      <div className="agenda-global-progress"><strong>{done}<small> / {total}</small></strong><span>Checked</span><i><b style={{ width: percent + '%' }}/></i></div>
      <div className="agenda-stat"><strong>{total - done}</strong><span>Open tasks</span></div>
      <div className="agenda-stat"><strong>{indexed.length}</strong><span>Notes with tasks</span></div>
    </header>

    <div className="agenda-controls">
      <label className="agenda-search"><SearchIcon size={18} aria-hidden/><Input aria-label="Search note tasks" type="search" placeholder="Find tasks, note titles, builds or #tags" value={query} onChange={event => { setQuery(event.target.value); resetPagination(); }} /></label>
      <SpringSelect aria-label="Filter task tags" value={tag} onChange={event => { setTag(event.target.value); setNoteId(''); resetPagination(); }}>
        <option value="">All tags</option>{tags.map(value => <option key={value} value={value}>{'#' + value}</option>)}
      </SpringSelect>
      <SpringSelect aria-label="Filter task builds" value={build} onChange={event => { setBuild(event.target.value); setNoteId(''); resetPagination(); }}>
        <option value="">All builds</option>{indexed.some(row => !row.note.buildId) && <option value="__unlinked">Unlinked notes</option>}
        {buildIds.map(id => <option key={id} value={id}>{builds.get(id) ?? id}</option>)}
      </SpringSelect>
      <div className="agenda-scope" role="group" aria-label="Task completion status">
        {(['open','done','all'] as const).map(value => <Button key={value} size="sm" variant={scope === value ? 'secondary' : 'ghost'} aria-pressed={scope === value}
          onClick={() => { setScope(value); resetPagination(); }}>{value === 'open' ? 'Open' : value === 'done' ? 'Completed' : 'All'}</Button>)}
      </div>
    </div>

    <div className="agenda-layout">
      <aside className="agenda-notes" aria-label="Task notes">
        <header><BookMarked size={15} aria-hidden /><h3>By note</h3></header>
        <div className="agenda-note-list">
          <button type="button" className="agenda-note-nav" aria-current={!noteId ? 'true' : undefined} onClick={() => { setNoteId(''); resetPagination(); }}>
            <span><strong>All matching notes</strong><small>{filtered.length} notes</small></span>
            <ArrowRight size={14} aria-hidden />
          </button>
          {filtered.map(row => <button type="button" className="agenda-note-nav" key={row.note.id} aria-current={noteId === row.note.id ? 'true' : undefined}
            onClick={() => { setNoteId(row.note.id); resetPagination(); }}>
            <span><strong>{row.note.title}</strong><small>{noteBuildName(row.note)}</small><NoteProgress done={row.done} total={row.tasks.length}/></span>
          </button>)}
          {!filtered.length && <p className="agenda-muted">No notes match these filters.</p>}
        </div>
      </aside>

      <div className="agenda-task-pane">
        <header><span>{noteId ? selected[0]?.note.title ?? 'Selected note' : 'Matching tasks'}</span><small role="status">{visible.length} shown</small></header>
        <div className="agenda-task-list">
          {[...groups.values()].map(({ row, tasks }) => <section className="agenda-task-group" key={row.note.id}>
            <header>
              <div><h3>{row.note.title}</h3><small>{noteBuildName(row.note)}{row.tags.length ? ' · ' + row.tags.slice(0, 3).map(value => '#' + value).join(' ') : ''}</small></div>
              <div><NoteProgress done={row.done} total={row.tasks.length}/><Button size="sm" variant="ghost" onClick={() => onOpen(row.note.id)}>Open note <ArrowRight size={12} aria-hidden /></Button></div>
            </header>
            {tasks.map(task => <article className="agenda-task-row" key={task.marker} data-done={task.done} style={{ '--agenda-depth': Math.min(task.depth, 4) } as CSSProperties}>
              <input type="checkbox" checked={task.done} aria-label={(task.done ? 'Mark incomplete: ' : 'Mark complete: ') + (task.text || 'Untitled task').slice(0, 180)} onChange={() => toggle(row.note, task)}/>
              <div>{task.heading && <small className="agenda-task-heading">{task.heading}</small>}<span className="agenda-task-text"><TaskText tokens={inlineTokens(task.text || 'Untitled task')}/></span></div>
              {task.done && <Check size={15} className="agenda-done-icon" aria-hidden />}
            </article>)}
          </section>)}
          {visible.length > limit && <Button variant="outline" onClick={() => setLimit(value => value + 120)} className="agenda-more">Show more of {visible.length} tasks</Button>}
          {!visible.length && <div className="agenda-empty"><ListChecks size={34} aria-hidden /><h3>{total ? 'No matching ' + (scope === 'open' ? 'open ' : scope === 'done' ? 'completed ' : '') + 'tasks' : 'No checklists yet'}</h3>
            <p>{total ? 'Adjust your search, filters or completion status.' : 'Add a Markdown task line such as - [ ] Prepare a support gem to any note.'}</p>
            {total > 0 && <Button size="sm" variant="outline" onClick={() => { setQuery(''); setTag(''); setBuild(''); setNoteId(''); setScope('all'); resetPagination(); }}>Show all tasks</Button>}
          </div>}
        </div>
      </div>
    </div>
  </section>;
}
