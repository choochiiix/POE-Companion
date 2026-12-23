import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Waypoints } from '@/components/ui/icons';
import { cardHeight, cardWidth, maxCards, maxEdges, type Diagram, type Sources } from '../canvas/types';
import { sendDiagram } from '../canvas/send';
import type { Note } from './types';
import { mapNote } from './to-canvas-model';
import './to-canvas.css';

type Props = { note: Note; data: Sources };

const truncate = (value: string, size: number) => value.length > size ? value.slice(0, size).replace(/[\ud800-\udbff]$/, '') + '…' : value;

function DiagramPreview({ diagram }: { diagram: Diagram }) {
  const [nodes, edges] = [diagram.nodes, diagram.edges];
  const index = new Map(nodes.map(node => [node.id, node]));
  const width = Math.max(cardWidth, ...nodes.map(node => node.x + cardWidth)) + 32;
  const height = Math.max(cardHeight, ...nodes.map(node => node.y + cardHeight)) + 32;
  return <div className="note-map-preview" role="img" aria-label={'Preview showing ' + nodes.length + ' cards and ' + edges.length + ' connections'}>
    <svg viewBox={[-16, -16, width, height].join(' ')} aria-hidden="true">
      <defs><pattern id="note-map-dots" width="32" height="32" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1.7" fill="var(--line)"/></pattern></defs>
      <rect x={-16} y={-16} width={width} height={height} fill="url(#note-map-dots)"/>
      {edges.map((edge, i) => {
        const from = index.get(edge.from), to = index.get(edge.to);
        if (!from || !to) return null;
        const hub = edge.from === 'note-hub';
        return <path key={i}
          d={hub ? 'M ' + (from.x + cardWidth / 2) + ' ' + (from.y + cardHeight) +
            ' C ' + (from.x + cardWidth / 2) + ' ' + (to.y - 44) + ', ' + (to.x + cardWidth / 2) + ' ' + (to.y - 44) + ', ' + (to.x + cardWidth / 2) + ' ' + to.y
            : 'M ' + (from.x + cardWidth / 2) + ' ' + (from.y + cardHeight / 2) + ' L ' + (to.x + cardWidth / 2) + ' ' + (to.y + cardHeight / 2)}
          className={hub ? 'note-map-hub-edge' : 'note-map-line-edge'} fill="none"/>;
      })}
      {nodes.map(node => <g key={node.id} className="note-map-graph-card" data-kind={node.kind} data-hub={node.id === 'note-hub'} transform={'translate(' + node.x + ' ' + node.y + ')'}>
        <rect width={cardWidth} height={cardHeight} rx="8" className="note-map-card-face"/>
        <rect width="5" height={cardHeight} rx="3" className="note-map-card-accent"/>
        <text x="15" y="28" className="note-map-card-kind">{node.id === 'note-hub' ? 'Note map' : node.kind}</text>
        <text x="15" y="53" className="note-map-card-title">{truncate(node.title, 19)}</text>
        {!!node.note && <text x="15" y="76" className="note-map-card-detail">{truncate(node.note.split('\n')[0], 25)}</text>}
        <title>{node.title}</title>
      </g>)}
    </svg>
  </div>;
}

export function ToCanvas({ note, data }: Props) {
  const [open, setOpen] = useState(false);
  const [connectSameLine, setConnectSameLine] = useState(true);
  const [includeExcerpt, setIncludeExcerpt] = useState(false);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const plan = useMemo(() => open ? mapNote(note, data, { connectSameLine, includeExcerpt }) : undefined,
    [open, note, data, connectSameLine, includeExcerpt]);

  function openPreview() {
    setTitle(('Note map · ' + (note.title.trim() || 'Untitled note')).slice(0, 200).replace(/[\ud800-\udbff]$/, ''));
    setConnectSameLine(true);
    setIncludeExcerpt(false);
    setError('');
    setOpen(true);
  }

  function create() {
    if (!plan || !title.trim()) return;
    try {
      sendDiagram(plan.diagram, title.trim());
      setOpen(false);
    } catch (error) { setError(String(error)); }
  }

  return <>
    <Button size="sm" variant="outline" onClick={openPreview}><Waypoints size={15} aria-hidden="true"/>Map note</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="note-map-dialog">
        <DialogHeader>
          <DialogTitle>Map note to Canvas</DialogTitle>
          <DialogDescription>Build a new reference diagram from the exact links and tags in this note.</DialogDescription>
        </DialogHeader>
        {plan && <div className="note-map-body">
          <label className="note-map-name">Board name<Input maxLength={200} value={title} onChange={event => setTitle(event.target.value)}/></label>
          <div className="note-map-counts">
            <div><small>References</small><strong>{plan.references}</strong></div>
            <div><small>Tags</small><strong>{plan.tags}</strong></div>
            <div><small>Cards</small><strong>{plan.diagram.nodes.length}/{maxCards}</strong></div>
            <div><small>Connections</small><strong>{plan.diagram.edges.length}/{maxEdges}</strong></div>
          </div>
          <DiagramPreview diagram={plan.diagram}/>
          <div className="note-map-legend"><span>Reference or tag</span><span>Same line</span></div>
          <div className="note-map-options">
            <label><input type="checkbox" checked={connectSameLine} onChange={event => setConnectSameLine(event.target.checked)}/><span>Link references appearing on the same line<small>Shows textual proximity in the note.</small></span></label>
            <label><input type="checkbox" checked={includeExcerpt} onChange={event => setIncludeExcerpt(event.target.checked)}/><span>Include first 320 note characters in the hub<small>This copies that excerpt onto the new board.</small></span></label>
          </div>
          {!!plan.missing && <p className="note-map-warning">{plan.missing} linked sources are missing from the current snapshot. Their exact reference IDs remain on the map.</p>}
          {!!plan.omittedCards && <p className="note-map-warning">{plan.omittedCards} additional distinct references exceed the board card limit.</p>}
          {!!plan.omittedConnections && <p className="note-map-warning">{plan.omittedConnections} same-line connections exceed the board edge limit.</p>}
          {!plan.references && !plan.tags && <p className="note-map-warning">This note has no resolved links or tags. The diagram contains only its hub.</p>}
        </div>}
        {error && <p className="note-map-warning" role="alert">{error}</p>}
        <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={create} disabled={!title.trim() || !plan}>Create new board</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
