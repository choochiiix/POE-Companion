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
  type TreeNode,
} from './theory-data';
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
  return term.category.toLowerCase().includes('status') || term.category.toLowerCase().includes('buff') || term.category.toLowerCase().includes('debuff')
    ? 'status'
    : term.category.toLowerCase().includes('tag')
      ? 'tag'
      : 'keyword';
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
  const [data, setData] = useState<Poe2ReferenceData>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [filter, setFilter] = useState<'all' | Kind>('all');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(60);
  const [selectedId, setSelectedId] = useState('');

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
    text: [entry.name, entry.id, entry.category, entry.definition, ...entry.aliases, ...entry.tags].join(' ').toLowerCase(),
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
  const selected = matches.find(entry => entry.id === selectedId) || matches[0];
  const version = envelopeVersion(data?.skills, data?.catalog, data?.tree, data?.theory);
  const relations = useMemo(() => {
    if (!data || !selected || !['skill', 'unique'].includes(selected.kind)) return [];
    return interactions((data.skills?.gems || []).filter(isActive), data.catalog?.uniques || [],
      selected.kind === 'skill' ? treeNodes(data.tree) : [],
      selected.kind === 'skill' ? selected.id : undefined,
      selected.kind === 'unique' ? selected.id : undefined);
  }, [data, selected]);
  const entryById = useMemo(() => new Map(allEntries.map(entry => [entry.id, entry])), [allEntries]);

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
    if (skill && isActive(skill)) exploreSkill(skill.id);
  }

  const selectedSkill = data?.skills?.gems?.find(skill => skill.id === selected?.id);
  const relatedEntries = (selected?.relatedIds || []).filter(id => id !== selected?.id).map(id => entryById.get(id)).filter((entry): entry is ReferenceEntry => Boolean(entry));
  const selectedSources = selected?.sourceRefs || [];

  return (
    <div id="poe2CompendiumPanel" className="poe2-compendium">
      <header className="page-heading poe2-compendium-heading">
        <div>
          <h1>Compendium</h1>
        </div>
        <span className="poe2-data-version" title="Version of the bundled offline source snapshots">Data · {version}</span>
      </header>

      <Panel>
        <div className="poe2-compendium-search">
          <label><Input aria-label="Search the PoE2 reference" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search names, stats, tags or IDs" /></label>
          <span className="poe2-compendium-count" role="status">{data ? `${matches.length.toLocaleString()} matches · ${Math.min(limit, matches.length).toLocaleString()} shown` : 'Loading local references…'}</span>
        </div>
        <div className="poe2-compendium-filters" role="group" aria-label="Filter Compendium records">
          {filters.map(option => <Button key={option.id} size="sm" variant={filter === option.id ? 'secondary' : 'ghost'} aria-pressed={filter === option.id} onClick={() => setFilter(option.id)}>{option.label}</Button>)}
        </div>
      </Panel>

      {error && <Panel title="Compendium unavailable"><p role="alert">{error}</p><Button variant="outline" onClick={() => setRetry(value => value + 1)}>Retry local references</Button></Panel>}
      {data && data.issues.length > 0 && <p className="source-note" role="status">Some categories could not load: {data.issues.join(' · ')} <Button variant="outline" onClick={() => setRetry(n => n + 1)}>Retry</Button></p>}

      <div className="poe2-compendium-layout">
        <section className="poe2-compendium-list" aria-label="Search results">
          {matches.slice(0, limit).map(entry => <button type="button" key={entry.id} className="poe2-compendium-row" title={entry.id} aria-current={entry.id === selected?.id ? 'true' : undefined} onClick={() => setSelectedId(entry.id)}>
            {entry.equipment ? <EquipmentSummary item={entry.equipment}/> : <>
            {['support','skill'].includes(entry.kind) ? <Artwork name={entry.name} src={entry.icon} kind={entry.kind === 'support' ? 'support' : entry.kind === 'skill' ? 'skill' : 'item'} /> : entry.icon && <img src={entry.icon} alt="" width={36} height={36} loading="lazy" />}
            <span className="poe2-compendium-row-copy"><strong>{entry.name}</strong><small>{entry.category}</small></span></>}
          </button>)}
          {data && matches.length === 0 && <p className="poe2-compendium-empty">No source records match these filters.</p>}
          {matches.length > limit && <Button variant="outline" className="poe2-compendium-more" onClick={() => setLimit(value => value + 60)}>Show more</Button>}
        </section>

        <aside className="poe2-compendium-inspector" aria-label="Reference details" aria-live="polite">
          {selected ? <>
            {selected.equipment ? <EquipmentCard item={selected.equipment} source="Compendium"/> : <>
            <div className="poe2-compendium-inspector-heading">
              {['support','skill','base','unique'].includes(selected.kind) ? <Artwork name={selected.name} src={selected.icon} kind={selected.kind === 'support' ? 'support' : selected.kind === 'skill' ? 'skill' : 'item'} /> : selected.icon && <img src={selected.icon} alt="" width={36} height={36} loading="lazy" />}
              <div><p className="poe2-compendium-category">{selected.category}</p><h2>{selected.name}</h2></div>
            </div>
            <p className="poe2-compendium-definition">{selected.definition || (selected.kind === 'tag' ? 'Crafting tag' : 'No description available.')}</p></>}
            {!!selected.tags.length && <div className="poe2-compendium-tags" aria-label="Tags">{selected.tags.map(tag => <span key={tag}>{tag}</span>)}</div>}
            {relatedEntries.length > 0 && <div className="poe2-compendium-related"><h3>Related records</h3>{relatedEntries.slice(0, 12).map(entry => <button type="button" key={entry.id} onClick={() => {setSearch(""); setFilter("all"); setSelectedId(entry.id);}}>{entry.equipment ? <EquipmentSummary item={entry.equipment}/> : <>{entry.name}<small>{entry.category}</small></>}</button>)}</div>}
            {relations.length > 0 && <details className="poe2-compendium-source-details" key={selected.id}>
              <summary>Conditional interactions ({relations.length})</summary>
              <div className="poe2-compendium-related">{relations.map(relation => {
                const target = entryById.get(relation.targetId);
                return target && <div key={relation.id}>
                  <button type="button" onClick={() => { setFilter('all'); setSearch(''); setSelectedId(target.id); }}>
                    {target.equipment ? <EquipmentSummary item={target.equipment}/> : <>{target.name}<small>{target.category}</small></>}
                  </button>
                  <p>{relation.explanation} {relation.conditions.join(' ')}</p>
                </div>;
              })}</div>
            </details>}
            {selected.kind === 'unique' || selected.kind === 'base'
              ? <Button variant="outline" onClick={() => openReference(selected)}>Inspect in Item library</Button>
              : selected.kind === 'passive'
                ? <Button variant="outline" onClick={() => openReference(selected)}>Inspect on Skill tree</Button>
                : selectedSkill && isActive(selectedSkill)
                  ? <Button variant="outline" onClick={() => openReference(selected)}>Use in Theorycrafting</Button>
                  : null}
            <details className="poe2-compendium-source-details" key={'source-' + selected.id}>
              <summary>Source and record details</summary>
              <p>{selected.id}</p>
            {selected.metadata && Object.keys(selected.metadata).length > 0 && <details className="poe2-compendium-source-details"><summary>Source fields</summary><dl>{Object.entries(selected.metadata).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{Array.isArray(value) ? value.join(', ') : typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value)}</dd></div>)}</dl></details>}
            {!!selected.aliases.length && <details className="poe2-compendium-source-details"><summary>Aliases and IDs</summary><p>{selected.aliases.join(' · ')}</p></details>}
            <div className="poe2-compendium-source-block">{selectedSources.length ? selectedSources.map((source, index) => <div key={`${source.recordId}-${index}`}><p>{recordSourceLabel(source)}</p>{source.revision && <p>Revision {source.revision}</p>}{source.url && <a href={source.url} target="_blank" rel="noreferrer">Pinned source record</a>}{source.license && <small>{source.license}</small>}</div>) : <p>Source reference is not included in this record.</p>}</div>
            </details>
          </> : <p>Select a record to inspect its source text and links.</p>}
        </aside>
      </div>
    </div>
  );
}
