import { useEffect, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { CharacterIcon, Compass, SkillTreeIcon } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { useLab } from '../intelligence/lab';
import { loadPoe2TreeAssets, type Poe2SpriteLookup } from '../tree-assets';
import { resolveCard, type ResolvedCard } from './source-card-model';
import { cardHeight, cardWidth, type Board, type BoardEdge, type BoardNode, type Sources } from './types';
import { nextWalkthroughCard, walkthroughGraph, type WalkGraph } from './walkthrough-model';
import './walkthrough.css';

type Step = { id: string; from?: string; label?: string; jump?: boolean };
type Tour = { steps: Step[]; cursor: number; seen: string[] };

const newTour = (root?: string): Tour => ({ steps: root ? [{ id: root }] : [], cursor: 0, seen: root ? [root] : [] });
let passiveArtwork: Promise<Poe2SpriteLookup> | undefined;

function WalkthroughArt({ node, card, sprites }: { node: BoardNode; card: ResolvedCard; sprites?: Poe2SpriteLookup }) {
  if (node.kind === 'skill' || node.kind === 'support' || node.kind === 'unique' || node.kind === 'base') {
    return <Artwork className="canvas-walkthrough-art" name={card.title} src={card.art}
      kind={node.kind === 'skill' || node.kind === 'support' ? node.kind : 'item'}/>;
  }
  if (node.kind === 'passive' && typeof card.passive?.icon === 'string') {
    const type = card.passive.isKeystone ? 'keystone' : card.passive.isNotable ? 'notable' : 'normal';
    const sprite = sprites?.('skills', type + 'Active:' + card.passive.icon) ?? sprites?.('skills', 'normalActive:' + card.passive.icon);
    if (sprite) return <svg className="canvas-walkthrough-art canvas-walkthrough-passive" aria-hidden="true"
      viewBox={[sprite.rect.x, sprite.rect.y, sprite.rect.w, sprite.rect.h].join(' ')}>
      <image href={sprite.image.src} width={sprite.image.naturalWidth} height={sprite.image.naturalHeight}/>
    </svg>;
  }
  const Icon = node.kind === 'build' ? CharacterIcon : node.kind === 'passive' ? SkillTreeIcon : Compass;
  return <span className="canvas-walkthrough-art canvas-walkthrough-symbol" aria-hidden="true"><Icon size={44}/></span>;
}

function LocationMap({ board, graph, current, seen, onJump }: {
  board: Board; graph: WalkGraph; current: string; seen: Set<string>; onJump: (id: string) => void;
}) {
  const minX = Math.min(...board.nodes.map(node => node.x)) - 36;
  const minY = Math.min(...board.nodes.map(node => node.y)) - 36;
  const maxX = Math.max(...board.nodes.map(node => node.x + cardWidth)) + 36;
  const maxY = Math.max(...board.nodes.map(node => node.y + cardHeight)) + 36;
  const ordered = board.nodes.filter(node => node.id !== current);
  if (graph.nodes.has(current)) ordered.push(graph.nodes.get(current)!);
  return <div className="canvas-walkthrough-location">
    <h3>Board location</h3>
    <svg role="img" aria-label="Location of the current card in the board" viewBox={[minX, minY, maxX - minX, maxY - minY].join(' ')}>
      {board.edges.map((edge, index) => {
        const from = graph.nodes.get(edge.from), to = graph.nodes.get(edge.to);
        return from && to && <line key={index} x1={from.x + cardWidth / 2} y1={from.y + cardHeight / 2}
          x2={to.x + cardWidth / 2} y2={to.y + cardHeight / 2} vectorEffect="non-scaling-stroke"/>;
      })}
      {ordered.map(node => <rect key={node.id} x={node.x} y={node.y} width={cardWidth} height={cardHeight}
        rx={10} vectorEffect="non-scaling-stroke" data-current={node.id === current} data-seen={seen.has(node.id)}
        onClick={() => onJump(node.id)}><title>{node.title}</title></rect>)}
    </svg>
    <label>Jump to card
      <Select value={current} onChange={event => onJump(event.target.value)}>
        {graph.order.map(id => <option key={id} value={id}>{graph.nodes.get(id)?.title || id}</option>)}
      </Select>
    </label>
    <div className="canvas-walkthrough-map-key"><span>Current</span><span>Visited</span><span>Remaining</span></div>
  </div>;
}

export function Walkthrough({ board, data }: { board: Board; data: Sources }) {
  const lab = useLab();
  const graph = useMemo(() => walkthroughGraph(board), [board.nodes, board.edges]);
  const [open, setOpen] = useState(false);
  const [tour, setTour] = useState<Tour>(() => newTour(graph.root));
  const [sprites, setSprites] = useState<Poe2SpriteLookup>();
  const step = tour.steps[tour.cursor];
  const current = step && graph.nodes.get(step.id);
  const seen = useMemo(() => new Set(tour.seen), [tour.seen]);
  const card = current ? resolveCard(current, data, [...lab.entries, ...lab.checkpointEntries]) : undefined;
  const outgoing = current ? graph.outgoing.get(current.id) ?? [] : [];
  const suggestion = current ? nextWalkthroughCard(graph, current.id, seen) : undefined;
  useEffect(() => {
    if (!open || current?.kind !== 'passive' || sprites) return;
    let live = true;
    passiveArtwork ??= loadPoe2TreeAssets(['skills']);
    passiveArtwork.then(value => { if (live) setSprites(() => value); })
      .catch(() => { passiveArtwork = undefined; });
    return () => { live = false; };
  }, [open, current?.kind, sprites]);

  const go = (id: string, edge?: BoardEdge) => {
    if (!graph.nodes.has(id) || id === current?.id) return;
    setTour(previous => ({
      steps: [...previous.steps.slice(0, previous.cursor + 1).slice(-159), {
        id, from: current?.id, label: edge?.label, jump: !edge,
      }],
      cursor: Math.min(previous.cursor + 1, 159),
      seen: previous.seen.includes(id) ? previous.seen : [...previous.seen, id],
    }));
  };
  const previous = () => setTour(value => ({ ...value, cursor: Math.max(0, value.cursor - 1) }));
  const next = () => {
    if (tour.cursor + 1 < tour.steps.length) setTour(value => ({ ...value, cursor: value.cursor + 1 }));
    else if (suggestion) go(suggestion.id, suggestion.edge);
  };
  const hasNext = tour.cursor + 1 < tour.steps.length || !!suggestion;
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [role=listbox], [role=option]')) return;
    if (event.key === 'ArrowLeft') previous();
    else if (event.key === 'ArrowRight') next();
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return <Dialog open={open} onOpenChange={value => { setOpen(value); if (value) setTour(newTour(graph.root)); }}>
    <DialogTrigger asChild><Button size="sm" variant="outline" disabled={!graph.root}>Present</Button></DialogTrigger>
    <DialogContent className="canvas-walkthrough-dialog" onKeyDown={keys}>
      <DialogHeader className="canvas-walkthrough-header">
        <div><DialogTitle>{board.title || 'Canvas presentation'}</DialogTitle>
          <DialogDescription>Follow the board connections or choose another idea.</DialogDescription></div>
        <div className="canvas-walkthrough-progress">
          <span role="status">{seen.size} / {graph.nodes.size} cards visited</span>
          <progress value={seen.size} max={Math.max(1, graph.nodes.size)}/>
        </div>
      </DialogHeader>
      {current && card && step ? <>
        <div className="canvas-walkthrough-body">
          <article className="canvas-walkthrough-stage" aria-label={'Presenting ' + card.title} data-kind={current.kind}>
            {step.from && <div className="canvas-walkthrough-from">
              {step.jump ? 'Jumped from ' : 'Connected from '}{graph.nodes.get(step.from)?.title ?? step.from}
              {!step.jump && <span>{step.label || 'Unlabeled connection'}</span>}
            </div>}
            <header>
              <WalkthroughArt node={current} card={card} sprites={sprites}/>
              <div><span className="canvas-walkthrough-category">{card.category}</span><h2>{card.title}</h2></div>
            </header>
            {card.detail && <p className="canvas-walkthrough-detail">{card.detail}</p>}
            {card.unavailable && <p role="note">This local source is unavailable in the current reference data.</p>}
            {current.note && current.kind !== 'note' && <div className="canvas-walkthrough-note"><h3>Board note</h3><p>{current.note}</p></div>}
            <section className="canvas-walkthrough-branches" aria-label="Outgoing connections">
              <h3>{outgoing.length ? 'Choose a connection' : 'No outgoing connections'}</h3>
              {outgoing.length ? <div className="canvas-walkthrough-branch-grid">
                {outgoing.map((edge, index) => <button type="button" key={index}
                  disabled={edge.to === current.id} onClick={() => go(edge.to, edge)}>
                  <small>{edge.label || 'Unlabeled connection'}</small>
                  <strong>{graph.nodes.get(edge.to)?.title || edge.to}</strong>
                  <span>{edge.to === current.id ? 'Current card' : seen.has(edge.to) ? 'Revisit card' : 'Open card'} →</span>
                </button>)}
              </div> : <p>{suggestion ? 'Continue to another unexplored idea when you are ready.' : 'You can revisit any card using the location map.'}</p>}
            </section>
          </article>
          <LocationMap board={board} graph={graph} current={current.id} seen={seen} onJump={id => go(id)}/>
        </div>
        <footer className="canvas-walkthrough-footer">
          <Button variant="outline" onClick={() => setTour(newTour(graph.root))}>Restart tour</Button>
          <span>{!hasNext && seen.size === graph.nodes.size ? 'All cards visited' : suggestion && !suggestion.edge && tour.cursor + 1 >= tour.steps.length ? 'Next continues to another unexplored card.' : ''}</span>
          <Button variant="outline" disabled={tour.cursor === 0} onClick={previous}>Previous</Button>
          <Button disabled={!hasNext} onClick={next}>Next</Button>
        </footer>
      </> : <p>No cards to present.</p>}
    </DialogContent>
  </Dialog>;
}
