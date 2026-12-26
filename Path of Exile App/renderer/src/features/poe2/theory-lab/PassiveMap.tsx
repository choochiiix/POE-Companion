import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Expand,
  Maximize,
  ZoomIn,
  ZoomOut,
} from '@/components/ui/icons';
import { drawPoe2Tree, drawTreeMatches, fitTree, zoomTree, type Camera } from '../tree-canvas';
import { layoutTree, fitWheel, focusBranch, type Branch } from '../tree-layout';
import { useBranchArt } from '../useBranchArt';
import { indexTree, type IndexedTreeNode } from '../tree-model';
import { loadPoe2TreeAssets, type Poe2SpriteLookup } from '../tree-assets';
import { clean } from '../advisor/concept-sources';
import { useTreePointer } from '../useTreePointer';
import { isPassiveTreeData } from '../target/passives-model';
import './passive-map.css';

const empty: string[] = [];
const none = new Set<string>();
const minimum = 0.004;
type Props = {
  tree: unknown;
  skill: string;
  ids: string[];
  highlights?: string[];
  selected?: string;
  pins?: string[];
  allocated?: string[];
  onSelect: (id: string) => void;
  controls: ReactNode;
  children: ReactNode;
};

export function PassiveMap({
  tree,
  skill,
  ids,
  highlights = ids,
  selected,
  pins = empty,
  allocated = empty,
  onSelect,
  controls,
  children,
}: Props) {
  const [expanded, expand] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const source = useMemo(
    () => (isPassiveTreeData(tree) ? indexTree(tree, '') : new Map<string, IndexedTreeNode>()),
    [tree],
  );
  const { nodes: graph, branches } = useMemo(() => {
    if (!isPassiveTreeData(tree)) return { nodes: source, branches: [] };
    const included = new Set<string>();
    for (const id of ids) {
      const branch = source.get(id)?.ascendancyId;
      if (branch) included.add(branch);
    }
    return layoutTree(source, tree.ascendancies, included);
  }, [tree, source, ids]);
  const [sprites, setSprites] = useState<Poe2SpriteLookup>();
  useEffect(() => {
    let active = true;
    loadPoe2TreeAssets().then((value) => {
      if (active) setSprites(() => value);
    });
    return () => {
      active = false;
    };
  }, []);
  const content = (
    <div className="passive-map">
      {controls}
      <MapCanvas
        {...{
          graph,
          branches,
          sprites,
          skill,
          ids,
          highlights,
          selected,
          pins,
          allocated,
          onSelect,
        }}
        expandButton={
          !expanded && (
            <Button
              ref={trigger}
              size="icon-sm"
              variant="ghost"
              aria-label="Expand passive tree"
              title="Expand passive tree"
              onClick={() => expand(true)}
            >
              <Expand size={16} />
            </Button>
          )
        }
      />
      {children}
    </div>
  );
  return expanded ? (
    <Dialog open onOpenChange={expand}>
      <DialogContent
        className="passive-map-dialog"
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus();
        }}
      >
        <DialogTitle>{skill} · Passives</DialogTitle>
        {content}
      </DialogContent>
    </Dialog>
  ) : (
    content
  );
}

type CanvasProps = Required<Pick<Props, 'ids' | 'pins' | 'allocated' | 'highlights'>> &
  Pick<Props, 'selected' | 'skill' | 'onSelect'> & {
    graph: Map<string, IndexedTreeNode>;
    branches: Branch[];
    sprites?: Poe2SpriteLookup;
    expandButton: ReactNode;
  };
function MapCanvas({
  graph,
  branches,
  sprites,
  skill,
  ids,
  selected,
  highlights,
  allocated,
  pins,
  onSelect,
  expandButton,
}: CanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const camera = useRef<Camera>({ scale: 0.02, x: 0, y: 0 });
  const reveal = useRef('');
  const paint = useRef<() => void>(() => {});
  const frame = useRef<number | null>(null);
  const redraw = useCallback(() => {
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      paint.current();
    });
  }, []);
  const resolve = useCallback(
    (list: string[]) =>
      list.flatMap((id) => {
        const node = graph.get(id);
        return node && node.type !== 'masteryMarker' ? [node] : [];
      }),
    [graph],
  );
  const targets = useMemo(() => resolve(ids), [resolve, ids]);
  const matches = useMemo(() => resolve(highlights), [resolve, highlights]);
  const marked = useMemo(() => resolve(pins), [resolve, pins]);
  const active = useMemo(() => new Set(allocated), [allocated]);
  const art = useBranchArt(branches);
  const base = useMemo(() => {
    const visible = new Set(branches.map((b) => b.id));
    return [...graph.values()].filter((n) => !n.ascendancyId || visible.has(n.ascendancyId));
  }, [graph, branches]);
  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const node of matches) {
      const id = node.ascendancyId;
      if (id) result.set(id, (result.get(id) ?? 0) + 1);
    }
    return result;
  }, [matches]);
  const pinned = useMemo(
    () => new Set(marked.flatMap((n) => (n.ascendancyId ? [n.ascendancyId] : []))),
    [marked],
  );
  const index = ids.indexOf(selected ?? '');
  const current = selected ? graph.get(selected) : undefined;
  const choose = useCallback(
    (id: string) => {
      if (id) onSelect(id);
    },
    [onSelect],
  );
  const inspectBranch = useCallback(
    (id: string) => {
      const match = targets.find((node) => node.ascendancyId === id);
      if (match) onSelect(match.id);
    },
    [targets, onSelect],
  );
  const { hovered, branch } = useTreePointer(
    canvas,
    camera,
    targets,
    reveal,
    choose,
    redraw,
    !!graph.size,
    minimum,
    branches,
    inspectBranch,
  );
  const hover = ids.includes(hovered) ? graph.get(hovered) : undefined;
  const fit = useCallback(() => {
    const el = canvas.current;
    if (!el) return;
    const solo = branches.length === 1 && targets.every((n) => n.ascendancyId === branches[0].id);
    const view = solo
      ? focusBranch(el, branches[0])
      : branches.length
        ? fitWheel(el)
        : fitTree(el, targets.length && targets.length < 12 ? targets : base);
    camera.current =
      view.scale > 0.35
        ? zoomTree(view, 0.35 / view.scale, el.clientWidth / 2, el.clientHeight / 2, minimum)
        : view;
    redraw();
  }, [targets, base, branches, redraw]);
  useLayoutEffect(() => {
    paint.current = () => {
      const el = canvas.current;
      if (!el) return;
      drawPoe2Tree(
        el,
        base,
        graph,
        active,
        none,
        camera.current,
        sprites,
        none,
        undefined,
        [],
        undefined,
        undefined,
        [],
        [],
        undefined,
        undefined,
        {
          branches,
          art,
          counts,
          pinned,
          hovered: branch,
          selected: current?.ascendancyId,
        },
      );
      drawTreeMatches(el, camera.current, matches, marked, current, hover);
    };
    redraw();
  }, [
    base,
    graph,
    active,
    sprites,
    matches,
    marked,
    current,
    hover,
    redraw,
    art,
    branches,
    counts,
    pinned,
    branch,
  ]);
  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    window.addEventListener('appearance:change', redraw);
    fit();
    return () => {
      observer.disconnect();
      window.removeEventListener('appearance:change', redraw);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [fit, redraw]);
  function zoom(factor: number) {
    const el = canvas.current;
    if (!el) return;
    camera.current = zoomTree(
      camera.current,
      factor,
      el.clientWidth / 2,
      el.clientHeight / 2,
      minimum,
    );
    redraw();
  }
  function move(by: number) {
    if (!ids.length) return;
    const id = ids[(Math.max(0, index) + by + ids.length) % ids.length];
    onSelect(id);
    const node = graph.get(id),
      el = canvas.current;
    if (!node || !el) return;
    const scale = Math.max(0.18, camera.current.scale);
    camera.current = {
      scale,
      x: el.clientWidth / 2 - node.x * scale,
      y: el.clientHeight / 2 - node.y * scale,
    };
    redraw();
  }
  return (
    <div className="passive-viewport">
      <div className="passive-tools">
        <span className="passive-key" role="status">
          {matches.length} highlighted
        </span>
        {!!pins.length && <span className="passive-key pinned">{pins.length} shortlisted</span>}
        <div>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Previous passive"
            title="Previous passive"
            disabled={ids.length < 2}
            onClick={() => move(-1)}
          >
            <ChevronLeft size={16} />
          </Button>
          <span>
            {index + 1} / {ids.length}
          </span>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Next passive"
            title="Next passive"
            disabled={ids.length < 2}
            onClick={() => move(1)}
          >
            <ChevronRight size={16} />
          </Button>
          {expandButton}
        </div>
      </div>
      {graph.size ? (
        <div className="passive-stage">
          <canvas
            ref={canvas}
            tabIndex={0}
            aria-label={
              skill +
              ' passive tree. Select a portrait to zoom. Arrow keys browse nodes. Plus and minus zoom.'
            }
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                e.preventDefault();
                move(e.key === 'ArrowLeft' ? -1 : 1);
              }
            }}
          />
          <div className="passive-zoom">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Zoom in"
              title="Zoom in"
              onClick={() => zoom(1.6)}
            >
              <ZoomIn size={16} />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Zoom out"
              title="Zoom out"
              onClick={() => zoom(1 / 1.6)}
            >
              <ZoomOut size={16} />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Focus selected passive"
              title="Focus selected passive"
              disabled={!current}
              onClick={() => move(0)}
            >
              <Crosshair size={16} />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Fit passive tree"
              title="Fit passive tree"
              onClick={fit}
            >
              <Maximize size={15} />
            </Button>
          </div>
          {hover && (
            <div className="passive-hover">
              <strong>
                {hover.ascendancyName && hover.ascendancyName + ' · '}
                {hover.name}
              </strong>
              <span>{clean(hover.stats[0] ?? '')}</span>
            </div>
          )}
          {!ids.length && (
            <p className="passive-empty" role="status">
              No matching passives
            </p>
          )}
        </div>
      ) : (
        <p role="status">Tree unavailable. Use the arrows to inspect matches.</p>
      )}
    </div>
  );
}
