import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { ArrowLeft, ArrowRight, BookMarked, Check, ListChecks, SearchIcon } from '@/components/ui/icons';
import { useLab } from '../intelligence/lab';
import type { Sources } from '../canvas/types';
import type { Note, NoteLink } from './types';
import { ReferenceDetail } from './InlineRef';
import { NoteText } from './Reader';
import { agendaNote, agendaMatches, changeAgendaTask, inTaskScope, taskCountLabel, type TaskScope, type AgendaNote, type AgendaTask } from './agenda-model';
import './agenda-style.css';

function NoteProgress({ done, total }: { done: number; total: number }) {
  return <div className="agenda-note-progress" aria-label={done + ' of ' + total + ' tasks completed'}>
    <span>{done}/{total}</span><i><b style={{ width: (total ? done / total * 100 : 0) + '%' }}/></i>
  </div>;
}

type Props = { active: boolean; data: Sources; notes: Note[]; onOpen: (id: string) => void; onChange: (note: Note) => void };

export function Agenda({ active, data, notes, onOpen, onChange }: Props) {
  const lab = useLab();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [build, setBuild] = useState('');
  const [noteId, setNoteId] = useState('');
  const [scope, setScope] = useState<TaskScope>('open');
  const [trail, setTrail] = useState<NoteLink[]>([]);
  const reference = trail.at(-1);
  const detail = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!active) setTrail([]); }, [active]);
  useEffect(() => {
    if (reference && detail.current) {
      detail.current.scrollTop = 0;
      detail.current.focus();
    }
  }, [reference]);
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
  const percent = total ? done / total * 100 : 0;
  const filtered = useMemo(() => indexed.map(row => ({
    ...row,
    visible: row.tasks.filter(task => agendaMatches(row, task, query, tag, build, row.note.buildId ? builds.get(row.note.buildId) : undefined)),
  })).filter(row => row.visible.length), [indexed, query, tag, build, builds]);
  const selectedNote = noteId ? indexed.find(row => row.note.id === noteId)?.note : undefined;
  const selected = noteId ? filtered.filter(row => row.note.id === noteId) : filtered;
  const selectedTasks = selected.flatMap(row => row.visible.map(task => ({ row, task })));
  const completed = selectedTasks.filter(({ task }) => task.done).length;
  const counts = { open: selectedTasks.length - completed, done: completed, all: selectedTasks.length };
  const visible = selectedTasks.filter(({ task }) => inTaskScope(task, scope));
  const byNote = filtered.map(({ note, visible }) => ({
    note, count: visible.filter(task => inTaskScope(task, scope)).length,
  }));
  const groups = new Map<string, { row: AgendaNote; tasks: AgendaTask[] }>();
  for (const item of visible.slice(0, limit)) {
    const group = groups.get(item.row.note.id) ?? { row: item.row, tasks: [] };
    group.tasks.push(item.task);
    groups.set(item.row.note.id, group);
  }

  function resetPagination() { setLimit(120); }

  function filterByTag(value: string) {
    if (!tags.includes(value)) return;
    setTag(value);
    setNoteId('');
    resetPagination();
  }

  function inspect(link: NoteLink) {
    if (link.kind === 'note' && notes.some(note => note.id === link.sourceId)) onOpen(link.sourceId);
    else if (link.kind === 'tag' && tags.includes(link.sourceId)) filterByTag(link.sourceId);
    else setTrail([link]);
  }

  function toggle(note: Note, task: AgendaTask) {
    const next = changeAgendaTask(note, task);
    if (next !== note) onChange(next);
  }

  function noteBuildName(note: Note) {
    return !note.buildId ? 'Unlinked note' : builds.get(note.buildId) ?? 'Unavailable build';
  }

  return <section className="notes-agenda" aria-label="Notebook task agenda">
    <header className="agenda-heading">
      <div className="agenda-meter" aria-hidden="true">
        <svg viewBox="0 0 44 44" fill="none" strokeWidth="3">
          <circle cx="22" cy="22" r="19" stroke="var(--control-border)"/>
          <circle cx="22" cy="22" r="19" stroke="currentColor" strokeLinecap="round"
            pathLength="100" strokeDasharray={percent + ' 100'} transform="rotate(-90 22 22)"/>
        </svg>
        {total && total === done ? <Check size={22}/> : <ListChecks size={21}/>}
      </div>
      <div>
        <h2>{total ? total === done ? 'All tasks complete' : (total - done) + (total - done === 1 ? ' open task' : ' open tasks') : 'Tasks'}</h2>
        <span>{done} of {total} complete · {indexed.length} {indexed.length === 1 ? 'note' : 'notes'}</span>
      </div>
      <div className="agenda-scope" role="group" aria-label="Task completion status">
        {(['open','done','all'] as const).map(value => <Button key={value} size="sm" variant={scope === value ? 'secondary' : 'ghost'} aria-pressed={scope === value}
          onClick={() => { setScope(value); resetPagination(); }}>
          {value === 'open' ? 'Open' : value === 'done' ? 'Completed' : 'All'} <span>{counts[value]}</span>
        </Button>)}
      </div>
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
      {indexed.length > 1 && <div className="agenda-note-picker">
        <SpringSelect aria-label="Filter tasks by note" value={noteId} onChange={event => { setNoteId(event.target.value); resetPagination(); }}>
          <option value="" data-meta={taskCountLabel(byNote.reduce((n, row) => n + row.count, 0), scope)}>All matching notes</option>
          {selectedNote && !selected.length && <option value={noteId} data-meta={taskCountLabel(0, scope)}>{selectedNote.title || 'Untitled note'}</option>}
          {byNote.map(({ note, count }) => <option key={note.id} value={note.id} data-meta={taskCountLabel(count, scope)}>{note.title || 'Untitled note'}</option>)}
        </SpringSelect>
      </div>}
    </div>

    <div className="agenda-layout" data-multiple={indexed.length > 1}>
      <aside className="agenda-notes" aria-label="Task notes">
        <header><BookMarked size={15} aria-hidden /><h3>By note</h3></header>
        <div className="agenda-note-list">
          <button type="button" className="agenda-note-nav" aria-current={!noteId ? 'true' : undefined} onClick={() => { setNoteId(''); resetPagination(); }}>
            <span><strong>All matching notes</strong><small>{filtered.length} {filtered.length === 1 ? 'note' : 'notes'}</small></span>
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
        <header><span>{noteId ? selectedNote?.title || 'Selected note' : 'Matching tasks'}</span><small role="status">{Math.min(visible.length, limit)}{visible.length > limit && ' of ' + visible.length} shown</small></header>
        <div className="agenda-task-list">
          {[...groups.values()].map(({ row, tasks }) => {
            const context = { links: new Map(row.note.links.map(link => [link.alias, link])), data, onSelect: inspect, onTag: filterByTag };
            return <section className="agenda-task-group" key={row.note.id}>
              <header>
                <div><h3>{row.note.title}</h3><small>{noteBuildName(row.note)}{row.tags.length ? ' · ' + row.tags.slice(0, 3).map(value => '#' + value).join(' ') : ''}</small></div>
                <div><NoteProgress done={row.done} total={row.tasks.length}/><Button size="sm" variant="ghost" onClick={() => onOpen(row.note.id)}>Open note <ArrowRight size={12} aria-hidden /></Button></div>
              </header>
              {tasks.map(task => <article className="agenda-task-row" key={task.marker} data-done={task.done} style={{ '--agenda-depth': Math.min(task.depth, 4) } as CSSProperties}>
                <input type="checkbox" checked={task.done} aria-label={(task.done ? 'Mark incomplete: ' : 'Mark complete: ') + (task.text || 'Untitled task').slice(0, 180)} onChange={() => toggle(row.note, task)}/>
                <div>{task.heading && <small className="agenda-task-heading">{task.heading}</small>}<span className="agenda-task-text"><NoteText text={task.text || 'Untitled task'} context={context}/></span></div>
                {task.done && <Check size={15} className="agenda-done-icon" aria-hidden />}
              </article>)}
            </section>;
          })}
          {visible.length > limit && <Button variant="outline" onClick={() => setLimit(value => value + 120)} className="agenda-more">Show more of {visible.length} tasks</Button>}
          {!visible.length && <div className="agenda-empty"><ListChecks size={34} aria-hidden /><h3>{total ? 'No matching ' + (scope === 'open' ? 'open ' : scope === 'done' ? 'completed ' : '') + 'tasks' : 'No checklists yet'}</h3>
            <p>{total ? 'Adjust your search, filters or completion status.' : 'Add a Markdown task line such as - [ ] Prepare a support gem to any note.'}</p>
            {total > 0 && <Button size="sm" variant="outline" onClick={() => { setQuery(''); setTag(''); setBuild(''); setNoteId(''); setScope('all'); resetPagination(); }}>Show all tasks</Button>}
          </div>}
        </div>
      </div>
    </div>
    <Dialog open={active && !!reference} onOpenChange={open => { if (!open) setTrail([]); }}>
      <DialogContent className="agenda-reference" aria-describedby={undefined}
        onOpenAutoFocus={event => { event.preventDefault(); detail.current?.focus(); }}>
        <DialogHeader>
          {trail.length > 1 && <Button variant="ghost" size="icon-sm" aria-label="Previous reference"
            onClick={() => setTrail(old => old.slice(0, -1))}><ArrowLeft size={16}/></Button>}
          <DialogTitle>Task reference</DialogTitle>
        </DialogHeader>
        <div className="agenda-reference-body" ref={detail} tabIndex={-1}>
          {reference && <ReferenceDetail link={reference} data={data} onSelect={next => setTrail(old => [...old.slice(-39), next])}/>}
        </div>
      </DialogContent>
    </Dialog>
  </section>;
}
