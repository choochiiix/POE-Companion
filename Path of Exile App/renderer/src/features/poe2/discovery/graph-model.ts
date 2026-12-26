import type { Step } from '../../../../../calculation-engine/poe2/discovery/types.ts';
import { unique } from '../../../../../calculation-engine/poe2/discovery/index.ts';

type Group = { key: string; members: number[]; parents: string[]; column: number; row: number };
export type Point = { x: number; y: number };
// Keep enough horizontal room for the full effect label and long source names.
export const width = 220,
  height = 88,
  hGap = 76,
  vGap = 28,
  pad = 18;

/** Collapse only adjacent effects from the same source on an unbranched edge.
 * This preserves forks and never creates an edge between unrelated pieces. */
export function layout(steps: Step[], compact: boolean) {
  // Hide the shortcut A → C if B already shows A → B → C. All direct
  // prerequisites are still listed in the inspector and in expanded mode.
  const ancestors = new Map<string, Set<string>>();
  const links = steps.map((s) => {
    const via = new Set(s.parents.flatMap((p) => [...(ancestors.get(p) ?? [])]));
    ancestors.set(s.rule.id, new Set([...via, ...s.parents]));
    return compact ? s.parents.filter((p) => !via.has(p)) : s.parents;
  });
  const childCounts = new Map<string, number>();
  const shortcuts = steps.reduce(
    (total, step, i) => total + step.parents.length - links[i]!.length,
    0,
  );
  for (const parents of links)
    for (const id of parents) childCounts.set(id, (childCounts.get(id) ?? 0) + 1);
  const groups: Group[] = [];
  const where = new Map<string, Group>();
  steps.forEach((step, i) => {
    const parents = unique(links[i]!.flatMap((key) => where.get(key) ?? []));
    const first = parents[0];
    if (
      compact &&
      first &&
      parents.length === 1 &&
      links[i]!.length === 1 &&
      childCounts.get(links[i]![0]!) === 1 &&
      step.rule.entity === steps[first.members.at(-1)!]!.rule.entity
    ) {
      first.members.push(i);
      where.set(step.rule.id, first);
      return;
    }
    const col = Math.max(-1, ...parents.map((g) => g.column)) + 1;
    const group = {
      key: step.rule.id,
      members: [i],
      parents: parents.map((g) => g.key),
      column: col,
      row: groups.filter((g) => g.column === col).length,
    };
    groups.push(group);
    where.set(step.rule.id, group);
  });
  const columns = Math.max(0, ...groups.map((g) => g.column)) + 1;
  const rows = Math.max(0, ...groups.map((g) => g.row)) + 1;
  const points: Record<string, Point> = {};
  // A tall proof reads top to bottom, so the goal stays in the same visual
  // column and the player can follow it with normal vertical scrolling.
  const vertical = columns > 3 && rows < columns;
  const columnGap = 48,
    rowGap = 58;
  for (const g of groups) {
    const count = groups.filter((other) => other.column === g.column).length;
    const lane = g.row + (rows - count) / 2;
    points[g.key] = vertical
      ? { x: lane * (width + columnGap) + pad, y: g.column * (height + rowGap) + pad }
      : { x: g.column * (width + hGap) + pad, y: lane * (height + vGap) + pad };
  }
  if (vertical)
    return {
      groups,
      points,
      vertical,
      shortcuts,
      w: rows * (width + columnGap) - columnGap + 2 * pad,
      h: columns * (height + rowGap) - rowGap + 2 * pad,
    };
  return {
    groups,
    points,
    vertical,
    shortcuts,
    w: columns * (width + hGap) - hGap + 2 * pad,
    h: rows * (height + vGap) - vGap + 2 * pad,
  };
}

/** Along the flow, follow actual edges. Crosswise, visit a neighboring branch
 * at the same stage of the proof. Use current positions after manual moves. */
export function graphNeighbor(
  groups: Group[],
  positions: Record<string, Point>,
  key: string,
  arrow: string,
  vertical: boolean,
) {
  const node = groups.find((group) => group.key === key);
  if (!node) return;
  const along = vertical ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
  const direction = ['ArrowLeft', 'ArrowUp'].includes(arrow) ? -1 : 1;
  const coordinate = vertical ? 'x' : 'y';
  const offset = (other: Group) => positions[other.key]![coordinate] - positions[key]![coordinate];
  const matches = groups.filter((candidate) => {
    if (candidate === node) return false;
    if (along.includes(arrow))
      return direction > 0 ? candidate.parents.includes(key) : node.parents.includes(candidate.key);
    return candidate.column === node.column && offset(candidate) * direction > 0;
  });
  return matches.sort((a, b) => Math.abs(offset(a)) - Math.abs(offset(b)) || a.row - b.row)[0];
}
