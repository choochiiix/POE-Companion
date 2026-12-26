import { Button } from '@/components/ui/button';
import { Layers, Move } from '@/components/ui/icons';
import type { Board } from './types';
import { layoutSelection, type Alignment, type Positions } from './selection-layout';
import './selection-layout.css';

const alignments: { action: Alignment; label: string }[] = [
  { action: 'left', label: 'Left' }, { action: 'center-x', label: 'Center X' }, { action: 'right', label: 'Right' },
  { action: 'top', label: 'Top' }, { action: 'center-y', label: 'Center Y' }, { action: 'bottom', label: 'Bottom' },
];
export function SelectionTools({ board, ids, onApply, onClear }: {
  board: Board; ids: string[]; onApply: (positions: Positions) => void; onClear: () => void;
}) {
  const nodes = board.nodes.filter(node => ids.includes(node.id));
  return <section className="canvas-selection-tools" aria-label="Selected cards layout">
    <header><Layers size={17} aria-hidden="true" /><div><h3>{nodes.length} selected</h3><p>Drag or use arrow keys to move together.</p></div></header>
    <div className="canvas-layout-block"><h4>Align</h4>
      <div className="canvas-layout-buttons">
        {alignments.map(row => <Button key={row.action} title={'Align ' + row.label.toLowerCase()} variant="outline" size="sm" onClick={() => onApply(layoutSelection(board.nodes, ids, row.action))}>{row.label}</Button>)}
      </div>
    </div>
    <div className="canvas-layout-block"><h4>Space evenly</h4>
      <div className="canvas-layout-buttons canvas-distribute-buttons">
        <Button variant="outline" size="sm" disabled={nodes.length < 3} onClick={() => onApply(layoutSelection(board.nodes, ids, 'distribute-x'))}>Horizontal</Button>
        <Button variant="outline" size="sm" disabled={nodes.length < 3} onClick={() => onApply(layoutSelection(board.nodes, ids, 'distribute-y'))}>Vertical</Button>
      </div>
      {nodes.length < 3 && <p>Select 3+ cards to space evenly.</p>}
    </div>
    <details className="canvas-layout-selected-details">
      <summary>Selected cards <span>{nodes.length}</span></summary>
      <ul className="canvas-layout-selected">{nodes.map(node => <li key={node.id}><span>{node.kind}</span><strong>{node.title}</strong></li>)}</ul>
    </details>
    <div className="canvas-layout-note"><Move size={14} aria-hidden="true" /><p>Layout edits can be undone together.</p></div>
    <Button variant="ghost" size="sm" onClick={onClear}>Clear selection</Button>
  </section>;
}

export function CanvasControlsHelp() {
  return <details className="canvas-keyboard-help">
    <summary>Controls</summary>
    <div>
      <p><strong>Shift + click</strong> Add or remove a card from selection.</p>
      <p><strong>Shift + drag background</strong> Select cards in a marquee.</p>
      <p><strong>Ctrl / Cmd + A</strong> Select every card while the board is focused.</p>
      <p><strong>Drag selected card</strong> Move the group together.</p>
      <p><strong>Arrow keys</strong> Nudge selection, or pan with nothing selected. Shift for a larger step.</p>
      <p><strong>+ / − / 0</strong> Zoom in, zoom out, fit board.</p>
      <p><strong>Ctrl / Cmd + Z</strong> Undo. Add Shift to redo.</p>
      <p><strong>Escape</strong> Clear selection and cancel linking.</p>
    </div>
  </details>;
}
