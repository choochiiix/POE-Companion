import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import type { IndexedTreeNode } from '../tree-model';
import { treeDiffLabels } from './tree-diff';
import type { TreeDiff, TreeDiffStatus } from './tree-diff';

interface Props {
  entries: { id: string; name: string }[];
  referenceId: string;
  onSelect: (id: string) => void;
  diff?: TreeDiff;
  overlay: boolean;
  onOverlay: (visible: boolean) => void;
  nodes: Map<string, IndexedTreeNode>;
  onReveal: (id: string) => void;
  selectedId: string;
  targetGoals?: ReactNode;
}

const categories: TreeDiffStatus[] = ['current', 'reference', 'changed', 'shared'];
const pageSize = 30;

export function TreeDiffPanel({ entries, referenceId, onSelect, diff, overlay, onOverlay, nodes, onReveal, selectedId, targetGoals }: Props) {
  const [filter, setFilter] = useState<TreeDiffStatus | 'changes'>('changes');
  const [page, setPage] = useState(0);
  const rows = useMemo(() => {
    if (!diff || diff.limitation) return [];
    return diff.rows.filter(row => filter === 'changes' ? row.status !== 'shared' : row.status === filter)
      .sort((a, b) => (nodes.get(a.id)?.name || a.id).localeCompare(nodes.get(b.id)?.name || b.id));
  }, [diff, filter, nodes]);
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  return <section className="poe2-tree-comparison" aria-label="Passive tree comparison">
    <header>
      <div>
        <h2>Tree comparison</h2>
        <p>Inspect another build or checkpoint on the current map.</p>
      </div>
      {diff && !diff.limitation && <Button variant="outline" size="sm" aria-pressed={overlay} onClick={() => onOverlay(!overlay)}>
        {overlay ? 'Hide overlay' : 'Show overlay'}
      </Button>}
    </header>
    <label className="poe2-tree-reference">Compare with
      <Select aria-label="Tree comparison snapshot" value={referenceId}
        onChange={e => { onSelect(e.target.value); setFilter('changes'); setPage(0); }}>
        <option value="">Select build or checkpoint</option>
        {entries.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </Select>
    </label>
    {!entries.length && <p>Create a build variant or checkpoint to compare trees.</p>}
    {diff?.limitation && <p role="status" className="poe2-tree-comparison-warning">{diff.limitation}</p>}
    {diff && !diff.limitation && <>
      <div className="poe2-tree-diff-legend" aria-label="Comparison legend and change filters">
        {categories.map(category => <button className="poe2-tree-diff-chip" type="button" key={category}
          data-status={category} aria-pressed={filter === category}
          onClick={() => { setFilter(filter === category ? 'changes' : category); setPage(0); }}>
          <span className="poe2-tree-diff-symbol" aria-hidden="true"/>
          <span>{treeDiffLabels[category]}</span>
          <strong>{diff.counts[category]}</strong>
        </button>)}
      </div>
      <div className="poe2-tree-diff-list-header">
        <strong>{filter === 'changes' ? 'All changes' : treeDiffLabels[filter]}</strong>
        <span>{rows.length} node{rows.length === 1 ? '' : 's'}</span>
        {filter !== 'changes' && <Button size="xs" variant="ghost" onClick={() => { setFilter('changes'); setPage(0); }}>Show all changes</Button>}
      </div>
      {rows.length === 0 ? <p role="status">{filter === 'changes' ? 'No allocation or choice differences.' : 'No nodes in this group.'}</p> :
        <ul className="poe2-tree-diff-list">
          {rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(row =>
            <li key={row.id}>
              <button type="button" data-status={row.status} aria-pressed={selectedId === row.id}
                onClick={() => onReveal(row.id)}>
                <span className="poe2-tree-diff-symbol" aria-hidden="true"/>
                <div>
                  <strong>{nodes.get(row.id)?.name || row.id}</strong>
                  <small>{treeDiffLabels[row.status]}</small>
                  {row.choices.map(choice => <span className="poe2-tree-diff-choice" key={choice.label}>
                    <span>{choice.label}</span><span>{choice.current} → {choice.reference}</span>
                  </span>)}
                </div>
              </button>
            </li>)}
        </ul>}
      {lastPage > 0 && <div className="poe2-tree-diff-pagination">
        <Button size="sm" variant="outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button>
        <span aria-live="polite">Page {currentPage + 1} of {lastPage + 1}</span>
        <Button size="sm" variant="outline" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Next</Button>
      </div>}
      <p>Here is the active tree. There is the chosen snapshot. Choice values read here → there.</p>
      {targetGoals}
    </>}
  </section>;
}
