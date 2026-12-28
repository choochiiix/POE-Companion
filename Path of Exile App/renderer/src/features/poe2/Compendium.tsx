import { EquipmentCard, EquipmentSummary } from './EquipmentCard';
import { Artwork } from './Artwork';
import { exploreSkill, interactions } from './interactions';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { Props } from './platform';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { ArrowRight, BookMarked, CompendiumIcon, Flame, Layers, Pin, SearchIcon, SkillTreeIcon } from '@/components/ui/icons';
import {
  envelopeVersion,
  loadPoe2ReferenceData,
  recordSourceLabel,
  treeNodes,
  type ItemRecord,
  type Poe2ReferenceData,
  type SkillRecord,
  type SourceInfo,
  type TheoryTerm,
} from './theory-data';
import { createGlossaryLookup, findTextCitations, followExplicitLinks, rememberReference } from './research/research-model';
import { ResearchText } from './research/ResearchText';
import { ReadingDesk } from './glossary-lab/ReadingDesk';
import { ComparisonLens } from './research/ComparisonLens';
import { ResearchNotebook } from './research/ResearchNotebook';
import { savedCitation, referenceKey } from './research/notebook-model';
import { useResearchNotebook } from './research/use-notebook';
import { useLab } from './intelligence/lab';
import './compendium.css';

type Kind = 'status' | 'keyword' | 'tag' | 'skill' | 'support' | 'passive' | 'unique' | 'base';
type ReferenceEntry = {
  equipment?: ItemRecord;
  id: string;
  name: string;
  category: string;
  kind: Kind;
  definition: string;
  aliases: string[];
  tags: string[];
  icon?: string | null;
  source?: SourceInfo;
  sourceRefs: SourceInfo[];
  relatedIds: string[];
  metadata?: Record<string, unknown>;
  referenceText?: string;
};

const filters: Array<{ id: 'all' | Kind; label: string }> = [
  { id: 'all', label: 'All records' },
  { id: 'status', label: 'Statuses' },
  { id: 'keyword', label: 'Keywords' },
  { id: 'tag', label: 'Item tags' },
  { id: 'skill', label: 'Skills' },
  { id: 'support', label: 'Supports' },
  { id: 'passive', label: 'Passives' },
  { id: 'unique', label: 'Uniques' },
  { id: 'base', label: 'Bases' },
];

function toTerms(data?: Poe2ReferenceData['theory']) {
  return data?.terms || [];
}

function isSupport(gem: SkillRecord) { return gem.kind === 'support'; }
function isActive(gem: SkillRecord) { return gem.kind === 'active' && gem.selectable; }
function termKind(term: TheoryTerm): Kind {
  if (term.id.startsWith('status:')) return 'status';
  if (term.id.startsWith('tag:')) return 'tag';
  return 'keyword';
}

function buildEntries(data: Poe2ReferenceData): ReferenceEntry[] {
  const entries: ReferenceEntry[] = [];
  for (const term of toTerms(data.theory)) {
    entries.push({
      id: term.id,
      name: term.name,
      category: term.category,
      kind: termKind(term),
      definition: term.definition,
      aliases: term.aliases || [],
      tags: [],
      sourceRefs: term.sourceRefs || [],
      relatedIds: term.relatedIds || [],
      metadata: {
        ...(term.stats ? { affectedStats: term.stats } : {}),
        ...(term.stackLimit != null ? { stackLimit: term.stackLimit } : {}),
        ...(term.invisible != null ? { invisible: term.invisible } : {}),
        ...(term.removable != null ? { removable: term.removable } : {}),
        ...(term.visualId ? { visualId: term.visualId } : {}),
        ...(term.conditions?.length ? { conditions: term.conditions } : {}),
        ...(term.usedInCrafting != null ? { usedInCrafting: term.usedInCrafting } : {}),
      },
    });
  }
  for (const gem of data.skills?.gems || []) {
    if (!gem.id || !gem.name) continue;
    const support = isSupport(gem);
    const active = isActive(gem);
    const release = gem.releaseState ? ` · ${gem.releaseState}` : '';
    entries.push({
      id: gem.id,
      name: gem.name,
      category: support ? 'Support gem' : active ? 'Active skill gem' : 'Skill record',
      kind: support ? 'support' : 'skill',
      referenceText: [...new Set([gem.description, ...(gem.skillDefinitions || []).flatMap(definition => [
        definition.description,
        ...(definition.statSets || []).flatMap(set => [
          ...(set.staticLines || []),
          ...(set.levels?.[0]?.statLines || []),
          ...(set.qualityLines || []),
        ].map(line => line.text)),
      ])].filter(Boolean))].join('\n'),
      definition: gem.description || 'No description available.' + release,
      aliases: [gem.id, ...(gem.grantIds || [])],
      tags: (gem.tags || []).filter(tag => tag !== 'grants_active_skill'),
      icon: gem.icon,
      source: gem.source,
      sourceRefs: gem.source ? [gem.source] : [],
      relatedIds: [...(gem.recommendedSupportIds || [])],
      metadata: {
        releaseState: gem.releaseState || 'not reported',
        gemType: gem.gemType || 'not reported',
        selectable: gem.selectable,
        requiredAttributeWeights: gem.requirementWeights,
        firstStatLevelRequirements: (gem.skillDefinitions || []).flatMap(definition => definition.statSets || []).flatMap(set =>
          typeof set.levels?.[0]?.requiredLevel === 'number' ? [set.levels[0].requiredLevel] : []),
        dropLevel: gem.dropLevel,
        maxLevel: gem.maxLevel,
        maxQuality: gem.maxQuality,
        weaponTypes: gem.weaponTypes,
        skillTypes: [...new Set((gem.skillDefinitions || []).flatMap(definition => definition.types || []))],
        ...(gem.supportEligibility ? { supportEligibility: gem.supportEligibility } : {}),
      },
    });
  }
  for (const item of [...(data.catalog?.uniques || []), ...(data.catalog?.bases || [])]) {
    if (!item.id || !item.name) continue;
    const unique = `${item.rarity || ''} ${item.category || ''}`.toLowerCase().includes('unique') || data.catalog?.uniques?.some(record => record.id === item.id);
    const modifiers = [...(item.implicit || []), ...(item.explicit || [])].map(mod => mod.text || mod.name || '').filter(Boolean);
    entries.push({
      equipment: item,
      id: item.id,
      name: item.name,
      category: unique ? 'Unique item' : 'Item base',
      kind: unique ? 'unique' : 'base',
      referenceText: modifiers.join('\n'),
      definition: [item.baseType, ...modifiers, item.flavorText].filter(Boolean).join('\n\n') || 'No description supplied by the pinned source.',
      aliases: [item.id, item.baseType, item.variant, item.family].filter((value): value is string => Boolean(value)),
      tags: item.tags || [],
      icon: item.icon,
      source: item.source,
      sourceRefs: item.source ? [item.source] : [],
      relatedIds: [item.baseId].filter((value): value is string => Boolean(value)),
      metadata: {
        baseType: item.baseType,
        itemClass: item.itemClass,
        rarity: item.rarity,
        variant: item.variant,
        level: item.level,
        requirements: item.requirements,
        dropLevel: item.dropLevel,
        allowedSlots: item.allowedSlots,
        baseStats: item.baseStats,
        explicitMods: item.explicit?.length || 0,
        implicitMods: item.implicit?.length || 0,
      },
    });
  }
  for (const node of treeNodes(data.tree)) {
    if (!node.id) continue;
    const stats = Array.isArray(node.stats) ? node.stats : [];
    entries.push({
      id: node.id,
      name: node.name || node.id,
      category: [node.className, node.ascendancy].filter(Boolean).join(' · ') || node.type || 'Passive tree',
      kind: 'passive',
      referenceText: stats.join('\n'),
      definition: stats.join('\n') || 'The source record does not include stat text for this node.',
      aliases: [node.id, node.type, node.className, node.ascendancy].filter((value): value is string => Boolean(value)),
      tags: [],
      source: node.source,
      sourceRefs: node.source ? [node.source] : [],
      relatedIds: node.links || [],
      metadata: { type: node.type, className: node.className, ascendancy: node.ascendancy, links: node.links?.length || 0 },
    });
  }
  return entries;
}

function ReferenceArtwork({ entry }: { entry: ReferenceEntry }) {
  if (entry.kind === 'skill' || entry.kind === 'support' || entry.kind === 'unique' || entry.kind === 'base') {
    return <Artwork name={entry.name} src={entry.icon} kind={entry.kind === 'support' || entry.kind === 'skill' ? entry.kind : 'item'} />;
  }
  const Icon = entry.kind === 'passive' ? SkillTreeIcon : entry.kind === 'status' ? Flame : entry.kind === 'tag' ? Layers : CompendiumIcon;
  return <span className="poe2-guide-symbol" data-kind={entry.kind}><Icon aria-hidden /></span>;
}

function excerpt(text: string) {
  return text.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').replace(/\s+/g, ' ').trim();
}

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

export default function Compendium({ build, patch, active }: Props) {
  const lab = useLab();
  const buildName = lab.entries.find(entry => entry.id === lab.id)?.name ?? 'Active build';
  const notebook = useResearchNotebook(lab.id, buildName);
  const [data, setData] = useState<Poe2ReferenceData>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [filter, setFilter] = useState<'all' | Kind>('all');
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
    if (!active) return;
    let mounted = true;
    setError('');
    loadPoe2ReferenceData().then(value => { if (mounted) setData(value); }).catch(reason => {
      if (mounted) setError(reason instanceof Error ? reason.message : 'PoE2 Compendium references could not be loaded.');
    });
    return () => { mounted = false; };
  }, [active, retry]);

  const allEntries = useMemo(() => data ? buildEntries(data) : [], [data]);
  const normalizedSearch = deferredSearch;
  const index = useMemo(() => allEntries.map(entry => ({
    entry,
    name: entry.name.toLowerCase(),
    text: [entry.name, entry.id, entry.category, entry.definition, entry.referenceText, ...entry.aliases, ...entry.tags].join(' ').toLowerCase(),
  })), [allEntries]);
  const searchResults = useMemo(() => {
    const terms = normalizedSearch.split(/\s+/);
    const ranked: ReferenceEntry[][] = [[], [], [], []];
    for (const { entry, name, text } of index) {
      if (!terms.every(term => text.includes(term))) continue;
      const rank = name === normalizedSearch ? 0 : name.startsWith(normalizedSearch) ? 1
        : name.includes(normalizedSearch) ? 2 : 3;
      ranked[rank].push(entry);
    }
    return ranked.flat();
  }, [index, normalizedSearch]);
  const matches = useMemo(() => filter === 'all' ? searchResults : searchResults.filter(entry => entry.kind === filter), [searchResults, filter]);
  const resultCounts = useMemo(() => {
    const counts = new Map<Kind, number>();
    for (const entry of searchResults) counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1);
    return counts;
  }, [searchResults]);
  const selected = allEntries.find(entry => entry.id === selectedId) || matches[0];
  const version = envelopeVersion(data?.skills, data?.catalog, data?.tree, data?.theory);
  const relations = useMemo(() => {
    if (!data || !selected || !['skill', 'unique'].includes(selected.kind)) return [];
    return interactions((data.skills?.gems || []).filter(isActive), data.catalog?.uniques || [],
      selected.kind === 'skill' ? treeNodes(data.tree) : [],
      selected.kind === 'skill' ? selected.id : undefined,
      selected.kind === 'unique' ? selected.id : undefined);
  }, [data, selected]);
  const resolveGlossary = useMemo(() => createGlossaryLookup(allEntries), [allEntries]);
  const entryById = useMemo(() => new Map(allEntries.map(entry => [entry.id, entry])), [allEntries]);

  useEffect(() => {
    if (selected) setHistory(ids => rememberReference(ids, selected.id));
    setCitationKind('all');
    setCitationLimit(12);
    readerRef.current?.scrollTo({ top: 0 });
  }, [selected?.id]);

  function openInReader(id: string) {
    setSelectedId(id);
    setView('browse');
  }

  function chooseView(next: 'browse' | 'pins' | 'notebook' | 'desk') {
    setView(next);
    if (next === 'notebook') notebook.setOpened(true);
  }

  function navigateResults(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (!matches.length || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const shown = matches.slice(0, limit);
    const current = shown.findIndex(entry => entry.id === selected?.id);
    const next = (current < 0 ? event.key === 'ArrowDown' ? 0 : shown.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length);
    openInReader(shown[next].id);
    document.getElementById('compendium-result-' + next)?.scrollIntoView({ block: 'nearest' });
  }

  function updateSearch(value: string) {
    setSearch(value);
    setSelectedId('');
  }

  function updateFilter(value: 'all' | Kind) {
    setFilter(value);
    setSelectedId('');
  }

  function togglePin(id: string) {
    if (!pinnedIds.includes(id) && pinnedIds.length === 1) setComparePins(true);
    setPinnedIds(ids => ids.includes(id) ? ids.filter(existing => existing !== id) : [...ids, id].slice(-3));
  }

  useEffect(() => {
    setLimit(60);
  }, [filter, normalizedSearch]);

  useEffect(() => {
    if (typeof build.selectedItemId === 'string' && allEntries.some(entry => entry.id === build.selectedItemId)) {
      setSelectedId(build.selectedItemId);
    }
  }, [allEntries, build.selectedItemId]);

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

  const explicitLinks = useMemo(() => selected ? followExplicitLinks(selected, allEntries) : [], [selected, allEntries]);
  const citations = useMemo(() => selected ? findTextCitations(selected, allEntries) : [], [selected, allEntries]);
  const shownCitations = citations.filter(citation => citationKind === 'all' || entryById.get(citation.targetId)?.kind === citationKind);
  const citationKinds = filters.filter(option => option.id === 'all' || citations.some(citation => entryById.get(citation.targetId)?.kind === option.id));
  const pinned = pinnedIds.map(id => entryById.get(id)).filter((entry): entry is ReferenceEntry => Boolean(entry));
  const recent = history.map(id => entryById.get(id)).filter((entry): entry is ReferenceEntry => Boolean(entry));
  const selectedSources = selected?.sourceRefs || [];
  const savedHere = !!selected && notebook.active?.references.some(reference => referenceKey(reference) === referenceKey(selected));

  return (
    <div id="poe2CompendiumPanel" className="poe2-compendium">
      <header className="page-heading poe2-compendium-heading">
        <h1>Compendium</h1>
        <nav className="poe2-guide-nav" aria-label="Compendium workspace">
          <Button variant={view === 'browse' ? 'secondary' : 'ghost'} aria-pressed={view === 'browse'} onClick={() => chooseView('browse')}><CompendiumIcon size={16} aria-hidden /> Reference library</Button>
          <Button variant={view === 'pins' ? 'secondary' : 'ghost'} aria-pressed={view === 'pins'} onClick={() => chooseView('pins')}><Pin size={16} aria-hidden /> Pinned references <small>{pinned.length}/3</small></Button>
          <Button variant={view === 'desk' ? 'secondary' : 'ghost'} aria-pressed={view === 'desk'} onClick={() => chooseView('desk')}><CompendiumIcon size={16} aria-hidden /> Reading desk</Button>
          <Button variant={view === 'notebook' ? 'secondary' : 'ghost'} aria-pressed={view === 'notebook'} onClick={() => chooseView('notebook')}><BookMarked size={16} aria-hidden /> Build notebook <small>{notebook.collections.length}</small></Button>
        </nav>
      </header>
      <div hidden={view !== 'browse'} className="poe2-compendium-tools">
        <div className="poe2-compendium-search">
          <label className="poe2-guide-search-field">
            <SearchIcon size={20} aria-hidden />
            <Input
              ref={searchRef}
              aria-label="Search the PoE2 reference"
              aria-keyshortcuts="/ ArrowUp ArrowDown Escape"
              type="search"
              value={search}
              onChange={event => updateSearch(event.target.value)}
              onKeyDown={navigateResults}
              placeholder="Search by name, effect, tag or ID"
            />
            {!search && <kbd aria-hidden="true">/</kbd>}
          </label>
          <span className="sr-only" role="status">
            {!data ? 'Loading local references…' : searchPending ? 'Updating matches…' : matches.length.toLocaleString() + ' results'}
          </span>
          {search && <Button variant="ghost" size="sm" onClick={() => updateSearch('')}>Clear</Button>}
        </div>
        <SpringSelect value={filter} aria-label="Filter Compendium records" onChange={event => {
          const option = filters.find(row => row.id === event.target.value);
          if (option) updateFilter(option.id);
        }}>
          {filters.map(option => <option key={option.id} value={option.id}>
            {option.label} · {(option.id === 'all' ? searchResults.length : resultCounts.get(option.id) ?? 0).toLocaleString()}
          </option>)}
        </SpringSelect>
      </div>

      {error && <Panel title="Compendium unavailable"><p role="alert">{error}</p><Button variant="outline" onClick={() => setRetry(value => value + 1)}>Retry local references</Button></Panel>}
      {data && data.issues.length > 0 && <p className="source-note" role="status">Some categories could not load: {data.issues.join(' · ')} <Button variant="outline" onClick={() => setRetry(n => n + 1)}>Retry</Button></p>}

      {recent.length > 1 && <section hidden={view !== 'browse'} className="poe2-research-history" aria-label="Reading history">
        <span>Recent</span>
        <div>{recent.map(entry => <Button key={entry.id} variant="ghost" size="sm"
          aria-current={selected?.id === entry.id ? 'page' : undefined}
          onClick={() => openInReader(entry.id)}>{entry.name}</Button>)}</div>
      </section>}

      {view === 'desk' && <ReadingDesk records={allEntries} current={selected} pins={pinned} onPin={togglePin} onRead={setSelectedId} onBrowse={openInReader}/>}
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
            <header><div><p className="poe2-compendium-category">{entry.category}</p><h3>{entry.name}</h3></div>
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
        <section className="poe2-compendium-list" aria-label="Search results" aria-busy={(!data && !error) || searchPending}>
          <header className="poe2-guide-list-heading"><span>{filters.find(option => option.id === filter)?.label}</span><small>{Math.min(limit, matches.length).toLocaleString()} / {matches.length.toLocaleString()}</small></header>
          <div className="poe2-guide-results">
          {!data && !error && <div className="poe2-guide-empty" role="status"><CompendiumIcon size={25} aria-hidden /><h3>Loading local references</h3><p>Preparing the bundled PoE2 library for search.</p></div>}
          {!data && error && <div className="poe2-guide-empty"><CompendiumIcon size={25} aria-hidden /><h3>Local references unavailable</h3><p>Retry the snapshot load above to reopen the library.</p></div>}
          {matches.slice(0, limit).map((entry, resultIndex) => <button id={'compendium-result-' + resultIndex} type="button" key={entry.id} className="poe2-compendium-row" title={entry.id} aria-current={entry.id === selected?.id ? 'true' : undefined} onClick={() => openInReader(entry.id)}>
            {entry.equipment ? <EquipmentSummary item={entry.equipment}/> : <>
            <ReferenceArtwork entry={entry}/>
            <span className="poe2-compendium-row-copy"><span><strong>{entry.name}</strong><small>{entry.category}</small></span>
              {!!entry.definition && <span className="poe2-guide-excerpt">{excerpt(entry.definition)}</span>}
            </span></>}
            {entry.id === selected?.id && <ArrowRight className="poe2-guide-row-arrow" size={15} aria-hidden />}
          </button>)}
          {data && matches.length === 0 && <div className="poe2-guide-empty"><SearchIcon size={25} aria-hidden /><h3>No matching records</h3><p>Try another name, effect or category.</p><Button size="sm" variant="outline" onClick={() => { updateFilter('all'); updateSearch(''); }}>Reset search</Button></div>}
          {matches.length > limit && <Button variant="outline" className="poe2-compendium-more" onClick={() => setLimit(value => value + 60)}>Show more</Button>}
          </div>
        </section>

        <aside ref={readerRef} className="poe2-compendium-inspector" aria-label="Reference details" aria-live="polite">
          {selected ? <>
            <div className="poe2-guide-reader-hero" data-kind={selected.kind}>
              <div className="poe2-compendium-inspector-heading">
                <ReferenceArtwork entry={selected}/>
                <div><p className="poe2-compendium-category">{selected.category}</p><h2>{selected.name}</h2></div>
              </div>
              <div className="poe2-research-reader-tools">
                {destination(selected.id) && <Button variant="secondary" size="sm" onClick={() => openReference(selected)}>{destination(selected.id)}<ArrowRight size={14} aria-hidden /></Button>}
                <div className="research-notebook-reader-actions">
                  <Button variant="outline" size="sm" aria-pressed={!!savedHere} onClick={() => notebook.add([selected], version)}><BookMarked size={14} aria-hidden />{savedHere ? 'Saved to notebook' : 'Save to notebook'}</Button>
                  <Button variant="outline" size="sm" aria-pressed={pinnedIds.includes(selected.id)}
                    disabled={pinnedIds.length >= 3 && !pinnedIds.includes(selected.id)}
                    onClick={() => togglePin(selected.id)}><Pin size={14} aria-hidden />{pinnedIds.includes(selected.id) ? 'Unpin' : pinnedIds.length >= 3 ? 'Pins full' : 'Pin for comparison'}</Button>
                </div>
              </div>
            </div>
            {selected.equipment ? <div className="poe2-guide-equipment"><EquipmentCard item={selected.equipment} source="Compendium"/></div> :
              <p className="poe2-compendium-definition poe2-guide-intro"><ResearchText text={selected.definition || (selected.kind === 'tag' ? 'Crafting tag' : 'No description available.')} resolve={resolveGlossary} onOpen={openInReader} /></p>}
            {!!selected.tags.length && <div className="poe2-compendium-tags" aria-label="Tags">{selected.tags.map(tag => <span key={tag}>{tag}</span>)}</div>}
            {['skill', 'support'].includes(selected.kind) && selected.referenceText && selected.referenceText !== selected.definition && <details className="poe2-compendium-source-details">
              <summary>Source skill text</summary>
              <p className="poe2-compendium-definition"><ResearchText text={selected.referenceText} resolve={resolveGlossary} onOpen={openInReader} /></p>
            </details>}
            {explicitLinks.length > 0 && <details className="poe2-compendium-source-details" open key={'links-' + selected.id}>
              <summary>Linked records ({explicitLinks.length})</summary>
              <div className="poe2-compendium-related">{explicitLinks.map(link => {
                const entry = entryById.get(link.targetId);
                return entry && <button type="button" key={entry.id} onClick={() => openInReader(entry.id)}>
                  <span>{entry.name}<small>{link.evidence}</small></span><small>{entry.category}</small>
                </button>;
              })}</div>
            </details>}
            {citations.length > 0 && <details key={'citations-' + selected.id} className="poe2-research-citations" aria-label="Source text citations">
              <summary>Research citations <span>{citations.length}</span></summary>
              <p>Source-text references · applicability depends on the mechanic.</p>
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
              <p className="poe2-research-version">{version}</p>
              <p>{selected.id}</p>
            {selected.metadata && Object.keys(selected.metadata).length > 0 && <details className="poe2-compendium-source-details"><summary>Source fields</summary><dl>{Object.entries(selected.metadata).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{Array.isArray(value) ? value.join(', ') : typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value)}</dd></div>)}</dl></details>}
            {!!selected.aliases.length && <details className="poe2-compendium-source-details"><summary>Aliases and IDs</summary><p>{selected.aliases.join(' · ')}</p></details>}
            <div className="poe2-compendium-source-block"><p>Data · {version}</p>{selectedSources.length ? selectedSources.map((source, index) => <div key={`${source.recordId}-${index}`}><p>{recordSourceLabel(source)}</p>{source.revision && <p>Revision {source.revision}</p>}{source.url && <a href={source.url} target="_blank" rel="noreferrer">Pinned source record</a>}{source.license && <small>{source.license}</small>}</div>) : <p>Source reference is not included in this record.</p>}</div>
            </details>
          </> : <div className="poe2-guide-empty"><CompendiumIcon size={32} aria-hidden /><h2>Open a reference</h2><p>Select a record from the library to read its source text and connections.</p></div>}
        </aside>
      </div>
    </div>
  );
}
