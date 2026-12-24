import { cardHeight, cardWidth, type Board, type BoardEdge, type BoardNode } from './types.ts';
import { constrain, type Point } from './geometry.ts';

export type Selection = string | string[] | BoardEdge | undefined;
export type Positions = ReadonlyMap<string, Point>;
export type Alignment = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom' | 'distribute-x' | 'distribute-y';
export const gridStep = 22;

export function selectionIds(selection: Selection): string[] {
  return typeof selection === 'string' ? [selection] : Array.isArray(selection) ? selection : [];
}
export function selectedEdge(selection: Selection): BoardEdge | undefined {
  return selection && typeof selection === 'object' && !Array.isArray(selection) ? selection : undefined;
}
export function selectCards(ids: string[]): Selection {
  const unique = [...new Set(ids)];
  return unique.length === 1 ? unique[0] : unique.length ? unique : undefined;
}
export function toggleCard(selection: Selection, id: string): Selection {
  const ids = selectionIds(selection);
  return selectCards(ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id]);
}

const bounded = (value: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(value)));
const snap = (value: number) => Math.round(value / gridStep) * gridStep;

/** A single delta is constrained against the entire group. Relative distances never change during drag. */
export function groupMove(nodes: BoardNode[], anchorId: string, delta: Point, snapEnabled: boolean): Map<string, Point> {
  if (!nodes.length) return new Map();
  const anchor = nodes.find(node => node.id === anchorId) ?? nodes[0]!;
  const rawX = snapEnabled ? snap(anchor.x + delta.x) - anchor.x : delta.x;
  const rawY = snapEnabled ? snap(anchor.y + delta.y) - anchor.y : delta.y;
  const dx = bounded(rawX, -100000 - Math.min(...nodes.map(node => node.x)), 100000 - Math.max(...nodes.map(node => node.x)));
  const dy = bounded(rawY, -100000 - Math.min(...nodes.map(node => node.y)), 100000 - Math.max(...nodes.map(node => node.y)));
  return new Map(nodes.map(node => [node.id, { x: node.x + dx, y: node.y + dy }]));
}

/** Select every card intersecting the world-space marquee, in stable board order. */
export function marqueeIds(nodes: BoardNode[], first: Point, last: Point): string[] {
  const left = Math.min(first.x, last.x), right = Math.max(first.x, last.x);
  const top = Math.min(first.y, last.y), bottom = Math.max(first.y, last.y);
  return nodes.filter(node => node.x <= right && node.x + cardWidth >= left
    && node.y <= bottom && node.y + cardHeight >= top).map(node => node.id);
}

export function layoutSelection(nodes: BoardNode[], ids: string[], action: Alignment): Map<string, Point> {
  const chosen = nodes.filter(node => ids.includes(node.id));
  const result = new Map(chosen.map(node => [node.id, { x: node.x, y: node.y }]));
  if (chosen.length < 2) return result;
  const horizontal = ['left', 'center-x', 'right', 'distribute-x'].includes(action);
  const axis = horizontal ? 'x' : 'y';
  const sorted = chosen.slice().sort((a, b) => a[axis] - b[axis] || a.id.localeCompare(b.id));
  const minimum = sorted[0]![axis], maximum = sorted.at(-1)![axis];
  if (action === 'distribute-x' || action === 'distribute-y') {
    if (chosen.length < 3) return result;
    const spacing = Math.max((maximum - minimum) / (chosen.length - 1), (horizontal ? cardWidth : cardHeight) + 28);
    const span = spacing * (chosen.length - 1);
    const start = Math.max(-100000, Math.min(100000 - span, (minimum + maximum - span) / 2));
    sorted.forEach((node, index) => { result.get(node.id)![axis] = constrain(start + spacing * index); });
  } else {
    const target = action === 'left' || action === 'top' ? minimum :
      action === 'right' || action === 'bottom' ? maximum : constrain((minimum + maximum) / 2);
    for (const point of result.values()) point[axis] = target;
  }
  return result;
}

export function applyPositions(board: Board, positions: Positions): Board {
  if (!board.nodes.some(node => {
    const point = positions.get(node.id);
    return point && (point.x !== node.x || point.y !== node.y);
  })) return board;
  return { ...board, nodes: board.nodes.map(node => {
    const point = positions.get(node.id);
    return point && (point.x !== node.x || point.y !== node.y) ? { ...node, ...point } : node;
  }) };
}
