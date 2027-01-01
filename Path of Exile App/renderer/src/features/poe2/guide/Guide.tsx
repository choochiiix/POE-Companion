import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType } from 'react';
import { Button } from '@/components/ui/button';
import { BookOpenText, ChevronUp, Eye, FileText, NotebookPen, PanelLeft, Plus, RouteIcon } from '@/components/ui/icons';
import { useLab } from '../intelligence/lab';
import { readLiveNotebook, subscribeNotebook } from '../notes/bridge';
import { loadPoe2ReferenceData } from '../theory-data';
import type { Sources } from '../canvas/types';
import { poe2Patch } from '../platform';
import { openTool } from '../tools';
import { labels, useOutline } from './outline.ts';
import { Outline } from './Outline.tsx';
import { Portrait } from './Portrait';
import { GemSetup } from './GemSetup';
import { Journal } from './Journal';
import { PassiveAtlas } from './PassiveAtlas';
import { LevelPath } from './LevelPath';
import { ItineraryEditor } from './Itinerary';
import { readItinerary, subscribeItinerary } from './itinerary-store';
import { Combat } from './Combat';
import { Loadout } from './Loadout';
import { ExportGuide } from './ExportGuide';
import { ShareGuideExport } from './ShareGuideExport';
import type { GuideContext, GuideData, Section } from './types';
import './guide.css';

const blocks: Record<Section, ComponentType<GuideContext>> = {
  portrait:Portrait, skills:GemSetup, notes:Journal, gear:Loadout, progression:LevelPath, combat:Combat, tree:PassiveAtlas,
};
const toggle = (list: string[], key: string) => list.includes(key) ? list.filter(row => row !== key) : [...list,key];

export default function Guide({data}: {data:GuideData}) {
  const lab = useLab();
  const outline = useOutline(lab.id);
  const itinerary = useSyncExternalStore(subscribeItinerary, () => readItinerary(lab.id));
  const target = useRef<HTMLElement>(null);
  const guideHeader = useRef<HTMLElement>(null);
  const { notes } = useSyncExternalStore(subscribeNotebook,readLiveNotebook);
  const [focus, preview] = useState(false);
  const [noteIds, choose] = useState<string[]>([]);
  const [query, search] = useState('');
  const [stageIds, stages] = useState<string[]>([]);
  const [sources, setSources] = useState<Sources>();
  const [panel, setPanel] = useState<'outline'|'notes'|'stages'|'itinerary'>('outline');
  const buildName = lab.entries.find(row => row.id === lab.id)?.name || 'My build';
  const title = outline.title.trim() || buildName;
  const selectedNotes = useMemo(() => noteIds.flatMap(id => notes.filter(note => note.id === id)), [notes,noteIds]);
  const visible = outline.order.filter(key => !outline.hidden.includes(key) && (key !== 'notes' || selectedNotes.length));
  const options = useMemo(() => [...lab.milestones.map(({id,level,name,build,notes}) => ({id,level,name,build,notes})),
    ...lab.checkpoints.flatMap(row => typeof row.build.level === 'number' ?
      [{id:row.id,level:row.build.level,name:row.name,build:row.build}] : [])].sort((a,b) => a.level - b.level), [lab.checkpoints,lab.milestones]);
  const chosenStages = useMemo(() => options.filter(row => stageIds.includes(row.id)),[stageIds,options]);
  useEffect(() => {
    let live = true;
    loadPoe2ReferenceData().then(record => { if (live) setSources(record); });
    return () => { live = false; };
  }, []);
  const context: GuideContext = { build:lab.build,name:buildName,data,sources:sources ?? {issues:[]},encounter:lab.encounter,
    notes:selectedNotes,stages:chosenStages,itinerary:itinerary.save.steps };
  function unhide(key: Section) {
    if (outline.hidden.includes(key)) outline.change({hidden:outline.hidden.filter(value => value !== key)});
  }
  function jump(key: Section) {
    const section = target.current?.querySelector<HTMLElement>('[data-guide-part="' + key + '"]');
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: 'start' });
  }
  function backToTop() {
    guideHeader.current?.querySelector('button')?.focus({ preventScroll: true });
    guideHeader.current?.scrollIntoView({ block: 'start' });
  }
  const matched = useMemo(() => notes.filter(row => !query.trim() ||
    (row.title + '\n' + row.body).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b) => Number(b.buildId === lab.id) - Number(a.buildId === lab.id) || b.updated - a.updated),[notes,query,lab.id]);
  return <div className="guide-studio" data-preview={focus}>
    <header className="guide-header" ref={guideHeader}>
      <BookOpenText size={21}/>
      <div><h2>Build guide</h2><small>{visible.length} {visible.length === 1 ? 'section' : 'sections'} · {visible.includes('notes') ?
        selectedNotes.length + (selectedNotes.length === 1 ? ' note' : ' notes') : 'No notes'} · {poe2Patch}</small></div>
      <Button size="sm" variant="ghost" aria-pressed={focus} onClick={() => preview(!focus)}>
        {focus ? <><PanelLeft size={15}/>Edit outline</> : <><Eye size={15}/>Preview</>}</Button>
      {!!sources && visible.length > 0 && <ExportGuide target={target} title={title}/>}
      <ShareGuideExport title={title} stages={chosenStages}/>
    </header>
    {!focus && <aside className="guide-controls" aria-label="Edit guide">
      <nav aria-label="Guide content">
        <button aria-pressed={panel === 'outline'} onClick={() => setPanel('outline')}><FileText size={14}/>Outline</button>
        <button aria-pressed={panel === 'stages'} onClick={() => setPanel('stages')}><RouteIcon size={14}/>Stages {chosenStages.length > 0 && <span aria-hidden="true">{chosenStages.length}</span>}</button>
        <button aria-pressed={panel === 'itinerary'} onClick={() => setPanel('itinerary')}><RouteIcon size={14}/>Itinerary {itinerary.save.steps.length > 0 && <span aria-hidden="true">{itinerary.save.steps.length}</span>}</button>
        <button aria-pressed={panel === 'notes'} onClick={() => setPanel('notes')}><NotebookPen size={14}/>Notes {selectedNotes.length > 0 && <span aria-hidden="true">{selectedNotes.length}</span>}</button>
      </nav>
      {panel === 'outline' ? <Outline editor={outline}/> : panel === 'itinerary' ?
        <ItineraryEditor key={lab.id} context={context} stages={options} buildId={lab.id} save={itinerary.save} warning={itinerary.warning} onInclude={()=>unhide('progression')}/> : panel === 'notes' ?
        <section className="guide-options">
          <h3>Research notes · {selectedNotes.length}</h3>
          <p>Choose the notes to include, in reading order. Their full text appears in the guide. Selections clear when you leave this editor.</p>
          <input type="search" aria-label="Find notes for the guide" placeholder="Filter by title or text" value={query} onChange={e => search(e.target.value)}/>
          {matched.map(row => <label key={row.id}>
            <input type="checkbox" checked={noteIds.includes(row.id)} onChange={e => {
              choose(toggle(noteIds,row.id));
              if (e.target.checked) unhide('notes');
            }}/>
            <span>{row.title.trim() || 'Untitled'}<small>{row.buildId === lab.id ? 'This build · ' : ''}{row.body.length} characters</small></span>
            {noteIds.includes(row.id) && <b>{noteIds.indexOf(row.id)+1}</b>}
          </label>)}
          {!matched.length && <p>{notes.length ? 'No matching notes.' : 'You have no notes yet.'}</p>}
          <Button size="sm" variant="outline" onClick={() => openTool('newNote')}><Plus size={14}/>New build note</Button>
          {selectedNotes.length > 0 && <Button variant="ghost" size="sm" onClick={() => choose([])}>Clear selection</Button>}
        </section> : <section className="guide-options">
          <h3>Leveling path</h3><p>Choose saved milestones and checkpoints. The guide orders them by level. Without stages it shows the current setup’s level requirements.</p>
          {options.map(row => <label key={row.id}><input type="checkbox" checked={stageIds.includes(row.id)}
            onChange={e => { stages(toggle(stageIds,row.id)); if (e.target.checked) unhide('progression'); }}/>
            <span>{row.name}<small>Level {row.level}</small></span></label>)}
          {!options.length && <p>Save a milestone or a checkpoint to show a transition.</p>}
          <Button size="sm" variant="outline" onClick={() => openTool('roadmap')}><RouteIcon size={14}/>Plan progression</Button>
        </section>}
    </aside>}
    <div className="guide-preview">
      <nav className="guide-index" aria-label="Jump to section">
        {visible.map(key => <button key={key} onClick={() => jump(key)}>{labels[key]}</button>)}
      </nav>
      <article className="guide-document" ref={target}>
        <header className="guide-title">
          <span>Exile Companion &nbsp; / &nbsp; {poe2Patch}</span>
          <h1>{title}</h1>
          {outline.intro.trim() && <p>{outline.intro}</p>}
        </header>
        {visible.map((key,index) => {
          const Part = blocks[key];
          return <section className="guide-part" key={key} data-guide-part={key} aria-label={labels[key]} tabIndex={-1}>
            {key !== 'portrait' && <h2><span>{String(index+1).padStart(2,'0')}</span>{labels[key]}</h2>}
            {outline.comments[key]?.trim() && <p className="guide-comment">{outline.comments[key]}</p>}
            <Part {...context}/>
          </section>;
        })}
        {!visible.length && <p>Select at least one section in the outline. Research notes also require selected notes.</p>}
        <footer className="guide-colophon">Exile Companion &nbsp; · &nbsp; Local build snapshot &nbsp; · &nbsp; {poe2Patch}</footer>
      </article>
      <Button size="sm" variant="ghost" onClick={backToTop}><ChevronUp size={14}/>Back to top</Button>
    </div>
  </div>;
}
