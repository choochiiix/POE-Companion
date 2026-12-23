import { useRef, useState } from 'react';
import { arrange } from './layout';
import { deal, diagramFromDeal } from './draft.ts';
import { maxBoards, type Board, type Diagram, type Sources } from './types';
import { readBoards, saveBoards, validateBoard } from './storage';

type Shelf = { boards: Board[]; activeId: string };
type History = { present: Shelf; past: Shelf[]; future: Shelf[]; warning?: string };
const initialize = (data: Sources): History => {
  const saved = readBoards();
  let boards = saved.boards;
  if (saved.fresh) {
    const example = deal(data, 'wild-lab');
    if (example) boards = [{ ...boards[0], ...arrange(diagramFromDeal(example)), title: example.skill.title + ' · First draft' }];
  }
  return { present: { boards, activeId: saved.activeId }, past: [], future: [], warning: saved.warning };
};

export function useBoards(data: Sources) {
  const [history, set] = useState(() => initialize(data));
  const latest = useRef(history);
  const [notice, tell] = useState('');
  const { boards, activeId } = history.present;
  const board = boards.find(row => row.id === activeId)!;

  function apply(next: History) {
    const warning = saveBoards(next.present.boards, next.present.activeId);
    latest.current = { ...next, warning };
    set(latest.current);
    tell('');
  }
  function commit(present: Shelf) {
    const now = latest.current;
    apply({ past: [...now.past.slice(-39), now.present], present, future: [] });
  }
  function edit(next: Board) {
    try {
      const checked = validateBoard(next);
      const now = latest.current.present;
      if (checked.id !== now.activeId) return;
      commit({ ...now, boards: now.boards.map(row => row.id === checked.id ? checked : row) });
    } catch (reason) { tell(String(reason)); }
  }
  function create(diagram: Diagram, title: string) {
    try {
      const now = latest.current.present;
      if (now.boards.length >= maxBoards) throw Error('Your 16 boards are full. Export and remove one to make space.');
      const next = validateBoard({ nodes: diagram.nodes, edges: diagram.edges,
        id: crypto.randomUUID(), title: title.trim().slice(0, 200) || 'New board' });
      commit({ boards: [...now.boards, next], activeId: next.id });
      return true;
    } catch (reason) { tell(String(reason)); return false; }
  }
  function select(id: string) {
    if (id !== activeId && boards.some(item => item.id === id)) apply({ ...history, present: { boards, activeId: id } });
  }
  function remove() {
    const kept = boards.filter(row => row.id !== board.id);
    if (kept.length) commit({ boards: kept, activeId: kept[0].id });
  }
  function undo() {
    const now = latest.current;
    const present = now.past.at(-1);
    if (present) apply({ present, past: now.past.slice(0, -1), future: [now.present, ...now.future] });
  }
  function redo() {
    const now = latest.current;
    const [present, ...future] = now.future;
    if (present) apply({ present, past: [...now.past, now.present], future });
  }
  return { boards, board, create, select, edit, remove, undo, redo, warning: history.warning, notice, tell,
    canUndo: !!history.past.length, canRedo: !!history.future.length };
}
