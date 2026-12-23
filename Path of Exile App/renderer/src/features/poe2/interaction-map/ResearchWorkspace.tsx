import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ArrowRight, Check, Pin } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { interactions } from '../interactions';
import { supportAssessment } from '../skills-model';
import { recordSourceLabel, type ItemRecord, type SkillRecord, type TreeNode } from '../theory-data';
import { branches, buildConnectionMap, type Branch, type MapConnection } from './model';
import {
  activeResearchBoard, addResearchPin, compareResearchConnections, createResearchBoard,
  defaultResearchStore, editResearchPin, makeResearchPin, parseResearchStore, pinIdentity,
  removeResearchPin, researchStatuses, researchStorageKey, updateResearchBoard,
  type ComparedConnection, type ResearchPin, type ResearchStatus, type ResearchStore,
} from './research-model';

type StoredResearch = { store: ResearchStore; warning: string };
let sessionResearch: ResearchStore | undefined;
let sessionOnly = false;

function readResearch(): StoredResearch {
  if (sessionOnly && sessionResearch) return { store: sessionResearch, warning: 'Research changes are available for this session only.' };
  try {
    const raw = localStorage.getItem(researchStorageKey);
    if (!raw) return { store: defaultResearchStore(), warning: '' };
    const store = parseResearchStore(JSON.parse(raw));
    if (store) return { store, warning: '' };
    return { store: defaultResearchStore(), warning: 'The saved research boards could not be read.' };
  } catch {
    return { store: sessionResearch ?? defaultResearchStore(), warning: 'Research storage is unavailable or could not be read.' };
  }
}

export function useResearchBoards() {
  const [current, setCurrent] = useState(readResearch);
  const ref = useRef(current.store);
  function update(change: (store: ResearchStore) => ResearchStore) {
    const next = change(ref.current);
    if (next === ref.current) return;
    ref.current = next;
    sessionResearch = next;
    let warning = '';
    try {
      localStorage.setItem(researchStorageKey, JSON.stringify(next));
      sessionOnly = false;
    } catch {
      sessionOnly = true;
      warning = 'Research changes are available for this session only.';
    }
    setCurrent({ store: next, warning });
  }
  return { ...current, board: activeResearchBoard(current.store), update };
}

type ResearchController = ReturnType<typeof useResearchBoards>;

export type MapFocus = { skillId: string; branch: Branch; targetId: string };

type SharedProps = {
  research: ResearchController;
  version: string;
};

export function ResearchPinButton({ research, version, skill, connection }: SharedProps & {
  skill: SkillRecord;
  connection: MapConnection;
}) {
  const id = pinIdentity(skill.id, connection.branch, connection.target.id);
  const pinned = research.board.pins.some(pin => pin.id === id);
  return <Button variant="outline" size="sm" disabled={pinned || research.board.pins.length >= 150}
    aria-label={pinned ? connection.name + ' already pinned' : 'Pin ' + connection.name + ' for ' + skill.name}
    onClick={() => research.update(store => addResearchPin(store, makeResearchPin(
      skill, connection, version, connection.sources.map(source => recordSourceLabel(source)),
    )))}>
    {pinned ? <Check aria-hidden="true" /> : <Pin aria-hidden="true" />}
    {pinned ? 'Pinned to board' : 'Pin to board'}
  </Button>;
}

const statusLabels: Record<ResearchStatus, string> = { open: 'To review', reviewed: 'Reviewed', planned: 'Try in build' };

type BoardProps = SharedProps & {
  skills: SkillRecord[];
  items: ItemRecord[];
  nodes: TreeNode[];
  onExplore: (pin: MapFocus) => void;
  onItem: (item: ItemRecord) => void;
  onNode: (node: TreeNode) => void;
};

export function ResearchBoardView({ research, version, skills, items, nodes, onExplore, onItem, onNode }: BoardProps) {
  const { board, store, update } = research;
  const [newName, setNewName] = useState('');
  const [rename, setRename] = useState('');
  const [filter, setFilter] = useState<ResearchStatus | 'all'>('all');
  const skillNames = [...new Set(board.pins.map(pin => pin.skillId))];
  const reviewCount = board.pins.filter(pin => pin.status !== 'open').length;
  const visible = board.pins.filter(pin => filter === 'all' || pin.status === filter);
  const groups = skillNames.map(skillId => ({ skillId, pins: visible.filter(pin => pin.skillId === skillId) })).filter(row => row.pins.length);

  function editName(name: string) {
    const clean = name.trim().slice(0, 100);
    if (clean) update(current => updateResearchBoard(current, row => ({ ...row, name: clean })));
    setRename('');
  }

  function targetAction(pin: ResearchPin) {
    if (pin.branch === 'item') {
      const item = items.find(row => row.id === pin.targetId);
      return <Button size="sm" variant="outline" disabled={!item} onClick={() => item && onItem(item)}>Open item</Button>;
    }
    if (pin.branch === 'passive' || pin.branch === 'ascendancy') {
      const node = nodes.find(row => row.id === pin.targetId);
      return <Button size="sm" variant="outline" disabled={!node} onClick={() => node && onNode(node)}>Open in tree</Button>;
    }
    return null;
  }

  return <div className="research-workspace">
    <div className="research-board-controls">
      <label>Research board<Select value={board.id} onChange={event => {
        const id = event.target.value;
        update(current => ({ ...current, activeId: id }));
        setFilter('all');
        setRename('');
      }}>{store.boards.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</Select></label>
      <form onSubmit={event => {
        event.preventDefault();
        update(current => createResearchBoard(current, crypto.randomUUID(), newName));
        setNewName('');
        setFilter('all');
        setRename('');
      }}>
        <label>New board<Input value={newName} onChange={event => setNewName(event.target.value)} maxLength={100} placeholder="Name the plan" /></label>
        <Button type="submit" size="sm" variant="outline" disabled={!newName.trim() || store.boards.length >= 20}>Create</Button>
      </form>
      <form onSubmit={event => { event.preventDefault(); editName(rename); }}>
        <label>Rename current board<Input value={rename} onChange={event => setRename(event.target.value)} maxLength={100} placeholder={board.name} /></label>
        <Button type="submit" size="sm" variant="outline" disabled={!rename.trim()}>Rename</Button>
      </form>
    </div>
    <div className="research-plan-overview">
      <div>
        <h3>{board.name}</h3>
        <p>{board.pins.length} pinned{board.pins.length === 1 ? ' connection' : ' connections'} · {skillNames.length} skill{skillNames.length !== 1 ? 's' : ''} · {reviewCount} reviewed or planned</p>
        <progress value={reviewCount} max={Math.max(1, board.pins.length)} aria-label="Research checklist progress" />
      </div>
      <label>Board notes<textarea maxLength={2000} value={board.note}
        placeholder="Build goal, open questions, constraints"
        onChange={event => { const note = event.target.value; update(current => updateResearchBoard(current, row => ({ ...row, note }))); }} /></label>
    </div>
    <div className="research-review-filters" role="group" aria-label="Research review status">
      <Button variant={filter === 'all' ? 'secondary' : 'ghost'} size="sm" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All · {board.pins.length}</Button>
      {researchStatuses.map(status => <Button key={status} size="sm" variant={filter === status ? 'secondary' : 'ghost'} aria-pressed={filter === status} onClick={() => setFilter(status)}>{statusLabels[status]} · {board.pins.filter(pin => pin.status === status).length}</Button>)}
    </div>
    {groups.map(({ skillId, pins }) => {
      const skill = skills.find(row => row.id === skillId);
      return <section className="research-skill-group" key={skillId} aria-label={pins[0]!.skillName + ' research'}>
        <header><Artwork name={pins[0]!.skillName} src={skill?.icon} kind="skill" /><h3>{pins[0]!.skillName}</h3><span>{pins.length} shown</span></header>
        {pins.map(pin => <article className="research-pin-card" key={pin.id}>
          <div className="research-pin-heading">
            <div><span className="interaction-map-kicker">{branches.find(row => row.id === pin.branch)?.title} · {pin.evidenceStatus}</span><h4>{pin.targetName}</h4></div>
            <label>My review<Select aria-label={'Review status of ' + pin.targetName} value={pin.status} onChange={event => {
              const status = event.target.value as ResearchStatus;
              update(current => editResearchPin(current, pin.id, { status }));
            }}>{researchStatuses.map(status => <option value={status} key={status}>{statusLabels[status]}</option>)}</Select></label>
          </div>
          {pin.version !== version && <p className="research-version-warning">Saved from {pin.version || 'an older source set'}. Reopen the map to check current evidence.</p>}
          <p>{pin.explanation}</p>
          <details className="poe2-reference-source"><summary>Saved evidence, conditions and sources</summary>
            {pin.evidence.length > 0 && <ul>{pin.evidence.map((line, i) => <li key={i}>{line}</li>)}</ul>}
            {pin.conditions.length > 0 && <ul>{pin.conditions.map((line, i) => <li key={i}>{line}</li>)}</ul>}
            {pin.sources.length > 0 && <ul>{pin.sources.map((line, i) => <li key={i}>{line}</li>)}</ul>}
            <p>Snapshot {pin.version}</p>
          </details>
          <label className="research-pin-note">Personal note<textarea value={pin.note} maxLength={800} placeholder="What to check or try"
            onChange={event => { const note = event.target.value; update(current => editResearchPin(current, pin.id, { note })); }} /></label>
          <div className="research-pin-actions">
            <Button variant="outline" size="sm" disabled={!skill} onClick={() => onExplore(pin)}>Reopen connection <ArrowRight aria-hidden="true" /></Button>
            {targetAction(pin)}
            <Button variant="ghost" size="sm" onClick={() => update(current => removeResearchPin(current, pin.id))} aria-label={'Remove ' + pin.targetName + ' from board'}>Remove</Button>
          </div>
        </article>)}
      </section>;
    })}
    {!groups.length && <p className="interaction-map-empty">{board.pins.length ? 'No pins have this review status.' : 'Pin a connection from the map or comparison to start planning.'}</p>}
    <p className="source-note">Review statuses and notes are your checklist. Saved evidence reflects the snapshot when pinned.</p>
  </div>;
}

type CompareProps = SharedProps & {
  skill: SkillRecord;
  current: MapConnection[];
  skills: SkillRecord[];
  supports: SkillRecord[];
  skillTypes: string[];
  items: ItemRecord[];
  nodes: TreeNode[];
  onExplore: (target: MapFocus) => void;
};

function CompareEvidence({ skill, connection, research, version, onExplore }: SharedProps & {
  skill: SkillRecord; connection: MapConnection; onExplore: (target: MapFocus) => void;
}) {
  return <div className="research-compare-evidence">
    <h4>{skill.name} · {connection.status}</h4>
    <p>{connection.explanation}</p>
    {!!connection.conditions.length && <ul>{connection.conditions.map((condition, i) => <li key={i}>{condition}</li>)}</ul>}
    <div className="research-pin-actions">
      <ResearchPinButton {...{ research, version, skill, connection }} />
      <Button variant="ghost" size="sm" onClick={() => onExplore({ skillId: skill.id, branch: connection.branch, targetId: connection.target.id })}>Explore <ArrowRight aria-hidden="true" /></Button>
    </div>
  </div>;
}

function CompareSection({ title, rows, left, right, research, version, onExplore }: SharedProps & {
  title: string; rows: ComparedConnection[]; left: SkillRecord; right: SkillRecord; onExplore: (target: MapFocus) => void;
}) {
  const [limit, setLimit] = useState(8);
  return <section className="research-compare-section" aria-label={title}>
    <h3>{title} <span>{rows.length}</span></h3>
    {!rows.length && <p className="interaction-map-empty">No matching connections.</p>}
    {rows.slice(0, limit).map(row => <details key={row.id} className="research-compare-row">
      <summary>
        <span>{(row.left ?? row.right)!.name}</span>
        <small>{branches.find(branch => branch.id === (row.left ?? row.right)!.branch)?.title}</small>
      </summary>
      {row.left && <CompareEvidence skill={left} connection={row.left} {...{ research, version, onExplore }} />}
      {row.right && <CompareEvidence skill={right} connection={row.right} {...{ research, version, onExplore }} />}
    </details>)}
    {rows.length > limit && <Button variant="ghost" size="sm" onClick={() => setLimit(value => value + 12)}>Show more ({rows.length - limit})</Button>}
  </section>;
}

export function ResearchCompareView(props: CompareProps) {
  const { skill, current, skills, supports, skillTypes, items, nodes } = props;
  const others = skills.filter(row => row.id !== skill.id);
  const [peerId, setPeerId] = useState(others[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<Branch | 'all'>('all');
  const peer = others.find(row => row.id === peerId);
  const peers = others.filter(row => row.id === peerId || row.name.toLowerCase().includes(search.trim().toLowerCase()));
  const peerConnections = useMemo(() => {
    if (!peer) return [];
    const recommended = supports.filter(row => peer.recommendedSupportIds.includes(row.id)).map(support => ({
      support, result: supportAssessment(peer, support, skillTypes),
    }));
    return buildConnectionMap(peer, recommended, interactions([peer], items, nodes, peer.id), items, nodes, new Set());
  }, [peer, supports, skillTypes, items, nodes]);
  const comparison = useMemo(() => {
    const matches = (connection: MapConnection) => category === 'all' || connection.branch === category;
    return compareResearchConnections(current.filter(matches), peerConnections.filter(matches));
  }, [current, peerConnections, category]);
  return <div className="research-workspace">
    <div className="research-compare-controls">
      <label>Find another skill<Input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search skills" /></label>
      <label>Compare with<Select value={peerId} onChange={event => setPeerId(event.target.value)}>
        {peers.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </Select></label>
      <label>Connections<Select value={category} onChange={event => setCategory(event.target.value as Branch | 'all')}>
        <option value="all">All categories</option>{branches.map(row => <option value={row.id} key={row.id}>{row.title}</option>)}
      </Select></label>
    </div>
    {peer ? <>
      <div className="research-comparison-banner">
        <div><Artwork name={skill.name} src={skill.icon} kind="skill" /><strong>{skill.name}</strong></div>
        <div className="research-comparison-shared"><strong>{comparison.common.length}</strong><span>Common connections</span></div>
        <div><Artwork name={peer.name} src={peer.icon} kind="skill" /><strong>{peer.name}</strong></div>
      </div>
      <div className="research-comparison-columns" key={peer.id + category}>
        <CompareSection title={skill.name + ' only'} rows={comparison.leftOnly} left={skill} right={peer} {...props} />
        <CompareSection title="Shared targets" rows={comparison.common} left={skill} right={peer} {...props} />
        <CompareSection title={peer.name + ' only'} rows={comparison.rightOnly} left={skill} right={peer} {...props} />
      </div>
    </> : <p className="interaction-map-empty">Choose another released skill to compare.</p>}
    <p className="source-note">Shared targets use matching source record IDs. Support comparisons use source-listed recommendations, and unique/passive connections keep their skill-specific conditions.</p>
  </div>;
}
