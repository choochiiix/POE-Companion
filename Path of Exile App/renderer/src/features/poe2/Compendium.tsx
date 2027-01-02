import { EquipmentCard, EquipmentSummary } from './EquipmentCard';
import { exploreSkill, interactions } from './interactions';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { Props } from './platform';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { Panel } from '@/components/ui/panel';
import { ArrowRight, ArrowLeft, BookMarked, BookOpenText, CompendiumIcon, History, NotebookPen, Pin } from '@/components/ui/icons';
import {
  envelopeVersion,
  loadPoe2ReferenceData,
  recordSourceLabel,
  treeNodes,
  type Poe2ReferenceData,
  type SkillRecord,
} from './theory-data';
import { createGlossaryLookup, findTextCitations, followExplicitLinks, rememberReference } from './research/research-model';
import { ResearchText } from './research/ResearchText';
import { ReadingDesk } from './glossary-lab/ReadingDesk';
import { ComparisonLens } from './research/ComparisonLens';
import { ResearchNotebook } from './research/ResearchNotebook';
import { savedCitation, referenceKey } from './research/notebook-model';
import { useResearchNotebook } from './research/use-notebook';
import { useLab } from './intelligence/lab';
import { Library, ReferenceArtwork, initialFor } from './compendium/Library';
import { Definition } from './compendium/Definition';
import { buildEntries, createIndex, filters, searchIndex, type Filter, type Kind, type ReferenceEntry } from './compendium/library-model';
import './compendium.css';

const citationFilters = filters.filter(([id]) => !['archive', 'ailment', 'buff', 'debuff', 'action'].includes(id))
  .map(([id, label]) => ({ id: id as 'all' | Kind, label }));

function isActive(gem: SkillRecord) { return gem.kind === 'active' && gem.selectable; }

function navigateToTree(nodeId: string) {
  if (location.hash.slice(1) === 'tree') {
    window.dispatchEvent(new CustomEvent('poe2:tree:select-node', { detail: { nodeId } }));
    return;
  }
  try {
    sessionStorage.setItem('poe2.tree.pendingNodeId', nodeId);
  } catch {
    // Keep the navigation available even if session storage is denied.
  }
  location.hash = 'tree';
}

export default function Compendium({ patch, active }: Props) {
  const lab = useLab();
  const buildName = lab.entries.find(entry => entry.id === lab.id)?.name ?? 'Active build';
  const notebook = useResearchNotebook(lab.id, buildName);
  const [data, setData] = useState<Poe2ReferenceData>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [alphabet, setAlphabet] = useState(false);
  const [initial, setInitial] = useState('');
  const [previous, setPrevious] = useState<string[]>([]);
  const [forward, setForward] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const [limit, setLimit] = useState(60);
  const [selectedId, setSelectedId] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [comparePins, setComparePins] = useState(false);
  const [view, setView] = useState<'browse' | 'pins' | 'notebook' | 'desk'>('browse');
  const readerRef = useRef<HTMLElement>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [citationKind, setCitationKind] = useState<'all' | Kind>('all');
  const [citationLimit, setCitationLimit] = useState(12);
  const deferredSearch = useDeferredValue(search.trim().toLowerCase());
  const searchPending = search.trim().toLowerCase() !== deferredSearch;

  useEffect(() => {
    if (!active || view !== 'browse') return;
    function handleSearchShortcut(event: globalThis.KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const isEditing = target.isContentEditable || target.matches(
        'input, textarea, select, [role="textbox"], [role="combobox"]',
      );
      if (event.key === '/' && !isEditing) {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (event.key === 'Escape' && target === searchRef.current && search) {
        updateSearch('');
      }
    }
    window.addEventListener('keydown', handleSearchShortcut);
    return () => window.removeEventListener('keydown', handleSearchShortcut);
  }, [active, view, search]);

  useEffect(() => {
    if (!active || (data && !data.issues.length)) return;
    let mounted = true;
    setError('');
    loadPoe2ReferenceData().then(value => { if (mounted) setData(value); }).catch(reason => {
      if (mounted) setError(reason instanceof Error ? reason.message : 'PoE2 Compendium references could not be loaded.');
    });
    return () => { mounted = false; };
  }, [active, retry]);

  const allEntries = useMemo(() => data ? buildEntries(data, treeNodes(data.tree)) : [], [data]);
  const index = useMemo(() => createIndex(allEntries), [allEntries]);
  const { matches: results, counts } = useMemo(() => searchIndex(index, deferredSearch, filter, alphabet),
    [index, deferredSearch, filter, alphabet]);
  const matches = useMemo(() => initial ? results.filter(row => initialFor(row.name) === initial) : results, [results, initial]);
  const entryById = useMemo(() => new Map(allEntries.map(entry => [entry.id, entry])), [allEntries]);
  const selected = entryById.get(selectedId) || matches[0];
  const version = envelopeVersion(data?.skills, data?.catalog, data?.tree, data?.theory);
  const relations = useMemo(() => {
    if (!data || !selected || !['skill', 'unique'].includes(selected.kind)) return [];
    return interactions((data.skills?.gems || []).filter(isActive), data.catalog?.uniques || [],
      selected.kind === 'skill' ? treeNodes(data.tree) : [],
      selected.kind === 'skill' ? selected.id : undefined,
      selected.kind === 'unique' ? selected.id : undefined);
  }, [data, selected]);
  const resolveGlossary = useMemo(() => createGlossaryLookup(allEntries), [allEntries]);

  useEffect(() => {
    setCitationKind('all');
    setCitationLimit(12);
    readerRef.current?.scrollTo({ top: 0 });
  }, [selected?.id]);

  function showReader() {
    requestAnimationFrame(() => {
      const reader = readerRef.current;
      if (!reader) return;
      reader.scrollTo({ top: 0 });
      reader.focus({ preventScroll: true });
      if (reader.querySelector<HTMLElement>('.codex-return')?.offsetWidth) {
        reader.scrollIntoView({ block: 'start' });
      }
    });
  }

  function selectEntry(id: string) {
    setForward([]);
    setSelectedId(id);
  }

  function openInReader(id: string, jump = true) {
    if (!entryById.has(id)) return;
    if (jump && selected && selected.id !== id) {
      setPrevious(ids => [...ids.slice(-23), selected.id]);
      setHistory(ids => rememberReference(rememberReference(ids, selected.id), id));
    } else if (jump) setHistory(ids => rememberReference(ids, id));
    if (selected?.id !== id) setForward([]);
    setSelectedId(id);
    setView('browse');
    if (jump) showReader();
  }

  function followTrail(direction: 'back' | 'forward') {
    const back = direction === 'back';
    const target = back ? previousEntry : nextEntry;
    if (!target || !selected) return;
    const pop = (ids: string[]) => ids.slice(0, -1);
    const push = (ids: string[]) => [...ids.slice(-23), selected.id];
    setPrevious(back ? pop : push);
    setForward(back ? push : pop);
    setSelectedId(target.id);
    setHistory(ids => rememberReference(ids, target.id));
    showReader();
  }

  function updateSearch(value: string) {
    setSearch(value);
    setInitial('');
    selectEntry('');
  }

  function updateFilter(value: Filter) {
    setFilter(value);
    setInitial('');
    selectEntry('');
  }

  function chooseView(next: 'browse' | 'pins' | 'notebook' | 'desk') {
    setView(next);
    if (next === 'notebook') notebook.setOpened(true);
  }

  function navigateResults(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && selected) {
      event.preventDefault();
      openInReader(selected.id);
      return;
    }
    if (!matches.length || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const shown = matches.slice(0, limit);
    const current = shown.findIndex(entry => entry.id === selected?.id);
    const next = (current < 0 ? event.key === 'ArrowDown' ? 0 : shown.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length);
    openInReader(shown[next].id, false);
    document.getElementById('compendium-result-' + next)?.scrollIntoView({ block: 'nearest' });
  }

  function togglePin(id: string) {
    if (!pinnedIds.includes(id) && pinnedIds.length === 1) setComparePins(true);
    setPinnedIds(ids => ids.includes(id) ? ids.filter(existing => existing !== id) : [...ids, id].slice(-3));
  }

  useEffect(() => {
    setLimit(60);
  }, [filter, deferredSearch, alphabet, initial]);

  useEffect(() => {
    if (!active || !allEntries.length) return;
    function reveal(event: Event) {
      const hit = (event as CustomEvent<{ id: string; kind: string }>).detail;
      if (hit?.kind !== 'Glossary' || !entryById.has(hit.id)) return;
      updateFilter(entryById.get(hit.id)?.internal ? 'archive' : 'all');
      updateSearch(entryById.get(hit.id)!.name);
      selectEntry(hit.id);
      setView('browse');
      showReader();
    }
    window.addEventListener('poe2:reveal', reveal);
    return () => window.removeEventListener('poe2:reveal', reveal);
  }, [active, entryById]);

  function openReference(entry: ReferenceEntry) {
    if (entry.kind === 'passive') {
      navigateToTree(entry.id);
      return;
    }
    if (entry.kind === 'unique' || entry.kind === 'base') {
      patch({ selectedItemId: entry.id });
      location.hash = 'items';
      return;
    }
    const skill = data?.skills?.gems?.find(row => row.id === entry.id);
    if (skill && isActive(skill)) {
      exploreSkill(skill.id);
      return;
    }
    if (skill) {
      location.hash = 'skills';
      let attempts = 0;
      const reveal = () => {
        if (location.hash.slice(1) !== 'skills') return;
        if (document.querySelector('.poe2-page[data-page="skills"]:not([hidden]) .poe2-skill-result')) {
          window.dispatchEvent(new CustomEvent('poe2:reveal', { detail: { kind: 'Gem', id: skill.id } }));
        } else if (++attempts < 100) setTimeout(reveal, 50);
      };
      setTimeout(reveal, 60);
    }
  }

  function destination(id: string) {
    const entry = entryById.get(id);
    if (!entry) return undefined;
    if (entry.kind === 'passive') return 'Open Skill tree';
    if (entry.kind === 'unique' || entry.kind === 'base') return 'Open Item library';
    const skill = data?.skills?.gems?.find(row => row.id === id);
    if (skill) return isActive(skill) ? 'Open Theorycrafting' : 'Open Skills';
    return undefined;
  }

  function openDestination(id: string) {
    const entry = entryById.get(id);
    if (entry) openReference(entry);
  }

  const explicitLinks = useMemo(() => selected ? followExplicitLinks(selected, allEntries)
    .filter(row => !entryById.get(row.targetId)?.internal) : [], [selected, allEntries, entryById]);
  const citations = useMemo(() => selected ? findTextCitations(selected, allEntries)
    .filter(row => !entryById.get(row.targetId)?.internal) : [], [selected, allEntries, entryById]);
  const shownCitations = citations.filter(citation => citationKind === 'all' || entryById.get(citation.targetId)?.kind === citationKind);
  const citationKinds = citationFilters.filter(option => option.id === 'all' || citations.some(citation => entryById.get(citation.targetId)?.kind === option.id));
  const pinned = pinnedIds.map(id => entryById.get(id)).filter((entry): entry is ReferenceEntry => Boolean(entry));
  const previousEntry = entryById.get(previous.at(-1) ?? '');
  const nextEntry = entryById.get(forward.at(-1) ?? '');
  const recent = history.map(id => entryById.get(id)).filter((entry): entry is ReferenceEntry => !!entry && entry !== selected);
  const mechanic = selected?.mechanic ? entryById.get(selected.mechanic) : undefined;
  const selectedSources = [...(selected?.sourceRefs || []), ...(mechanic?.sourceRefs || [])];
  const savedHere = !!selected && notebook.active?.references.some(reference => referenceKey(reference) === referenceKey(selected));

  return (
    <div id="poe2CompendiumPanel" className="poe2-compendium" data-library-ready={!!allEntries.length}>
      <header className="page-heading poe2-compendium-heading">
        <h1><BookOpenText aria-hidden size={24}/>Compendium</h1>
        <nav className="poe2-guide-nav" aria-label="Compendium workspace">
          <Button variant={view === 'browse' ? 'secondary' : 'ghost'} aria-pressed={view === 'browse'} onClick={() => chooseView('browse')}><CompendiumIcon size={16} aria-hidden /> Dictionary</Button>
          <Button variant={view === 'pins' ? 'secondary' : 'ghost'} aria-pressed={view === 'pins'} onClick={() => chooseView('pins')}><Pin size={16} aria-hidden /> Pinned <small>{pinned.length}/3</small></Button>
          <Button variant={view === 'desk' ? 'secondary' : 'ghost'} aria-pressed={view === 'desk'} onClick={() => chooseView('desk')}><BookOpenText size={16} aria-hidden /> Reading desk</Button>
          <Button variant={view === 'notebook' ? 'secondary' : 'ghost'} aria-pressed={view === 'notebook'} onClick={() => chooseView('notebook')}><NotebookPen size={16} aria-hidden /> Notebook <small>{notebook.collections.length}</small></Button>
        </nav>
      </header>
      {error && <Panel title="Compendium unavailable"><p role="alert">{error}</p><Button variant="outline" onClick={() => setRetry(value => value + 1)}>Retry local references</Button></Panel>}
      {data && data.issues.length > 0 && <p className="source-note" role="status">Some categories could not load: {data.issues.join(' · ')} <Button variant="outline" onClick={() => setRetry(n => n + 1)}>Retry</Button></p>}

      {view === 'desk' && <ReadingDesk records={allEntries} current={selected} pins={pinned} onPin={togglePin} onRead={selectEntry} onBrowse={openInReader}/>}
      <div hidden={view !== 'notebook'} className="poe2-guide-workbench"><ResearchNotebook notebook={notebook} buildName={buildName} current={selected} pinned={pinned} version={version}
        available={(id, kind) => entryById.get(id)?.kind === kind}
        onRead={openInReader} destination={destination} onDestination={openDestination} /></div>
      <div hidden={view !== 'pins'} className="poe2-guide-workbench">
      {!pinned.length && <section className="poe2-guide-empty"><Pin size={30} aria-hidden /><h2>No pinned references</h2><p>Pin up to three records from the library to compare source text, requirements and glossary links.</p><Button variant="outline" onClick={() => chooseView('browse')}>Browse references <ArrowRight size={15} aria-hidden /></Button></section>}
      {pinned.length > 0 && <section className="poe2-research-board" aria-label="Pinned references">
        <header><h2>Pinned references <small>{pinned.length}/3</small></h2>
          <div className="poe2-compare-board-actions">
            {pinned.length >= 2 && <>
              <Button variant={!comparePins ? 'secondary' : 'ghost'} size="sm" aria-pressed={!comparePins} onClick={() => setComparePins(false)}>Cards</Button>
              <Button variant={comparePins ? 'secondary' : 'ghost'} size="sm" aria-pressed={comparePins} onClick={() => setComparePins(true)}>Comparison lens</Button>
            </>}
            <Button variant="outline" size="sm" onClick={() => notebook.add(pinned, version)}>Save pins</Button>
            <Button variant="ghost" size="sm" onClick={() => setPinnedIds([])}>Clear all</Button>
          </div>
        </header>
        {comparePins && pinned.length >= 2
          ? <ComparisonLens entries={pinned} resolve={resolveGlossary} onRead={openInReader}
              onUnpin={togglePin} destination={destination} onDestination={openDestination} />
          : <div className="poe2-research-board-grid">
          {pinned.map(entry => <article key={entry.id} className="poe2-research-pin">
            <header><ReferenceArtwork entry={entry}/><div><p className="poe2-compendium-category">{entry.category}</p><h3>{entry.name}</h3></div>
              <Button variant="ghost" size="sm" aria-label={'Unpin ' + entry.name} onClick={() => togglePin(entry.id)}>Remove</Button>
            </header>
            {entry.equipment ? <EquipmentCard item={entry.equipment} source="Compendium" /> :
              <p className="poe2-compendium-definition"><ResearchText text={entry.definition || 'No description available.'} resolve={resolveGlossary} onOpen={openInReader} /></p>}
            {['skill', 'support'].includes(entry.kind) && entry.referenceText && entry.referenceText !== entry.definition && <details className="poe2-compendium-source-details"><summary>Source skill text</summary><p className="poe2-compendium-definition"><ResearchText text={entry.referenceText} resolve={resolveGlossary} onOpen={openInReader} /></p></details>}
            <footer><small>{recordSourceLabel(entry.sourceRefs[0])}</small><Button variant="outline" size="sm" onClick={() => openInReader(entry.id)}>Read reference</Button></footer>
          </article>)}
        </div>}
      </section>}
      </div>

      <div hidden={view !== 'browse'} className="poe2-compendium-layout">
        <Library filter={filter} search={search} counts={counts} results={results} selected={selected}
          alphabet={alphabet} initial={initial} pending={!data && !error || searchPending} loaded={!!data}
          failed={!!error} limit={limit} inputRef={searchRef} onQuery={updateSearch} onFilter={updateFilter}
          onSort={() => { setAlphabet(!alphabet); setInitial(''); selectEntry(''); }}
          onLetter={letter => { setInitial(letter); selectEntry(''); }} onOpen={openInReader}
          onMore={() => setLimit(value => value + 60)} onKey={navigateResults}/>
        <aside ref={readerRef} className="poe2-compendium-inspector" aria-label="Reference details" tabIndex={-1}
          data-ailment={selected?.category === 'Ailment' ? selected.name : undefined}>
          {selected ? <>
            {(previousEntry || nextEntry || recent.length > 0) && <nav className="codex-trail" aria-label="Reading trail">
              {previousEntry && <button type="button" className="codex-trail-step" aria-label="Back"
                aria-description={previousEntry.name} title={'Back to ' + previousEntry.name} onClick={() => followTrail('back')}>
                <ArrowLeft size={15} aria-hidden="true"/><ReferenceArtwork entry={previousEntry}/><span>{previousEntry.name}</span>
              </button>}
              {recent.length > 0 && <div className="codex-history">
                <History size={14} aria-hidden/>
                <SpringSelect value="" aria-label="Reading history" onChange={event => openInReader(event.target.value)}>
                  <option value="" disabled>Recent</option>
                  {recent.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
                </SpringSelect>
              </div>}
              {nextEntry && <button type="button" className="codex-trail-step codex-trail-forward" aria-label="Forward"
                aria-description={nextEntry.name} title={'Forward to ' + nextEntry.name} onClick={() => followTrail('forward')}>
                <span>{nextEntry.name}</span><ReferenceArtwork entry={nextEntry}/><ArrowRight size={15} aria-hidden="true"/>
              </button>}
            </nav>}
            <header className="codex-banner">
              <div className="codex-title">
                <ReferenceArtwork entry={selected}/>
                <div><p className="poe2-compendium-category">{selected.internal ? 'Source record' : selected.category}</p>
                  <h2 aria-live="polite">{selected.name}</h2>
                </div>
              </div>
              <div className="poe2-research-reader-tools">
                <Button className="codex-return" variant="ghost" size="sm" onClick={() => {
                  searchRef.current?.scrollIntoView({block:'center'});
                  searchRef.current?.focus({ preventScroll: true });
                }}><ArrowLeft size={14}/>Results</Button>
                <Button variant="ghost" size="sm" aria-pressed={pinnedIds.includes(selected.id)}
                  disabled={pinnedIds.length >= 3 && !pinnedIds.includes(selected.id)} onClick={() => togglePin(selected.id)}>
                  <Pin size={14} aria-hidden/>{pinnedIds.includes(selected.id) ? 'Unpin' : pinnedIds.length >= 3 ? 'Pins full' : 'Pin for comparison'}
                </Button>
                <Button size="sm" variant="ghost" aria-pressed={!!savedHere} onClick={() => notebook.add([selected], version)}>
                  <BookMarked size={14} aria-hidden/>{savedHere ? 'Saved to notebook' : 'Save to notebook'}
                </Button>
                {destination(selected.id) && <Button variant="outline" size="sm" onClick={() => openReference(selected)}>
                  {destination(selected.id)}<ArrowRight size={14} aria-hidden/>
                </Button>}
              </div>
            </header>
            <div className="codex-page">
              <Definition key={selected.id} entry={selected} entries={entryById} resolve={resolveGlossary} onOpen={openInReader}/>
            {['skill', 'support'].includes(selected.kind) && selected.referenceText && selected.referenceText !== selected.definition && <details className="poe2-compendium-source-details">
              <summary>Source skill text</summary>
              <p className="poe2-compendium-definition"><ResearchText text={selected.referenceText} resolve={resolveGlossary} onOpen={openInReader} /></p>
            </details>}
            {explicitLinks.length > 0 && <details className="poe2-compendium-source-details" open key={'links-' + selected.id}>
              <summary>Linked records ({explicitLinks.length})</summary>
              <div className="poe2-compendium-related">{explicitLinks.map(link => {
                const entry = entryById.get(link.targetId);
                return entry && <button type="button" key={entry.id} onClick={() => openInReader(entry.id)}>
                  <span>{entry.name}<small>{selected.kind === 'tag' ? 'Shares a catalog item' : link.evidence}</small></span><small>{entry.category}</small>
                </button>;
              })}</div>
            </details>}
            {citations.length > 0 && <details key={'citations-' + selected.id} className="poe2-research-citations" aria-label="Source text citations">
              <summary>References in game text <span>{citations.length}</span></summary>
              <p>These records mention the term. Check each skill’s conditions before linking it.</p>
              <div className="poe2-research-citation-filters" role="group" aria-label="Filter citations">
                {citationKinds.map(option => <Button key={option.id} size="sm" variant={option.id === citationKind ? 'secondary' : 'ghost'}
                  aria-pressed={option.id === citationKind} onClick={() => { setCitationKind(option.id); setCitationLimit(12); }}>
                  {option.label} ({option.id === 'all' ? citations.length : citations.filter(citation => entryById.get(citation.targetId)?.kind === option.id).length})
                </Button>)}
              </div>
              <div className="poe2-research-citation-list">
                {shownCitations.slice(0, citationLimit).map(citation => {
                  const entry = entryById.get(citation.targetId);
                  return entry && <div key={entry.id} className="research-notebook-citation-actions">
                    <button type="button" className="poe2-research-citation" onClick={() => openInReader(entry.id)}>
                      <span><strong>{entry.name}</strong><small>{entry.category}</small></span>
                      <small>{citation.direction === 'mentions' ? 'Mentioned in open reference' : 'Mentions open reference'}</small>
                      <q>{citation.evidence}</q>
                    </button>
                    <Button variant="outline" size="sm" aria-label={'Save citation for ' + entry.name}
                      title="Save citation to notebook" onClick={() => notebook.add([entry], version, savedCitation(selected, citation.evidence, citation.direction ?? 'mentioned-by', entry))}><BookMarked size={14} aria-hidden /></Button>
                  </div>;
                })}
              </div>
              {shownCitations.length > citationLimit && <Button variant="outline" size="sm" onClick={() => setCitationLimit(n => n + 12)}>Show more citations</Button>}
            </details>}
            {relations.length > 0 && <details className="poe2-compendium-source-details" key={selected.id}>
              <summary>Conditional interactions ({relations.length})</summary>
              <div className="poe2-compendium-related">{relations.map(relation => {
                const target = entryById.get(relation.targetId);
                return target && <div key={relation.id}>
                  <button type="button" onClick={() => openInReader(target.id)}>
                    {target.equipment ? <EquipmentSummary item={target.equipment}/> : <>{target.name}<small>{target.category}</small></>}
                  </button>
                  <p>{relation.explanation} {relation.conditions.join(' ')}</p>
                </div>;
              })}</div>
            </details>}
            <details className="poe2-compendium-source-details" key={'source-' + selected.id}>
              <summary>Source and record details</summary>
              <p className="poe2-research-version">Bundled game data · {version}</p>
              {mechanic && !mechanic.internal && <Button size="sm" variant="outline" onClick={() => openInReader(mechanic.id)}>
                Read keyword · {mechanic.name}<ArrowRight size={14} aria-hidden/>
              </Button>}
              {selected.original && <div className="codex-original">
                <strong>Original record</strong><p>{selected.original}</p>
              </div>}
              <p>{selected.id}</p>
            {selected.metadata && Object.keys(selected.metadata).length > 0 && <details className="poe2-compendium-source-details"><summary>Source fields</summary><dl>{Object.entries(selected.metadata).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{Array.isArray(value) ? value.join(', ') : typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value)}</dd></div>)}</dl></details>}
            {!!selected.aliases.length && <details className="poe2-compendium-source-details"><summary>Aliases and IDs</summary><p>{selected.aliases.join(' · ')}</p></details>}
            <div className="poe2-compendium-source-block">{selectedSources.length ? selectedSources.map((source, index) => <div key={`${source.recordId}-${index}`}><p>{recordSourceLabel(source)}</p>{source.revision && <p>Revision {source.revision}</p>}{source.url && <a href={source.url} target="_blank" rel="noreferrer">{source.revision ? 'Pinned source record' : 'Open reference'}</a>}{source.license && <small>{source.license}</small>}</div>) : <p>Source reference is not included in this record.</p>}</div>
            </details>
            </div>
          </> : <div className="poe2-guide-empty"><CompendiumIcon size={32} aria-hidden /><h2>Open a reference</h2><p>Select a record from the library to read its source text and connections.</p></div>}
        </aside>
      </div>
    </div>
  );
}
