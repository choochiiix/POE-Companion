import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import type { IndexedTreeNode } from '../tree-model';
import type { WeaponSetId } from '../tree-types';
import type { planRoute } from './route-plan';
import type { TreeDiff } from './tree-diff';

type Plan = ReturnType<typeof planRoute>;

interface Props {
  open: boolean;
  onOpen: (open: boolean) => void;
  diff: TreeDiff;
  nodes: Map<string, IndexedTreeNode>;
  referenceSets: Record<string, WeaponSetId[]>;
  routeGoals: string[];
  existingPlan: Plan;
  estimate: (goals: string[]) => Plan;
  onQueue: (goals: string[]) => void;
  onReveal: (id: string) => void;
  sharedMode: boolean;
  budgetUnknown: boolean;
}

const pageSize = 8;

function addedCost(plan: Plan) {
  return { passive: plan.after.passive - plan.before.passive, ascendancy: plan.after.ascendancy - plan.before.ascendancy };
}

export function TargetGoalsPanel({ open, onOpen, diff, nodes, referenceSets, routeGoals,
  existingPlan, estimate, onQueue, onReveal, sharedMode, budgetUnknown }: Props) {
  const [group, setGroup] = useState('all');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const entries = useMemo(() => diff.rows.flatMap(row => {
    const node = nodes.get(row.id);
    if (row.status !== 'reference' || !node || !(node.isNotable || node.isKeystone ||
        node.type === 'notable' || node.type === 'keystone')) return [];
    return [{ id: row.id, name: node.name || row.id, ascendancy: !!node.ascendancyId, sets: referenceSets[row.id] }];
  }), [diff, nodes, referenceSets]);
  const ordered = useMemo(() => entries.filter(entry => group === 'all' ||
    (group === 'ascendancy' ? entry.ascendancy : !entry.ascendancy))
    .sort((a, b) => Number(a.ascendancy) - Number(b.ascendancy) || a.name.localeCompare(b.name)), [entries, group]);
  const lastPage = Math.max(0, Math.ceil(ordered.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const visible = useMemo(() => ordered.slice(currentPage * pageSize, (currentPage + 1) * pageSize), [ordered, currentPage]);
  const estimates = useMemo(() => {
    if (!open) return new Map<string, Plan>();
    return new Map(visible.filter(entry => !entry.sets?.length && !routeGoals.includes(entry.id))
      .map(entry => [entry.id, estimate([entry.id])]));
  }, [open, visible, routeGoals, estimate]);
  const selectedGoals = useMemo(() => selected.filter(id => entries.some(entry => entry.id === id && !entry.sets?.length) && !routeGoals.includes(id)), [selected, entries, routeGoals]);
  const optionalGoals = useMemo(() => selectedGoals.length ? [...routeGoals, ...selectedGoals] : [], [routeGoals, selectedGoals]);
  const preview = useMemo(() => open && optionalGoals.length ? estimate(optionalGoals) : undefined, [open, optionalGoals, estimate]);
  const originalCost = addedCost(existingPlan);
  const previewCost = preview ? addedCost(preview) : undefined;
  const blocked = preview?.rows.find(row => row.error);
  const structuralError = preview?.errors.find(error => !error.includes('exceeds its point budget'));
  const queue = () => {
    if (!sharedMode || !preview || blocked || structuralError || !selectedGoals.length) return;
    onQueue(selectedGoals);
    setSelected([]);
  };
  return <section className="poe2-target-goals" aria-label="Build target passive goals">
    <header>
      <div><h3>Missing notable targets</h3>
        <p>{entries.length} notable or keystone node{entries.length === 1 ? '' : 's'} allocated only in the selected reference.</p>
      </div>
      <Button variant="outline" size="sm" aria-expanded={open} onClick={() => onOpen(!open)}>{open ? 'Hide target goals' : 'Review target goals'}</Button>
    </header>
    {open && <>
      <label>Target region<Select value={group} onChange={event => { setGroup(event.target.value); setPage(0); }}>
        <option value="all">Regular and ascendancy</option>
        <option value="regular">Regular passive tree</option>
        <option value="ascendancy">Ascendancy</option>
      </Select></label>
      {visible.length === 0 ? <p>No missing notable targets in this region.</p> : <ul className="poe2-target-goals-list">
        {visible.map(entry => {
          const single = estimates.get(entry.id);
          const singleCost = single ? addedCost(single) : undefined;
          const rowError = single?.rows.find(row => row.error)?.error;
          const queued = routeGoals.includes(entry.id);
          return <li key={entry.id}>
            <label className="poe2-target-goal-check">
              <input type="checkbox" checked={selectedGoals.includes(entry.id)}
                aria-label={'Select ' + entry.name + ' target goal'}
                disabled={queued || !!entry.sets?.length || !!rowError}
                onChange={event => setSelected(ids => event.target.checked ? [...ids, entry.id] : ids.filter(id => id !== entry.id))}/>
              <span className="poe2-target-goal-meta">{entry.ascendancy ? 'Ascendancy' : 'Regular tree'}</span>
            </label>
            <button type="button" onClick={() => onReveal(entry.id)}>
              <strong>{entry.name}</strong>
              <small>{queued ? 'Already queued' : entry.sets?.length ? 'Reference weapon set ' + entry.sets.join(', ') + ' · manual assignment required'
                : rowError ?? (singleCost ? singleCost.passive + ' passive · ' + singleCost.ascendancy + ' ascendancy points alone' : 'Estimate unavailable')}</small>
            </button>
          </li>;
        })}
      </ul>}
      {lastPage > 0 && <div className="poe2-tree-diff-pagination">
        <Button size="sm" variant="outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button>
        <span>Page {currentPage + 1} of {lastPage + 1}</span>
        <Button size="sm" variant="outline" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Next</Button>
      </div>}
      {previewCost && <div className="poe2-target-goal-preview" aria-live="polite">
        <strong>Selected subset · {selectedGoals.length} target{selectedGoals.length === 1 ? '' : 's'}</strong>
        <span>Queued route cost {originalCost.passive} passive / {originalCost.ascendancy} ascendancy</span>
        <span>With selected targets {previewCost.passive} passive / {previewCost.ascendancy} ascendancy</span>
        {blocked || structuralError ? <p>{blocked?.error ?? structuralError}</p>
          : budgetUnknown ? <p>Budget unverified. The route can be queued for planning only.</p>
          : preview?.errors.length ? <p>The combined route exceeds the current point budget.</p>
          : <p>The combined shared route fits the point budget.</p>}
      </div>}
      <div className="poe2-target-goal-actions">
        <Button size="sm" disabled={!sharedMode || !selectedGoals.length || !!blocked || !!structuralError} onClick={queue}>Queue {selectedGoals.length || ''} selected target{selectedGoals.length === 1 ? '' : 's'}</Button>
        {!!selectedGoals.length && <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear selection</Button>}
      </div>
      <p>Queueing adds goals to Route planner. Review its connected path before applying. Weapon-set reference nodes require their own assignment.</p>
      {!sharedMode && <p>Choose All sets in Tree options to queue a shared route.</p>}
    </>}
  </section>;
}
