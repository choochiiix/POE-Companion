import { useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type Ref } from 'react';
import { Button } from '@/components/ui/button';
import { Link2, Maximize, ZoomIn, ZoomOut, Workflow } from '@/components/ui/icons';
import { cardHeight, cardWidth, type Board, type BoardEdge, type BoardNode, type Sources, type Viewport } from './types';
import { center, constrain, fit, toWorld, wire, zoomAt, type Point, type Size } from './geometry';
import { SourceCard } from './SourceCard';
import { MiniMap } from './MiniMap';

export type Selection = string | BoardEdge | undefined;
export type StageApi = { center: () => Point; focus: (node: Point) => void; fit: (board: Board) => void };
type Props = {
  board: Board; data: Sources; selection: Selection; linking: string; ref: Ref<StageApi>;
  onMove: (id: string, point: Point) => void; onSelect: (next: Selection) => void;
  onLink: (id: string) => void;
};
type Drag = { start: Point; view: Viewport; pointer: number; card?: BoardNode; moved: boolean };
const idFor = (edge: BoardEdge) => JSON.stringify([edge.from, edge.to]);

export function Stage({ board, data, selection, linking, onMove, onLink, onSelect, ref }: Props) {
  const surface = useRef<HTMLDivElement>(null);
  const [size, resize] = useState<Size>({ width: 0, height: 0 });
  const [view, setView] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
  const drag = useRef<Drag | null>(null);
  const swallowClick = useRef(false);
  const [moving, move] = useState<BoardNode>();
  const nodes = board.nodes.map(node => node.id === moving?.id ? moving : node);
  const byId = new Map(nodes.map(node => [node.id, node]));
  const focus = (x: number, y: number) => setView(v => ({
    ...v, x: size.width / 2 - x * v.zoom, y: size.height / 2 - y * v.zoom,
  }));
  useImperativeHandle(ref, () => ({
    center: () => toWorld(view, center(size)), fit: value => setView(fit(value, size)),
    focus: point => focus(point.x + cardWidth / 2, point.y + cardHeight / 2),
  }));
  useLayoutEffect(() => {
    const root = surface.current!;
    let previous: Size | undefined;
    function measure() {
      const next = { width: root.clientWidth, height: root.clientHeight };
      if (!next.width || !next.height) return;
      const old = previous;
      previous = next;
      resize(next);
      setView(v => old ? { ...v, x: v.x + (next.width - old.width) / 2, y: v.y + (next.height - old.height) / 2 }
        : fit(board, next));
    }
    function wheel(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey || root.contains(document.activeElement)) {
        event.preventDefault();
        const bounds = root.getBoundingClientRect();
        const anchor = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
        setView(v => zoomAt(v, v.zoom * Math.exp(-event.deltaY * .0018), anchor));
      }
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    root.addEventListener('wheel', wheel, { passive: false });
    return () => { observer.disconnect(); root.removeEventListener('wheel', wheel); };
  }, [board.id]);

  function begin(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    const el = e.target as HTMLElement;
    if (el.closest('[data-no-pan]')) return;
    const card = byId.get(el.closest<HTMLElement>('[data-canvas-card]')?.dataset.canvasCard ?? '');
    if (!card) surface.current?.focus({ preventScroll: true });
    swallowClick.current = false;
    drag.current = { pointer: e.pointerId, start: { x: e.clientX, y: e.clientY }, view, card, moved: false };
  }
  function update(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointer || !e.buttons) return;
    const dx = e.clientX - d.start.x, dy = e.clientY - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId);
    d.moved = true;
    if (d.card) move({ ...d.card, x: constrain(d.card.x + dx / d.view.zoom), y: constrain(d.card.y + dy / d.view.zoom) });
    else setView({ ...d.view, x: d.view.x + dx, y: d.view.y + dy });
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointer) return;
    drag.current = null;
    if (d.moved && d.card && e.type === 'pointerup') {
      onMove(d.card.id, { x: constrain(d.card.x + (e.clientX - d.start.x) / d.view.zoom),
        y: constrain(d.card.y + (e.clientY - d.start.y) / d.view.zoom) });
    }
    swallowClick.current = d.moved;
    move(undefined);
  }

  const scale = (factor: number) => setView(v => zoomAt(v, v.zoom * factor, center(size)));
  const refit = () => setView(fit(board, size));
  const selectedId = typeof selection === 'string' ? selection : '';
  return <div className="canvas-stage" ref={surface} tabIndex={0} aria-label="Idea board. Drag the background to pan. Use plus and minus to zoom or zero to fit."
    style={{ '--grid-size': Math.max(9, 22 * view.zoom) + 'px', '--grid-x': view.x + 'px', '--grid-y': view.y + 'px' } as CSSProperties}
    onPointerDown={begin} onPointerMove={update} onPointerUp={end} onPointerCancel={end}
    onClickCapture={e => {
      if (swallowClick.current && e.detail) {
        e.stopPropagation(); e.preventDefault(); swallowClick.current = false;
      }
    }}
    onClick={e => {
      if (!(e.target as Element).closest('button, [data-no-pan]')) onSelect(undefined);
    }}
    onKeyDown={e => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target as Element).closest('[data-no-pan]')) return;
      if (e.key === '+' || e.key === '=') scale(1.2);
      else if (e.key === '-') scale(1 / 1.2);
      else if (e.key === '0') refit();
      else if (e.key.startsWith('Arrow')) {
        const amount = e.shiftKey ? 60 : 12;
        const x = e.key === 'ArrowLeft' ? -amount : e.key === 'ArrowRight' ? amount : 0;
        const y = e.key === 'ArrowUp' ? -amount : e.key === 'ArrowDown' ? amount : 0;
        const node = byId.get((e.target as HTMLElement).dataset.canvasCard ?? '');
        if (node) onMove(node.id, { x: constrain(node.x + x), y: constrain(node.y + y) });
        else setView(v => ({ ...v, x: v.x - x * 2, y: v.y - y * 2 }));
      } else return;
      e.preventDefault();
    }}>
    <div className="canvas-world" style={{ transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.zoom + ')' }}>
      <svg className="canvas-threads" width="1" height="1" aria-hidden>
        {board.edges.map(edge => {
          const source = byId.get(edge.from), target = byId.get(edge.to);
          if (!source || !target) return null;
          const path = wire(source, target);
          const selected = typeof selection === 'object' && idFor(selection) === idFor(edge);
          return <g key={idFor(edge)} data-active={selected || edge.from === selectedId || edge.to === selectedId}>
            <path d={path.d}/><circle cx={path.sx} cy={path.sy} r="3.5"/><circle cx={path.ex} cy={path.ey} r="4"/>
          </g>;
        })}
      </svg>
      {board.edges.map(edge => {
        const from = byId.get(edge.from), to = byId.get(edge.to);
        if (!from || !to) return null;
        const { mx, my } = wire(from, to);
        const label = from.title + ' → ' + to.title;
        return <button key={idFor(edge)} data-no-pan className="canvas-edge" style={{ left: mx, top: my }}
          title={label + (edge.label ? ' · ' + edge.label : '')} aria-label={'Inspect link ' + label}
          aria-pressed={typeof selection === 'object' && idFor(selection) === idFor(edge)}
          onClick={() => onSelect(edge)}><Link2 size={13}/></button>;
      })}
      {nodes.map(node => <div className="canvas-piece" key={node.id} data-kind={node.kind}
        data-selected={selectedId === node.id} data-armed={linking === node.id} data-moving={moving?.id === node.id}
        style={{ left:node.x, top:node.y, width:cardWidth, height:cardHeight }}>
        <button className="canvas-card" data-canvas-card={node.id} aria-label={node.title + ' · ' + node.kind}
          aria-pressed={selectedId === node.id} onClick={() => onSelect(node.id)}
          onFocus={e => {
            if (!e.currentTarget.matches(':focus-visible')) return;
            const x = view.x + node.x * view.zoom, y = view.y + node.y * view.zoom;
            if (x < 0 || y < 0 || x + cardWidth * view.zoom > size.width || y + cardHeight * view.zoom > size.height)
              focus(node.x + cardWidth / 2, node.y + cardHeight / 2);
          }}>
          <SourceCard node={node} data={data}/>
        </button>
        <button data-no-pan className="canvas-wire-port" title={'Link ' + node.title + ' to another card'}
          aria-label={'Link from ' + node.title} aria-pressed={linking === node.id}
          onClick={() => onLink(node.id)}><Link2 size={13}/></button>
      </div>)}
    </div>
    {!nodes.length && <div className="canvas-empty"><Workflow size={31}/><h2>Start with a single idea</h2>
      <p>Add a card, map a build or deal a Wild Draft. Use the link on a card to connect it to another.</p></div>}
    <div className="canvas-scale" data-no-pan>
      <Button size="icon-sm" variant="ghost" aria-label="Zoom out" onClick={() => scale(.8)}><ZoomOut size={16}/></Button>
      <button title="Reset zoom" onClick={() => scale(1 / view.zoom)}>{Math.round(view.zoom * 100)}%</button>
      <Button size="icon-sm" variant="ghost" aria-label="Zoom in" onClick={() => scale(1.25)}><ZoomIn size={16}/></Button>
      <Button size="icon-sm" variant="ghost" aria-label="Fit board" title="Fit board (0)" onClick={refit}><Maximize size={15}/></Button>
    </div>
    {nodes.length > 1 && size.width > 650 && <div className="canvas-map" data-no-pan>
      <MiniMap compact={!!selection || size.width < 1050} diagram={board} view={view} width={size.width} height={size.height} onPan={focus}/>
    </div>}
  </div>;
}
