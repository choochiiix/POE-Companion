import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { Build } from '../platform';
import type { TheoryRelation, TreeNode } from '../theory-data';
import { passiveContext, stagePassiveBudget, stagePassiveTrial } from './passive-context';
import type { PassiveContext } from './passive-context';
import type { TreeSnapshot } from '../tree-types';
import './passive-trial.css';

interface Props {
  build: Build;
  tree: unknown;
  relations: TheoryRelation[];
  nodes: TreeNode[];
  onStage: (changes: Build) => void;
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

function costLabel(context?: PassiveContext) {
  if (context?.points === undefined || context.ascendancyPoints === undefined) return 'Cost unavailable';
  const pieces = [context.points && context.points + ' passive', context.ascendancyPoints && context.ascendancyPoints + ' ascendancy'].filter(Boolean);
  return pieces.join(' + ') || '0 new points';
}

const pageSize = 12;

export function PassiveTrial({ build, tree, relations, nodes, onStage }: Props) {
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
  const nodeMap = useMemo(() => new Map(nodes.map(node => [node.id, node])), [nodes]);
  const targets = useMemo(() => {
    const grouped = new Map<string, TheoryRelation[]>();
    for (const relation of relations) {
      if (relation.kind !== 'skill-passive' && relation.kind !== 'skill-ascendancy') continue;
      grouped.set(relation.targetId, [...(grouped.get(relation.targetId) ?? []), relation]);
    }
    return grouped;
  }, [relations]);
  const contexts = useMemo(() => passiveContext(build, tree, [...targets.keys()]), [build, tree, targets]);
  const rows = useMemo(() => [...targets.entries()].map(([id, evidence]) => {
    const node = nodeMap.get(id);
    return { id, node, name: node?.name || id, evidence, context: contexts.get(id) };
  }), [targets, nodeMap, contexts]);
  const shown = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return rows.filter(row => {
      const context = row.context;
      const matchingText = !needle || [row.name, ...(row.node?.stats ?? []), ...row.evidence.map(e => e.explanation)]
        .join(' ').toLocaleLowerCase().includes(needle);
      const matchingAccess = access === 'all' || context?.status === access;
      const matchingPoints = pointLimit === 'all' ||
        (context?.points !== undefined && context.ascendancyPoints !== undefined &&
          context.points + context.ascendancyPoints <= Number(pointLimit));
      return matchingText && matchingAccess && matchingPoints;
    });
  }, [rows, query, access, pointLimit]);
  const maxPage = Math.max(0, Math.ceil(shown.length / pageSize) - 1);
  const currentPage = Math.min(page, maxPage);
  const visible = shown.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const selected = visible.find(row => row.id === selectedId) ?? visible[0];
  const ready = rows.filter(row => row.context?.status === 'reachable').length;
  const already = rows.filter(row => row.context?.status === 'allocated' || row.context?.status === 'weapon-set').length;
  const stage = () => {
    if (!selected || selected.context?.status !== 'reachable') return;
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
        <p>Explore connected routes from your draft to passives in this skill's evidence.</p>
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
          {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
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
                  <span className="poe2-passive-trial-access" data-status={row.context?.status}>{statuses[row.context?.status ?? 'unavailable']}</span>
                  <span className="poe2-passive-trial-cost">{costLabel(row.context)}</span>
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
              <span className="poe2-passive-trial-access" data-status={selected.context?.status}>{statuses[selected.context?.status ?? 'unavailable']}</span>
            </header>
            {!!selected.node?.stats?.length && <ul className="poe2-passive-trial-stats">
              {selected.node.stats.map((stat, index) => <li key={index}>{stat}</li>)}
            </ul>}
            <div className="poe2-passive-trial-path">
              <div className="poe2-passive-trial-path-heading"><strong>Connected route</strong><span>{costLabel(selected.context)}</span></div>
              <p>{selected.context?.reason ?? 'No path context available.'}</p>
              {!!selected.context?.path?.length && <ol>
                <li className="poe2-passive-trial-start">Current shared tree</li>
                {selected.context.path.map(id => <li key={id}>{nodeMap.get(id)?.name || id}</li>)}
              </ol>}
            </div>
            <details className="poe2-passive-trial-evidence">
              <summary>Relation evidence ({selected.evidence.length})</summary>
              {selected.evidence.map(relation => <div key={relation.id}>
                <p>{relation.explanation}</p>
                {relation.conditions.map((condition, index) => <small key={index}>{condition}</small>)}
              </div>)}
            </details>
            <Button disabled={selected.context?.status !== 'reachable'} onClick={stage}>Stage connected route</Button>
            {selected.context?.status === 'unverified' && <p>Set the manual trial budget above to stage connected routes.</p>}
            {selected.context?.status === 'reachable' && <p>New generic attributes use Strength and new variants use their first effect. Review those choices in the proposal.</p>}
            {feedback && <p role="status" className="poe2-passive-trial-feedback">{feedback}</p>}
          </article>}
        </div>}
    </>}
  </section>;
}
