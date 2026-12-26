import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  ListTree,
  Maximize,
  Network,
  Pin,
  Undo2,
  ZoomIn,
  ZoomOut,
} from '@/components/ui/icons';
import type {
  Concept,
  Index,
  Query,
  Step,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';
import { unique } from '../../../../../calculation-engine/poe2/discovery/index.ts';
import { canAssumeFor, factName } from './explorer-model';
import { graphNeighbor, height, layout, width, type Point } from './graph-model';
import { shortFact } from './presentation';
import { PieceArt, type SourceActions } from './SourceSheet';
import './proof.css';

export type ProofProps = SourceActions & { concept: Concept; index: Index; query: Query };
const stateLabel = { established: 'Rule verified', conditional: 'Conditional', assumed: 'Assumed' };
function verb(step: Step) {
  if (step.rule.count) return 'counts';
  if (step.rule.effect === 'contributes') return 'enables';
  if (step.rule.effect === 'requires') return 'needs';
  if (step.rule.effect === 'converts') return 'converts to';
  if (step.rule.effect === 'gains') return 'gains';
  if (step.rule.effect === 'scales') return 'scales';
  if (step.rule.effect === 'triggers') return 'triggers';
  if (step.rule.effect === 'rewards') return 'rewards';
  if (step.rule.effect === 'mitigates') return 'mitigates';
  if (step.rule.effect === 'inflicts') return 'inflicts';
  return step.rule.effect;
}
function dependency(step: Step, steps: Step[]) {
  const dependencies = step.parents
    .map((key) => steps.findIndex((s) => s.rule.id === key) + 1)
    .filter(Boolean);
  return dependencies.length ? 'After ' + dependencies.join(' + ') : 'Starting rule';
}

type Positions = Record<string, Point>;
function Graph({
  steps,
  index,
  selected,
  onSelect,
}: {
  steps: Step[];
  index: Index;
  selected: number;
  onSelect: (i: number) => void;
}) {
  const [compact, setCompact] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [moves, move] = useState<Positions>({});
  const [history, remember] = useState<Positions[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ key: string; x: number; y: number; moved: boolean } | null>(null);
  const marker = useId();
  const { groups, points, w, h, vertical, shortcuts } = useMemo(
    () => layout(steps, compact),
    [steps, compact],
  );
  const positions = { ...points, ...moves };
  const moved = useRef(false);
  const lastSelected = useRef(selected);
  useEffect(() => {
    if (lastSelected.current === selected || !ref.current) return;
    lastSelected.current = selected;
    const node = ref.current.querySelector<HTMLElement>('.tc-node[aria-pressed="true"]');
    if (!node) return;
    const p = node.getBoundingClientRect(),
      b = ref.current.getBoundingClientRect();
    if (p.left < b.left || p.right > b.right || p.top < b.top || p.bottom > b.bottom) {
      ref.current.scrollBy({
        left: p.left + (p.width - b.width) / 2 - b.left,
        top: p.top + (p.height - b.height) / 2 - b.top,
      });
    }
  }, [selected]);
  const W = Math.max(w, ...Object.values(moves).map((p) => p.x + width + 16));
  const H = Math.max(h, ...Object.values(moves).map((p) => p.y + height + 16));
  const push = () => remember((old) => [...old.slice(-19), moves]);
  const update = (key: string, x: number, y: number) =>
    move((all) => ({
      ...all,
      [key]: { x: Math.max(4, Math.min(w + 200, x)), y: Math.max(4, Math.min(h + 100, y)) },
    }));
  const reset = () => {
    move({});
    remember([]);
    setZoom(1);
    ref.current?.scrollTo(0, 0);
  };
  const start = (event: PointerEvent<HTMLButtonElement>, key: string) => {
    if (event.button !== 0) return;
    moved.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = positions[key];
    const bounds = ref.current?.getBoundingClientRect();
    drag.current = {
      key,
      x: (event.clientX - (bounds?.left ?? 0) + (ref.current?.scrollLeft ?? 0)) / zoom - p.x,
      y: (event.clientY - (bounds?.top ?? 0) + (ref.current?.scrollTop ?? 0)) / zoom - p.y,
      moved: false,
    };
  };
  const pull = (event: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    const p = positions[d.key];
    const bounds = ref.current?.getBoundingClientRect();
    const x = (event.clientX - (bounds?.left ?? 0) + (ref.current?.scrollLeft ?? 0)) / zoom - d.x;
    const y = (event.clientY - (bounds?.top ?? 0) + (ref.current?.scrollTop ?? 0)) / zoom - d.y;
    if (!d.moved && Math.hypot(x - p.x, y - p.y) < 4) return;
    if (!d.moved) push();
    moved.current = true;
    d.moved = true;
    update(d.key, x, y);
  };
  return (
    <div className="tc-graph" data-flow={vertical ? 'down' : 'right'}>
      <div className="tc-graph-tools">
        <label title="Join consecutive effects from one source and hide arrows already shown through another step. Uncheck for every dependency.">
          <input
            type="checkbox"
            checked={compact}
            onChange={() => {
              reset();
              setCompact(!compact);
            }}
          />
          Group linked effects
          {shortcuts > 0 && (
            <small>
              · {shortcuts} {shortcuts === 1 ? 'shortcut' : 'shortcuts'} hidden
            </small>
          )}
        </label>
        {steps.some((s) => s.state === 'conditional') && (
          <small className="tc-dash-key">Conditional link</small>
        )}
        <div className="tc-actions">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Zoom out"
            disabled={zoom <= 0.7}
            onClick={() => setZoom((z) => +(z - 0.1).toFixed(1))}
          >
            <ZoomOut size={15} />
          </Button>
          <span aria-live="polite">{Math.round(zoom * 100)}%</span>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Zoom in"
            disabled={zoom >= 1.6}
            onClick={() => setZoom((z) => +(z + 0.1).toFixed(1))}
          >
            <ZoomIn size={15} />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Undo move"
            disabled={!history.length}
            onClick={() => {
              move(history.at(-1) ?? {});
              remember(history.slice(0, -1));
            }}
          >
            <Undo2 size={15} />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Recenter graph" onClick={reset}>
            <Maximize size={14} />
          </Button>
        </div>
      </div>
      <div
        className="tc-viewport"
        ref={ref}
        role="region"
        tabIndex={0}
        aria-label="Directed causal graph. Arrow keys move a node. Shift and an arrow follow a link or select a parallel branch."
      >
        <div className="tc-stage" style={{ width: W * zoom, height: H * zoom }}>
          <div
            style={{
              width: W,
              height: H,
              transform: 'scale(' + zoom + ')',
              transformOrigin: '0 0',
              position: 'absolute',
            }}
          >
            <svg width={W} height={H} aria-hidden="true">
              <defs>
                <marker
                  id={marker}
                  markerWidth="7"
                  markerHeight="7"
                  refX="6"
                  refY="3.5"
                  orient="auto"
                >
                  <path d="M0 0L7 3.5L0 7Z" fill="var(--accent)" />
                </marker>
              </defs>
              {groups.flatMap((child) =>
                child.parents.map((parent, k) => {
                  const origin = positions[parent],
                    end = positions[child.key];
                  const port = (k + 1) / (child.parents.length + 1);
                  const x = vertical ? origin.x + width / 2 : origin.x + width;
                  const y = vertical ? origin.y + height : origin.y + height / 2;
                  const dx = vertical ? end.x + width * port : end.x - 3;
                  const dy = vertical ? end.y - 3 : end.y + height * port;
                  const shift = Math.max(22, Math.abs(vertical ? dy - y : dx - x) / 2);
                  const path = vertical
                    ? 'M' +
                      x +
                      ' ' +
                      y +
                      ' C' +
                      x +
                      ' ' +
                      (y + shift) +
                      ', ' +
                      dx +
                      ' ' +
                      (dy - shift) +
                      ', ' +
                      dx +
                      ' ' +
                      dy
                    : 'M' +
                      x +
                      ' ' +
                      y +
                      ' C' +
                      (x + shift) +
                      ' ' +
                      y +
                      ', ' +
                      (dx - shift) +
                      ' ' +
                      dy +
                      ', ' +
                      dx +
                      ' ' +
                      dy;
                  const step = steps[child.members[0]];
                  const highlight =
                    child.members.includes(selected) ||
                    groups.find((g) => g.key === parent)?.members.includes(selected);
                  return (
                    <g key={parent + child.key} className={highlight ? 'is-active' : ''}>
                      <path
                        d={path}
                        strokeDasharray={step.state === 'conditional' ? '4 3' : undefined}
                        markerEnd={'url(#' + marker + ')'}
                      />
                      {(vertical ? dy - y > 44 : dx - x > 54) && (
                        <text
                          textAnchor="middle"
                          x={(x + dx) / 2}
                          y={(y + dy) / 2 + (vertical ? 3 : -6)}
                        >
                          {verb(step)}
                        </text>
                      )}
                    </g>
                  );
                }),
              )}
            </svg>
            {groups.map((node) => {
              const step = steps[node.members.at(-1)!];
              const entity = index.byId.get(step.rule.entity);
              const p = positions[node.key];
              return (
                <button
                  type="button"
                  key={node.key}
                  className="tc-node"
                  data-state={step.state}
                  aria-pressed={node.members.includes(selected)}
                  style={{ left: p.x, top: p.y, width, height }}
                  title={
                    step.rule.summary +
                    ' · Arrow keys move this node. Shift+arrow follows a link or changes branches.'
                  }
                  aria-label={
                    'Step ' +
                    (node.members[0] + 1) +
                    ' · ' +
                    (entity?.name ?? 'Missing source ' + step.rule.entity) +
                    ' · ' +
                    shortFact(step.rule.gives) +
                    ' · ' +
                    stateLabel[step.state]
                  }
                  onPointerDown={(e) => start(e, node.key)}
                  onPointerMove={pull}
                  onPointerUp={() => {
                    drag.current = null;
                  }}
                  onPointerCancel={() => {
                    drag.current = null;
                  }}
                  onKeyDown={(event) => {
                    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key))
                      return;
                    event.preventDefault();
                    if (event.shiftKey) {
                      const next = graphNeighbor(groups, positions, node.key, event.key, vertical);
                      if (next) {
                        onSelect(next.members.at(-1)!);
                        ref.current
                          ?.querySelectorAll<HTMLButtonElement>('.tc-node')
                          [groups.indexOf(next)]?.focus();
                      }
                      return;
                    }
                    push();
                    update(
                      node.key,
                      p.x + (event.key === 'ArrowLeft' ? -12 : event.key === 'ArrowRight' ? 12 : 0),
                      p.y + (event.key === 'ArrowUp' ? -12 : event.key === 'ArrowDown' ? 12 : 0),
                    );
                  }}
                  onClick={(event) => {
                    if (!moved.current || !event.detail) onSelect(node.members.at(-1)!);
                    moved.current = false;
                  }}
                >
                  <PieceArt entity={entity} />
                  <span>
                    <strong>{shortFact(step.rule.gives)}</strong>
                    <small>{entity?.name ?? 'Source unavailable'}</small>
                  </span>
                  <em>
                    {node.members.map((i) => i + 1).join(' · ')}{' '}
                    <span>{stateLabel[step.state]}</span>
                  </em>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Proof({
  concept,
  index,
  query,
  onPin,
  onExclude,
  onOpen,
  onRemove,
  onAssume,
  onSwap,
}: ProofProps) {
  const steps = concept.steps;
  const [selected, select] = useState(Math.max(0, steps.length - 1));
  const [view, setView] = useState<'graph' | 'list'>();
  const container = useRef<HTMLElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const observer = new ResizeObserver((entries) =>
      setNarrow(entries[0].contentRect.width <= 650),
    );
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const currentView = view ?? (narrow ? 'list' : 'graph');
  const step = steps[selected] ?? steps.at(-1);
  if (!step) return <p>No remaining rule dependencies.</p>;
  const { rule } = step;
  const entity = index.byId.get(rule.entity);
  const pinned = query.seeds.includes(rule.entity);
  const name = entity?.name ?? rule.entity;
  const dependencies = unique([...(rule.needs ?? []), ...step.missing]);
  return (
    <section
      ref={container}
      className="tc-proof"
      aria-label="Causal proof detail"
      data-view={view ?? 'auto'}
    >
      <header>
        <h3>How the pieces connect</h3>
        <div role="group" aria-label="Proof layout" className="tc-actions">
          <Button
            size="sm"
            variant="ghost"
            className="tc-graph-button"
            aria-pressed={currentView === 'graph'}
            onClick={() => setView('graph')}
          >
            <Network size={14} />
            Graph
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="tc-list-button"
            aria-pressed={currentView === 'list'}
            onClick={() => setView('list')}
          >
            <ListTree size={14} />
            Steps · {steps.length}
          </Button>
        </div>
      </header>
      <Graph steps={steps} index={index} selected={selected} onSelect={select} />
      <ol className="tc-step-list" aria-label="Proof steps">
        {steps.map((s, i) => (
          <li key={s.rule.id}>
            <button
              type="button"
              aria-current={step === s ? 'step' : undefined}
              onClick={() => select(i)}
            >
              <b>{i + 1}</b>
              <span>
                <strong>
                  {index.byId.get(s.rule.entity)?.name ?? 'Source unavailable · ' + s.rule.entity}
                </strong>
                <small>
                  {dependency(s, steps)} · {stateLabel[s.state]}
                </small>
                <span>{s.rule.summary}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="tc-step" aria-label="Selected step">
        <div className="tc-actions tc-jump" aria-label="Choose a step">
          <small>Step</small>
          {steps.map((s, i) => (
            <button
              type="button"
              key={s.rule.id}
              aria-label={'Inspect step ' + (i + 1) + ' · ' + shortFact(s.rule.gives)}
              aria-current={step === s ? 'step' : undefined}
              onClick={() => select(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <div className="tc-caption" aria-live="polite">
          <span data-state={step.state}>{stateLabel[step.state]}</span> · {name} ·{' '}
          {dependency(step, steps)}
        </div>
        <p className="tc-step-row">
          <strong>Effect</strong>
          <span>{rule.summary}</span>
        </p>
        {dependencies.length > 0 && (
          <ul className="tc-requirements">
            {dependencies.map((fact) => (
              <li key={fact}>
                <span>
                  {step.missing.includes(fact)
                    ? 'Needed'
                    : query.assume?.includes(fact)
                      ? 'Assumed'
                      : 'Input'}{' '}
                  · {factName(fact)}
                </span>
                {step.missing.includes(fact) && canAssumeFor(fact, query, index) && (
                  <Button size="xs" variant="outline" onClick={() => onAssume(fact)}>
                    Assume for this search
                  </Button>
                )}
                {!step.missing.includes(fact) && concept.facts.includes(fact) && (
                  <Check size={14} aria-label="Established" />
                )}
              </li>
            ))}
          </ul>
        )}
        {rule.any && <p>One of {rule.any.map(factName).join(' or ')}</p>}
        {rule.count && (
          <p className="tc-step-row">
            <strong>Route goal</strong>
            <span>
              Overlap at least {rule.count.min} different elemental ailments on one enemy.
            </span>
          </p>
        )}
        {rule.threshold && (
          <p>
            {factName(rule.threshold.key)} ≥ {rule.threshold.min}
          </p>
        )}
        {rule.forbids?.length ? <p>Excludes {rule.forbids.map(factName).join(', ')}</p> : null}
        {rule.costs?.map((cost) => (
          <p className="tc-step-row" key={cost}>
            <strong>Tradeoff</strong>
            <span>{cost}</span>
          </p>
        ))}
        {rule.gaps?.map((gap) => (
          <p className="tc-help" key={gap}>
            {rule.count ? gap.replace('The ailments must overlap on the same enemy. ', '') : gap}
          </p>
        ))}
        <details className="tc-provenance">
          <summary>Evidence and scope</summary>
          <blockquote>{rule.clause.text}</blockquote>
          {rule.count && <p>Eligible ailments · {rule.count.facts.map(shortFact).join(', ')}</p>}
          <p>
            {rule.mapping} · {rule.reason}
          </p>
          <p>
            {Object.entries(rule.scope ?? {})
              .filter(([, v]) => !!v)
              .map(([k, v]) => k + ' · ' + v)
              .join(' / ')}
          </p>
          <small>
            {entity?.artifact} · {rule.clause.id} · {rule.clause.refs.join(', ')} ·{' '}
            {rule.clause.statIds.join(', ')}
          </small>
          <p>{entity?.revision}</p>
        </details>
        <div className="tc-actions">
          <Button size="sm" variant="outline" onClick={() => onOpen(rule.entity)}>
            <BookOpen size={14} />
            Open reference
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onPin(rule.entity)}>
            <Pin size={14} />
            {pinned ? 'Unpin' : 'Pin'}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onSwap(rule.entity)}>
            <ArrowLeftRight size={14} />
            Swap
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onExclude(rule.entity)}>
            Exclude
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onRemove(rule.entity)}>
            What if removed?
          </Button>
        </div>
      </div>
    </section>
  );
}
