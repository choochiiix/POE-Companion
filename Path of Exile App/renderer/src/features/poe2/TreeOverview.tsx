import { useMemo, type PointerEvent, type RefObject } from 'react';
import type { Camera } from './tree-canvas';
import { branchRadius, fitWheel, type Branch } from './tree-layout';
import type { IndexedTreeNode } from './tree-model';

const size = 200;
const overview = fitWheel({ clientWidth: size, clientHeight: size });
const project = (world: number) => size / 2 + world * overview.scale;

// Keep the viewport in the main canvas paint loop. Panning never rebuilds the node layer.
export function syncOverview(view: SVGGElement, canvas: HTMLCanvasElement, camera: Camera) {
  const width = canvas.clientWidth * overview.scale / camera.scale;
  const height = canvas.clientHeight * overview.scale / camera.scale;
  const x = project((canvas.clientWidth / 2 - camera.x) / camera.scale);
  const y = project((canvas.clientHeight / 2 - camera.y) / camera.scale);
  view.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
  view.querySelector('rect')?.setAttribute('transform', 'scale(' + width + ' ' + height + ')');
}

type Props = {
  view: RefObject<SVGGElement | null>;
  nodes: IndexedTreeNode[];
  branches: Branch[];
  allocated: ReadonlySet<string>;
  selected?: string;
  onPan: (x: number, y: number, relative: boolean) => void;
};

export function TreeOverview({ view, nodes, branches, allocated, selected, onPan }: Props) {
  const points = useMemo(() => nodes.filter(node => node.type !== 'masteryMarker')
    .map(node => 'M' + project(node.x).toFixed(1) + ' ' + project(node.y).toFixed(1) + 'h.1').join(''), [nodes]);
  const chosen = useMemo(() => nodes.filter(node => allocated.has(node.id)), [nodes, allocated]);
  const pin = nodes.find(node => node.id === selected);
  function navigate(event: PointerEvent<HTMLButtonElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const world = (fraction: number) => (Math.max(0, Math.min(1, fraction)) - .5) * size / overview.scale;
    onPan(world((event.clientX - bounds.left) / bounds.width), world((event.clientY - bounds.top) / bounds.height), false);
  }
  return <button type="button" className="tree-overview" aria-label="Pan passive tree"
    title="Click or drag to pan. Arrow keys move the view. Enter recenters."
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      navigate(event);
    }}
    onPointerMove={event => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) navigate(event);
    }}
    onClick={event => { if (!event.detail) onPan(0, 0, false); }}
    onKeyDown={event => {
      const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
      const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
      if (!dx && !dy) return;
      event.preventDefault();
      onPan(dx, dy, true);
    }}>
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <path d={points} stroke="var(--text-secondary)" strokeWidth="1.15" strokeLinecap="round" opacity=".6"/>
      {branches.map(branch => <circle key={branch.id} cx={project(branch.x)} cy={project(branch.y)}
        r={branchRadius * overview.scale} fill="none" stroke="var(--brass)" strokeOpacity=".75"/>)}
      {chosen.map(node => <circle key={node.id} cx={project(node.x)} cy={project(node.y)} r="1.9" fill="var(--rare)"/>)}
      {pin && <circle cx={project(pin.x)} cy={project(pin.y)} r="4" stroke="var(--text)" fill="none" strokeWidth="2"/>}
      <g ref={view}>
        <rect x="-.5" y="-.5" width="1" height="1" fill="var(--accent)" fillOpacity=".15"
          stroke="var(--accent)" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>
        <circle r="2.5" fill="var(--accent)" stroke="var(--bg)"/>
      </g>
    </svg>
  </button>;
}
