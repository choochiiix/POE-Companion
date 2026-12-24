import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { IndexedTreeNode } from '../tree-model';
import type { WeaponSetId } from '../tree-types';
import { statFamilies } from './stat-heatmap';
import type { StatHeatmap } from './stat-heatmap';

interface Props {
  family: string;
  query: string;
  onFamily: (family: string) => void;
  onQuery: (query: string) => void;
  heatmap: StatHeatmap;
  nodes: Map<string, IndexedTreeNode>;
  allocated: Set<string>;
  weaponSets: Record<string, WeaponSetId[]>;
  goals: string[];
  onGoal: (id: string) => void;
  canQueue: (id: string) => boolean;
  onReveal: (id: string) => void;
  selectedId: string;
}

const pageSize = 15;

export function StatHeatmapPanel({ family, query, onFamily, onQuery, heatmap, nodes, allocated,
  weaponSets, goals, onGoal, canQueue, onReveal, selectedId }: Props) {
  const [page, setPage] = useState(0);
  const [listOpen, setListOpen] = useState(true);
  const active = !!family || !!query.trim();
  const rows = useMemo(() => [...heatmap.hits.values()].sort((a, b) =>
    (nodes.get(a.id)?.name || a.id).localeCompare(nodes.get(b.id)?.name || b.id)), [heatmap, nodes]);
  const maxPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const currentPage = Math.min(page, maxPage);
  return <section className="poe2-heatmap" aria-label="Passive stat heatmap">
    <header>
      <div>
        <h2>Stat heatmap</h2>
        <p>Locate exact passive stat text and nearby clusters, then queue promising nodes in your route.</p>
      </div>
      {active && <Button size="sm" variant="ghost" onClick={() => { onFamily(''); onQuery(''); setPage(0); }}>Clear heatmap</Button>}
    </header>
    <div className="poe2-heatmap-controls">
      <label>Stat family<Select value={family} onChange={event => { onFamily(event.target.value); setPage(0); }}>
        <option value="">Any stat</option>{statFamilies.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </Select></label>
      <label>Source text<Input type="search" value={query} placeholder="e.g. while stationary"
        onChange={event => { onQuery(event.target.value); setPage(0); }}/></label>
      {active && <Button variant="outline" size="sm" aria-expanded={listOpen} aria-controls="heatmap-matches"
        onClick={() => setListOpen(open => !open)}>{listOpen ? 'Hide matches' : 'Show matches'}</Button>}
    </div>
    {active && <>
      <div role="status" className="poe2-heatmap-summary">
        <span><b>{rows.length}</b> matching nodes</span>
        <span><b>{heatmap.clusters.length}</b> nearby clusters</span>
        <span><b>{rows.filter(row => allocated.has(row.id)).length}</b> allocated matches</span>
        <span className="poe2-heatmap-legend"><i aria-hidden="true"/> Matching source line · shaded circles group nearby matches</span>
      </div>
      {listOpen && <div id="heatmap-matches">
        {rows.length ? <>
          <ul className="poe2-heatmap-matches">
            {rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(row => {
              const queued = goals.includes(row.id);
              const sets = weaponSets[row.id];
              return <li key={row.id}>
                <button className="poe2-heatmap-match" aria-pressed={selectedId === row.id} type="button" onClick={() => onReveal(row.id)}>
                  <strong>{nodes.get(row.id)?.name || row.id}</strong>
                  <small>{allocated.has(row.id) ? sets?.length ? 'Allocated in set ' + sets.join(', ') : 'Shared allocation' : 'Unallocated'}</small>
                  {row.lines.map((line, index) => <span className="poe2-heatmap-line" key={index}>
                    {line.text}
                    {line.variant && <small>{line.variant}</small>}
                    {line.conditional && <small>Conditional source</small>}
                  </span>)}
                </button>
                <Button variant="outline" size="sm" aria-label={(queued ? 'Remove ' : 'Queue ') + (nodes.get(row.id)?.name || row.id) + ' route goal'}
                  aria-pressed={queued} disabled={!queued && !canQueue(row.id)} onClick={() => onGoal(row.id)}>
                  {queued ? 'Queued' : 'Queue goal'}
                </Button>
              </li>;
            })}
          </ul>
          {maxPage > 0 && <div className="poe2-heatmap-pagination">
            <Button size="sm" variant="outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button>
            <span>Page {currentPage + 1} of {maxPage + 1}</span>
            <Button size="sm" variant="outline" disabled={currentPage === maxPage} onClick={() => setPage(currentPage + 1)}>Next</Button>
          </div>}
        </> : <p>No source lines match this filter in the current tree view.</p>}
      </div>}
    </>}
  </section>;
}
