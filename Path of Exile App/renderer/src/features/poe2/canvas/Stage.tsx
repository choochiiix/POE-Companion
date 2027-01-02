import { useEffectEvent, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type Ref } from 'react';
import { Tooltip } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { ArrowDown, ArrowRight, CloseIcon, Dices, Maximize, Plus, StickyNote, ZoomIn, ZoomOut, Workflow } from '@/components/ui/icons';
import { cardHeight, cardWidth, type Board, type BoardEdge, type BoardNode, type Sources, type Viewport } from './types';
import { center, fit, toWorld, wire, zoomAt, type Point, type Size } from './geometry';
import { groupMove, gridStep, marqueeIds, selectedEdge, selectionIds, selectCards, toggleCard, type Alignment, type Positions, type Selection } from './selection-layout';
import { CardHeading, SourceCard } from './SourceCard';
import { MiniMap } from './MiniMap';

export type { Selection } from './selection-layout';
export type StageApi = { center: () => Point; focus: (node: Point) => void; fit: (board: Board) => void; reveal: (node: BoardNode) => void };
type Props = {
  board: Board; data: Sources; selection: Selection; linking: string; ref: Ref<StageApi>;
  marqueeMode: boolean; snapEnabled: boolean;
  onMove: (positions: Positions) => void; onSelect: (next: Selection) => void;
  onLink: (id: string) => void;
  onSelectionAction: (action: Alignment) => void; onClearSelection: () => void;
  onEmptyAddNote: () => void; onEmptyMapBuild: () => void; onEmptyDraft: () => void;
};
type Drag = {
  start: Point; view: Viewport; pointer: number; anchor?: BoardNode; cards: BoardNode[];
  marquee: boolean; additive: boolean; origin: Point; moved: boolean;
};
type Marquee = { x: number; y: number; width: number; height: number };
const idFor = (edge: BoardEdge) => JSON.stringify([edge.from, edge.to]);

export function Stage({ board, data, selection, linking, marqueeMode, snapEnabled, onMove, onLink, onSelect,
  onSelectionAction, onClearSelection, onEmptyAddNote, onEmptyMapBuild, onEmptyDraft, ref }: Props) {
  const surface = useRef<HTMLDivElement>(null);
  const [size, resize] = useState<Size>({ width: 0, height: 0 });
  const [view, setView] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
  const drag = useRef<Drag | null>(null);
  const swallowClick = useRef(false);
  const [moving, move] = useState<Positions>();
  const [marquee, setMarquee] = useState<Marquee>();
  const [previewSelection, setPreviewSelection] = useState<string[]>();
  const nodes = board.nodes.map(node => moving?.has(node.id) ? { ...node, ...moving.get(node.id)! } : node);
  const byId = new Map(nodes.map(node => [node.id, node]));
  const ids = selectionIds(selection);
  const selectedIds = new Set(ids);
  const activeEdge = selectedEdge(selection);
  const [preview, setPreview] = useState<BoardEdge>();
  const traced = preview && board.edges.includes(preview) ? preview : activeEdge;
  const links = board.edges.flatMap(edge => {
    const from = byId.get(edge.from), to = byId.get(edge.to);
    return from && to ? [{ edge, from, to, path: wire(from, to), id: idFor(edge) }] : [];
  });
  const focus = (x: number, y: number) => setView(v => ({
    ...v, x: size.width / 2 - x * v.zoom, y: size.height / 2 - y * v.zoom,
  }));
  function ensureVisible(node: Point) {
    const x = view.x + node.x * view.zoom, y = view.y + node.y * view.zoom;
    if (x < 0 || y < 0 || x + cardWidth * view.zoom > size.width || y + cardHeight * view.zoom > size.height)
      focus(node.x + cardWidth / 2, node.y + cardHeight / 2);
  }
  useImperativeHandle(ref, () => ({
    center: () => toWorld(view, center(size)), fit: value => setView(fit(value, size)),
    focus: point => focus(point.x + cardWidth / 2, point.y + cardHeight / 2),
    reveal: node => {
      const card = surface.current?.querySelector<HTMLButtonElement>('[data-canvas-card="' + CSS.escape(node.id) + '"]');
      card?.focus({ preventScroll: true });
      ensureVisible(node);
    },
  }));
  // A fitted board stays fitted across split panes and phone rotation. Preserve
  // the center and zoom when the user has moved away from that view.
  const resizeView = useEffectEvent((next: Size, old?: Size) => {
    resize(next);
    setView(v => {
      if (!old) return fit(board, next);
      const previousFit = fit(board, old);
      if (v.x === previousFit.x && v.y === previousFit.y && v.zoom === previousFit.zoom) {
        return fit(board, next);
      }
      const resized = { ...v, x: v.x + (next.width - old.width) / 2, y: v.y + (next.height - old.height) / 2 };
      // Keep a visible selection in reach as the inspector takes space below the board.
      if (next.height < old.height) {
        const card = ids.length === 1 ? byId.get(ids[0]) : undefined;
        const link = activeEdge && links.find(row => row.id === idFor(activeEdge));
        const anchor = card ? card.y + cardHeight / 2 : link?.path.my;
        if (anchor !== undefined) {
          const before = v.y + anchor * v.zoom;
          const after = resized.y + anchor * v.zoom;
          const inset = Math.min(next.height / 2, card ? cardHeight * v.zoom / 2 + 16 : 28);
          if (before >= 0 && before <= old.height) {
            resized.y += Math.max(inset, Math.min(next.height - inset, after)) - after;
          }
        }
      }
      return resized;
    });
  });
  useLayoutEffect(() => {
    const root = surface.current!;
    let previous: Size | undefined;
    function measure() {
      const next = { width: root.clientWidth, height: root.clientHeight };
      if (!next.width || !next.height) return;
      if (previous?.width === next.width && previous.height === next.height) return;
      resizeView(next, previous);
      previous = next;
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
    const bounds = e.currentTarget.getBoundingClientRect();
    swallowClick.current = false;
    drag.current = {
      pointer: e.pointerId, start: { x: e.clientX, y: e.clientY }, view,
      anchor: card, cards: card ? selectedIds.has(card.id) ? board.nodes.filter(node => selectedIds.has(node.id)) : [card] : [],
      marquee: !card && !linking && (marqueeMode || e.shiftKey), additive: e.shiftKey,
      origin: { x: bounds.left, y: bounds.top }, moved: false,
    };
  }
  function marqueeSelection(d: Drag, current: Point) {
    const start = { x: d.start.x - d.origin.x, y: d.start.y - d.origin.y };
    const end = { x: current.x - d.origin.x, y: current.y - d.origin.y };
    const area = { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(start.x - end.x), height: Math.abs(start.y - end.y) };
    const matches = marqueeIds(board.nodes, toWorld(d.view, start), toWorld(d.view, end));
    return { area, chosen: d.additive ? [...new Set([...ids, ...matches])] : matches };
  }
  function update(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointer || !e.buttons) return;
    const dx = e.clientX - d.start.x, dy = e.clientY - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId);
    d.moved = true;
    if (d.anchor) move(groupMove(d.cards, d.anchor.id, { x: dx / d.view.zoom, y: dy / d.view.zoom }, snapEnabled));
    else if (d.marquee) {
      const preview = marqueeSelection(d, { x: e.clientX, y: e.clientY });
      setMarquee(preview.area); setPreviewSelection(preview.chosen);
    } else setView({ ...d.view, x: d.view.x + dx, y: d.view.y + dy });
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointer) return;
    drag.current = null;
    if (d.moved && e.type === 'pointerup') {
      if (d.anchor) {
        onMove(groupMove(d.cards, d.anchor.id, { x: (e.clientX - d.start.x) / d.view.zoom,
          y: (e.clientY - d.start.y) / d.view.zoom }, snapEnabled));
        if (!linking && !selectedIds.has(d.anchor.id)) onSelect(d.anchor.id);
      } else if (d.marquee) onSelect(selectCards(marqueeSelection(d, { x: e.clientX, y: e.clientY }).chosen));
    }
    swallowClick.current = d.moved;
    move(undefined); setMarquee(undefined); setPreviewSelection(undefined);
  }

  const scale = (factor: number) => setView(v => zoomAt(v, v.zoom * factor, center(size)));
  const refit = () => setView(fit(board, size));
  return <div className="canvas-stage" ref={surface} tabIndex={0}
    data-marquee-mode={marqueeMode} data-marquee-drag={!!marquee} data-snap={snapEnabled}
    aria-label="Idea board. Drag cards to move; Shift-click to select multiple, Shift-drag background for marquee. Arrow keys move selected cards or pan. Plus and minus zoom; zero fits."
    style={{ '--grid-size': (snapEnabled ? gridStep * view.zoom * Math.max(1, Math.ceil(9 / (gridStep * view.zoom))) : Math.max(9, gridStep * view.zoom)) + 'px', '--grid-x': view.x + 'px', '--grid-y': view.y + 'px' } as CSSProperties}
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
      if ((e.target as Element).closest('[data-no-pan]')) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault(); onSelect(selectCards(board.nodes.map(node => node.id))); return;
      }
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === '+' || e.key === '=') scale(1.2);
      else if (e.key === '-') scale(1 / 1.2);
      else if (e.key === '0') refit();
      else if (e.key.startsWith('Arrow')) {
        const amount = snapEnabled ? gridStep * (e.shiftKey ? 5 : 1) : e.shiftKey ? 60 : 12;
        const x = e.key === 'ArrowLeft' ? -amount : e.key === 'ArrowRight' ? amount : 0;
        const y = e.key === 'ArrowUp' ? -amount : e.key === 'ArrowDown' ? amount : 0;
        const focused = byId.get((e.target as HTMLElement).dataset.canvasCard ?? '');
        const movingIds = focused && !selectedIds.has(focused.id) ? [focused.id] : ids;
        const selectedNodes = board.nodes.filter(node => movingIds.includes(node.id));
        if (selectedNodes.length) {
          onMove(groupMove(selectedNodes, focused?.id ?? selectedNodes[0]!.id, { x, y }, snapEnabled));
          if (focused && !selectedIds.has(focused.id) && !linking) onSelect(focused.id);
        } else setView(v => ({ ...v, x: v.x - x * 2, y: v.y - y * 2 }));
      } else return;
      e.preventDefault();
    }}>
    <div className="canvas-world" style={{ transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.zoom + ')' }}>
      <svg className="canvas-threads" width="1" height="1" aria-hidden>
        {links.map(({ edge, to, path, id }) => {
          const active = traced ? idFor(traced) === id : selectedIds.has(edge.from) || selectedIds.has(edge.to);
          return <g key={id} className="canvas-link" data-kind={to.kind} data-active={active}>
            <path d={path.d}/><circle cx={path.sx} cy={path.sy} r="3.5"/><circle cx={path.ex} cy={path.ey} r="4"/>
          </g>;
        })}
      </svg>
      <Tooltip.Provider delayDuration={160} skipDelayDuration={300}>
        {links.map(({ edge, from, to, path: { mx, my }, id }) => {
          const angle = Math.atan2(to.y - from.y, to.x - from.x);
          const label = from.title + ' → ' + to.title;
          return <Tooltip.Root key={id} onOpenChange={open => setPreview(current => open ? edge : current === edge ? undefined : current)}>
            <Tooltip.Trigger asChild>
              <button data-no-pan className="canvas-edge canvas-link" data-kind={to.kind}
                style={{ left: mx, top: my, width: Math.min(52, Math.max(34, 30 / view.zoom)) }}
                onFocus={e => {
                  if (e.currentTarget.matches(':focus-visible')) ensureVisible({ x: mx - cardWidth / 2, y: my - cardHeight / 2 });
                }}
                aria-label={'Inspect link ' + label} aria-pressed={!!activeEdge && idFor(activeEdge) === id}
                onClick={() => onSelect(edge)}>
                <ArrowRight aria-hidden="true" style={{ transform: 'rotate(' + angle + 'rad)' }}/>
              </button>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content className="canvas-link-preview" side={size.width < 660 ? 'top' : 'right'} sideOffset={10} collisionPadding={12}
                aria-label={edge.label || 'Unlabeled connection'}>
                <CardHeading node={from} data={data} compact/>
                <div><ArrowDown size={16} aria-hidden="true"/>{edge.label || 'Unlabeled connection'}</div>
                <CardHeading node={to} data={data} compact/>
              </Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>;
        })}
      </Tooltip.Provider>
      {nodes.map(node => <div className="canvas-piece" key={node.id} data-kind={node.kind}
        data-traced={traced?.from === node.id || traced?.to === node.id}
        data-selected={selectedIds.has(node.id)} data-marquee-preview={previewSelection?.includes(node.id) ?? false}
        data-armed={linking === node.id} data-moving={moving?.has(node.id) ?? false}
        style={{ left:node.x, top:node.y, width:cardWidth, height:cardHeight }}>
        <button className="canvas-card" title={'Open card · ' + node.title} data-canvas-card={node.id} aria-label={node.title + ' · ' + node.kind}
          aria-pressed={selectedIds.has(node.id)} onClick={e => onSelect(e.shiftKey && !linking ? toggleCard(selection, node.id) : node.id)}
          onFocus={e => {
            if (e.currentTarget.matches(':focus-visible')) ensureVisible(node);
          }}>
          <SourceCard node={node} data={data}/>
        </button>
        <button data-no-pan className="canvas-wire-port" title={'Link ' + node.title + ' to another card'}
          aria-label={'Link from ' + node.title} aria-pressed={linking === node.id}
          onClick={() => onLink(node.id)}><Plus size={15}/></button>
      </div>)}
    </div>
    {marquee && <div className="canvas-marquee" aria-hidden="true" style={{ left: marquee.x, top: marquee.y, width: marquee.width, height: marquee.height }} />}
    {ids.length > 1 && <div className="canvas-selection-toolbar" role="toolbar" aria-label="Selection actions" data-no-pan>
      <span role="status">{ids.length} selected</span>
      <Button size="sm" variant="ghost" title="Align horizontal centers" onClick={() => onSelectionAction('center-x')}>Center</Button>
      <Button size="sm" variant="ghost" title="Space cards horizontally" disabled={ids.length < 3} onClick={() => onSelectionAction('distribute-x')}>Space</Button>
      <Button size="icon-sm" variant="ghost" aria-label="Clear selection" title="Clear selection" onClick={() => { onClearSelection(); surface.current?.focus({ preventScroll: true }); }}><CloseIcon size={14}/></Button>
    </div>}
    {!nodes.length && <div className="canvas-empty" data-no-pan role="region" aria-label="Start a board">
      <h2>Start with a card</h2>
      <div className="canvas-empty-actions">
        <button type="button" aria-label="Add a note" onClick={onEmptyAddNote}>
          <StickyNote/><strong>Add a note</strong><small>Write down a question or build idea.</small>
        </button>
        <button type="button" aria-label="Map active build" onClick={onEmptyMapBuild}>
          <Workflow/><strong>Map active build</strong><small>Open your character on a new board.</small>
        </button>
        <button type="button" aria-label="Wild Draft" onClick={onEmptyDraft}>
          <Dices/><strong>Wild Draft</strong><small>Explore a random skill and its matches.</small>
        </button>
      </div>
    </div>}
    <div className="canvas-scale" data-no-pan>
      <Button size="icon-sm" variant="ghost" aria-label="Zoom out" onClick={() => scale(.8)}><ZoomOut size={16}/></Button>
      <button title="Reset zoom" onClick={() => scale(1 / view.zoom)}>{Math.round(view.zoom * 100)}%</button>
      <Button size="icon-sm" variant="ghost" aria-label="Zoom in" onClick={() => scale(1.25)}><ZoomIn size={16}/></Button>
      <Button size="icon-sm" variant="ghost" aria-label="Fit board" title="Fit board (0)" onClick={refit}><Maximize size={15}/></Button>
    </div>
    {nodes.length > 1 && size.width > 650 && <div className="canvas-map" data-no-pan>
      <MiniMap compact={!!selection || size.width < 1050} diagram={{ ...board, nodes }} view={view} width={size.width} height={size.height} onPan={focus}/>
    </div>}
  </div>;
}
