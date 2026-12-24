import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ArrowRight, Gem, ItemLibraryIcon, SkillTreeIcon, InfoIcon } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import {
  mechanicCatalogVersion, mechanics, mechanicReferenceTerms, mechanicSources, readableMechanicText,
  type MechanicGroup, type MechanicSource,
} from '../mechanics-model';
import { recordSourceLabel, treeNodes, type ItemRecord, type Poe2ReferenceData, type SkillRecord, type TreeNode } from '../theory-data';
import { MechanicCrossDiscovery } from '../interaction-map/MechanicCrossDiscovery';
import './mechanic-browser.css';

type Props = {
  mechanicId: string;
  onChange: (id: string) => void;
  data: Poe2ReferenceData;
  onSkill: (id: string) => void;
  onItem: (id: string) => void;
  onNode: (node: TreeNode) => void;
};

const groups: MechanicGroup[] = ['Ailments', 'Offence', 'Defence', 'Resources', 'Skill delivery'];
const roles: Record<MechanicSource['role'], string> = {
  generation: 'Generation wording', consumption: 'Consumption wording', condition: 'Conditional wording',
  modification: 'Modifier wording', prevention: 'Prevention wording', mention: 'Explicit mention',
};
const sourceKinds = [
  { id: 'skill', name: 'Skills', Icon: Gem },
  { id: 'support', name: 'Supports', Icon: Gem },
  { id: 'item', name: 'Uniques', Icon: ItemLibraryIcon },
  { id: 'passive', name: 'Passives', Icon: SkillTreeIcon },
] as const;

function uniqueText(lines: Array<string | undefined>) {
  return [...new Set(lines.filter((line): line is string => !!line))].join('\n');
}

function gemText(skill: SkillRecord) {
  return uniqueText([
    skill.description,
    ...skill.skillDefinitions.flatMap(definition => [
      definition.description,
      ...definition.statSets.flatMap(set => [
        ...(set.staticLines ?? []).map(line => line.text),
        ...set.qualityLines.map(line => line.text),
        ...set.alternateQualityLines.map(line => line.text),
        ...(set.levels[0]?.statLines ?? []).map(line => line.text),
        ...(set.levels.at(-1)?.statLines ?? []).map(line => line.text),
      ]),
    ]),
  ]);
}

function uniqueItemText(item: ItemRecord) {
  return uniqueText([...(item.implicit ?? []), ...(item.explicit ?? [])].map(mod => mod.text));
}

function label(value: string) { return value.replaceAll('-', ' '); }

function SourceArt({ source, skills, items }: { source: MechanicSource; skills: Map<string, SkillRecord>; items: Map<string, ItemRecord> }) {
  if (source.type === 'skill' || source.type === 'support') {
    return <Artwork name={source.name} src={skills.get(source.id)?.icon} kind={source.type} />;
  }
  if (source.type === 'item') return <Artwork name={source.name} src={items.get(source.id)?.icon} kind="item" />;
  return <span className="mechanic-browser-passive-icon" aria-hidden="true"><SkillTreeIcon /></span>;
}

export function MechanicBrowser({ mechanicId, onChange, data, onSkill, onItem, onNode }: Props) {
  const mechanic = mechanics.find(row => row.id === mechanicId) ?? mechanics[0]!;
  const [group, setGroup] = useState<MechanicGroup | 'all'>('all');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [selectedEdge, setSelectedEdge] = useState<{ mechanic: string; index: number }>({ mechanic: mechanicId, index: 0 });
  const [kind, setKind] = useState<MechanicSource['type'] | 'all'>('all');
  const [role, setRole] = useState<MechanicSource['role'] | 'all'>('all');
  const [query, setQuery] = useState('');
  const [maxShown, setMaxShown] = useState(12);
  const [requested, setRequested] = useState<{ mechanic: string; id: string }>({ mechanic: mechanicId, id: '' });
  const { skills, items, nodes, sourceRows } = useMemo(() => {
    const allSkills = (data.skills?.gems ?? []).filter(row => row.selectable && !/DNT|UNUSED/i.test(row.name));
    const uniqueItems = data.catalog?.uniques ?? [];
    const tree = treeNodes(data.tree);
    return {
      skills: new Map(allSkills.map(row => [row.id, row])),
      items: new Map(uniqueItems.map(row => [row.id, row])),
      nodes: new Map(tree.map(row => [row.id, row])),
      sourceRows: [
        ...allSkills.map(row => ({ id: row.id, name: row.name, type: (row.kind === 'support' ? 'support' : 'skill') as 'support' | 'skill', detail: gemText(row) })),
        ...uniqueItems.map(row => ({ id: row.id, name: row.name, type: 'item' as const, detail: uniqueItemText(row) })),
        ...tree.map(row => ({ id: row.id, name: row.name ?? row.id, type: 'passive' as const, detail: uniqueText(row.stats ?? []) })),
      ],
    };
  }, [data]);
  const sourceMatches = useMemo(() => mechanicSources(mechanic, sourceRows).sort((a, b) => a.name.localeCompare(b.name)), [mechanic, sourceRows]);
  const references = useMemo(() => mechanicReferenceTerms(mechanic, data.theory?.terms ?? []), [mechanic, data.theory]);
  const selected = mechanic.edges[selectedEdge.mechanic === mechanic.id ? selectedEdge.index : 0] ?? mechanic.edges[0]!;
  const selectedTerms = references.filter(term => selected.sourceIds.includes(term.id));
  const catalog = mechanics.filter(row => (group === 'all' || row.group === group)
    && (!catalogQuery.trim() || [row.name, row.summary, ...row.aliases].join(' ').toLowerCase().includes(catalogQuery.trim().toLowerCase())));
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = sourceMatches.filter(row => (kind === 'all' || row.type === kind)
    && (role === 'all' || row.role === role)
    && words.every(word => [row.name, row.matchedText, row.detail].join(' ').toLowerCase().includes(word)));
  const shown = filtered.slice(0, maxShown);
  const active = shown.find(row => requested.mechanic === mechanic.id && row.type + ':' + row.id === requested.id) ?? shown[0];

  function chooseMechanic(id: string) {
    onChange(id);
    setKind('all');
    setRole('all');
    setQuery('');
    setMaxShown(12);
  }

  function sourceAction(source: MechanicSource) {
    if (source.type === 'skill') return <Button variant="outline" size="sm" onClick={() => onSkill(source.id)}>Explore skill connections <ArrowRight aria-hidden="true" /></Button>;
    if (source.type === 'item') return <Button variant="outline" size="sm" onClick={() => onItem(source.id)}>Inspect item <ArrowRight aria-hidden="true" /></Button>;
    const node = source.type === 'passive' ? nodes.get(source.id) : undefined;
    return node ? <Button variant="outline" size="sm" onClick={() => onNode(node)}>Inspect on Skill tree <ArrowRight aria-hidden="true" /></Button> : null;
  }

  return <section className="mechanic-browser" aria-label="Mechanic research browser">
    <div className="mechanic-browser-catalog">
      <div role="group" aria-label="Mechanic category" className="mechanic-browser-filters">
        <Button size="sm" variant={group === 'all' ? 'secondary' : 'ghost'} aria-pressed={group === 'all'} onClick={() => setGroup('all')}>All · {mechanics.length}</Button>
        {groups.map(value => <Button size="sm" key={value} variant={group === value ? 'secondary' : 'ghost'} aria-pressed={group === value} onClick={() => setGroup(value)}>{value} · {mechanics.filter(row => row.group === value).length}</Button>)}
      </div>
      <label>Find a mechanic<Input type="search" value={catalogQuery} onChange={event => setCatalogQuery(event.target.value)} placeholder="Mechanic or effect" /></label>
      <div className="mechanic-browser-chips">
        {catalog.map(row => <button type="button" key={row.id} className="mechanic-browser-chip" aria-pressed={row.id === mechanic.id} onClick={() => chooseMechanic(row.id)}>
          <strong>{row.name}</strong><small>{row.edges.length} relationships</small>
        </button>)}
      </div>
      {!catalog.length && <p className="mechanic-browser-empty">No mechanics match this search.</p>}
    </div>
    <div className="mechanic-browser-overview">
      <div className="mechanic-browser-graph">
        <header><span>{mechanic.group}</span><h3>{mechanic.name}</h3><p>{mechanic.summary}</p></header>
        <div className="mechanic-browser-edges" role="group" aria-label={mechanic.name + ' relationships'}>
          {mechanic.edges.map((edge, index) => <button className="mechanic-browser-edge" key={index} type="button"
            aria-pressed={selected === edge} onClick={() => setSelectedEdge({ mechanic: mechanic.id, index })}>
            <strong>{label(edge.from)}</strong>
            <span><ArrowRight aria-hidden="true" /><small>{edge.kind}</small></span>
            <strong>{label(edge.to)}</strong>
          </button>)}
        </div>
      </div>
      <article className="mechanic-browser-edge-detail" aria-live="polite">
        <span className="mechanic-browser-kicker">Selected relationship · {selected.evidence}</span>
        <h3>{label(selected.from)} → {label(selected.to)}</h3>
        <p>{selected.note}</p>
        <div className="mechanic-browser-condition"><InfoIcon aria-hidden="true" /><div><strong>Condition to establish</strong><p>{selected.condition}</p></div></div>
        <details className="poe2-reference-source" open>
          <summary>Local keyword evidence · {selectedTerms.length}</summary>
          {selectedTerms.map(term => <details key={term.id} className="mechanic-browser-term">
            <summary>{term.name}</summary>
            <p>{readableMechanicText(term.definition)}</p>
            {term.sourceRefs.map((source, index) => <small key={index}>{recordSourceLabel(source)}</small>)}
          </details>)}
          {selectedTerms.length < selected.sourceIds.length && <p className="mechanic-browser-empty">Some referenced keyword records are unavailable in the loaded snapshot.</p>}
        </details>
      </article>
    </div>
    <MechanicCrossDiscovery mechanicId={mechanic.id} sourceRows={sourceRows} terms={data.theory?.terms ?? []}
      renderSourceArt={source => <SourceArt source={source} {...{ skills, items }} />}
      renderSourceAction={sourceAction} />
    <section className="mechanic-browser-discovery" aria-label="Mechanic source candidates">
      <header><h3>Find source candidates</h3><p>Matches whole terms in effect text, with wording-based roles for exploration. Conditions and actor scope require your review.</p></header>
      <div className="mechanic-browser-filters" role="group" aria-label="Candidate record type">
        <Button size="sm" variant={kind === 'all' ? 'secondary' : 'ghost'} aria-pressed={kind === 'all'} onClick={() => { setKind('all'); setMaxShown(12); }}>All · {sourceMatches.length}</Button>
        {sourceKinds.map(row => <Button key={row.id} size="sm" variant={kind === row.id ? 'secondary' : 'ghost'} aria-pressed={kind === row.id} onClick={() => { setKind(row.id); setMaxShown(12); }}><row.Icon aria-hidden="true" />{row.name} · {sourceMatches.filter(source => source.type === row.id).length}</Button>)}
      </div>
      <div className="mechanic-browser-source-controls">
        <label>Search candidate text<Input type="search" value={query} onChange={event => { setQuery(event.target.value); setMaxShown(12); }} placeholder="Name, source wording or condition" /></label>
        <label>Matched wording<Select value={role} onChange={event => { setRole(event.target.value as MechanicSource['role'] | 'all'); setMaxShown(12); }}>
          <option value="all">Any wording</option>
          {Object.entries(roles).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </Select></label>
      </div>
      <div className="mechanic-browser-results" role="status">{filtered.length} matching records · {shown.length} shown</div>
      <div className="mechanic-browser-source-layout">
        <div className="mechanic-browser-source-list">
          {shown.map(source => <button type="button" key={source.type + ':' + source.id}
            className="mechanic-browser-source" aria-pressed={active === source}
            onClick={() => setRequested({ mechanic: mechanic.id, id: source.type + ':' + source.id })}>
            <SourceArt {...{ source, skills, items }} />
            <span><strong>{source.name}</strong><small>{source.type} · {roles[source.role]}</small></span>
          </button>)}
          {filtered.length > shown.length && <Button variant="outline" size="sm" onClick={() => setMaxShown(value => value + 16)}>Show more ({filtered.length - shown.length})</Button>}
        </div>
        {active && <article className="mechanic-browser-source-detail" aria-live="polite">
          <header><SourceArt source={active} {...{ skills, items }} /><div><span className="mechanic-browser-kicker">Text candidate · {active.type}</span><h4>{active.name}</h4></div></header>
          <div className="mechanic-browser-match"><span>{roles[active.role]}</span><blockquote>{active.matchedText}</blockquote></div>
          <div className="mechanic-browser-tags">{active.matchedTerms.map(term => <span key={term}>{term}</span>)}</div>
          <p>{active.condition}</p>
          {sourceAction(active)}
          <details className="poe2-reference-source"><summary>Source text and record</summary>
            <p className="mechanic-browser-full-text">{readableMechanicText(active.detail)}</p>
            <small>{active.id}</small>
          </details>
        </article>}
        {!active && <p className="mechanic-browser-empty">Try a different source type, mechanic or wording filter.</p>}
      </div>
    </section>
    <p className="source-note">Catalog {mechanicCatalogVersion} · relationships cite the bundled keyword records. Candidate rows use effect text; calculation support and build eligibility depend on the individual source and setup.</p>
  </section>;
}
