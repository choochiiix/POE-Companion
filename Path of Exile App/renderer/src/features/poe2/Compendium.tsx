import { EquipmentCard, EquipmentSummary } from './EquipmentCard';
import { Artwork } from './Artwork';
import { exploreSkill, interactions } from './interactions';
import { useEffect, useMemo, useState } from 'react';
import type { Props } from './platform';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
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
import { ComparisonLens } from './research/ComparisonLens';
import { ResearchNotebook } from './research/ResearchNotebook';
import { savedCitation } from './research/notebook-model';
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
  const [limit, setLimit] = useState(60);
  const [selectedId, setSelectedId] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [comparePins, setComparePins] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [citationKind, setCitationKind] = useState<'all' | Kind>('all');
  const [citationLimit, setCitationLimit] = useState(12);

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
  const normalizedSearch = search.trim().toLowerCase();
  const index = useMemo(() => allEntries.map(entry => ({
    entry,
    name: entry.name.toLowerCase(),
    text: [entry.name, entry.id, entry.category, entry.definition, entry.referenceText, ...entry.aliases, ...entry.tags].join(' ').toLowerCase(),
  })), [allEntries]);
  const matches = useMemo(() => {
    const terms = normalizedSearch.split(/\s+/);
    const ranked: ReferenceEntry[][] = [[], [], [], []];
    for (const { entry, name, text } of index) {
      if (filter !== 'all' && entry.kind !== filter) continue;
      if (!terms.every(term => text.includes(term))) continue;
      const rank = name === normalizedSearch ? 0 : name.startsWith(normalizedSearch) ? 1
        : name.includes(normalizedSearch) ? 2 : 3;
      ranked[rank].push(entry);
    }
    return ranked.flat();
  }, [index, filter, normalizedSearch]);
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
  }, [selected?.id]);

  function openInReader(id: string) {
    setSelectedId(id);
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

  return (
    <div id="poe2CompendiumPanel" className="poe2-compendium">
      <header className="page-heading poe2-compendium-heading">
        <h1>Compendium</h1>
        <span className="poe2-research-version">{version}</span>
      </header>

      <div className="poe2-compendium-tools">
        <div className="poe2-compendium-search">
          <label><Input aria-label="Search the PoE2 reference" type="search" value={search} onChange={event => updateSearch(event.target.value)} placeholder="Search names, stats, tags or IDs" /></label>
          <span className="poe2-compendium-count" role="status">{data ? `${Math.min(limit, matches.length).toLocaleString()} of ${matches.length.toLocaleString()} results` : 'Loading local references…'}</span>
        </div>
        <div className="poe2-compendium-filters" role="group" aria-label="Filter Compendium records">
          {filters.map(option => <Button key={option.id} size="sm" variant={filter === option.id ? 'secondary' : 'ghost'} aria-pressed={filter === option.id} onClick={() => updateFilter(option.id)}>{option.label}</Button>)}
        </div>
      </div>

      {error && <Panel title="Compendium unavailable"><p role="alert">{error}</p><Button variant="outline" onClick={() => setRetry(value => value + 1)}>Retry local references</Button></Panel>}
      {data && data.issues.length > 0 && <p className="source-note" role="status">Some categories could not load: {data.issues.join(' · ')} <Button variant="outline" onClick={() => setRetry(n => n + 1)}>Retry</Button></p>}

      {recent.length > 0 && <section className="poe2-research-history" aria-label="Reading history">
        <span>Recent</span>
        <div>{recent.map(entry => <Button key={entry.id} variant="ghost" size="sm"
          aria-current={selected?.id === entry.id ? 'page' : undefined}
          onClick={() => openInReader(entry.id)}>{entry.name}</Button>)}</div>
      </section>}

      <ResearchNotebook notebook={notebook} buildName={buildName} current={selected} pinned={pinned} version={version}
        available={(id, kind) => entryById.get(id)?.kind === kind}
        onRead={openInReader} destination={destination} onDestination={openDestination} />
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

      <div className="poe2-compendium-layout">
        <section className="poe2-compendium-list" aria-label="Search results">
          {matches.slice(0, limit).map(entry => <button type="button" key={entry.id} className="poe2-compendium-row" title={entry.id} aria-current={entry.id === selected?.id ? 'true' : undefined} onClick={() => openInReader(entry.id)}>
            {entry.equipment ? <EquipmentSummary item={entry.equipment}/> : <>
            {['support','skill'].includes(entry.kind) ? <Artwork name={entry.name} src={entry.icon} kind={entry.kind === 'support' ? 'support' : entry.kind === 'skill' ? 'skill' : 'item'} /> : entry.icon && <img src={entry.icon} alt="" width={36} height={36} loading="lazy" />}
            <span className="poe2-compendium-row-copy"><strong>{entry.name}</strong><small>{entry.category}</small></span></>}
          </button>)}
          {data && matches.length === 0 && <p className="poe2-compendium-empty">No source records match these filters.</p>}
          {matches.length > limit && <Button variant="outline" className="poe2-compendium-more" onClick={() => setLimit(value => value + 60)}>Show more</Button>}
        </section>

        <aside className="poe2-compendium-inspector" aria-label="Reference details" aria-live="polite">
          {selected ? <>
            <div className="poe2-research-reader-tools">
              <small>{selected.kind} · Reference</small>
              <div className="research-notebook-reader-actions"><Button variant="outline" size="sm" onClick={() => notebook.add([selected], version)}>Save to notebook</Button>
              <Button variant="outline" size="sm" aria-pressed={pinnedIds.includes(selected.id)}
                disabled={pinnedIds.length >= 3 && !pinnedIds.includes(selected.id)}
                onClick={() => togglePin(selected.id)}>{pinnedIds.includes(selected.id) ? 'Unpin' : pinnedIds.length >= 3 ? 'Pins full' : 'Pin for comparison'}</Button></div>
            </div>
            {selected.equipment ? <EquipmentCard item={selected.equipment} source="Compendium"/> : <>
            <div className="poe2-compendium-inspector-heading">
              {['support','skill','base','unique'].includes(selected.kind) ? <Artwork name={selected.name} src={selected.icon} kind={selected.kind === 'support' ? 'support' : selected.kind === 'skill' ? 'skill' : 'item'} /> : selected.icon && <img src={selected.icon} alt="" width={36} height={36} loading="lazy" />}
              <div><p className="poe2-compendium-category">{selected.category}</p><h2>{selected.name}</h2></div>
            </div>
            <p className="poe2-compendium-definition"><ResearchText text={selected.definition || (selected.kind === 'tag' ? 'Crafting tag' : 'No description available.')} resolve={resolveGlossary} onOpen={openInReader} /></p></>}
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
            {citations.length > 0 && <section className="poe2-research-citations" aria-label="Source text citations">
              <h3>Research citations <span>{citations.length}</span></h3>
              <p>These excerpts show literal references in local source data. Applicability depends on the mechanic.</p>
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
                      onClick={() => notebook.add([entry], version, savedCitation(selected, citation.evidence, citation.direction ?? 'mentioned-by', entry))}>Save citation</Button>
                  </div>;
                })}
              </div>
              {shownCitations.length > citationLimit && <Button variant="outline" size="sm" onClick={() => setCitationLimit(n => n + 12)}>Show more citations</Button>}
            </section>}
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
            {destination(selected.id) && <Button variant="outline" onClick={() => openReference(selected)}>{destination(selected.id)}</Button>}
            <details className="poe2-compendium-source-details" key={'source-' + selected.id}>
              <summary>Source and record details</summary>
              <p>{selected.id}</p>
            {selected.metadata && Object.keys(selected.metadata).length > 0 && <details className="poe2-compendium-source-details"><summary>Source fields</summary><dl>{Object.entries(selected.metadata).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{Array.isArray(value) ? value.join(', ') : typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value)}</dd></div>)}</dl></details>}
            {!!selected.aliases.length && <details className="poe2-compendium-source-details"><summary>Aliases and IDs</summary><p>{selected.aliases.join(' · ')}</p></details>}
            <div className="poe2-compendium-source-block"><p>Data · {version}</p>{selectedSources.length ? selectedSources.map((source, index) => <div key={`${source.recordId}-${index}`}><p>{recordSourceLabel(source)}</p>{source.revision && <p>Revision {source.revision}</p>}{source.url && <a href={source.url} target="_blank" rel="noreferrer">Pinned source record</a>}{source.license && <small>{source.license}</small>}</div>) : <p>Source reference is not included in this record.</p>}</div>
            </details>
          </> : <p>Select a record to inspect its source text and links.</p>}
        </aside>
      </div>
    </div>
  );
}
