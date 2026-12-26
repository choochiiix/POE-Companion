import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { ArrowRight, Check, Gem, GitFork, SkillTreeIcon, ItemLibraryIcon, Star } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { loadPoe2TreeAssets, type Poe2SpriteLookup } from '../tree-assets';
import { recordSourceLabel, type ItemRecord, type SkillRecord, type TheoryRelation, type TreeNode } from '../theory-data';
import { branches, buildConnectionMap, filterConnections, type Branch, type MapConnection, type MapSupport } from './model';
import { ResearchBoardView, ResearchCompareView, ResearchPinButton, useResearchBoards, type MapFocus } from './ResearchWorkspace';
import './interaction-map.css';
import './research.css';
import { DependencyTrace } from './DependencyTrace';
import { traceConnectionKey, traceSkillKey, traceSkillVertex, traceTargetVertex } from './trace-model';
import { addResearchPin, makeResearchPin, pinIdentity } from './research-model';

const branchIcons = { support: Gem, item: ItemLibraryIcon, passive: SkillTreeIcon, ascendancy: Star };
let passiveArt: Promise<Poe2SpriteLookup> | undefined;

type Props = {
  skill: SkillRecord;
  supports: MapSupport[];
  relations: TheoryRelation[];
  items: ItemRecord[];
  nodes: TreeNode[];
  linkedIds: ReadonlySet<string>;
  activeSkills: SkillRecord[];
  allSupports: SkillRecord[];
  skillTypes: string[];
  version: string;
  initialFocus?: MapFocus;
  onExploreSkill: (focus: MapFocus) => void;
  sandbox?: boolean;
  onSkill: (skill: SkillRecord, supportId?: string) => void;
  onItem: (item: ItemRecord) => void;
  onNode: (node: TreeNode) => void;
};

function ConnectionArt({ connection, sprites }: { connection: MapConnection; sprites?: Poe2SpriteLookup }) {
  if (connection.branch === 'support') {
    return <Artwork name={connection.name} src={(connection.target as SkillRecord).icon} kind="support" />;
  }
  if (connection.branch === 'item') {
    return <Artwork name={connection.name} src={(connection.target as ItemRecord).icon} kind="item" />;
  }
  const node = connection.target as TreeNode;
  const type = node.isKeystone ? 'keystone' : node.isNotable ? 'notable' : 'normal';
  const sprite = typeof node.icon === 'string' && (sprites?.('skills', type + 'Active:' + node.icon)
    ?? sprites?.('skills', 'normalActive:' + node.icon));
  if (sprite) return <svg className="interaction-map-passive-art" aria-hidden="true"
    viewBox={[sprite.rect.x, sprite.rect.y, sprite.rect.w, sprite.rect.h].join(' ')}>
    <image href={sprite.image.src} width={sprite.image.naturalWidth} height={sprite.image.naturalHeight} />
  </svg>;
  const Icon = branchIcons[connection.branch];
  return <span className="interaction-map-node-symbol" aria-hidden="true"><Icon /></span>;
}

function connectionTone(connection: MapConnection): 'source' | 'conditional' | 'unresolved' | 'blocked' {
  if (connection.status === 'recommended' || connection.status === 'eligible' || connection.status === 'reviewed' || connection.status === 'source-recommended') return 'source';
  if (connection.status === 'conditional') return 'conditional';
  if (connection.status === 'ineligible') return 'blocked';
  return 'unresolved';
}

function connectionStatus(connection: MapConnection): string {
  switch (connection.status) {
    case 'recommended': return 'Source recommended';
    case 'eligible': return 'Type eligible';
    case 'reviewed': return 'Reviewed source';
    case 'source-recommended': return 'Source listed';
    case 'conditional': return 'Conditional scope';
    case 'ineligible': return 'Ineligible';
    default: return 'Unverified';
  }
}

function NetworkLines({ selected }: { selected?: Branch }) {
  const paths: Record<Branch, string> = {
    support: 'M 50 50 C 46 34 43 25 34 25',
    item: 'M 50 50 C 54 34 57 25 66 25',
    passive: 'M 50 50 C 46 66 43 75 34 75',
    ascendancy: 'M 50 50 C 54 66 57 75 66 75',
  };
  return <svg className="interaction-map-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    {Object.entries(paths).map(([branch, d]) => <path key={branch} d={d} data-branch={branch} data-active={branch === selected} vectorEffect="non-scaling-stroke" />)}
  </svg>;
}
function EvidenceDetails({ connection, sandbox, skill, linkedIds, onSkill, onItem, onNode, sprites, version, research }: Pick<Props, 'sandbox' | 'skill' | 'linkedIds' | 'onSkill' | 'onItem' | 'onNode' | 'version'> & { connection: MapConnection; sprites?: Poe2SpriteLookup; research: ReturnType<typeof useResearchBoards> }) {
  const support = connection.branch === 'support';
  const branch = branches.find(row => row.id === connection.branch)!;
  const canAdd = support && connection.status === 'recommended' && !connection.linked && linkedIds.size < 5;
  return (
    <div className="interaction-map-detail" data-tone={connectionTone(connection)} aria-live="polite">
      <header className="interaction-map-detail-flow">
        <div className="interaction-map-detail-origin">
          <Artwork name={skill.name} src={skill.icon} kind="skill" />
          <div><span className="interaction-map-kicker">Skill</span><strong>{skill.name}</strong></div>
        </div>
        <div className="interaction-map-direction">
          <ArrowRight aria-hidden="true" />
          <span>{support ? 'Source eligibility' : 'Matching scope'}</span>
        </div>
        <div className="interaction-map-detail-target">
          <ConnectionArt connection={connection} sprites={sprites} />
          <div>
            <span className="interaction-map-kicker">{branch.title}{connection.linked && ' · In skill group'}</span>
            <h3>{connection.name}</h3>
            <span className="interaction-map-status" data-tone={connectionTone(connection)}><i aria-hidden="true" />{connectionStatus(connection)}{connection.sourceRecommended && connection.status !== 'recommended' && ' · Source listed'}</span>
          </div>
        </div>
      </header>
      <p className="interaction-map-explanation">{connection.explanation}</p>

      {connection.conditions.length > 0 && <div className="interaction-map-conditions">
        <strong>Conditions to check</strong>
        <ul>{connection.conditions.map((condition, i) => <li key={i}>{condition}</li>)}</ul>
      </div>}
      <div className="interaction-map-actions">
        <ResearchPinButton {...{ research, version, skill, connection }} />
        {support ? <Button variant="outline" disabled={!canAdd}
          aria-label={canAdd ? (sandbox ? 'Add to sandbox · ' : 'Add and inspect in Skills · ') + connection.name : 'Support ' + connection.name + ' unavailable to add'}
          onClick={() => onSkill(skill, connection.target.id)}>
          {connection.linked ? 'Already linked' : linkedIds.size >= 5 ? 'Group full' : canAdd ? (sandbox ? 'Add to sandbox' : 'Add and inspect in Skills') : 'Eligibility needs review'}
        </Button> : connection.branch === 'item' ?
          <Button variant="outline" onClick={() => onItem(connection.target as ItemRecord)}>Inspect in Item library <ArrowRight aria-hidden="true" /></Button> :
          <Button variant="outline" onClick={() => onNode(connection.target as TreeNode)}>Inspect on Skill tree <ArrowRight aria-hidden="true" /></Button>}
      </div>
      {connection.evidence.length > 0 && <details className="interaction-map-source-evidence" open>
        <summary>Source effect and type evidence</summary>
        <ul className="interaction-map-evidence">{connection.evidence.map((line, i) => <li key={i}>{line}</li>)}</ul>
      </details>}
      <details className="poe2-reference-source">
        <summary>Source records</summary>
        {connection.sources.length ? <ul>{connection.sources.map((source, i) => <li key={i}>{recordSourceLabel(source)}</li>)}</ul> : <p>No source reference supplied.</p>}
      </details>
    </div>
  );
}

export function InteractionMap(props: Props) {
  const { skill, supports, relations, items, nodes, linkedIds } = props;
  const connections = useMemo(() => buildConnectionMap(skill, supports, relations, items, nodes, linkedIds),
    [skill, supports, relations, items, nodes, linkedIds]);
  const [sprites, setSprites] = useState<Poe2SpriteLookup>();
  useEffect(() => {
    let live = true;
    passiveArt ??= loadPoe2TreeAssets(['skills']);
    passiveArt.then(lookup => { if (live) setSprites(() => lookup); });
    return () => { live = false; };
  }, []);
  const research = useResearchBoards();
  const [view, setView] = useState<'map' | 'board' | 'compare'>('map');
  const [density, setDensity] = useState<'compact' | 'comfortable'>('comfortable');
  const [traceMode, setTraceMode] = useState(false);
  const [traceKeys, setTraceKeys] = useState<string[]>([]);
  const initial = props.initialFocus?.skillId === skill.id ? props.initialFocus : undefined;
  const initialConnection = connections.find(row => row.branch === initial?.branch && row.target.id === initial?.targetId);
  const [branch, setBranch] = useState<Branch | 'all'>(initial?.branch ?? 'all');
  const [query, setQuery] = useState('');
  const [requestedId, setRequestedId] = useState(initialConnection?.id ?? '');
  const [limit, setLimit] = useState(() => Math.max(8,
    connections.filter(row => row.branch === initial?.branch).findIndex(row => row.id === initialConnection?.id) + 1));
  const [focusNotice, setFocusNotice] = useState(initial && !initialConnection ? 'This pinned connection is unavailable in the current source records.' : '');
  const filtered = useMemo(() => filterConnections(connections, branch, query), [connections, branch, query]);
  const visible = branches.filter(row => branch === 'all' || branch === row.id).map(row => ({
    ...row,
    connections: filtered.filter(connection => connection.branch === row.id),
  }));
  const visibleLimit = branch === 'all' ? (density === 'compact' ? 5 : 3) : limit;
  const displayedConnections = visible.flatMap(row => row.connections.slice(0, visibleLimit));
  const selected = displayedConnections.find(connection => connection.id === requestedId) ?? displayedConnections[0];
  const hubKey = traceSkillKey(skill);
  const traceSelection = traceKeys.flatMap(key => {
    if (key === hubKey) return [traceSkillVertex(skill)];
    const connection = connections.find(row => traceConnectionKey(row) === key);
    return connection ? [traceTargetVertex(connection)] : [];
  });
  const traceTargets = [...new Map([...displayedConnections, ...traceSelection.flatMap(vertex => vertex.connection ? [vertex.connection] : [])]
    .map(connection => [traceConnectionKey(connection), connection])).values()];

  function pickTrace(key: string) {
    setTraceKeys(current => current.includes(key) ? current.filter(value => value !== key)
      : current.length < 2 ? [...current, key] : [current[1]!, key]);
  }

  function inspectConnection(connection: MapConnection) {
    setRequestedId(connection.id);
    if (traceMode) pickTrace(traceConnectionKey(connection));
  }

  function keyboardNavigate(event: KeyboardEvent<HTMLButtonElement>, connection: MapConnection) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key.toLowerCase() === 'p') {
      event.preventDefault();
      setRequestedId(connection.id);
      research.update(store => addResearchPin(store, makeResearchPin(skill, connection, props.version,
        connection.sources.map(source => recordSourceLabel(source)))));
      return;
    }
    const directions: Record<string, readonly [number, number]> = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    };
    const direction = directions[event.key];
    if (!direction && event.key !== 'Home' && event.key !== 'End') return;
    const current = event.currentTarget;
    const canvas = current.closest('.interaction-map-canvas');
    if (!canvas) return;
    const buttons = [...canvas.querySelectorAll<HTMLButtonElement>('.interaction-map-node')];
    let destination = event.key === 'Home' ? buttons[0] : event.key === 'End' ? buttons.at(-1) : undefined;
    if (direction) {
      const rect = current.getBoundingClientRect();
      const x = rect.x + rect.width / 2;
      const y = rect.y + rect.height / 2;
      const [dx, dy] = direction;
      let bestScore = Infinity;
      for (const button of buttons) {
        if (button === current) continue;
        const bounds = button.getBoundingClientRect();
        const moveX = bounds.x + bounds.width / 2 - x;
        const moveY = bounds.y + bounds.height / 2 - y;
        const ahead = moveX * dx + moveY * dy;
        if (ahead <= 1) continue;
        const sideways = Math.abs(moveX * dy + moveY * dx);
        const score = ahead + sideways * 3;
        if (score < bestScore) { bestScore = score; destination = button; }
      }
    }
    event.preventDefault();
    destination?.focus();
    if (traceMode && destination?.dataset.connectionId) setRequestedId(destination.dataset.connectionId);
    else destination?.click();
  }

  function focus(next: Branch | 'all') {
    setBranch(next);
    setLimit(8);
    setFocusNotice('');
  }

  function reopen(target: MapFocus) {
    if (target.skillId !== skill.id) {
      props.onExploreSkill(target);
      return;
    }
    const matching = connections.find(row => row.branch === target.branch && row.target.id === target.targetId);
    const index = connections.filter(row => row.branch === target.branch).findIndex(row => row.id === matching?.id);
    setView('map');
    setBranch(target.branch);
    setQuery('');
    setRequestedId(matching?.id ?? '');
    setLimit(Math.max(8, index + 1));
    setFocusNotice(matching ? '' : 'This pinned connection is unavailable in the current source records.');
  }

  return <Panel className="interaction-map" aria-label="Skill interaction map">
    <div className="interaction-map-heading">
      <div><h2>Skill interaction map</h2><p>{connections.length} source relationships · {research.board.pins.length} pinned</p></div>
      <div className="research-workspace-nav">
      <div role="group" aria-label="Research workspace view">
        <Button variant={view === 'map' ? 'secondary' : 'ghost'} size="sm" aria-pressed={view === 'map'} onClick={() => setView('map')}>Explore map</Button>
        <Button variant={view === 'compare' ? 'secondary' : 'ghost'} size="sm" aria-pressed={view === 'compare'} onClick={() => setView('compare')}>Compare skills</Button>
        <Button variant={view === 'board' ? 'secondary' : 'ghost'} size="sm" aria-pressed={view === 'board'} onClick={() => setView('board')}>Research board · {research.board.pins.length}</Button>
      </div>
      <span title={research.board.name}>Board: {research.board.name}</span>
      </div>
    </div>
    {research.warning && <p role="status" className="research-version-warning">{research.warning}</p>}
    {view === 'board' && <ResearchBoardView research={research} version={props.version} skills={props.activeSkills}
      items={items} nodes={nodes} onExplore={reopen} onItem={props.onItem} onNode={props.onNode} />}
    {view === 'compare' && <ResearchCompareView research={research} version={props.version} skill={skill}
      current={connections} skills={props.activeSkills} supports={props.allSupports} skillTypes={props.skillTypes}
      items={items} nodes={nodes} onExplore={reopen} />}
    {view === 'map' && <>
    {focusNotice && <p role="status" className="research-version-warning">{focusNotice}</p>}
    <div className="interaction-map-tools">
      <div className="interaction-map-filters" role="group" aria-label="Connection category">
        <Button size="sm" variant={branch === 'all' ? 'secondary' : 'ghost'} aria-pressed={branch === 'all'} onClick={() => focus('all')}>All · {connections.length}</Button>
        {branches.map(row => <Button key={row.id} size="sm" variant={branch === row.id ? 'secondary' : 'ghost'} aria-pressed={branch === row.id} onClick={() => focus(row.id)}>{row.title} · {connections.filter(connection => connection.branch === row.id).length}</Button>)}
      </div>
      <label className="interaction-map-search">
        <span>Find a connection</span>
        <Input type="search" placeholder="Name, effect or condition" value={query} onChange={event => { setQuery(event.target.value); setLimit(8); }} />
      </label>
            <Button size="sm" variant={traceMode ? 'secondary' : 'outline'} aria-pressed={traceMode} onClick={() => setTraceMode(value => !value)}><GitFork size={14} aria-hidden="true" /> Trace connections</Button>
      <div className="interaction-map-density" role="group" aria-label="Map card density">
        <Button size="sm" variant={density === 'comfortable' ? 'secondary' : 'ghost'} aria-pressed={density === 'comfortable'} onClick={() => setDensity('comfortable')}>Comfortable</Button>
        <Button size="sm" variant={density === 'compact' ? 'secondary' : 'ghost'} aria-pressed={density === 'compact'} onClick={() => setDensity('compact')}>Compact</Button>
      </div>

    </div>
    <div className="interaction-map-layout">
    <div className="interaction-map-network">
    <div className="interaction-map-canvas" data-density={density} data-focused={branch !== 'all'}>
      {branch === 'all' && <NetworkLines selected={selected?.branch} />}
      <div className="interaction-map-root" data-trace={traceMode && traceKeys.includes(hubKey)}>
        <Artwork name={skill.name} src={skill.icon} kind="skill" />
        <div>
          <span className="interaction-map-kicker">Skill hub</span>
          <h3>{skill.name}</h3>
          <span className="interaction-map-hub-count">{filtered.length} connections</span>
          {traceMode && <Button variant={traceKeys.includes(hubKey) ? 'secondary' : 'outline'} size="sm" aria-pressed={traceKeys.includes(hubKey)} onClick={() => pickTrace(hubKey)}>{traceKeys.includes(hubKey) ? 'Endpoint ' + (traceKeys.indexOf(hubKey) + 1) : 'Select skill'}</Button>}
          <div className="interaction-map-root-tags">{(skill.tagLabels?.length ? skill.tagLabels : skill.tags ?? []).filter(tag => !/^grants[_ ]active[_ ]skill$/i.test(tag)).slice(0, 5).join(' · ')}</div>
        </div>
      </div>
      <div className="interaction-map-branches">
        {visible.map(row => {
          const Icon = branchIcons[row.id];
          return <section key={row.id} className="interaction-map-branch" data-active={selected?.branch === row.id} data-branch={row.id} aria-label={row.title}>
            <header>
              <Icon aria-hidden="true" />
              <div><h3>{row.title} <span>{row.connections.length}</span></h3><p>{row.description}</p></div>
            </header>
            <div className="interaction-map-nodes">
              {row.connections.slice(0, visibleLimit).map(connection => <button
                className="interaction-map-node" data-tone={connectionTone(connection)} data-connection-id={connection.id} data-trace={traceMode && traceKeys.includes(traceConnectionKey(connection))} type="button" key={connection.id}
                aria-pressed={selected?.id === connection.id} onKeyDown={event => keyboardNavigate(event, connection)} onClick={() => inspectConnection(connection)}>
                <ConnectionArt connection={connection} sprites={sprites} />
                <span className="interaction-map-node-copy"><strong>{traceMode && traceKeys.includes(traceConnectionKey(connection)) && <span className="interaction-map-trace-number">{traceKeys.indexOf(traceConnectionKey(connection)) + 1} </span>}{connection.name}</strong><small className="interaction-map-status" data-tone={connectionTone(connection)}><i aria-hidden="true" />{connection.linked ? 'Saved · ' : ''}{connectionStatus(connection)}</small></span>
                {research.board.pins.some(pin => pin.id === pinIdentity(skill.id, connection.branch, connection.target.id)) && <span className="interaction-map-pin-mark" aria-label="Pinned"><Check aria-hidden="true" /></span>}
              </button>)}
              {!row.connections.length && <p className="interaction-map-empty">No connections found.</p>}
            </div>
            {row.connections.length > visibleLimit && <Button variant="ghost" size="sm"
              onClick={() => { if (branch === 'all') focus(row.id); else setLimit(value => value + 12); }}>
              Show {branch === 'all' ? 'all ' + row.connections.length : 'more (' + (row.connections.length - limit) + ')'} {row.title.toLowerCase()}
              <ArrowRight aria-hidden="true" />
            </Button>}
          </section>;
        })}
      </div>
    </div>
    <div className="interaction-map-summary" role="status">
      {filtered.length} matching connection{filtered.length !== 1 ? 's' : ''} · {displayedConnections.length} shown
      {selected && <span> · Inspecting {selected.name}</span>}
    </div>
    <div className="interaction-map-legend">
      <span className="interaction-map-status" data-tone="source"><i aria-hidden="true" />Source evidence</span>
      <span className="interaction-map-status" data-tone="conditional"><i aria-hidden="true" />Conditional scope</span>
      <span className="interaction-map-status" data-tone="unresolved"><i aria-hidden="true" />Unverified</span>
      <span className="interaction-map-key-hint">Arrow keys · Home/End · P pins</span>
    </div>
    </div>
    <div className="interaction-map-inspector">
    {selected ? <EvidenceDetails {...props} connection={selected} sprites={sprites} research={research} /> :
      <p className="interaction-map-empty">Adjust the search or category to see available source relationships.</p>}
    </div>
    </div>
    {traceMode && <DependencyTrace selection={traceSelection} skill={skill} visible={traceTargets}
      activeSkills={props.activeSkills} knownTypes={props.skillTypes} version={props.version} research={research}
      onClear={() => setTraceKeys([])}
      renderVertex={vertex => vertex.skill ? <Artwork name={vertex.title} src={vertex.skill.icon} kind="skill" />
        : vertex.connection ? <ConnectionArt connection={vertex.connection} sprites={sprites} /> : null} />}
    <p className="source-note">Connections describe source eligibility or matching modifier scope. Actual effects depend on skill parts, setup and conditions. Numeric impact requires a supported Character calculation.</p>
    </>}
  </Panel>;
}
