import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, CloseIcon, Flame, Maximize, Plus } from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { IndexedTreeNode } from '../tree-model';
import type { WeaponSetId } from '../tree-types';
import { heatColor, heatGradient } from './heat-field';
import { statFamilies } from './stat-heatmap';
import type { HeatHit, StatHeatmap } from './stat-heatmap';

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
  onFit: () => void;
  onClose: () => void;
}

const pageSize = 15;

export function HeatRating({ hit, children }: { hit: HeatHit; children?: ReactNode }) {
  return <span className="poe2-heatmap-rating">
    <i style={{ backgroundColor: heatColor(hit.heat) }}/>Heat {Math.round(hit.heat * 100)}
    {hit.nearby > 0 && ' · ' + hit.nearby + ' nearby'}
    {children}
  </span>;
}

export function StatHeatmapPanel({ family, query, onFamily, onQuery, heatmap, nodes, allocated,
  weaponSets, goals, onGoal, canQueue, onReveal, selectedId, onFit, onClose }: Props) {
  const [page, setPage] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [listOpen, setListOpen] = useState(true);
  const firstMatch = useRef<HTMLButtonElement>(null);
  const changePage = (next: number) => {
    setPage(next);
    requestAnimationFrame(() => {
      firstMatch.current?.focus({ preventScroll: true });
      firstMatch.current?.scrollIntoView({ block: 'nearest' });
    });
  };
  const active = !!family || !!query.trim();
  const matches = useMemo(() => [...heatmap.hits.values()].sort((a, b) =>
    b.heat - a.heat || b.strength - a.strength ||
    (nodes.get(a.id)?.name || a.id).localeCompare(nodes.get(b.id)?.name || b.id)), [heatmap, nodes]);
  const rows = showAll ? matches : heatmap.hotspots;
  const maxPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const currentPage = Math.min(page, maxPage);
  return <section className="poe2-heatmap" aria-label="Passive stat heatmap">
    <header>
      <h2><Flame size={17} aria-hidden="true"/> Stat heatmap</h2>
      {active && <Button size="xs" variant="ghost" aria-label="Clear heatmap"
        onClick={() => { onFamily(''); onQuery(''); setPage(0); }}>Clear</Button>}
      <Button size="icon-sm" variant="ghost" aria-label="Close tools" title="Close tools" onClick={onClose}>
        <CloseIcon size={15}/>
      </Button>
    </header>
    <div className="poe2-heatmap-controls">
      <label>Stat family<Select aria-label="Stat family" value={family}
        onChange={event => { onFamily(event.target.value); setPage(0); }}>
        <option value="">Any stat</option>{statFamilies.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </Select></label>
      <label>Source text<Input type="search" value={query} placeholder="e.g. maximum fire resistance"
        onChange={event => { onQuery(event.target.value); setPage(0); }}/></label>
    </div>
    {!active ? <p>Choose a stat family or search the wording on a passive to light up the tree.</p>
      : !matches.length ? <p role="status">No source lines match this filter in the current tree view.</p> : <>
        <div className="poe2-heatmap-key">
          <div className="poe2-heatmap-legend"><span>0 · Low heat</span><span>High heat · 100</span></div>
          <div className="poe2-heatmap-ramp" style={{ background: heatGradient }}/>
          <p>Stronger values and nearby matches add heat. Zoom in to reveal individual nodes.</p>
          <div className="poe2-heatmap-actions">
            <details>
              <summary>How heat works</summary>
              <p>Each node contributes once, using its strongest matching line. We compare similar modifiers
                in the same units. A strong node can outweigh several small ones.</p>
              <p>Heat is a relative guide. Text-only effects and penalties stay cool. Conditions and
                variant choices are shown without estimating their uptime or your build’s gains.</p>
            </details>
            <Button variant="outline" size="xs" onClick={onFit}><Maximize size={13}/> Fit matches</Button>
          </div>
        </div>
        <div role="group" aria-label="Heatmap results" className="poe2-heatmap-modes">
          {[false, true].map(all => <button type="button" key={String(all)} aria-pressed={showAll === all}
            onClick={() => { setShowAll(all); setPage(0); setListOpen(true); }}>
            {all ? 'All matches' : 'Hotspots'} <b>{all ? matches.length : heatmap.hotspots.length}</b>
          </button>)}
        </div>
        <div className="poe2-heatmap-summary">
          <span role="status">{matches.length} matching nodes · {matches.filter(row => allocated.has(row.id)).length} allocated</span>
          <Button variant="ghost" size="xs" aria-expanded={listOpen} aria-controls="heatmap-matches"
            onClick={() => setListOpen(open => !open)}>{listOpen ? 'Hide matches' : 'Show matches'}</Button>
        </div>
        <div id="heatmap-matches" hidden={!listOpen}>
          <ul className="poe2-heatmap-matches" key={JSON.stringify([family, query, showAll, currentPage])}>
            {rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((row, index) => {
              const queued = goals.includes(row.id);
              const node = nodes.get(row.id);
              const name = node?.name || row.id;
              const sets = weaponSets[row.id];
              return <li key={row.id}>
                <button className="poe2-heatmap-match" ref={index === 0 ? firstMatch : undefined}
                  aria-pressed={selectedId === row.id} type="button" onClick={() => onReveal(row.id)}>
                  <strong>{name}</strong>
                  <HeatRating hit={row}>
                    {node?.ascendancyName && ' · ' + node.ascendancyName}
                    {allocated.has(row.id) && (sets?.length ? ' · Set ' + sets.join(', ') : ' · Allocated')}
                  </HeatRating>
                  {row.lines.map((line, index) => <span className="poe2-heatmap-line" key={index}>
                    {line.text}
                    {(line.variant || line.conditional) && <small>{line.variant || 'Conditional source'}</small>}
                  </span>)}
                </button>
                <Button variant="outline" size="icon-sm" aria-label={(queued ? 'Remove ' : 'Queue ') + name + ' route goal'}
                  title={queued ? 'Remove route goal' : 'Queue route goal'}
                  aria-pressed={queued} disabled={!queued && !canQueue(row.id)} onClick={() => onGoal(row.id)}>
                  {queued ? <Check size={15}/> : <Plus size={15}/>}
                </Button>
              </li>;
            })}
          </ul>
          {maxPage > 0 && <div className="poe2-heatmap-pagination">
            <Button size="xs" variant="outline" disabled={currentPage === 0} onClick={() => changePage(currentPage - 1)}>Previous</Button>
            <span>Page {currentPage + 1} of {maxPage + 1}</span>
            <Button size="xs" variant="outline" disabled={currentPage === maxPage} onClick={() => changePage(currentPage + 1)}>Next</Button>
          </div>}
        </div>
      </>}
  </section>;
}
