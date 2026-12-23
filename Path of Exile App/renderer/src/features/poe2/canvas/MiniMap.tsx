import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, LayoutGrid } from '@/components/ui/icons';
import type { KeyboardEvent, PointerEvent } from 'react';
import { cardHeight, cardWidth } from './types';
import type { Diagram, Viewport } from './types';
import './minimap.css';

interface Props {
  diagram: Diagram;
  view: Viewport;
  width: number;
  height: number;
  onPan: (x: number, y: number) => void;
  compact?: boolean;
}

type Bounds = { x: number; y: number; width: number; height: number };

function overviewBounds(diagram: Diagram, viewport: Bounds): Bounds {
  const minX = Math.min(viewport.x, ...diagram.nodes.map(node => node.x));
  const minY = Math.min(viewport.y, ...diagram.nodes.map(node => node.y));
  const maxX = Math.max(viewport.x + viewport.width, ...diagram.nodes.map(node => node.x + cardWidth));
  const maxY = Math.max(viewport.y + viewport.height, ...diagram.nodes.map(node => node.y + cardHeight));
  const padding = Math.max(32, Math.min(maxX - minX, maxY - minY) * .06);
  return { x: minX - padding, y: minY - padding, width: maxX - minX + padding * 2, height: maxY - minY + padding * 2 };
}

export function MiniMap({ diagram, view, width, height, onPan, compact = false }: Props) {
  const mapId = useId();
  const [manualExpanded, setManualExpanded] = useState<boolean>();
  const expanded = manualExpanded ?? !compact;
  const zoom = Number.isFinite(view.zoom) && view.zoom > 0 ? view.zoom : 1;
  const viewport = { x: -view.x / zoom, y: -view.y / zoom, width: Math.max(1, width) / zoom, height: Math.max(1, height) / zoom };
  const [frozenBounds, setFrozenBounds] = useState<Bounds>();
  const drag = useRef<{ pointer: number; inverse: DOMMatrix } | undefined>(undefined);
  const fit = overviewBounds(diagram, viewport);
  const bounds = frozenBounds ?? fit;
  const nodeMap = useMemo(() => new Map(diagram.nodes.map(node => [node.id, node])), [diagram.nodes]);
  useEffect(() => {
    if (expanded) return;
    drag.current = undefined;
    setFrozenBounds(undefined);
  }, [expanded]);

  const panAt = (event: PointerEvent<SVGSVGElement>, inverse: DOMMatrix) => {
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse);
    onPan(point.x, point.y);
  };
  const start = (event: PointerEvent<SVGSVGElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.focus({ preventScroll: true });
    const inverse = matrix.inverse();
    drag.current = { pointer: event.pointerId, inverse };
    setFrozenBounds(bounds);
    event.currentTarget.setPointerCapture(event.pointerId);
    panAt(event, inverse);
  };
  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (drag.current?.pointer !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    panAt(event, drag.current.inverse);
  };
  const finish = (event: PointerEvent<SVGSVGElement>) => {
    if (drag.current?.pointer !== event.pointerId) return;
    event.stopPropagation();
    drag.current = undefined;
    setFrozenBounds(undefined);
  };
  const centerContent = () => {
    if (!diagram.nodes.length) return onPan(0, 0);
    const minX = Math.min(...diagram.nodes.map(node => node.x));
    const minY = Math.min(...diagram.nodes.map(node => node.y));
    const maxX = Math.max(...diagram.nodes.map(node => node.x + cardWidth));
    const maxY = Math.max(...diagram.nodes.map(node => node.y + cardHeight));
    onPan((minX + maxX) / 2, (minY + maxY) / 2);
  };
  const keys = (event: KeyboardEvent<SVGSVGElement>) => {
    const centerX = viewport.x + viewport.width / 2, centerY = viewport.y + viewport.height / 2;
    const offsets: Record<string, [number, number]> = {
      ArrowLeft: [-viewport.width / 4, 0], ArrowRight: [viewport.width / 4, 0],
      ArrowUp: [0, -viewport.height / 4], ArrowDown: [0, viewport.height / 4],
    };
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Home') centerContent();
    else if (offsets[event.key]) onPan(centerX + offsets[event.key][0], centerY + offsets[event.key][1]);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return <aside className="poe2-canvas-minimap" aria-label="Canvas overview" data-expanded={expanded} data-compact={compact}
    onPointerDown={event => event.stopPropagation()}>
    <button type="button" className="poe2-canvas-minimap-toggle" aria-controls={mapId} aria-expanded={expanded}
      aria-label={expanded ? 'Collapse canvas overview' : 'Expand canvas overview'}
      title={expanded ? 'Collapse overview' : 'Expand overview'}
      onClick={event => { event.stopPropagation(); setManualExpanded(!expanded); }}>
      <LayoutGrid size={13} aria-hidden="true"/>
      <span>Overview</span>
      {expanded && <span className="poe2-canvas-minimap-zoom">{Math.round(zoom * 100)}%</span>}
      {expanded ? <ChevronDown size={14} aria-hidden="true"/> : <ChevronUp size={14} aria-hidden="true"/>}
    </button>
    <svg id={mapId} className="poe2-canvas-minimap-map" role="button" tabIndex={expanded ? 0 : -1} aria-hidden={!expanded}
      aria-label="Canvas minimap. Click or drag to pan, arrow keys to move, Enter to center the diagram."
      viewBox={[bounds.x, bounds.y, bounds.width, bounds.height].join(' ')}
      onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}
      onLostPointerCapture={finish} onKeyDown={keys}>
      <g className="poe2-canvas-minimap-edges" aria-hidden="true">
        {diagram.edges.map((edge, index) => {
          const from = nodeMap.get(edge.from), to = nodeMap.get(edge.to);
          if (!from || !to) return null;
          return <line key={index} x1={from.x + cardWidth / 2} y1={from.y + cardHeight / 2}
            x2={to.x + cardWidth / 2} y2={to.y + cardHeight / 2} vectorEffect="non-scaling-stroke"/>;
        })}
      </g>
      <g className="poe2-canvas-minimap-nodes" aria-hidden="true">
        {diagram.nodes.map(node => <rect key={node.id} data-kind={node.kind} x={node.x} y={node.y}
          width={cardWidth} height={cardHeight} rx={12} vectorEffect="non-scaling-stroke"><title>{node.title} · {node.kind}</title></rect>)}
      </g>
      <rect className="poe2-canvas-minimap-viewport" aria-hidden="true" x={viewport.x} y={viewport.y}
        width={viewport.width} height={viewport.height} rx={5} vectorEffect="non-scaling-stroke"/>
    </svg>
  </aside>;
}
