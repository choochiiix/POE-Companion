import { useId, useMemo } from 'react';
import type { GuideContext } from './types';
import type { AtlasNode, AtlasRegion } from './atlas-model';
import { buildPassiveAtlas } from './atlas-model';
import './atlas-style.css';

type Point = { x: number; y: number };
type Callout = { number: number; x: number; y: number };
const setNames = { 1: 'I', 2: 'II', 3: 'III' } as const;

function layout(region: AtlasRegion, width: number, height: number) {
  const vertices = [...region.nodes.map(row => row.node), ...region.context];
  const points = new Map<string, Point>(), labels = new Map<string, Callout>();
  if (!vertices.length) return { points, labels };
  const minX = Math.min(...vertices.map(node => node.x)), maxX = Math.max(...vertices.map(node => node.x));
  const minY = Math.min(...vertices.map(node => node.y)), maxY = Math.max(...vertices.map(node => node.y));
  const scale = Math.min((width - 76) / Math.max(maxX - minX, 550), (height - 70) / Math.max(maxY - minY, 550));
  for (const node of vertices) points.set(node.id, {
    x: width / 2 + (node.x - (minX + maxX) / 2) * scale,
    y: height / 2 + (node.y - (minY + maxY) / 2) * scale,
  });
  const landmarks = region.nodes.filter(row => row.landmark && !row.start)
    .sort((a, b) => Number(!!b.node.isKeystone) - Number(!!a.node.isKeystone) || a.node.y - b.node.y || a.node.x - b.node.x);
  const occupied = region.nodes.map(row => points.get(row.node.id)!);
  const offsets = [[18, -18], [-18, -18], [18, 18], [-18, 18], [0, -27], [0, 27], [29, 0], [-29, 0]];
  for (const row of landmarks.slice(0, 28)) {
    const point = points.get(row.node.id)!;
    const position = offsets.map(([x, y]) => ({ x: point.x + x, y: point.y + y })).find(candidate =>
      candidate.x >= 14 && candidate.x <= width - 14 && candidate.y >= 14 && candidate.y <= height - 14 &&
      occupied.every(marker => Math.hypot(marker.x - candidate.x, marker.y - candidate.y) > 15) &&
      [...labels.values()].every(label => Math.hypot(label.x - candidate.x, label.y - candidate.y) > 24));
    if (position) labels.set(row.node.id, { ...position, number: labels.size + 1 });
  }
  return { points, labels };
}

function nodeKind(row: AtlasNode) {
  if (row.start) return 'start';
  if (row.node.isKeystone) return 'keystone';
  if (row.node.isJewelSocket) return 'socket';
  return row.landmark ? 'notable' : 'small';
}

function Marker({ row, point }: { row: AtlasNode; point: Point }) {
  const kind = nodeKind(row);
  const size = kind === 'start' ? 8 : kind === 'keystone' ? 6.5 : kind === 'notable' ? 5 : kind === 'socket' ? 5 : 3.1;
  return <g transform={'translate(' + point.x + ' ' + point.y + ')'} className="guide-atlas-node" data-kind={kind} data-set={row.activeSet}>
    <title>{row.node.name || 'Start'} · {row.activeSet ? 'Selected weapon set' : 'Shared'}</title>
    {kind === 'start' ? <><circle r={size + 3} className="guide-atlas-node-halo"/><circle r={size}/><circle r={3} className="guide-atlas-start-core"/></>
      : kind === 'keystone' ? <path d={'M 0 ' + -size + ' L ' + size + ' 0 L 0 ' + size + ' L ' + -size + ' 0 Z'}/>
      : kind === 'socket' ? <rect x={-size} y={-size} width={size * 2} height={size * 2} rx={1.5}/>
      : <circle r={size}/>}
  </g>;
}

function MapFigure({ region, title, subtitle, compact = false, activeSet }: {
  region: AtlasRegion; title: string; subtitle: string; compact?: boolean; activeSet: 1 | 2 | 3;
}) {
  const patternId = useId().replace(/:/g, '');
  const width = compact ? 520 : 860, height = compact ? 270 : 400;
  const map = useMemo(() => layout(region, width, height), [region, width, height]);
  const line = (from: string, to: string) => {
    const a = map.points.get(from), b = map.points.get(to);
    return a && b ? 'M' + a.x + ',' + a.y + 'L' + b.x + ',' + b.y : '';
  };
  const landmarks = region.nodes.filter(row => row.landmark && !row.start)
    .sort((a, b) => (map.labels.get(a.node.id)?.number ?? Infinity) - (map.labels.get(b.node.id)?.number ?? Infinity) ||
      Number(!!b.node.isKeystone) - Number(!!a.node.isKeystone) || a.node.name.localeCompare(b.node.name));
  return <figure className="guide-atlas-figure" data-compact={compact}>
    <figcaption><div><h3>{title}</h3><p>{subtitle}</p></div><strong>{region.nodes.filter(row => !row.start).length} nodes</strong></figcaption>
    <svg className="guide-atlas-map" viewBox={'0 0 ' + width + ' ' + height} role="img"
      aria-label={title + ' allocation, weapon set ' + setNames[activeSet] + ', ' + region.nodes.filter(row => !row.start).length + ' allocated nodes'}>
      <defs><pattern id={patternId} width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".7" className="guide-atlas-grid-dot"/></pattern></defs>
      <rect width={width} height={height} className="guide-atlas-background"/>
      <rect x="1" y="1" width={width - 2} height={height - 2} fill={'url(#' + patternId + ')'}/>
      <g className="guide-atlas-context" aria-hidden="true">
        <path d={region.contextEdges.map(edge => line(edge.from, edge.to)).join(' ')}/>
        {region.context.map(node => { const p = map.points.get(node.id)!; return <circle key={node.id} cx={p.x} cy={p.y} r="1.9"/>; })}
      </g>
      <path className="guide-atlas-links" d={region.edges.filter(edge => !edge.activeSet).map(edge => line(edge.from, edge.to)).join(' ')}/>
      <path className="guide-atlas-links" data-set="true" d={region.edges.filter(edge => edge.activeSet).map(edge => line(edge.from, edge.to)).join(' ')}/>
      {region.nodes.map(row => <Marker key={row.node.id} row={row} point={map.points.get(row.node.id)!}/>)}
      {[...map.labels].map(([id, label]) => {
        const point = map.points.get(id)!;
        return <g key={id} className="guide-atlas-callout">
          <line x1={point.x} y1={point.y} x2={label.x} y2={label.y}/>
          <circle cx={label.x} cy={label.y} r="10"/>
          <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central">{String(label.number).padStart(2, '0')}</text>
        </g>;
      })}
    </svg>
    <div className="guide-atlas-legend" aria-label="Map legend">
      <span><i data-symbol="shared"/>Shared path</span>
      <span><i data-symbol="set"/>Set {setNames[activeSet]} path</span>
      <span><i data-symbol="notable"/>Notable</span>
      <span><i data-symbol="keystone"/>Keystone</span>
      <span><i data-symbol="start"/>Start</span>
      <span><i data-symbol="context"/>Nearby graph</span>
    </div>
    {!!landmarks.length && <div className="guide-atlas-landmarks">
      {landmarks.map(row => {
        const number = map.labels.get(row.node.id)?.number;
        return <article key={row.node.id} data-kind={nodeKind(row)}>
          <span className="guide-atlas-landmark-number">{number ? String(number).padStart(2, '0') : row.node.isKeystone ? '◆' : '●'}</span>
          <div>
            <small>{row.node.isKeystone ? 'Keystone' : row.node.isJewelSocket ? 'Jewel socket' : row.node.type === 'variant' ? 'Variant' : 'Notable'} · {row.activeSet ? 'Set ' + setNames[activeSet] : 'Shared'}</small>
            <strong>{row.node.name || row.node.id}</strong>
            {row.variant && <span className="guide-atlas-variant">Selected effect · {row.variant}</span>}
            {row.stats.map((stat, index) => <p key={index}>{stat}</p>)}
          </div>
        </article>;
      })}
    </div>}
  </figure>;
}

export function PassiveAtlas({ build, data, sources }: GuideContext) {
  const atlas = useMemo(() => buildPassiveAtlas(build, data.tree ?? sources.tree), [build, data.tree, sources.tree]);
  if (atlas.unavailable) return <p className="guide-atlas-warning">{atlas.unavailable}</p>;
  const budget = (points: number, maximum: number) => atlas.budgetProvenance ? points + ' / ' + maximum : String(points);
  const choices = Object.entries(atlas.attributeChoices);
  return <section className="guide-passive-atlas" aria-label="Passive allocation atlas">
    <div className="guide-atlas-metrics">
      <div><span>Active allocation</span><strong>Set {setNames[atlas.activeSet]}</strong><small>{atlas.activeIds.length} saved nodes</small></div>
      <div><span>Shared passive points</span><strong>{budget(atlas.sharedPoints, atlas.passiveBudget)}</strong><small>All weapon sets</small></div>
      <div><span>Weapon set points</span><strong>{budget(atlas.setPoints[atlas.activeSet], atlas.setBudget)}</strong><small>Set {setNames[atlas.activeSet]} only</small></div>
      <div><span>Ascendancy points</span><strong>{budget(atlas.ascendancyPoints, atlas.ascendancyBudget)}</strong><small>{atlas.ascendancy || 'None selected'}</small></div>
    </div>
    <p className="guide-atlas-scope">
      {atlas.budgetProvenance === 'verified' ? 'Verified point budget.' : atlas.budgetProvenance === 'manual' ? 'Manual point budget; quest rewards are user supplied.' : 'Point budget unverified; showing spent points.'}
      {' '}Weapon-set allocation points: I {atlas.setPoints[1]}, II {atlas.setPoints[2]}, III {atlas.setPoints[3]}.
      {atlas.otherSetNodes > 0 && ' ' + atlas.otherSetNodes + ' nodes exclusive to other sets are excluded from this map.'}
    </p>
    {!!atlas.warnings.length && <div role="note" className="guide-atlas-warning">
      <strong>Tree allocation notes</strong>
      <ul>{atlas.warnings.slice(0, 5).map((warning, index) => <li key={index}>{warning}</li>)}</ul>
      {atlas.warnings.length > 5 && <p>{atlas.warnings.length - 5} further tree validation messages.</p>}
    </div>}
    <MapFigure region={atlas.regular} title="Regular passive tree" subtitle={atlas.className + ' · allocated path and adjacent graph'} activeSet={atlas.activeSet}/>
    {!!atlas.ascendancyRegion.nodes.length && <MapFigure region={atlas.ascendancyRegion} title={atlas.ascendancy || 'Ascendancy'} subtitle="Ascendancy allocation · separate source coordinates" compact activeSet={atlas.activeSet}/>}
    {!!choices.length && <div className="guide-atlas-attributes">
      <strong>Generic attribute node choices</strong>
      {choices.map(([attribute, count]) => <span key={attribute}>{attribute === 'costEfficiency' ? 'Cost efficiency' : attribute}<b>{count}</b></span>)}
    </div>}
  </section>;
}
