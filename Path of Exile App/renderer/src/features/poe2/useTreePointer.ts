import { useEffect, useState, type RefObject } from 'react';
import { hitTreeNode, zoomTree, type Camera } from './tree-canvas';
import type { IndexedTreeNode } from './tree-model';

export function useTreePointer(
  canvas: RefObject<HTMLCanvasElement | null>,
  camera: RefObject<Camera>,
  nodes: IndexedTreeNode[],
  searchReveal: RefObject<string>,
  pin: (id: string) => void,
  redraw: () => void,
  active: boolean,
  minimumZoom = .012,
) {
  const [hovered, hover] = useState('');
  useEffect(() => {
    const el = canvas.current;
    if (!el || !active) return;
    let drag: { pointer: number; x: number; y: number; origin: Camera; moved: boolean; target: string } | undefined;
    let last = '';
    const hit = (x: number, y: number) => {
      const rect = el.getBoundingClientRect();
      return hitTreeNode(nodes, x - rect.left, y - rect.top, camera.current)?.id ?? '';
    };
    const point = (id: string) => {
      if (last !== id) hover(id);
      last = id;
      el.style.cursor = id ? 'pointer' : 'grab';
    };
    const leave = () => { if (!drag) point(''); };
    const down = (e: PointerEvent) => {
      if (drag || !e.isPrimary || e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY, origin: camera.current,
        moved: false, target: hit(e.clientX, e.clientY) };
    };
    const move = (e: PointerEvent) => {
      if (!drag) {
        if (e.pointerType !== 'touch') point(hit(e.clientX, e.clientY));
        return;
      }
      if (drag.pointer !== e.pointerId) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved) {
        if (dx * dx + dy * dy < 25) return;
        drag.moved = true;
        searchReveal.current = '';
        point('');
        el.style.cursor = 'grabbing';
      }
      const { x, y, scale } = drag.origin;
      camera.current = { x: x + dx, y: y + dy, scale };
      redraw();
    };
    const up = (e: PointerEvent) => {
      if (!drag || drag.pointer !== e.pointerId) return;
      move(e);
      if (!drag.moved) {
        searchReveal.current = '';
        pin(drag.target);
      }
      drag = undefined;
      point(e.pointerType === 'touch' || !el.matches(':hover') ? '' : hit(e.clientX, e.clientY));
    };
    const cancel = (e: PointerEvent) => {
      if (drag?.pointer !== e.pointerId) return;
      drag = undefined;
      point('');
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (drag) return;
      searchReveal.current = '';
      const rect = el.getBoundingClientRect();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rect.height : 1;
      camera.current = zoomTree(camera.current, Math.exp(-e.deltaY * unit * .001),
        e.clientX - rect.left, e.clientY - rect.top, minimumZoom);
      point(hit(e.clientX, e.clientY));
      redraw();
    };
    const keys = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') { pin(''); point(''); return; }
      if (!['+', '=', '-'].includes(e.key)) return;
      e.preventDefault();
      searchReveal.current = '';
      point('');
      camera.current = zoomTree(camera.current, e.key === '-' ? 1 / 1.2 : 1.2,
        el.clientWidth / 2, el.clientHeight / 2, minimumZoom);
      redraw();
    };
    const controller = new AbortController();
    const { signal } = controller;
    el.addEventListener('pointerdown', down, { signal });
    el.addEventListener('pointermove', move, { signal });
    el.addEventListener('pointerleave', leave, { signal });
    el.addEventListener('pointerup', up, { signal });
    el.addEventListener('pointercancel', cancel, { signal });
    el.addEventListener('lostpointercapture', cancel, { signal });
    el.addEventListener('wheel', wheel, { signal, passive: false });
    el.addEventListener('keydown', keys, { signal });
    return () => {
      controller.abort();
      point('');
    };
  }, [active, canvas, camera, nodes, searchReveal, pin, redraw, minimumZoom]);
  return hovered;
}
