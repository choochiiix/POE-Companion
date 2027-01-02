import { useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { routes, type Route } from '@/App';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Archive, ArrowDown, ArrowRight, ArrowUp, BookMarked, Tags, Zap, Quote, Skull, CharacterIcon, Coins, Compass, CraftingIcon, CompendiumIcon,
  ItemLibraryIcon, MarketIcon, SearchIcon, SettingsIcon, SkillsIcon, SkillTreeIcon, TheorycraftingIcon,
  LayoutDashboard, Star, CircleDot, Workflow, Dices, Target, Columns2, Gauge, Milestone, GitFork, ScanSearch, Shield, FlaskConical, GitCompareArrows, NotebookPen, ListChecks,
} from '@/components/ui/icons';
import { EquipmentCard } from '../EquipmentCard';
import { availableEquipmentSlots, EQUIPMENT_SLOTS, getEquippedItem, normalizeCharacterIdentity } from '../character-model';
import type { Build } from '../platform';
import { Artwork } from '../Artwork';
import { entry, basesFor, catalogSlice, categories, categoryForKind, type Hit, type CatalogCategory } from './index';
import { marks, matchParts, normalize, search, type Mark } from './search';
import { useLab } from '../intelligence/lab';
import { downloadText } from '../ForeignTransfer';
import { reveal } from './reveal';
import { destinations, openTool, type Tool } from '../tools';
import './palette.css';
import { ActiveBuildPreview, ToolPreview } from './ToolPreview';
import { sendToCanvas } from '../canvas/send';
import type { Kind } from '../canvas/types';
import { sendToNotes } from '../notes/send';
import type { NoteKind, NoteLink } from '../notes/types';
import { readLiveNotebook, subscribeNotebook } from '../notes/bridge';
import { openNote } from '../notes/open';
import { indexNotebook, parseNotebookQuery, recentNotebookHits, searchNotebook, type NotebookHit, type NotebookIndex } from './notebook-model';
import { NotebookPreview } from './notebook-preview';

const cardKind = (hit: Hit): Kind | undefined => {
  if (hit.kind === 'Gem') return hit.gemKind;
  return ({ Build: 'build', Unique: 'unique', Base: 'base', Passive: 'passive', Mechanic: 'mechanic' } as Record<string, Kind>)[hit.kind];
};
const referenceKind = (hit: Hit): NoteKind | undefined => cardKind(hit) ??
  (hit.kind === 'Currency' ? 'currency' : hit.kind === 'Glossary' ? 'term' : undefined);

const key = 'poe-companion.poe2.bookmarks.v1';
let memory: Mark[] | undefined;
let recentTools: Tool[] = [];
type CommandHit = Hit & { tool?: Tool; notebook?: NotebookHit };
type Filter = 'All' | 'Tools' | 'Builds' | 'Notes' | 'Tasks' | 'Bookmarks' | CatalogCategory;
const filters: Filter[] = ['All', 'Tools', 'Builds', 'Notes', 'Tasks', ...categories, 'Bookmarks'];
const filterIcons = {
  All: SearchIcon, Tools: Compass, Builds: CharacterIcon, Notes: NotebookPen, Tasks: ListChecks,
  Gems: SkillsIcon, Items: ItemLibraryIcon, Passives: SkillTreeIcon, Currency: Coins,
  Mechanics: CompendiumIcon, Bookmarks: BookMarked,
};

function load() {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

const sectionHints: Partial<Record<Route, string>> = {
  studio: 'Choose a class, open a build or compare variants',
  tree: 'Search and allocate passives',
  theorycrafting: 'Explore interactions and test build ideas',
  crafting: 'Craft an item or try a recipe',
  market: 'Browse cached prices and item history',
};

function toolGroup(route: string) {
  if (route === 'notes') return 'Research and notes';
  if (route === 'canvas') return 'Ideas and canvas';
  if (route === 'studio' || route === 'character') return 'Character and builds';
  if (route === 'tree' || route === 'skills' || route === 'theorycrafting') return 'Skills and progression';
  if (route === 'crafting' || route === 'items') return 'Crafting and items';
  if (route === 'market') return 'Economy';
  return 'Reference and settings';
}

function toolIcon(route?: string) {
  switch (route) {
    case 'studio': return LayoutDashboard;
    case 'notes': return NotebookPen;
    case 'canvas': return Workflow;
    case 'character': return CharacterIcon;
    case 'tree': return SkillTreeIcon;
    case 'skills': return SkillsIcon;
    case 'theorycrafting': return TheorycraftingIcon;
    case 'crafting': return CraftingIcon;
    case 'items': return ItemLibraryIcon;
    case 'market': return MarketIcon;
    case 'compendium': return CompendiumIcon;
    case 'settings': return SettingsIcon;
    default: return Compass;
  }
}

const glossaryIcons: Record<string, typeof Compass> = {
  'Item tag': Tags, Ailment: Skull, Action: Zap, Buff: ArrowUp, Debuff: ArrowDown,
  Flask: FlaskConical, 'Status effect': CircleDot, 'Active skill': SkillsIcon,
};

function resultIcon(hit: CommandHit) {
  if (hit.glossary) return glossaryIcons[hit.glossary.category] ?? CompendiumIcon;
  if (hit.tool) {
    const icons: Partial<Record<Tool, typeof Compass>> = {
      draft: Dices, target: Target, targetTree: Target, compare: Columns2, projection: Gauge,
      roadmap: Milestone, remix: GitFork, scout: ScanSearch, stress: Shield, trial: FlaskConical,
      interactions: Workflow, marketCompare: GitCompareArrows, recipes: NotebookPen, simulate: Dices,
      links: ListChecks, stats: Gauge,
    };
    return icons[hit.tool] ?? toolIcon(hit.route);
  }
  if (hit.kind === 'Workspace') return toolIcon(hit.route);
  if (hit.kind === 'Build') return Archive;
  if (hit.kind === 'Note') return NotebookPen;
  if (hit.kind === 'Task') return ListChecks;
  if (hit.kind === 'Passive') return SkillTreeIcon;
  if (hit.kind === 'Modifier') return CircleDot;
  if (hit.kind === 'Mechanic' || hit.kind === 'Glossary') return CompendiumIcon;
  return Compass;
}

function HitArtwork({ hit }: { hit: CommandHit }) {
  if (hit.equipment || hit.icon?.startsWith('/poe2/') || hit.kind === 'Gem') {
    return <Artwork name={hit.equipment?.name || hit.name} src={hit.equipment?.icon ?? hit.icon}
      kind={hit.gemKind ?? 'item'} />;
  }
  const Icon = resultIcon(hit);
  return <span className="discovery-result-icon" data-category={hit.glossary?.category}><Icon size={17} aria-hidden /></span>;
}

// The gem index joins its tag labels and description in that order.
function gemText(hit: Hit) {
  const labels = hit.info.split(' · ');
  const description = labels.pop();
  return { labels, description };
}

function resultDetail(hit: CommandHit) {
  if (hit.tool) return destinations[hit.tool][2];
  if (!hit.gemKind) return hit.info;
  const { labels, description } = gemText(hit);
  const tags = labels.filter(label => label !== 'grants active skill' && label !== 'Support');
  return tags.length ? tags.join(' · ') : description;
}

function resultCopy(hit: CommandHit, terms: string[]) {
  const name = matchParts(hit.name, terms);
  const title = normalize(hit.name);
  const remaining = terms.filter(word => !title.includes(word));
  const summary = resultDetail(hit) ?? '';
  let detail = matchParts(summary, remaining, true);
  if (remaining.length && detail.length === 1 && hit.info !== summary) {
    const source = matchParts(hit.info, remaining, true);
    if (source.length > 1) detail = source;
  }
  return { name, detail };
}

function highlighted(parts: string[]) {
  return parts.map((part, index) => index % 2 ? <mark key={index}>{part}</mark> : part);
}

function GlossaryPreview({ glossary, definition }: { glossary: NonNullable<Hit['glossary']>; definition: string }) {
  return <>
    <p className="discovery-info">{glossary.lead || definition}</p>
    {glossary.facts && <dl className="discovery-facts" aria-label="Default values">
      {glossary.facts.map(([label, value]) => <div key={label}>
        <dt>{label}</dt><dd>{value}</dd>
      </div>)}
    </dl>}
    {glossary.example && <aside className="discovery-example">
      <Quote size={16} aria-hidden />
      <div><strong>Example</strong><p>{glossary.example}</p></div>
    </aside>}
    {glossary.lead && definition !== glossary.lead && <details className="discovery-details">
      <summary>Full definition</summary><p className="discovery-info">{definition}</p>
    </details>}
  </>;
}

function GemPreview({ hit }: { hit: Hit }) {
  const { labels, description } = gemText(hit);
  return <>
    {description && <p className="discovery-info">{description}</p>}
    {!!labels.length && <ul className="discovery-gem-tags" aria-label="Gem tags">
      {labels.map((label, index) => <li key={index} data-tag={label}>{label}</li>)}
    </ul>}
  </>;
}

function BuildEquipment({ build }: { build: Build }) {
  const { weaponSet } = normalizeCharacterIdentity(build, []);
  const available = availableEquipmentSlots(build);
  const equipped = EQUIPMENT_SLOTS.flatMap(({ key, label }) => {
    if (!available.includes(key)) return [];
    const item = getEquippedItem(build, key, weaponSet);
    if (!item) return [];
    const name = [item.name, item.baseType, item.itemClass].find(
      (value): value is string => typeof value === 'string' && !!value.trim(),
    );
    return <div key={key}>
      <dt>{label}</dt>
      <dd data-rarity={typeof item.rarity === 'string' ? item.rarity : undefined}>{name || 'Unnamed item'}</dd>
    </div>;
  });
  return equipped.length ? <dl className="discovery-equipped" aria-label="Equipped items">{equipped}</dl> : null;
}

function groupHits(rows: CommandHit[], group: (hit: CommandHit) => string) {
  const groups = new Map<string, CommandHit[]>();
  for (const row of rows) {
    const name = group(row);
    const existing = groups.get(name) ?? [];
    existing.push(row);
    groups.set(name, existing);
  }
  return [...groups].map(([name, hits]) => ({ name, hits }));
}

export default function Palette({ close, startRoute }: { close: () => void; startRoute: Route }) {
  const lab = useLab();
  const notebook = useSyncExternalStore(subscribeNotebook, readLiveNotebook);
  const noteCache = useRef(new Map<string, NotebookIndex>());
  const [initialRaw] = useState(load);
  const source = useRef(initialRaw);
  const searchInput = useRef<HTMLInputElement>(null);
  const previewBody = useRef<HTMLDivElement>(null);
  const [query, edit] = useState('');
  const [mobilePanel, setMobilePanel] = useState<'results' | 'preview'>('results');
  const deferredQuery = useDeferredValue(query);
  const [filter, setFilter] = useState<Filter>('All');
  const querySpec = useMemo(() => parseNotebookQuery(query), [query]);
  const deferredSpec = useMemo(() => parseNotebookQuery(deferredQuery), [deferredQuery]);
  const effectiveFilter: Filter = querySpec.scope ?? (filter === 'All' && querySpec.tags.length ? 'Notes' : filter);
  const [catalogQuery, setCatalogQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setCatalogQuery(query), 120);
    return () => clearTimeout(timer);
  }, [query]);
  const [selectedKey, setSelectedKey] = useState('');
  const [retry, setRetry] = useState(0);
  const [loaded, setLoaded] = useState<Partial<Record<CatalogCategory, Hit[]>>>({});
  const [failures, setFailures] = useState<Partial<Record<CatalogCategory, string>>>({});
  const [saved, update] = useState<Mark[]>([]);
  const [warning, warn] = useState('');
  const [linkedBases, setLinkedBases] = useState<Hit[]>([]);
  const [linkedFailure, setLinkedFailure] = useState('');

  useEffect(() => {
    try { update(memory ?? marks(source.current)); }
    catch (error) { warn(String(error)); }
    searchInput.current?.focus();
  }, []);

  const demand = useMemo(() => {
    if (effectiveFilter === 'Bookmarks') return [...new Set(saved.flatMap(mark => {
      const category = categoryForKind(mark.key.split(':')[0]);
      return category ? [category] : [];
    }))];
    if (categories.includes(effectiveFilter as CatalogCategory)) return [effectiveFilter as CatalogCategory];
    return effectiveFilter === 'All' && query.trim() && catalogQuery.trim() ? [...categories] : [];
  }, [effectiveFilter, query, catalogQuery, saved]);
  const demandKey = demand.join('|');

  useEffect(() => {
    if (!demandKey) return;
    let live = true;
    const wanted = demandKey.split('|') as CatalogCategory[];
    setFailures(old => Object.fromEntries(Object.entries(old).filter(([category]) => !wanted.includes(category as CatalogCategory))));
    for (const category of wanted) {
      catalogSlice(category).then(rows => {
        if (live) setLoaded(old => old[category] === rows ? old : { ...old, [category]: rows });
      }).catch(error => {
        if (live) setFailures(old => ({ ...old, [category]: error instanceof Error ? error.message : String(error) }));
      });
    }
    return () => { live = false; };
  }, [demandKey, retry]);

  const tools = useMemo<CommandHit[]>(() => Object.entries(destinations).map(([id, destination]) => ({
    ...entry('Tool', { id, name: destination[1] }, destination[0], destination[2] + ' · ' + toolGroup(destination[0])),
    tool: id as Tool,
  })), []);
  const builds = useMemo(() => lab.entries.map(build => entry('Build', build, undefined,
    build.id === lab.id ? 'Active build · character workspace' : 'Saved build · select as active')), [lab.entries, lab.id]);
  // Some rail labels point to a whole section, while their tools open a specific panel.
  // Keep Workspace:market stable for bookmarks from previous versions.
  const sections = useMemo(() => routes.flatMap(([id, name]) =>
    tools.some(tool => tool.name === name) ? [] :
      [entry('Workspace', { id, name }, id, sectionHints[id] ?? toolGroup(id))]), [tools]);
  const rows = useMemo(() => categories.flatMap(category => loaded[category] ?? []), [loaded]);
  const savedKeys = useMemo(() => new Set(saved.map(mark => mark.key)), [saved]);
  const notebookScoped = effectiveFilter === 'Notes' || effectiveFilter === 'Tasks';
  const shouldIndexNotebook = notebookScoped || effectiveFilter === 'All' && !!query.trim();
  const buildNames = useMemo(() => new Map([...lab.entries, ...lab.checkpointEntries].map(build => [build.id, build.name])), [lab.entries, lab.checkpointEntries]);
  const indexedNotes = useMemo(() => {
    const ids = new Set(notebook.notes.map(note => note.id));
    for (const id of noteCache.current.keys()) if (!ids.has(id)) noteCache.current.delete(id);
    const notes = shouldIndexNotebook ? notebook.notes : [...notebook.notes].sort((a,b) => b.updated - a.updated).slice(0,3);
    return indexNotebook(notes, buildNames, noteCache.current);
  }, [notebook.notes, buildNames, shouldIndexNotebook]);
  const notebookResults = useMemo(() => shouldIndexNotebook
    ? searchNotebook(indexedNotes, deferredSpec, effectiveFilter === 'Tasks', notebookScoped)
    : { notes: [], tasks: [] }, [indexedNotes, deferredSpec, shouldIndexNotebook, effectiveFilter, notebookScoped]);
  const recentNotes = useMemo(() => recentNotebookHits(indexedNotes), [indexedNotes]);
  const noteHits = (hits: NotebookHit[]): CommandHit[] => hits.map(hit => ({ ...hit, notebook: hit }));

  const groups = useMemo(() => {
    if (effectiveFilter === 'Bookmarks') {
      const pool = [...tools, ...builds, ...sections, ...rows].filter(hit => savedKeys.has(hit.key));
      const result = deferredQuery.trim() ? search(pool, deferredQuery, 50, 200) : pool;
      return groupHits(result, hit => hit.kind);
    }
    const result: Array<{ name: string; hits: CommandHit[] }> = [];
    const addNotebook = () => {
      if (notebookResults.notes.length) result.push({ name: 'Notebook results', hits: noteHits(notebookResults.notes) });
      if (notebookResults.tasks.length) result.push({ name: 'Note tasks', hits: noteHits(notebookResults.tasks) });
    };
    if (effectiveFilter === 'Notes' || effectiveFilter === 'Tasks') {
      addNotebook();
      return result;
    }
    const exactNotebook = effectiveFilter === 'All' && query.trim() &&
      (notebookResults.notes[0]?.rank === 0 || notebookResults.tasks[0]?.rank === 0);
    if (exactNotebook) addNotebook();
    if (effectiveFilter === 'All' || effectiveFilter === 'Tools') {
      const matchingTools = query.trim() ? search<CommandHit>([...sections, ...tools], query, 100, 100) : tools;
      if (!query.trim()) {
        const recent = recentTools.flatMap(id => {
          const match = matchingTools.find(hit => hit.tool === id);
          return match ? [match] : [];
        });
        if (recent.length) result.push({ name: 'Recently opened', hits: recent });
        const recentKeys = new Set(recent.map(hit => hit.key));
        const contextual = matchingTools.filter(hit => hit.route === startRoute && !recentKeys.has(hit.key));
        if (contextual.length) result.push({ name: 'Current workspace', hits: contextual });
        if (effectiveFilter === 'All' && recentNotes.length) result.push({ name: 'Recent notes', hits: noteHits(recentNotes) });
        const shown = new Set([...recent, ...contextual].map(hit => hit.key));
        result.push(...groupHits(matchingTools.filter(hit => !shown.has(hit.key)), hit => toolGroup(hit.route ?? '')));
      } else result.push(...groupHits(matchingTools, hit => toolGroup(hit.route ?? '')));
    }
    if (effectiveFilter === 'All' && query.trim() && !exactNotebook) addNotebook();
    if (effectiveFilter === 'All' || effectiveFilter === 'Builds') {
      const matchingBuilds = query.trim() ? search(builds, query, 30, 30) : builds;
      if (matchingBuilds.length) result.push({ name: 'Your builds', hits: matchingBuilds });
    }
    if (effectiveFilter !== 'Tools' && effectiveFilter !== 'Builds' && (effectiveFilter !== 'All' || deferredQuery.trim())) {
      const pool = effectiveFilter === 'All' ? rows : loaded[effectiveFilter as CatalogCategory] ?? [];
      const matches = effectiveFilter === 'All' ? search(pool, deferredQuery) : search(pool, deferredQuery, 32, 100);
      result.push(...groupHits(matches, hit => hit.kind === 'Base' ? 'Item bases' : hit.kind === 'Unique' ? 'Unique items' : hit.kind + ' records'));
    }
    return result;
  }, [effectiveFilter, query, deferredQuery, tools, builds, rows, loaded, savedKeys, sections, startRoute, notebookResults, recentNotes]);
  const hits = useMemo(() => groups.flatMap(group => group.hits), [groups]);
  const copy = useMemo(() => {
    const terms = [...new Set([...deferredSpec.words, ...deferredSpec.tags.map(tag => '#' + tag)])];
    return hits.map(hit => resultCopy(hit, terms));
  }, [hits, deferredSpec]);
  const current = hits.find(hit => hit.key === selectedKey) ?? hits[0];
  useEffect(() => { previewBody.current?.scrollTo(0, 0); }, [current?.key]);
  useEffect(() => {
    document.getElementById('discovery-command-results')?.scrollTo(0, 0);
  }, [effectiveFilter, query]);

  const mark = saved.find(value => value.key === current?.key);
  const activeBuildName = lab.entries.find(build => build.id === lab.id)?.name ?? 'Active character';
  const previewBuild = current?.kind === 'Build' ? lab.entries.find(build => build.id === current.id) : undefined;
  const hasOwnHeading = !!(previewBuild || current?.equipment);
  const loading = demand.some(category => !loaded[category] && !failures[category]);
  const visibleFailures = demand.filter(category => failures[category]);
  const currentIndex = current ? hits.indexOf(current) : -1;
  const currentOption = currentIndex >= 0 ? 'discovery-hit-' + currentIndex : undefined;

  useEffect(() => {
    setLinkedBases([]);
    setLinkedFailure('');
    if (current?.kind !== 'Modifier') return;
    let live = true;
    basesFor(current.id).then(bases => {
      if (live) setLinkedBases(bases.map(base => ({ ...entry('Base', base, 'items'), equipment: base })));
    }).catch(error => { if (live) setLinkedFailure(String(error)); });
    return () => { live = false; };
  }, [current?.key]);

  function write(next: Mark[]) {
    try {
      const raw = JSON.stringify(next);
      marks(raw);
      marks(source.current);
      if (load() !== source.current) throw Error('Bookmarks changed elsewhere. Reopen search.');
      try {
        localStorage.setItem(key, raw);
        source.current = raw;
        memory = undefined;
        warn('');
      } catch {
        memory = next;
        warn('Bookmarks are session only.');
      }
      update(next);
    } catch (error) { warn(String(error)); }
  }

  function adjust(change: Partial<Mark>) {
    if (mark) write(saved.map(value => value.key === mark.key ? { ...value, ...change } : value));
  }

  function toggleBookmark(hit: CommandHit) {
    const previous = saved.find(value => value.key === hit.key);
    write(previous ? saved.filter(value => value.key !== hit.key) : [...saved, { key: hit.key, note: '', priority: 2, level: 1 }]);
  }

  function actionLabel(hit: CommandHit) {
    if (hit.notebook) return hit.notebook.task ? 'Open task note' : 'Open note';
    if (hit.tool || hit.kind === 'Workspace') return 'Open ' + hit.name;
    if (hit.kind === 'Build') return 'Select build';
    if (hit.kind === 'Glossary') return 'Open in Compendium';
    if (hit.route) return 'Open ' + hit.kind;
    if (hit.kind === 'Mechanic') return 'Browse Compendium';
    if (hit.kind === 'Augment') return 'Open Crafting Workshop';
    return undefined;
  }

  function openCommand(tool: Tool) {
    recentTools = [tool, ...recentTools.filter(value => value !== tool)].slice(0, 6);
    close();
    openTool(tool);
  }

  function open(hit: CommandHit) {
    if (hit.notebook) { close(); openNote(hit.notebook.note.id); }
    else if (hit.tool) openCommand(hit.tool);
    else if (hit.kind === 'Build') { lab.select(hit.id); location.hash = 'character'; close(); }
    else if (hit.route) { close(); reveal(hit); }
    else if (hit.kind === 'Glossary' || hit.kind === 'Mechanic') openCommand('compendium');
    else if (hit.kind === 'Augment') openCommand('craft');
  }

  function chooseFilter(value: Filter) {
    if (querySpec.scope && value !== 'Notes' && value !== 'Tasks') edit(query.replace(/^\s*(note|task)\s*:\s*/i, ''));
    else if (querySpec.scope && value === 'Tasks') edit(query.replace(/^\s*(note|task)\s*:\s*/i, 'task: '));
    else if (querySpec.scope && value === 'Notes') edit(query.replace(/^\s*(note|task)\s*:\s*/i, 'note: '));
    setFilter(value);
    setSelectedKey('');
    setMobilePanel('results');
    searchInput.current?.focus();
  }

  function tagSearch(tag: string) {
    edit('note: #' + tag);
    setFilter('Notes');
    setSelectedKey('');
    setMobilePanel('results');
    searchInput.current?.focus();
  }

  function sourceAvailable(link: NoteLink) {
    if (link.kind === 'note') return notebook.notes.some(note => note.id === link.sourceId);
    if (link.kind === 'build') return lab.entries.some(build => build.id === link.sourceId);
    return true;
  }

  function openSource(link: NoteLink) {
    if (link.kind === 'tag') { tagSearch(link.sourceId); return; }
    if (link.kind === 'note') { close(); openNote(link.sourceId); return; }
    if (link.kind === 'build') {
      if (lab.entries.some(build => build.id === link.sourceId)) open(entry('Build', { id: link.sourceId, name: link.title }));
      return;
    }
    if (link.kind === 'term') { close(); reveal({ kind: 'Glossary', route: 'compendium', id: link.sourceId }); return; }
    if (link.kind === 'mechanic') { openCommand('compendium'); return; }
    const route = link.kind === 'skill' || link.kind === 'support' ? 'skills' : link.kind === 'unique' || link.kind === 'base' ? 'items' :
      link.kind === 'passive' ? 'tree' : link.kind === 'currency' ? 'crafting' : undefined;
    const kind = link.kind === 'skill' || link.kind === 'support' ? 'Gem' : link.kind === 'unique' ? 'Unique' :
      link.kind === 'base' ? 'Base' : link.kind === 'passive' ? 'Passive' : 'Currency';
    if (route) open(entry(kind, { id: link.sourceId, name: link.title }, route));
  }

  function preview(hit: CommandHit) {
    setSelectedKey(hit.key);
    setMobilePanel('preview');
    if (matchMedia('(max-width: 680px)').matches) {
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('.discovery-mobile-back')?.focus({ preventScroll: true });
      });
    } else searchInput.current?.focus();
  }

  function navigateKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter' && current) {
      event.preventDefault();
      if (actionLabel(current)) open(current);
      else preview(current);
    }
    if (hits.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      const index = (currentIndex + (event.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
      setMobilePanel('results');
      setSelectedKey(hits[index].key);
      requestAnimationFrame(() => {
        document.getElementById('discovery-hit-' + index)?.scrollIntoView({ block: 'nearest' });
      });
    }
  }

  return <section className="discovery-palette">
    <div className="discovery-search-field">
      <SearchIcon size={21} aria-hidden />
      <Input ref={searchInput} autoFocus role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="discovery-command-results"
        aria-activedescendant={currentOption} type="search" maxLength={140} aria-label="Search offline catalog"
        placeholder="Jump to a tool, item, note or task…" value={query}
        onChange={(event) => {
          edit(event.target.value);
          setSelectedKey('');
          setMobilePanel('results');
        }}
        onKeyDown={navigateKeys}
      />
      <small className="discovery-count" role="status">{loading ? 'Loading references…' : hits.length + (hits.length === 1 ? ' result' : ' results')}</small>
      <kbd>Esc</kbd>
    </div>

    {notebookScoped && notebook.warning && <p role="status" className="discovery-notice">{notebook.warning}</p>}
    {warning && <p role="alert" className="discovery-notice">{warning}</p>}
    {visibleFailures.length > 0 && <p role="status" className="discovery-notice">Unavailable: {visibleFailures.join(', ')} <Button variant="outline" size="sm" onClick={() => setRetry(n => n + 1)}>Retry</Button></p>}

    <div className="discovery-filters" role="group" aria-label="Search categories">
      {filters.map(value => {
        const Icon = filterIcons[value];
        return <Button key={value} size="sm" variant={value === effectiveFilter ? 'secondary' : 'ghost'}
          data-category={value} aria-pressed={value === effectiveFilter} onClick={() => chooseFilter(value)}>
          <Icon size={15} aria-hidden/>{value}{value === 'Bookmarks' && ' · ' + saved.length}
        </Button>;
      })}
    </div>

    <div className="discovery-main" data-empty={!current} data-mobile-panel={current ? mobilePanel : 'results'}>
      <section className="discovery-results-pane">
        <div role="listbox" id="discovery-command-results" aria-label="Command results" className="discovery-results">
          {groups.map(group => <div role="group" aria-label={group.name} key={group.name} className="discovery-result-group" data-context={group.name === 'Current workspace' || group.name === 'Recently opened'}>
            <h3>{group.name}</h3>
            {group.hits.map(hit => {
              const index = hits.indexOf(hit);
              return <button type="button" role="option" key={hit.key} id={'discovery-hit-' + index} className="discovery-hit"
                data-tool={Boolean(hit.tool || hit.kind === 'Workspace')} data-notebook={hit.notebook?.kind} data-item-rarity={hit.equipment?.rarity} aria-selected={current?.key === hit.key}
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => preview(hit)}
                onDoubleClick={() => open(hit)}>
                <HitArtwork hit={hit} />
                <span className="discovery-hit-copy">
                  <strong>{highlighted(copy[index].name)}{!hit.tool && hit.kind !== 'Workspace' && <small> · {hit.gemKind === 'support' ? 'Support gem' : hit.glossary?.category ?? hit.kind}</small>}</strong>
                  <span>{highlighted(copy[index].detail)}</span>
                </span>
                {savedKeys.has(hit.key) && <Star size={14} className="discovery-star" aria-label="Bookmarked" />}
                {actionLabel(hit) && <ArrowRight size={15} className="discovery-hit-arrow" aria-hidden />}
              </button>;
            })}
          </div>)}
          {!hits.length && <div className="discovery-empty">
            <SearchIcon size={24} aria-hidden/>
            <p>{loading ? 'Loading the requested local references…' : notebookScoped ? 'No matching notes or tasks. Try another title, text or tag.' : effectiveFilter === 'Bookmarks' ? 'No matching bookmarked records.' : 'No matching tools or records.'}</p>
            {!loading && <div>
              {effectiveFilter !== 'All' && !querySpec.tags.length &&
                <Button size="sm" variant="outline" onClick={() => chooseFilter('All')}>Search all categories</Button>}
              {query && <Button size="sm" variant="ghost" onClick={() => {
                edit('');
                setSelectedKey('');
                searchInput.current?.focus();
              }}>Clear search</Button>}
            </div>}
          </div>}
        </div>
      </section>

      {current && <aside className="discovery-preview" aria-label="Selected result">
          <header className="discovery-preview-heading" data-standalone={hasOwnHeading}>
            <Button
              variant="ghost"
              size="sm"
              className="discovery-mobile-back"
              aria-label="Back to search results"
              onClick={() => {
                setMobilePanel('results');
                searchInput.current?.focus({ preventScroll: true });
              }}
            >
              <SearchIcon size={14} aria-hidden />
              Results
            </Button>
            {!hasOwnHeading && <HitArtwork hit={current} />}
            <div className={hasOwnHeading ? 'sr-only' : undefined}>
              <small>{current.tool ? toolGroup(current.route ?? '') : current.gemKind === 'support' ? 'Support gem' : current.gemKind === 'skill' ? 'Active skill' : current.glossary?.category ?? current.kind}</small>
              <h2>{current.name}</h2>
            </div>
          </header>
          <div className="discovery-preview-body" ref={previewBody} aria-live="polite">
            {current.notebook ? <NotebookPreview hit={current.notebook} onTag={tagSearch} onSource={openSource} sourceAvailable={sourceAvailable} /> : current.tool || current.kind === 'Workspace' ? <>
              <p className="discovery-info discovery-tool-description">{current.tool ? destinations[current.tool][2] : current.info}</p>
              <ToolPreview route={current.route ?? ''} tool={current.tool} build={lab.build} buildName={activeBuildName} onTool={openCommand} onReference={open} />
            </> : previewBuild ? <>
              <ActiveBuildPreview build={previewBuild.build} name={previewBuild.name} active={previewBuild.id === lab.id}/>
              <BuildEquipment build={previewBuild.build}/>
            </>
              : current.equipment
                ? <EquipmentCard item={{ ...current.equipment }} source="Offline search"/>
                : current.gemKind ? <GemPreview hit={current}/>
                : current.glossary ? <GlossaryPreview key={'glossary:' + current.key} glossary={current.glossary} definition={current.info} />
                : <p className="discovery-info">{current.info || 'Source record does not contain a description.'}</p>}
            {!current.tool && !current.notebook && current.kind !== 'Workspace' && <details key={current.key} className="discovery-details"><summary>Record identity</summary><small>{current.id}</small></details>}
            {current.kind === 'Modifier' && <details className="discovery-details">
              <summary>{linkedBases.length} linked bases · exact pool ID</summary>
              <p>Check level and conditions against the item source.</p>
              {linkedFailure && <p role="alert">{linkedFailure}</p>}
              <div className="discovery-linked-bases">{linkedBases.map(base => <button type="button" key={base.key} onClick={() => open(base)}><HitArtwork hit={base}/><span>{base.name}</span><ArrowRight size={14} aria-hidden /></button>)}</div>
            </details>}
          </div>
          <div className="discovery-preview-actions">
            {actionLabel(current) && <Button onClick={() => open(current)}>{actionLabel(current)}<ArrowRight size={14} aria-hidden /></Button>}
            {cardKind(current) && <Button variant="outline" onClick={() => {
              close(); sendToCanvas({ kind: cardKind(current)!, sourceId: current.id, title: current.name });
            }}><Workflow size={14}/> Add to Canvas</Button>}
            {referenceKind(current) && <Button variant="outline" onClick={() => {
              close(); sendToNotes({ kind: referenceKind(current)!, sourceId: current.id, title: current.name });
            }}><NotebookPen size={14}/> Add to Notes</Button>}
            {!current.notebook && <Button variant="outline" onClick={() => toggleBookmark(current)}>{mark ? 'Remove bookmark' : 'Bookmark'}<Star size={14} aria-hidden /></Button>}
          </div>
          {mark && <div className="discovery-bookmark-editor">
            <label>Notes and target rolls<Input maxLength={500} value={mark.note} onChange={event => adjust({ note: event.target.value })}/></label>
            {current.kind === 'Base' && <div className="discovery-bookmark-fields">
              <label>Minimum item level<Input type="number" min="1" max="100" key={mark.key + '-level'} defaultValue={mark.level} onBlur={event => adjust({ level: Number(event.target.value) })}/></label>
              <label>Priority (1–3)<Input type="number" min="1" max="3" key={mark.key + '-priority'} defaultValue={mark.priority} onBlur={event => adjust({ priority: Number(event.target.value) })}/></label>
            </div>}
          </div>}
      </aside>}
    </div>

    <footer className="discovery-footer">
      <div className="discovery-shortcuts"><kbd>↑</kbd><kbd>↓</kbd> Navigate <kbd>Enter</kbd> Open <kbd>Tab</kbd> Actions <kbd>note:</kbd> Notebook <kbd>#tag</kbd> Tag</div>
      {saved.length > 0 && <Button variant="ghost" size="sm" onClick={() => downloadText('Bookmarks.json', JSON.stringify(saved, null, 2))}>Export bookmarks</Button>}
    </footer>
  </section>;
}
