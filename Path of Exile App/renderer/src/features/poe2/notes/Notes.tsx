import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Check, CloseIcon, Copy, Eye, FileText, ListTodo, Network, NotebookPen, PanelLeft,
  ArrowLeft, ArrowRight, PanelRight, Pencil, Plus, Star, SquareSplitHorizontal, Target, Trash2, Undo2 } from '@/components/ui/icons';
import type { Props } from '../platform';
import { useLab } from '../intelligence/lab';
import { loadPoe2ReferenceData } from '../theory-data';
import { withDictionary } from '../compendium/library-model';
import type { Sources } from '../canvas/types';
import { useTool } from '../tools';
import { editLiveNotebook, flushNotebook, readLiveNotebook, subscribeNotebook, writeLiveNotebook } from './bridge';
import { addReference, backlinks } from './indexing';
import { takeNoteRef } from './send';
import { takeNoteId } from './open';
import { NoteHistory } from './History';
import { Refactor } from './Refactor';
import { validateNote } from './storage';
import { Shelf, noteTitle } from './Shelf';
import { SourceEditor } from './SourceEditor';
import { InkEditor } from './InkEditor';
import { Reader } from './Reader';
import { References } from './References';
import { Agenda } from './Agenda';
import { Constellation } from './Constellation';
import { maxBody, maxTitle, maxNotes, type Note, type Notebook, type NoteLink, type LinkChoice } from './types';
import './notes.css';

const views = [
  ['edit', Pencil, 'Write'], ['split', SquareSplitHorizontal, 'Source'], ['read', Eye, 'Read'],
  ['graph', Network, 'Graph'], ['tasks', ListTodo, 'Tasks'],
] as const;
type View = typeof views[number][0];
const empty: Sources = { issues: [] };
const incomingTitle = (text: string) => text.slice(0,maxTitle).replace(/[\ud800-\udbff]$/, '');

function blank(title = '', body = '', links: NoteLink[] = [], buildId?: string): Note {
  const time = Date.now();
  return { id: crypto.randomUUID(), created: time, updated: time, starred: false, title, body, links, buildId };
}

/** A read-only example until the player chooses to keep it. */
function sample(): Note {
  const links: NoteLink[] = [
    { kind:'skill', title:'Spark', alias:'Spark', sourceId:'Metadata/Items/Gems/SkillGemSpark' },
    { kind:'support', title:'Rapid Casting I', alias:'Rapid Casting I', sourceId:'Metadata/Items/Gems/SupportGemArcaneTempo' },
    { kind:'skill', title:'Orb of Storms', alias:'Orb of Storms', sourceId:'Metadata/Items/Gems/SkillGemOrbOfStorms' },
    { kind:'unique', title:'Goldrim', alias:'Goldrim', sourceId:'unique:50' },
    { kind:'unique', title:'Wanderlust', alias:'Wanderlust', sourceId:'unique:109' },
  ];
  return blank('A fresh start with Spark', [
    '#league-start  #lightning  #experiment', '',
    '## Test the feel of the first few zones',
    'Start with [[Spark]]. Time a second pass through the same area with [[Rapid Casting I]] linked. Watch the Mana globe between packs.', '',
    '> Try [[Orb of Storms]] against the boss. Does the extra setup feel worthwhile?', '',
    '## Gear to watch for',
    '- [ ] Compare [[Goldrim]] against the current helmet.',
    '- [ ] Check the movement speed on [[Wanderlust]].', '',
    '## After the run', 'Record the time, remaining Mana and anything that slowed the run down.',
  ].join('\n'), links);
}

export default function Notes({ active }: Props) {
  const { id: buildId, entries } = useLab();
  const { notes, activeId, fresh, warning, writing } = useSyncExternalStore(subscribeNotebook,readLiveNotebook);
  const [data, load] = useState<Sources>(empty);
  const [example] = useState(sample);
  const [shelf, showShelf] = useState(true);
  const [dock, showDock] = useState(false);
  const [query, search] = useState('');
  const [view, switchView] = useState<View>('read');
  const [selected, inspect] = useState<NoteLink>();
  const [inbox, receive] = useState<ReturnType<typeof takeNoteRef>>();
  const [trail, setTrail] = useState<{ back: string[]; forward: string[] }>({ back: [], forward: [] });
  const [removed, undo] = useState<Note>();
  const [deleting, confirm] = useState('');
  const [error, warn] = useState('');
  const titleField = useRef<HTMLInputElement>(null);
  const shelfToggle = useRef<HTMLButtonElement>(null);
  const dockToggle = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLElement>(null);
  const [compact, setCompact] = useState(false);
  const [drawer, setDrawer] = useState<'shelf'|'dock'>();
  const note = notes.find(row => row.id === activeId) ?? (fresh ? example : undefined);
  const isSample = !!fresh && note === example;
  const bound = entries.find(entry => entry.id === note?.buildId);
  const activeBuild = entries.find(entry => entry.id === buildId);
  const current = view === 'tasks' && !notes.length ? 'read' : view;
  useEffect(() => {
    let live = true;
    loadPoe2ReferenceData().then(sources => { if (live) load(withDictionary(sources)); });
    const observer = new ResizeObserver(([entry]) => setCompact(entry.contentRect.width < 965));
    if (root.current) observer.observe(root.current);
    return () => { live = false; observer.disconnect(); flushNotebook(); };
  }, []);
  useEffect(() => { if (!active) { setDrawer(undefined); flushNotebook(); } }, [active]);
  useEffect(() => { if (!compact) setDrawer(undefined); }, [compact]);
  useLayoutEffect(() => {
    if (!active || !compact || !drawer) return;
    // Opening a reference replaces the shelf, including the focused example link.
    const panel = root.current?.querySelector('.journal-' + drawer);
    panel?.querySelector<HTMLButtonElement>('button:enabled')?.focus();
  }, [active, compact, drawer, selected]);
  function closeDrawer() {
    if (!drawer) return;
    setDrawer(undefined);
    (drawer === 'shelf' ? shelfToggle : dockToggle).current?.focus();
  }
  useTool('notes', () => {
    const destination = takeNoteId();
    if (destination) open(destination);
    const incoming = takeNoteRef();
    if (incoming) { receive(incoming); switchView('read'); setDrawer(undefined); }
  }, active);
  useTool('newNote', () => create('', '', [], buildId), active);
  const choose = (next: View) => { switchView(next); setDrawer(undefined); confirm(''); };
  function persist(next: Notebook) {
    if (next.notes.length > maxNotes) { warn('This notebook has reached its ' + maxNotes + '-note limit.'); return false; }
    const issue = writeLiveNotebook(next);
    if (issue && readLiveNotebook().notes !== next.notes) { warn(issue); return false; }
    warn('');
    return true;
  }
  function open(id: string, next: View = 'read', record = true) {
    const live = readLiveNotebook();
    if (!live.notes.some(value => value.id === id)) { warn('This note is unavailable.'); return false; }
    if (id !== live.activeId) {
      if (!persist({ notes:live.notes,activeId:id })) return false;
      if (record && live.activeId) setTrail(old => ({ back: [...old.back,live.activeId].slice(-80), forward: [] }));
    }
    choose(next); inspect(undefined);
    return true;
  }
  const available = (ids: string[]) => ids.filter(id => id !== activeId && notes.some(row => row.id === id));
  function navigate(direction: 'back'|'forward') {
    const history = available(trail[direction]);
    const id = history.pop();
    if (!id || !open(id,'read',false)) return;
    const opposite = direction === 'back' ? 'forward' : 'back';
    setTrail(old => ({ ...old, [direction]: history, [opposite]: [...old[opposite],activeId].slice(-80) }));
  }
  function add(incoming: Notebook, next: View = 'read') {
    const live = readLiveNotebook();
    if (!persist({notes:[...incoming.notes,...live.notes],activeId:incoming.activeId})) return false;
    if (live.activeId && live.activeId !== incoming.activeId) setTrail(old => ({ back: [...old.back,live.activeId].slice(-80), forward: [] }));
    choose(next); search(''); inspect(undefined);
    return true;
  }
  function create(title = '', body = '', links: NoteLink[] = [], anchor?: string) {
    const draft = blank(title,body,links,anchor);
    if (add({notes:[draft],activeId:draft.id}, body ? 'read' : 'edit') && !body) {
      requestAnimationFrame(() => titleField.current?.focus());
    }
  }
  function edit(changed: Note) {
    try {
      const row = validateNote({ ...changed, updated: Math.max(Date.now(),changed.created) });
      if (row.id === example.id && isSample) { add({notes:[row],activeId:row.id},current); return; }
      const live = readLiveNotebook();
      if (!live.notes.some(value => value.id === row.id)) throw Error('The note is no longer available.');
      editLiveNotebook({ activeId:live.activeId, notes:live.notes.map(value => value.id === row.id ? row : value) });
      warn('');
    } catch (error) { warn(String(error)); }
  }
  function remove(row: Note) {
    const rest = notes.filter(value => value.id !== row.id);
    if (persist({notes:rest,activeId:rest[0]?.id || ''})) {
      undo(row); choose('read'); inspect(undefined); search('');
    }
  }
  function select(link?: NoteLink) {
    if (link?.kind === 'note' && notes.some(row => row.id === link.sourceId)) { open(link.sourceId); return; }
    if (link?.kind === 'tag') { tag(link.sourceId); return; }
    inspect(link); showDock(true); if (compact) setDrawer('dock');
  }
  function tag(value: string) {
    search('#' + value); showShelf(true); if (compact) setDrawer('shelf');
  }
  function append(choice: LinkChoice, text = '', asNew = false) {
    try {
      const base = !note || asNew || isSample ? blank(incomingTitle(choice.title), '', [], buildId) : note;
      const body = base.body + (base.body && !base.body.endsWith('\n') ? '\n' : '');
      const result = addReference({ ...base,body }, choice, body.length, body.length).note;
      result.body = result.body.trimEnd() + (text ? ' — ' + text : '');
      if (result.body.length > maxBody) throw Error('This addition would exceed the note limit.');
      const row = validateNote(result);
      if (base === note) edit(row);
      else if (!add({notes:[row],activeId:row.id})) return;
      receive(undefined); choose('read');
    } catch (reason) { warn(String(reason)); }
  }
  const library = compact ? drawer === 'shelf' : shelf;
  const details = current !== 'tasks' && (compact ? drawer === 'dock' : dock);
  return <section className="journal" ref={root} data-shelf={library} data-dock={details && !!note} data-compact={compact}
    onKeyDown={event => {
      if (event.key === 'Escape') { closeDrawer(); confirm(''); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); flushNotebook(); }
    }}>
    <header className="journal-mast">
      <Button ref={shelfToggle} variant="ghost" size="icon-sm" title="Show notes list" aria-label="Show notes list" aria-pressed={library}
        onClick={() => compact ? setDrawer(library ? undefined : 'shelf') : showShelf(!shelf)}><PanelLeft size={16}/></Button>
      <h1><NotebookPen size={20}/>Notes</h1>
      {(available(trail.back).length > 0 || available(trail.forward).length > 0) &&
      <div className="journal-navigation" role="group" aria-label="Note history">
        <Button variant="ghost" size="icon-sm" title="Previous note" aria-label="Previous note" disabled={!available(trail.back).length} onClick={() => navigate('back')}><ArrowLeft size={16}/></Button>
        <Button variant="ghost" size="icon-sm" title="Next note" aria-label="Next note" disabled={!available(trail.forward).length} onClick={() => navigate('forward')}><ArrowRight size={16}/></Button>
      </div>}
      {(!library || compact) && <Button size="icon-sm" variant="outline" aria-label="New note" title="New note" onClick={() => create()}><Plus size={16}/></Button>}
      <nav aria-label="Journal views">
        {views.map(([id,Icon,label]) => <button key={id} aria-label={label} title={label}
          aria-pressed={current === id} disabled={id === 'tasks' ? !notes.length : !note} onClick={() => {
            if (isSample && (id === 'edit' || id === 'split')) add({notes:[example],activeId:example.id},id);
            else choose(id);
          }}><Icon size={14}/><span>{label}</span></button>)}
      </nav>
      <small role="status">{warning ? 'Session only' : writing ? 'Saving…' : isSample ? 'Example' : <><Check size={13}/>Saved locally</>}</small>
      {current !== 'tasks' && <Button ref={dockToggle} disabled={!note} variant="ghost" size="sm" className="journal-reference-toggle" title="Show references" aria-label="Show references"
        aria-pressed={details} onClick={() => compact ? setDrawer(details ? undefined : 'dock') : showDock(!dock)}><PanelRight size={16}/><span>References</span></Button>}
    </header>
    {(warning || error || data.issues.length > 0) && <div className="journal-issue" role="alert">{[warning,error,...data.issues].filter(Boolean).join(' ')}</div>}
    {removed && <div className="journal-notice"><span>Removed {noteTitle(removed)}</span>
      <Button size="sm" variant="outline" onClick={() => { if (add({notes:[removed],activeId:removed.id})) undo(undefined); }}><Undo2 size={13}/>Undo</Button>
      <Button size="icon-sm" variant="ghost" aria-label="Dismiss" onClick={() => undo(undefined)}><CloseIcon size={14}/></Button></div>}
    {inbox && <div className="journal-notice"><span><strong>{inbox.choice.title}</strong>{inbox.text && ' · ' + inbox.text}</span>
      {note && !isSample && <Button size="sm" onClick={() => append(inbox.choice,inbox.text)}>Append to current note</Button>}
      <Button variant="outline" size="sm" onClick={() => append(inbox.choice,inbox.text,true)}>New linked note</Button>
      <Button size="icon-sm" variant="ghost" aria-label="Dismiss reference" onClick={() => receive(undefined)}><CloseIcon size={14}/></Button>
    </div>}
    <div className="journal-body">
      {drawer && compact && <button className="journal-scrim" aria-label="Close panel" onClick={closeDrawer}/>}
      {library && <Shelf data={data} notes={notes} activeId={activeId} onCreate={create} query={query} onQuery={search}
        buildId={buildId} onOpen={id => open(id)} onImport={next => add(next)}
        example={isSample ? example : undefined} onReference={select}/>}
      <div className="journal-page" inert={compact && !!drawer}>
        {current === 'tasks' ? <div className="journal-other"><Agenda active={active} data={data} notes={notes} onOpen={id => open(id)} onChange={edit}/></div> : note ? <>
          {isSample ? <div className="journal-example">
            <strong>Example note</strong><span>Open a link for details.</span>
            <Button size="sm" variant="outline" onClick={() => add({notes:[example],activeId:example.id})}>Keep example</Button>
            <Button size="sm" onClick={() => create()}><Plus size={14}/>Start writing</Button>
          </div> : <div className="journal-actions">
            <button aria-label="Star note" aria-pressed={note.starred} title="Star note" onClick={() => edit({...note,starred:!note.starred})}>
              <Star size={15} fill={note.starred ? 'currentColor':'none'}/></button>
            <button title={note.buildId ? 'Unpin from ' + (bound?.name ?? 'missing build') : 'Pin to ' + activeBuild?.name}
              aria-pressed={!!note.buildId} onClick={() => edit({...note,buildId:note.buildId ? undefined : buildId})}>
              <Target size={14}/><span>{note.buildId ? bound?.name || 'Missing build' : 'Pin to build'}</span></button>
            <i/>
            <Refactor note={note} data={data} onChange={edit}/>
            <NoteHistory note={note} onRestore={edit}/>
            <button title="Duplicate note" aria-label="Duplicate note" onClick={() => create(incomingTitle(noteTitle(note) + ' · Copy'),note.body,note.links,note.buildId)}><Copy size={14}/></button>
            <button title="Delete note" aria-label="Delete note" onClick={() => confirm(note.id)}><Trash2 size={14}/></button>
          </div>}
          {deleting === note.id && <div className="journal-notice"><span>Delete this note? {backlinks(notes,{kind:'note',sourceId:note.id,title:noteTitle(note)}).length} links will lose their destination.</span>
            <Button size="sm" variant="ghost" onClick={() => confirm('')}>Cancel</Button><Button size="sm" variant="destructive" onClick={() => remove(note)}>Delete</Button></div>}
          <input ref={titleField} value={note.title} className="journal-title" aria-label="Note title" maxLength={maxTitle} readOnly={isSample}
            placeholder="Untitled" onChange={e => edit({...note,title:e.target.value})} onKeyDown={e => {
              if (e.key !== 'Enter') return;
              e.preventDefault(); choose('edit');
              requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('[contenteditable="true"], .note-source-editor textarea')?.focus());
            }}/>
          <div key={note.id} className="journal-paper" data-view={current}>
            {current === 'graph' ? <div className="journal-other"><Constellation note={note} notes={notes} data={data} onOpen={id => open(id)} onSelect={select}/></div> : <>
              {current === 'edit' && <InkEditor note={note} notes={notes} data={data} onChange={edit} onSelect={select} onDone={() => choose('read')}/>}
              {current === 'split' && <SourceEditor note={note} notes={notes} data={data} active={active} onChange={edit}/>}
              {(current === 'read' || current === 'split') && <div className="journal-reading">
                {note.body ? <Reader note={note} data={data} onSelect={select} onTag={tag} onBody={body => edit({...note,body})}/>
                  : <div className="journal-empty-state journal-empty-state-note">
                    <FileText size={27} aria-hidden="true"/><h2>This note is empty</h2>
                    <p>Add a build idea, a question, or a short run log.</p>
                    <Button size="sm" onClick={() => choose('edit')}><Pencil size={14}/>Write note</Button>
                  </div>}
              </div>}
            </>}
          </div>
          <footer className="journal-foot"><span>{note.body.trim() ? note.body.trim().split(/\s+/).length : 0} words · {note.links.length} refs</span>
            {current === 'split' && <span>Type [[ note · @ reference · # tag</span>}<span>Ctrl+Shift+J capture</span></footer>
        </> : <div className="journal-empty-state journal-empty-state-library">
          <FileText size={30} aria-hidden="true"/><h2>A space for your next idea</h2>
          <p>Keep build notes, questions, and run takeaways together.</p>
          <Button onClick={() => create()}><Plus size={15}/>Create a note</Button>
        </div>}
      </div>
      {details && note && <References key={note.id} data={data} note={note} notes={notes} selected={selected}
        onOpen={id => open(id)} onSelect={select} onTag={tag} onAppend={link => append(link)} onChange={edit}/>}
    </div>
  </section>;
}
