import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { ArrowRight, BookMarked, ChevronDown, ChevronUp, Copy, ListChecks, Pencil, Plus, Target, Trash2 } from '@/components/ui/icons';
import { fetchJson } from '@/adapters/api';
import { useLab } from '../intelligence/lab';
import { useTarget } from '../target/useTarget';
import { destinations, openTool, type Tool } from '../tools';
import type { SkillsSnapshot } from '../skills-types';
import {
  addSuggestions, currentSuggestions, goalSuggestions, maxNotes, maxTasks, milestoneSuggestions,
  moveTask, parseSessionStore, sessionText, type SessionDesk, type SessionStore, type SessionTask,
} from './session-board-model';
import './session-board.css';

const storageKey = 'poe-companion.poe2.play-session-board.v1';
const tools = new Set(Object.keys(destinations));
let temporary: SessionStore | undefined;
type StorageState = { store: SessionStore; raw: string | null; durable: boolean; warning: string };

function initialStorage(): StorageState {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(storageKey);
    const store = parseSessionStore(raw, tools);
    return { store: temporary ?? store, raw, durable: !temporary, warning: temporary ? 'Session desk changes are in memory only.' : '' };
  } catch {
    return { store: temporary ?? { schemaVersion: 1, desks: [] }, raw, durable: false,
      warning: 'Desk storage is unavailable or invalid. Existing stored records are preserved; changes are in memory only.' };
  }
}

/** Read the latest validated desk, including the session-only fallback. */
export function readLiveSessionDesk(buildId: string) {
  const state = initialStorage();
  return { desk: state.store.desks.find(value => value.buildId === buildId), warning: state.warning };
}

function ToolPicker({ value, change, label }: { value: string; change: (tool: Tool | undefined) => void; label: string }) {
  return <SpringSelect aria-label={label} value={value} onChange={event => change(tools.has(event.target.value) ? event.target.value as Tool : undefined)}>
    <option value="">No destination</option>
    {(Object.entries(destinations) as Array<[Tool, (typeof destinations)[Tool]]>).map(([tool, details]) => <option key={tool} value={tool}>{details[1]}</option>)}
  </SpringSelect>;
}

export function SessionBoard() {
  const lab = useLab();
  const pairing = useTarget();
  const buildName = lab.entries.find(entry => entry.id === lab.id)?.name ?? 'Active character';
  const [storage, setStorage] = useState(initialStorage);
  const latest = useRef(storage);
  const root = useRef<HTMLElement>(null);
  const capture = useRef<HTMLInputElement>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskTool, setTaskTool] = useState<Tool>();
  const [editing, setEditing] = useState('');
  const [source, setSource] = useState('auto');
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  const [sort, setSort] = useState<'manual' | 'open' | 'done'>('manual');
  const [scope, setScope] = useState<'all' | 'open' | 'done'>('all');
  const [message, setMessage] = useState('');
  const [copyPreview, setCopyPreview] = useState('');
  const [skills, setSkills] = useState<SkillsSnapshot>();
  const [skillError, setSkillError] = useState('');
  const [attempt, setAttempt] = useState(0);

  const desk = storage.store.desks.find(value => value.buildId === lab.id) ?? {
    buildId: lab.id, buildName, notes: '', tasks: [],
  };
  const firstMilestone = lab.milestones.find(value => !value.done.includes('Reviewed')) ?? lab.milestones[0];
  const preferred = pairing.target ? 'target' : firstMilestone ? 'milestone:' + firstMilestone.id : 'current';
  const selectedSource = source === 'auto' ? preferred : source;
  const milestone = selectedSource.startsWith('milestone:') ? lab.milestones.find(value => selectedSource === 'milestone:' + value.id) : undefined;
  const target = selectedSource === 'target' ? pairing.target : undefined;
  const goal = target?.build ?? milestone?.build;
  const sourceName = target?.name ?? milestone?.name ?? 'Current build';
  const sourceKey = target?.id ?? milestone?.id ?? 'current';

  useEffect(() => {
    if (!goal || skills) return;
    let live = true;
    setSkillError('');
    fetchJson<SkillsSnapshot>('/poe2/skills/data.json').then(data => {
      if (live) setSkills(data);
    }).catch(error => { if (live) setSkillError(String(error)); });
    return () => { live = false; };
  }, [goal, skills, attempt]);

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.altKey && event.key.toLowerCase() === 'n' && root.current?.getClientRects().length && !root.current.closest('[hidden]')) {
        event.preventDefault();
        capture.current?.focus();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  useEffect(() => {
    setTaskTitle('');
    setEditing('');
    setMessage('');
    setCopyPreview('');
  }, [lab.id]);

  useEffect(() => { setChosen(new Set()); }, [lab.id, selectedSource]);

  const candidates = useMemo(() => {
    try {
      if (!goal) return currentSuggestions(lab.build);
      const goalTasks = goalSuggestions(lab.build, goal, sourceKey, skills, !!milestone);
      const stageTasks = milestone ? milestoneSuggestions(lab.milestones, milestone.id)
        .filter(task => !goalTasks.some(value => value.title === task.title)) : [];
      return [...goalTasks, ...stageTasks];
    } catch {
      return currentSuggestions(lab.build);
    }
  }, [lab.build, goal, sourceKey, skills, milestone, lab.milestones]);
  const existing = new Set(desk.tasks.map(task => task.origin));
  const suggestions = candidates.filter(suggestion => !existing.has(suggestion.id));
  const selected = suggestions.filter(suggestion => chosen.has(suggestion.id));
  const done = desk.tasks.filter(task => task.done).length;
  const open = desk.tasks.length - done;
  const visible = desk.tasks.filter(task => scope === 'all' || (scope === 'done' ? task.done : !task.done));
  if (sort !== 'manual') visible.sort((a, b) => sort === 'open' ? Number(a.done) - Number(b.done) : Number(b.done) - Number(a.done));
  const percent = desk.tasks.length ? Math.round(done / desk.tasks.length * 100) : 0;
  const nextTask = desk.tasks.find(task => !task.done);

  function changeDesk(change: (desk: SessionDesk) => SessionDesk) {
    try {
      const previous = latest.current;
      const current = previous.store.desks.find(value => value.buildId === lab.id) ?? { buildId: lab.id, buildName, notes: '', tasks: [] };
      const updated = { ...change(current), buildName };
      const nextStore = parseSessionStore(JSON.stringify({ schemaVersion: 1, desks: previous.store.desks.some(value => value.buildId === lab.id)
        ? previous.store.desks.map(value => value.buildId === lab.id ? updated : value)
        : [...previous.store.desks, updated] }), tools);
      const encoded = JSON.stringify(nextStore);
      let next = { ...previous, store: nextStore };
      if (previous.durable) {
        try {
          if (localStorage.getItem(storageKey) !== previous.raw) throw Error('Desk changed elsewhere.');
          localStorage.setItem(storageKey, encoded);
          next = { store: nextStore, raw: encoded, durable: true, warning: '' };
          temporary = undefined;
        } catch {
          temporary = nextStore;
          next = { ...next, durable: false, warning: 'Desk could not be saved or changed elsewhere. Existing stored records are preserved; current edits remain in memory.' };
        }
      } else temporary = nextStore;
      latest.current = next;
      setStorage(next);
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the session desk.');
      return false;
    }
  }

  function updateTask(id: string, patch: Partial<SessionTask>) {
    changeDesk(current => ({ ...current, tasks: current.tasks.map(task => task.id === id ? { ...task, ...patch } : task) }));
  }

  function addTask() {
    if (!taskTitle.trim() || desk.tasks.length >= maxTasks) return;
    const task: SessionTask = { id: crypto.randomUUID(), title: taskTitle.trim(), detail: '', done: false, tool: taskTool };
    if (changeDesk(current => ({ ...current, tasks: [...current.tasks, task] }))) {
      setTaskTitle('');
      setMessage('Task added.');
      capture.current?.focus();
    }
  }

  function addSelected() {
    if (!selected.length) return;
    if (selected.length > maxTasks - desk.tasks.length) {
      setMessage('This desk can hold up to ' + maxTasks + ' tasks.');
      return;
    }
    if (changeDesk(current => ({ ...current, tasks: addSuggestions(current.tasks, selected, () => crypto.randomUUID()) }))) {
      setChosen(new Set());
      setMessage(selected.length + ' suggested tasks added.');
    }
  }

  async function copy() {
    const text = sessionText(desk);
    try { await navigator.clipboard.writeText(text); setMessage('Session checklist copied.'); setCopyPreview(''); }
    catch { setMessage('Clipboard unavailable. Copy the text below.'); setCopyPreview(text); }
  }

  return <section className="play-session-board" ref={root} aria-label="Play session desk">
    <header className="session-board-heading">
      <div><span>Active build</span><h2>{buildName}</h2><p>{sourceName === 'Current build' ? 'Live session checklist' : 'Planning toward ' + sourceName}</p></div>
      <Button size="sm" variant="outline" onClick={copy}><Copy size={15} aria-hidden /> Copy session</Button>
    </header>
    <section className="session-board-progress" aria-label="Session progress">
      <div className="session-progress-main"><strong>{percent}%</strong><span>{done} of {desk.tasks.length} complete</span></div>
      <div className="session-progress-track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Completed tasks"><i style={{ width: percent + '%' }}/></div>
      <div className="session-progress-next"><small>{open ? 'Next task' : 'Session status'}</small><strong>{nextTask?.title ?? (desk.tasks.length ? 'All tasks checked' : 'Add your first task')}</strong></div>
      {nextTask?.tool && <Button size="sm" variant="secondary" onClick={() => openTool(nextTask.tool!)}>Open {destinations[nextTask.tool][1]} <ArrowRight size={14} aria-hidden /></Button>}
    </section>
    {(storage.warning || message) && <p className="session-board-notice" role="status">{[storage.warning, message].filter(Boolean).join(' · ')}</p>}
    {copyPreview && <textarea className="session-copy-preview" rows={4} readOnly value={copyPreview} aria-label="Copy session checklist text"/>}

    <div className="session-board-grid">
      <section className="session-task-pane" aria-label="Session checklist">
        <header><h3><ListChecks size={17} aria-hidden /> Checklist</h3><small>{open} open · {done} done</small></header>
        <form className="session-capture" onSubmit={event => { event.preventDefault(); addTask(); }}>
          <label className="session-capture-input"><Input ref={capture} aria-label="Quick capture task" placeholder="Capture a task…" maxLength={300} value={taskTitle} onChange={event => setTaskTitle(event.target.value)} /><kbd>Alt N</kbd></label>
          <ToolPicker label="Optional task destination" value={taskTool ?? ''} change={setTaskTool} />
          <Button type="submit" disabled={!taskTitle.trim() || desk.tasks.length >= maxTasks}><Plus size={15} aria-hidden /> Add</Button>
        </form>
        <div className="session-task-controls">
          <div role="group" aria-label="Task completion filter">
            {(['all','open','done'] as const).map(value => <Button key={value} size="sm" variant={scope === value ? 'secondary' : 'ghost'}
              aria-pressed={scope === value} onClick={() => setScope(value)}>{value === 'all' ? 'All' : value === 'open' ? 'Open' : 'Completed'}</Button>)}
          </div>
          <SpringSelect aria-label="Task sort order" value={sort} onChange={event => setSort(event.target.value as typeof sort)}>
            <option value="manual">Manual order</option><option value="open">Open first</option><option value="done">Completed first</option>
          </SpringSelect>
        </div>
        <div className="session-task-list">
          {visible.map(task => {
            const index = desk.tasks.indexOf(task);
            return <article className="session-task" key={task.id} data-done={task.done} data-next={task.id === nextTask?.id}>
              <input type="checkbox" checked={task.done} aria-label={'Complete ' + task.title} onChange={event => updateTask(task.id, { done: event.target.checked })}/>
              <div className="session-task-copy">
                {editing === task.id ? <div className="session-task-edit">
                  <Input aria-label="Edit task title" maxLength={300} value={task.title} onChange={event => { if (event.target.value.trim()) updateTask(task.id, { title: event.target.value }); }}/>
                  <textarea aria-label="Edit task detail" maxLength={1500} rows={2} value={task.detail} onChange={event => updateTask(task.id, { detail: event.target.value })}/>
                  <ToolPicker label="Edit task destination" value={task.tool ?? ''} change={tool => updateTask(task.id, { tool })}/>
                  <Button size="sm" variant="outline" onClick={() => setEditing('')}>Done</Button>
                </div> : <><strong>{task.title}</strong>{task.detail && <p>{task.detail}</p>}
                  {task.tool && <button type="button" className="session-task-link" onClick={() => openTool(task.tool!)}>{destinations[task.tool][1]} <ArrowRight size={12} aria-hidden /></button>}</>}
              </div>
              <div className="session-task-actions">
                <Button size="sm" variant="ghost" aria-label={'Move ' + task.title + ' earlier'} disabled={sort !== 'manual' || index === 0} onClick={() => changeDesk(current => ({ ...current, tasks: moveTask(current.tasks, task.id, -1) }))}><ChevronUp size={14} aria-hidden /></Button>
                <Button size="sm" variant="ghost" aria-label={'Move ' + task.title + ' later'} disabled={sort !== 'manual' || index >= desk.tasks.length - 1} onClick={() => changeDesk(current => ({ ...current, tasks: moveTask(current.tasks, task.id, 1) }))}><ChevronDown size={14} aria-hidden /></Button>
                <Button size="sm" variant="ghost" aria-label={'Edit ' + task.title} onClick={() => setEditing(value => value === task.id ? '' : task.id)}><Pencil size={14} aria-hidden /></Button>
                <Button size="sm" variant="ghost" aria-label={'Remove ' + task.title} onClick={() => changeDesk(current => ({ ...current, tasks: current.tasks.filter(value => value.id !== task.id) }))}><Trash2 size={14} aria-hidden /></Button>
              </div>
            </article>;
          })}
          {!visible.length && <div className="session-empty"><ListChecks size={30} aria-hidden /><h4>{desk.tasks.length ? 'No tasks in this view' : 'Your session is open'}</h4><p>{desk.tasks.length ? 'Change the completion filter to view other tasks.' : 'Capture a task above or select a suggestion from the active plan.'}</p>
            {!desk.tasks.length ? <Button type="button" size="sm" variant="outline" onClick={() => capture.current?.focus()}><Plus size={14} aria-hidden="true"/> Capture first task</Button>
              : <Button type="button" size="sm" variant="ghost" onClick={() => setScope('all')}>Show all tasks</Button>}
          </div>}
        </div>
      </section>

      <div className="session-side">
        <section className="session-suggestions-pane" aria-label="Suggested session tasks">
          <header><h3><Target size={17} aria-hidden /> Plan suggestions</h3><small>{suggestions.length} available</small></header>
          <SpringSelect aria-label="Choose session suggestion source" value={selectedSource === 'target' && !target || selectedSource.startsWith('milestone:') && !milestone ? 'current' : selectedSource}
            onChange={event => { setSource(event.target.value); setChosen(new Set()); }}>
            <option value="current">Current build holes</option>
            {pairing.target && <option value="target">Target · {pairing.target.name}</option>}
            {lab.milestones.map(value => <option key={value.id} value={'milestone:' + value.id}>Lv {value.level} · {value.name}</option>)}
          </SpringSelect>
          {goal && !skills && <p className="session-board-notice">{skillError ? 'Gem details unavailable.' : 'Loading pinned gem suggestions…'} {skillError && <Button variant="outline" size="sm" onClick={() => setAttempt(n => n + 1)}>Retry</Button>}</p>}
          <div className="session-suggestion-controls">
            <Button size="sm" variant="ghost" disabled={!suggestions.length} onClick={() => setChosen(new Set(suggestions.map(item => item.id)))}>Select all</Button>
            <Button size="sm" variant="ghost" disabled={!selected.length} onClick={() => setChosen(new Set())}>Clear</Button>
            <Button size="sm" disabled={!selected.length || selected.length > maxTasks - desk.tasks.length} onClick={addSelected}>Add selected ({selected.length})</Button>
          </div>
          <div className="session-suggestion-list">
            {suggestions.map(item => <label className="session-suggestion" key={item.id}>
              <input type="checkbox" checked={chosen.has(item.id)} onChange={event => setChosen(previous => {
                const next = new Set(previous); if (event.target.checked) next.add(item.id); else next.delete(item.id); return next;
              })}/>
              <span><small>{item.category}</small><strong>{item.title}</strong><p>{item.detail}</p></span>
            </label>)}
            {!suggestions.length && <p className="session-muted">No additional suggestions for this source.</p>}
          </div>
        </section>
        <section className="session-notes-pane" aria-label="Quick session notes">
          <header><h3><BookMarked size={17} aria-hidden /> Quick notes</h3><small>{desk.notes.length.toLocaleString()} characters</small></header>
          <textarea aria-label="Session notes" rows={5} maxLength={maxNotes} placeholder="Drops to inspect, routes, observations or reminders…" value={desk.notes}
            onChange={event => changeDesk(current => ({ ...current, notes: event.target.value }))}/>
          <small className="session-muted">Notes belong to {buildName}.</small>
        </section>
      </div>
    </div>
  </section>;
}
