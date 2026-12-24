import { cardWidth, cardHeight, type Diagram, type Viewport } from './types.ts';

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export const center = (size: Size) => ({ x: size.width / 2, y: size.height / 2 });
export const toWorld = (view: Viewport, p: Point): Point => ({
  x: (p.x - view.x) / view.zoom, y: (p.y - view.y) / view.zoom,
});
export const constrain = (value: number) => Math.max(-100000, Math.min(100000, Math.round(value)));
export const zoomAt = (view: Viewport, scale: number, anchor: Point) => {
  const zoom = Math.max(.08, Math.min(2, scale));
  const world = toWorld(view, anchor);
  return { x: anchor.x - world.x * zoom, y: anchor.y - world.y * zoom, zoom };
};
export function fit(diagram: Diagram, size: Size): Viewport {
  if (!diagram.nodes.length) return { ...center(size), zoom: 1 };
  const xs = diagram.nodes.map(n => n.x);
  const ys = diagram.nodes.map(n => n.y);
  const left = Math.min(...xs), top = Math.min(...ys);
  const w = Math.max(...xs) + cardWidth - left;
  const h = Math.max(...ys) + cardHeight - top;
  const zoom = Math.max(.08, Math.min(1.3, (size.width - 66) / w, (size.height - 112) / h));
  return { x: (size.width - w * zoom) / 2 - left * zoom,
    y: (size.height - h * zoom) / 2 - top * zoom - 6, zoom };
}
export function openSpace(diagram: Diagram, around: Point) {
  const anchor = { x: around.x - cardWidth / 2, y: around.y - cardHeight / 2 };
  for (let ring = 0; ring <= 10; ring++) {
    for (let row = -ring; row <= ring; row++) for (let column = -ring; column <= ring; column++) {
      if (Math.max(Math.abs(row), Math.abs(column)) !== ring) continue;
      const x = constrain(anchor.x + column * (cardWidth + 46));
      const y = constrain(anchor.y + row * (cardHeight + 28));
      if (diagram.nodes.every(node => Math.abs(node.x - x) > cardWidth + 12 || Math.abs(node.y - y) > cardHeight + 12)) return { x, y };
    }
  }
  return { x: 0, y: 0 };
}

export function wire(from: Point, to: Point) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const horizontal = Math.abs(dx) / cardWidth >= Math.abs(dy) / cardHeight;
  const mx = (from.x + to.x + cardWidth) / 2, my = (from.y + to.y + cardHeight) / 2;
  const sx = from.x + cardWidth / 2 + (horizontal ? Math.sign(dx) * cardWidth / 2 : 0);
  const sy = from.y + cardHeight / 2 + (horizontal ? 0 : Math.sign(dy) * cardHeight / 2);
  const ex = 2 * mx - sx, ey = 2 * my - sy;
  const curve = horizontal ? [mx, sy, mx, ey] : [sx, my, ex, my];
  return { d: ['M', sx, sy, 'C', ...curve, ex, ey].join(' '), mx, my, ex, ey, sx, sy };
}
