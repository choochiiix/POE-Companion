import { useEffect, useRef, useState } from 'react';
import { ActionMenu } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ArrowDownToLine, ArrowUpFromLine, Check, CloseIcon, Dices, Layers, LayoutGrid, Link2, Pencil,
  MousePointer2, Plus, Redo2, StickyNote, Trash2, Undo2, Workflow } from '@/components/ui/icons';
import { downloadText } from '../ForeignTransfer';
import { useLab } from '../intelligence/lab';
import type { Props } from '../platform';
import { loadPoe2ReferenceData } from '../theory-data';
import { withDictionary } from '../compendium/library-model';
import { useTool } from '../tools';
import { arrange } from './layout';
import { openSpace } from './geometry';
import { parseBoard, serializeBoard } from './storage';
import { takeCard, takeDiagram } from './send';
import { diagramFromBuild } from './from-build';
import { useBoards } from './useBoards';
import { Inspector } from './Inspector';
import { Library } from './Library';
import { Materialize } from './Materialize';
import { Walkthrough } from './Walkthrough';
import { Expand } from './Expand';
import { Draft } from './Draft.tsx';
import { Stage, type Selection, type StageApi } from './Stage';
import { applyPositions, layoutSelection, selectedEdge, selectionIds, selectCards, type Positions } from './selection-layout';
import { CanvasControlsHelp, SelectionTools } from './SelectionTools';
import { maxCards, maxEdges, type Board, type CardRef, type Diagram, type Sources } from './types';
import './canvas.css';

const blank = (): Diagram => ({ nodes: [], edges: [] });

function Manage({ shelf, onNew }: { shelf: ReturnType<typeof useBoards>; onNew: (diagram: Diagram, title: string) => boolean }) {
  const [open, show] = useState(false);
  const [confirm, prompt] = useState(false);
  const { board } = shelf;
  const [title, rename] = useState(board.title);
  const [error, fail] = useState('');
  const file = useRef<HTMLInputElement>(null);
  async function load(value: File) {
    try {
      if (value.size > 2 * 1024 * 1024) throw Error('Choose a board file up to 2 MB.');
      const imported = parseBoard(await value.text());
      if (onNew(imported, imported.title)) show(false);
      else fail('Could not add this board. Check the board limit.');
    } catch (reason) { fail(String(reason)); }
  }
  return <Dialog open={open} onOpenChange={value => { show(value); rename(board.title); prompt(false); fail(''); }}>
    <DialogTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Manage board" title="Rename, export or import a board"><Pencil size={15}/></Button></DialogTrigger>
    <DialogContent className="canvas-manage">
      <DialogTitle>Manage board</DialogTitle>
      <DialogDescription>{shelf.boards.length} of 16 boards · {board.nodes.length} cards · {board.edges.length} links</DialogDescription>
      <form onSubmit={e => {
        e.preventDefault();
        if (title.trim()) { shelf.edit({ ...board, title: title.trim() }); show(false); }
      }}>
        <label>Board name<Input value={title} maxLength={200} onChange={e => rename(e.target.value)}/></label>
        <Button type="submit" disabled={!title.trim()}>Rename</Button>
      </form>
      <p>Board files include card titles, source references, positions, links and notes. Build cards refer to local builds. They do not include character saves.</p>
      <div>
        <Button variant="outline" onClick={() => downloadText('companion-board.json', serializeBoard(board))}><ArrowDownToLine size={15}/> Export board</Button>
        <Button variant="outline" onClick={() => file.current?.click()}><ArrowUpFromLine size={15}/> Import copy</Button>
        <input ref={file} type="file" hidden accept=".json,application/json" onChange={e => {
          const first = e.target.files?.[0]; if (first) void load(first); e.target.value = '';
        }}/>
        <Button variant="outline" onClick={() => { if (onNew(board, board.title + ' · Copy')) show(false); else fail('The board limit has been reached.'); }}>Duplicate</Button>
      </div>
      {shelf.boards.length > 1 && <Button variant="ghost" onClick={() => {
        if (confirm) { shelf.remove(); show(false); } else prompt(true);
      }}><Trash2 size={14}/>{confirm ? 'Confirm removal of this board' : 'Remove board'}</Button>}
      {error && <p role="alert">{error}</p>}
    </DialogContent>
  </Dialog>;
}

function Editor({ data, active }: { data: Sources; active: boolean }) {
  const lab = useLab();
  const shelf = useBoards(data);
  const { board, edit, tell } = shelf;
  const [selection, select] = useState<Selection>();
  const [linking, link] = useState('');
  const [draft, setDraft] = useState(false);
  const [marqueeMode, setMarqueeMode] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(false);
  const api = useRef<StageApi>(null);
  const selected = typeof selection === 'string' ? board.nodes.find(row => row.id === selection) : undefined;
  const selectedIds = selectionIds(selection).filter(id => board.nodes.some(node => node.id === id));
  const multiple = selectedIds.length > 1;
  const pending = board.nodes.find(row => row.id === linking);
  const chosenEdge = selectedEdge(selection);
  const edge = chosenEdge ? board.edges.find(row => row.from === chosenEdge.from && row.to === chosenEdge.to) : undefined;
  const current = lab.entries.find(entry => entry.id === lab.id)!;

  function clear() { select(undefined); link(''); setMarqueeMode(false); tell(''); }
  function create(diagram: Diagram, title: string) {
    const success = shelf.create(diagram, title);
    if (success) { clear(); setDraft(false); }
    return success;
  }
  function change(next: Board) { edit(next); }
  function commitPositions(positions: Positions) {
    const next = applyPositions(board, positions);
    if (next !== board) edit(next);
  }
  function add(cards: CardRef[], from?: string) {
    if (board.nodes.length + cards.length > maxCards || from && board.edges.length + cards.length > maxEdges) {
      tell('A board holds up to 80 cards and 160 links. Make a new board to explore more.'); return;
    }
    const next: Board = { ...board, nodes: [...board.nodes], edges: [...board.edges] };
    const origin = next.nodes.find(row => row.id === from);
    const anchor = origin ? { x: origin.x + 395, y: origin.y + 49 } : api.current?.center() ?? { x: 0, y: 0 };
    for (const card of cards) {
      const node = { ...card, id: crypto.randomUUID(), ...openSpace(next, anchor) };
      next.nodes.push(node);
      if (from) next.edges.push({ from, to: node.id });
    }
    edit(next);
    link('');
    const added = next.nodes.at(-1);
    if (added) select(added.id);
    if (added && cards.length === 1) api.current?.focus(added);
    else api.current?.fit(next);
  }
  function pick(value: Selection) {
    if (typeof value === 'string' && pending) {
      link('');
      if (value === pending.id) { select(value); return; }
      const existing = board.edges.find(row => row.from === pending.id && row.to === value ||
        row.from === value && row.to === pending.id);
      if (existing) { select(existing); return; }
      if (board.edges.length >= maxEdges) { tell('This board already has 160 links.'); return; }
      const connection = { from: pending.id, to: value };
      edit({ ...board, edges: [...board.edges, connection] });
      select(connection);
      return;
    }
    link(''); select(value);
  }
  function startLink(id: string) {
    if (linking) { pick(id); return; }
    select(undefined); link(id); setMarqueeMode(false);
  }
  function navigate(forward: boolean) {
    link(''); tell('');
    if (forward) shelf.redo(); else shelf.undo();
  }
  function mapActiveBuild() {
    if (!create(arrange(diagramFromBuild(current, data)), current.name + ' · Map'))
      tell('Cannot create the map. Check the board limit.');
  }
  function startDraft() { clear(); setDraft(true); }
  useTool('draft', () => { setDraft(true); clear(); }, active);
  useTool('canvas', () => {
    setDraft(false);
    const next = takeDiagram();
    if (next) {
      if (!create(next.diagram, next.title)) tell('Cannot create the new map. Check the board limit.');
      return;
    }
    const card = takeCard();
    if (card) add([card]);
  }, active);
  useEffect(() => { select(undefined); link(''); setMarqueeMode(false); }, [board.id]);
  useEffect(() => {
    if (selectionIds(selection).length !== selectedIds.length) select(selectCards(selectedIds));
    if (chosenEdge && !edge) select(undefined);
  }, [board.nodes, board.edges, selection]);

  return <section className="idea-canvas" onKeyDown={event => {
    if (!active || (event.target as HTMLElement).closest('input, select, textarea, [role=dialog], [contenteditable]')) return;
    if (event.key === 'Escape') clear();
    if (!draft && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault(); event.stopPropagation(); navigate(event.shiftKey);
    }
  }}>
    <header className="canvas-title">
      <h1>Canvas</h1>
      {!draft && <>
        <SpringSelect aria-label="Open board" value={board.id} onChange={e => { clear(); shelf.select(e.target.value); }}>
          {shelf.boards.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
        </SpringSelect>
        <Manage shelf={shelf} onNew={create}/>
        <span className="canvas-grow"/>
        <ActionMenu label="New board" actions={[
          { label: 'Blank board', icon: <Plus size={16}/>, onSelect: () => create(blank(), 'Board ' + (shelf.boards.length + 1)) },
          { label: 'Map active build', description: current.name, icon: <Workflow size={16}/>, onSelect: mapActiveBuild },
          { label: 'Wild Draft', description: 'Start from a random combination', icon: <Dices size={16}/>, onSelect: startDraft },
        ]}/>
      </>}
    </header>
    {(shelf.warning || data.issues.length > 0) && <p role="alert">{shelf.warning} {data.issues.join(' ')}</p>}
    {shelf.notice && <div role="status" className="canvas-notice">{shelf.notice}<Button size="icon-sm" variant="ghost" onClick={() => tell('')} aria-label="Dismiss"><CloseIcon size={15}/></Button></div>}
    {draft ? <Draft data={data} onDeal={(diagram, title) => create(arrange(diagram), title)} onClose={() => setDraft(false)}/> :
      <div className="canvas-workspace">
        <div className="canvas-bar">
          <Library data={data} onAdd={card => add([card])}/>
          <Button variant="ghost" size="sm" onClick={() => add([{ kind:'note', sourceId:'', title:'New note' }])}><StickyNote size={15}/> Note</Button>
          <Button variant="ghost" size="sm" onClick={() => {
            const next = { ...board, ...arrange(board) };
            edit(next); api.current?.fit(next);
          }} disabled={board.nodes.length < 2}><LayoutGrid size={15}/> Arrange</Button>
          <span className="canvas-divider"/>
          <Button variant={marqueeMode ? 'secondary' : 'ghost'} size="sm" aria-pressed={marqueeMode} title="Select cards by dragging a box"
            onClick={() => { setMarqueeMode(value => !value); link(''); }}><MousePointer2 size={14}/> Marquee</Button>
          <Button variant={snapEnabled ? 'secondary' : 'ghost'} size="sm" aria-pressed={snapEnabled} title="Snap card and group movement to the grid"
            onClick={() => setSnapEnabled(value => !value)}>Snap {snapEnabled ? 'on' : 'off'}</Button>
          {multiple && <span className="canvas-selection-count" role="status">{selectedIds.length} selected</span>}
          <span className="canvas-divider"/>
          <Button variant="ghost" size="icon-sm" title="Undo board edit" aria-label="Undo board edit" disabled={!shelf.canUndo} onClick={() => navigate(false)}><Undo2 size={15}/></Button>
          <Button variant="ghost" size="icon-sm" title="Redo board edit" aria-label="Redo board edit" disabled={!shelf.canRedo} onClick={() => navigate(true)}><Redo2 size={15}/></Button>
          <span className="canvas-grow"/>
          <Walkthrough board={board} data={data}/>
          <Materialize diagram={board} data={data}/>
        </div>
        <div className="canvas-room">
          <Stage ref={api} key={board.id} board={board} data={data} selection={selection} linking={linking} onLink={startLink}
            marqueeMode={marqueeMode} snapEnabled={snapEnabled} onMove={commitPositions} onSelect={pick}
            onSelectionAction={action => commitPositions(layoutSelection(board.nodes, selectedIds, action))}
            onClearSelection={clear}
            onEmptyAddNote={() => add([{ kind:'note', sourceId:'', title:'New note' }])}
            onEmptyMapBuild={mapActiveBuild} onEmptyDraft={startDraft}/>
          {multiple && <aside className="canvas-rail"><SelectionTools board={board} ids={selectedIds} onApply={commitPositions} onClear={clear}/></aside>}
          {(selected || edge) && <aside className="canvas-rail">
            {selected && <Expand node={selected} data={data} board={board} onAdd={cards => add(cards, selected.id)}/>}
            <Inspector board={board} data={data} selection={(selected?.id ?? edge)!} onLink={startLink} onChange={change}
              onSelect={value => {
                pick(value);
                const node = board.nodes.find(row => row.id === value);
                if (node) api.current?.focus(node);
              }}/>
          </aside>}
          {pending && <div className="canvas-prompt" role="status"><Link2 size={15}/> Choose a second card to link with {pending.title}
            <Button size="icon-sm" variant="ghost" aria-label="Cancel link" onClick={clear}><CloseIcon size={14}/></Button>
          </div>}
        </div>
        <footer className="canvas-help">
          <span><Layers size={14}/>{board.nodes.length} cards · {board.edges.length} links</span>
          <span>Drag to move · Shift-click or Shift-drag to select</span>
          <CanvasControlsHelp/>
          {!shelf.warning && <span><Check size={14}/> Local board</span>}
        </footer>
      </div>}
  </section>;
}

export default function Canvas({ active }: Props) {
  const [data, set] = useState<Sources>();
  const [error, fail] = useState('');
  const [version, retry] = useState(0);
  useEffect(() => {
    let live = true;
    loadPoe2ReferenceData().then(source => {
      if (live) set(withDictionary(source));
    }).catch(reason => { if (live) fail(String(reason)); });
    return () => { live = false; };
  }, [version]);
  if (error) return <div role="alert">{error}<Button onClick={() => { fail(''); retry(value => value + 1); }}>Retry</Button></div>;
  return data ? <Editor data={data} active={active}/> : <p role="status">Opening Canvas…</p>;
}
