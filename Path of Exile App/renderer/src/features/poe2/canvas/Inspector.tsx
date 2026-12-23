import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ArrowRight, CloseIcon, Link2, NotebookPen, Trash2 } from '@/components/ui/icons';
import type { Board, BoardEdge, BoardNode, Sources } from './types';
import { validateBoard } from './storage';
import { SourceInspector } from './SourceCard';
import { Evidence } from './Evidence.tsx';
import { sendToNotes } from '../notes/send';
import './inspector.css';

type Props = {
  board: Board;
  data: Sources;
  selection: string | BoardEdge;
  onSelect: (value: string | BoardEdge | undefined) => void;
  onLink: (id: string) => void;
  onChange: (next: Board) => void;
};
type Shared = Omit<Props, 'selection'>;

const sameEdge = (left: BoardEdge, right: BoardEdge) => left.from === right.from && left.to === right.to;

function NodeEditor({ board, data, node, onSelect, onLink, onChange }: Shared & { node: BoardNode }) {
  const [title, setTitle] = useState(node.title);
  const [note, setNote] = useState(node.note ?? '');
  const [error, setError] = useState('');
  const related = board.edges.filter(edge => edge.from === node.id || edge.to === node.id);
  const changes = (node.kind === 'note' && node.title !== title.trim()) || (node.note ?? '') !== note;
  const valid = node.kind !== 'note' || title.trim().length > 0;

  function save() {
    try {
      onChange(validateBoard({ ...board, nodes: board.nodes.map(row => row.id === node.id
        ? { ...row, ...(node.kind === 'note' ? { title: title.trim() } : {}), note } : row) }));
      setError('');
    } catch (error) { setError(error instanceof Error ? error.message : String(error)); }
  }
  function remove() {
    onChange({ ...board, nodes: board.nodes.filter(row => row.id !== node.id),
      edges: board.edges.filter(edge => edge.from !== node.id && edge.to !== node.id) });
    onSelect(undefined);
  }

  return <>
    <div className="canvas-inspector-edit">
      {node.kind !== 'note' && <small className="canvas-inspector-source-kind">{node.kind}</small>}
      {node.kind === 'note' ? <label>Note title<Input value={title} maxLength={200} aria-invalid={!valid}
        onChange={event => setTitle(event.target.value)}/></label> : <h3>{node.title}</h3>}
      <label>{node.kind === 'note' ? 'Note' : 'Card annotation'}
        <textarea value={note} maxLength={1000} rows={4} placeholder="Record a question, idea, or build assumption…"
          onChange={event => setNote(event.target.value)}/>
      </label>
      <div className="canvas-inspector-save"><small>{note.length}/1000 · {changes ? 'Unsaved changes' : 'Saved'}</small>
        <Button size="sm" disabled={!valid || !changes} onClick={save}>Save</Button></div>
      {error && <p role="alert" className="canvas-inspector-error">{error}</p>}
    </div>
    <section className="canvas-inspector-connections">
      <div className="canvas-inspector-section-title"><h3>Connections <small>{related.length}</small></h3>
        <Button size="sm" variant="outline" onClick={() => onLink(node.id)}><Link2 size={14}/> Link</Button></div>
      {!related.length ? <p>No connections. Choose Link to connect this card to another.</p> : <div className="canvas-inspector-link-list">
        {related.map(edge => {
          const outgoing = edge.from === node.id;
          const other = board.nodes.find(row => row.id === (outgoing ? edge.to : edge.from));
          if (!other) return null;
          return <button type="button" key={JSON.stringify([edge.from, edge.to])} onClick={() => onSelect(edge)}>
            <span><small>{outgoing ? 'To' : 'From'} · {other.kind}</small><strong>{other.title}</strong>
              {edge.label && <small>{edge.label}</small>}</span>
            <ArrowRight size={15} aria-hidden="true"/>
          </button>;
        })}
      </div>}
    </section>
    {node.kind !== 'note' && <>
      <SourceInspector node={{ ...node, note: undefined }} data={data}/>
      <Button size="sm" variant="outline" onClick={()=>sendToNotes({kind:node.kind,sourceId:node.sourceId,title:node.title},note.trim()||undefined)}>
        <NotebookPen size={14}/> Add to Notes
      </Button>
    </>}
    <footer className="canvas-inspector-remove">
      <Button size="sm" variant="destructive" onClick={remove}><Trash2 size={14}/> Remove card{related.length > 0 ? ' and links' : ''}</Button>
    </footer>
  </>;
}

function EdgeEditor({ board, data, edge, onSelect, onChange }: Shared & { edge: BoardEdge }) {
  const [label, setLabel] = useState(edge.label ?? '');
  const [error, setError] = useState('');
  const from = board.nodes.find(node => node.id === edge.from);
  const to = board.nodes.find(node => node.id === edge.to);
  if (!from || !to) return <p role="status">The connection source or destination is missing.</p>;

  function save() {
    try {
      const next = validateBoard({ ...board, edges: board.edges.map(row => sameEdge(row, edge) ? { ...row, label: label.trim() } : row) });
      onChange(next);
      const updated = next.edges.find(row => sameEdge(row, edge));
      if (updated) onSelect(updated);
      setError('');
    } catch (error) { setError(error instanceof Error ? error.message : String(error)); }
  }
  function remove() {
    onChange({ ...board, edges: board.edges.filter(row => !sameEdge(row, edge)) });
    onSelect(undefined);
  }

  return <>
    <div className="canvas-inspector-endpoints">
      {[from, to].map((node, index) => <button key={node.id} type="button" onClick={() => onSelect(node.id)}>
        <span><small>{index ? 'To' : 'From'} · {node.kind}</small><strong>{node.title}</strong></span>
        <ArrowRight size={15} aria-hidden="true"/>
      </button>)}
    </div>
    <div className="canvas-inspector-edit">
      <label>Connection label<Input maxLength={120} value={label} placeholder="Describe this relationship…" onChange={event => setLabel(event.target.value)}/></label>
      <div className="canvas-inspector-save"><small>{label.length}/120 · {label.trim() === (edge.label ?? '') ? 'Saved' : 'Unsaved changes'}</small>
        <Button size="sm" disabled={label.trim() === (edge.label ?? '')} onClick={save}>Save</Button></div>
      {error && <p role="alert" className="canvas-inspector-error">{error}</p>}
    </div>
    <Evidence from={from} to={to} data={data}/>
    <footer className="canvas-inspector-remove">
      <Button size="sm" variant="destructive" onClick={remove}><Trash2 size={14}/> Remove connection</Button>
    </footer>
  </>;
}

export function Inspector({ board, data, selection, onSelect, onLink, onChange }: Props) {
  const shared = { board, data, onSelect, onLink, onChange };
  const node = typeof selection === 'string' ? board.nodes.find(row => row.id === selection) : undefined;
  const edge = typeof selection !== 'string' ? board.edges.find(row => sameEdge(row, selection)) : undefined;
  return <section className="canvas-inspector" aria-label={edge ? 'Connection inspector' : 'Card inspector'}>
    <header className="canvas-inspector-header"><h2>{edge ? 'Connection' : 'Card details'}</h2>
      <Button variant="ghost" size="icon-sm" onClick={() => onSelect(undefined)} aria-label="Close inspector"><CloseIcon size={17}/></Button>
    </header>
    {node ? <NodeEditor key={JSON.stringify([node.id, node.title, node.note])} {...shared} node={node}/> :
      edge ? <EdgeEditor key={JSON.stringify([edge.from, edge.to, edge.label])} {...shared} edge={edge}/> :
        <p role="status">The selected card or connection is no longer on this board.</p>}
  </section>;
}
