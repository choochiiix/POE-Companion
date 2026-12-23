import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { Build } from '../platform';
import type { TheoryRelation, TreeNode } from '../theory-data';
import { passiveContext, stagePassiveBudget, stagePassiveTrial } from './passive-context';
import type { PassiveContext } from './passive-context';
import type { TreeSnapshot } from '../tree-types';
import type { Profile } from '../advisor/types';
import { passiveFit } from '../advisor/passive-fit';
import { openTool } from '../tools';
import './passive-trial.css';

interface Props {
  build: Build;
  tree: unknown;
  relations: TheoryRelation[];
  nodes: TreeNode[];
  onStage: (changes: Build) => void;
  profile?: Profile;
}

const statuses: Record<string, string> = {
  reachable: 'Within budget',
  allocated: 'Already shared',
  'weapon-set': 'Weapon set only',
  'over-budget': 'Over budget',
  unverified: 'Budget unknown',
  conditional: 'Conditional access',
  'wrong-ascendancy': 'Wrong ascendancy',
  disconnected: 'No shared route',
  unavailable: 'Unavailable',
};

const fitStatuses: Record<string, string> = {
  nearby: 'Connected within budget', allocated: 'Active allocation', review: 'Review conditions', unreachable: 'Route unavailable',
};

function costLabel(context?: PassiveContext, fit?: { cost?: number }) {
  if (fit) return fit.cost === undefined ? 'Cost unavailable' : fit.cost === 0 ? '0 new points' : `${fit.cost} new ${fit.cost === 1 ? 'point' : 'points'}`;
  if (context?.points === undefined || context.ascendancyPoints === undefined) return 'Cost unavailable';
  const pieces = [context.points && context.points + ' passive', context.ascendancyPoints && context.ascendancyPoints + ' ascendancy'].filter(Boolean);
  return pieces.join(' + ') || '0 new points';
}

const pageSize = 12;

export function PassiveTrial({ build, tree, relations, nodes, onStage, profile }: Props) {
  const [query, setQuery] = useState('');
  const [access, setAccess] = useState('all');
  const [pointLimit, setPointLimit] = useState('all');
  const [selectedId, setSelectedId] = useState('');
  const [page, setPage] = useState(0);
  const [feedback, setFeedback] = useState('');
  const rawBudget = build.tree as Partial<TreeSnapshot> | undefined;
  const fallbackPassive = typeof build.level === 'number' && Number.isFinite(build.level) ? Math.max(0, Math.floor(build.level) - 1) : 0;
  const savedPassive = String(rawBudget?.passivePointBudget ?? fallbackPassive);
  const savedAscendancy = String(rawBudget?.ascendancyPointBudget ?? 8);
  const [passiveBudget, setPassiveBudget] = useState(savedPassive);
  const [ascendancyBudget, setAscendancyBudget] = useState(savedAscendancy);
  const [budgetFeedback, setBudgetFeedback] = useState('');
  const budgetProvenance = typeof rawBudget?.passivePointBudget === 'number' &&
    typeof rawBudget?.ascendancyPointBudget === 'number' ? rawBudget.pointBudgetProvenance : undefined;
  useEffect(() => {
    setPassiveBudget(savedPassive);
    setAscendancyBudget(savedAscendancy);
  }, [savedPassive, savedAscendancy, build.className, build.ascendancy]);
  const fits = useMemo(() => profile ? passiveFit({ ...profile, draft: build }, tree, relations, nodes) : null, [profile, build, tree, relations, nodes]);
  const fitMap = useMemo(() => new Map((fits ?? []).map(row => [row.id,row])), [fits]);
  useEffect(() => { setAccess('all'); setPage(0); setSelectedId(''); }, [Boolean(profile)]);
  const accessLabels = profile ? fitStatuses : statuses;
  const nodeMap = useMemo(() => new Map(nodes.map(node => [node.id, node])), [nodes]);
  const targets = useMemo(() => {
    const grouped = new Map<string, TheoryRelation[]>();
    for (const relation of relations) {
      if (relation.kind !== 'skill-passive' && relation.kind !== 'skill-ascendancy') continue;
      if (profile && relation.sourceId !== profile.skill.id) continue;
      grouped.set(relation.targetId, [...(grouped.get(relation.targetId) ?? []), relation]);
    }
    return grouped;
  }, [relations, profile]);
  const contexts = useMemo(() => passiveContext(build, tree, fits ? fits.map(row => row.id) : [...targets.keys()]), [build, tree, targets, fits]);
  const rows = useMemo(() => (fits ? fits.map(fit => [fit.id, targets.get(fit.id) ?? []] as const) : [...targets.entries()]).map(([id, evidence]) => {
    const node = nodeMap.get(id);
    return { id, node, name: fitMap.get(id)?.name ?? node?.name ?? id, evidence, context: contexts.get(id), fit: fitMap.get(id) };
  }), [targets, nodeMap, contexts, fits, fitMap]);
  const shown = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return rows.filter(row => {
      const context = row.context;
      const matchingText = !needle || [row.name, ...(row.node?.stats ?? []), ...row.evidence.map(e => e.explanation)]
        .join(' ').toLocaleLowerCase().includes(needle);
      const matchingAccess = access === 'all' || (row.fit?.status ?? context?.status) === access;
      const cost = row.fit ? row.fit.cost : context?.points !== undefined && context.ascendancyPoints !== undefined ? context.points + context.ascendancyPoints : undefined;
      const matchingPoints = pointLimit === 'all' || cost !== undefined && cost <= Number(pointLimit);
      return matchingText && matchingAccess && matchingPoints;
    });
  }, [rows, query, access, pointLimit]);
  const maxPage = Math.max(0, Math.ceil(shown.length / pageSize) - 1);
  const currentPage = Math.min(page, maxPage);
  const visible = shown.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const selected = visible.find(row => row.id === selectedId) ?? visible[0];
  const ready = rows.filter(row => row.fit ? row.fit.status === 'nearby' : row.context?.status === 'reachable').length;
  const already = rows.filter(row => row.fit ? row.fit.status === 'allocated' : row.context?.status === 'allocated' || row.context?.status === 'weapon-set').length;
  const stage = () => {
    if (!selected || selected.context?.status !== 'reachable' || selected.fit?.status === 'unreachable') return;
    const changes = stagePassiveTrial(build, tree, selected.id);
    if (!changes) { setFeedback('The route no longer passes allocation validation. Review the current draft and retry.'); return; }
    onStage(changes);
    setFeedback('Connected route for ' + selected.name + ' sent to the trial proposal.');
  };
  const resetPage = () => { setPage(0); setSelectedId(''); setFeedback(''); };
  const budgetValid = passiveBudget.trim() !== '' && ascendancyBudget.trim() !== '' &&
    Number.isInteger(Number(passiveBudget)) && Number(passiveBudget) >= 0 && Number(passiveBudget) <= 500 &&
    Number.isInteger(Number(ascendancyBudget)) && Number(ascendancyBudget) >= 0 && Number(ascendancyBudget) <= 8;
  const stageBudget = () => {
    if (!budgetValid) return;
    const response = stagePassiveBudget(build, tree, Number(passiveBudget), Number(ascendancyBudget));
    if (!response.changes) { setBudgetFeedback(response.error ?? 'The draft point budget could not be staged.'); return; }
    onStage(response.changes);
    if (access === 'unverified') setAccess('all');
    resetPage();
    setBudgetFeedback('Manual planning budget sent to the trial proposal. Point rewards remain user supplied.');
  };

  return <section className="poe2-passive-trial" aria-label="Passive path trials">
    <header className="poe2-passive-trial-header">
      <div>
        <h2>Passive path trials</h2>
        <p>{profile ? `${profile.skill.name} · ${String(build.className ?? 'Unknown class')}${build.ascendancy && build.ascendancy !== 'None' ? ` · ${String(build.ascendancy)}` : ''} · Weapon set ${String(build.weaponSet ?? 1)}` : 'Explore connected routes from your draft to passives in this skill’s evidence.'}</p>
      </div>
      <div className="poe2-passive-trial-metrics">
        <span><strong>{rows.length}</strong> Related nodes</span>
        <span><strong>{ready}</strong> Within budget</span>
        <span><strong>{already}</strong> Allocated</span>
      </div>
    </header>
    {rows.length === 0 ? <p className="poe2-passive-trial-empty">No passive or ascendancy relations are available for this selection.</p> : <>
      <div className="poe2-passive-trial-budget">
        <div>
          <strong>Trial point budget</strong>
          <span className="poe2-passive-trial-provenance" data-unknown={budgetProvenance !== 'verified' && budgetProvenance !== 'manual'}>
            {budgetProvenance === 'verified' ? 'Verified budget' : budgetProvenance === 'manual' ? 'Manual budget' : 'Unverified estimate'}
          </span>
          <p>Set planning values in your proposal to enable connected path trials.</p>
        </div>
        <label>Passive points<Input type="number" min="0" max="500" step="1" value={passiveBudget}
          onChange={event => { setPassiveBudget(event.target.value); setBudgetFeedback(''); }}/></label>
        <label>Ascendancy points<Input type="number" min="0" max="8" step="1" value={ascendancyBudget}
          onChange={event => { setAscendancyBudget(event.target.value); setBudgetFeedback(''); }}/></label>
        <Button size="sm" variant="outline" disabled={!budgetValid} onClick={stageBudget}>Set manual trial budget</Button>
        {budgetFeedback && <p className="poe2-passive-trial-budget-feedback" role="status">{budgetFeedback}</p>}
      </div>
      <div className="poe2-passive-trial-controls">
        <label>Search nodes<Input type="search" placeholder="Name, stat or evidence" value={query}
          onChange={event => { setQuery(event.target.value); resetPage(); }}/></label>
        <label>Tree access<Select value={access} onChange={event => { setAccess(event.target.value); resetPage(); }}>
          <option value="all">All access states</option>
          {Object.entries(accessLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select></label>
        <label>Point limit<Select value={pointLimit} onChange={event => { setPointLimit(event.target.value); resetPage(); }}>
          <option value="all">Any cost</option>
          {[1, 3, 5, 10, 20].map(limit => <option key={limit} value={limit}>Up to {limit}</option>)}
        </Select></label>
      </div>
      {shown.length === 0 ? <p className="poe2-passive-trial-empty" role="status">No passive candidates match these filters.</p> :
        <div className="poe2-passive-trial-body">
          <div className="poe2-passive-trial-results">
            <div className="poe2-passive-trial-list-summary" role="status">{shown.length} matching node{shown.length === 1 ? '' : 's'}</div>
            <ul className="poe2-passive-trial-list">
              {visible.map(row => <li key={row.id}>
                <button type="button" aria-pressed={selected?.id === row.id} onClick={() => { setSelectedId(row.id); setFeedback(''); }}>
                  <strong>{row.name}</strong>
                  <span className="poe2-passive-trial-access" data-status={row.fit?.status ?? row.context?.status}>{accessLabels[row.fit?.status ?? row.context?.status ?? 'unavailable']}</span>
                  <span className="poe2-passive-trial-cost">{costLabel(row.context,row.fit)}</span>
                </button>
              </li>)}
            </ul>
            {maxPage > 0 && <div className="poe2-passive-trial-pages">
              <Button variant="outline" size="sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button>
              <span>Page {currentPage + 1} of {maxPage + 1}</span>
              <Button variant="outline" size="sm" disabled={currentPage === maxPage} onClick={() => setPage(currentPage + 1)}>Next</Button>
            </div>}
          </div>
          {selected && <article className="poe2-passive-trial-detail" aria-label={'Path to ' + selected.name}>
            <header>
              <div><small>{selected.node?.type === 'keystone' ? 'Keystone' : selected.node?.ascendancy ? 'Ascendancy' : 'Passive node'}</small><h3>{selected.name}</h3></div>
              <span className="poe2-passive-trial-access" data-status={selected.fit?.status ?? selected.context?.status}>{accessLabels[selected.fit?.status ?? selected.context?.status ?? 'unavailable']}</span>
            </header>
            {!selected.fit && !!selected.node?.stats?.length && <ul className="poe2-passive-trial-stats">
              {selected.node.stats.map((stat, index) => <li key={index}>{stat}</li>)}
            </ul>}
            <div className="poe2-passive-trial-path">
              <div className="poe2-passive-trial-path-heading"><strong>{selected.fit ? 'Passive fit and effects' : 'Connected route'}</strong><span>{costLabel(selected.context,selected.fit)}</span></div>
              <p>{selected.fit?.explanation ?? selected.context?.reason ?? 'No path context available.'}</p>
              {!!selected.context?.path?.length && selected.context?.status === 'reachable' && <ol>
                <li className="poe2-passive-trial-start">Current shared tree</li>
                {selected.context.path.map(id => <li key={id}>{nodeMap.get(id)?.name || id}</li>)}
              </ol>}
            </div>
            {selected.fit ? <details className="poe2-passive-trial-evidence"><summary>Conditions and unresolved inputs ({selected.fit.conditions.length})</summary>{selected.fit.conditions.map((condition,index) => <small key={index}>{condition}</small>)}{!selected.fit.conditions.length && <p>No additional recorded conditions.</p>}</details> : <details className="poe2-passive-trial-evidence">
              <summary>Relation evidence ({selected.evidence.length})</summary>
              {selected.evidence.map(relation => <div key={relation.id}>
                <p>{relation.explanation}</p>
                {relation.conditions.map((condition, index) => <small key={index}>{condition}</small>)}
              </div>)}
            </details>}
            <Button disabled={selected.context?.status !== 'reachable' || selected.fit?.status === 'unreachable'} onClick={stage}>Stage connected route</Button>
            {selected.fit?.status === 'nearby' && selected.context?.status !== 'reachable' && <Button size="sm" variant="outline" onClick={() => openTool('tree')}>Review active weapon-set route in tree</Button>}
            {selected.context?.status === 'unverified' && <p>Set the manual trial budget above to stage connected routes.</p>}
            {selected.context?.status === 'reachable' && <p>New generic attributes use Strength and new variants use their first effect. Review those choices in the proposal.</p>}
            {feedback && <p role="status" className="poe2-passive-trial-feedback">{feedback}</p>}
          </article>}
        </div>}
    </>}
  </section>;
}
