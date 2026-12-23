import type { Camera } from '../tree-canvas';
import type { IndexedTreeNode } from '../tree-model';
import { pinColor, pinColors } from './map-pin-model';
import type { PinCollection } from './map-pin-model';

/** Paint bookmark rings above the real node artwork using the same world camera. */
export function drawMapPins(canvas: HTMLCanvasElement, nodeMap: ReadonlyMap<string, IndexedTreeNode>, camera: Camera, collection: PinCollection) {
  if (!collection.pins.length) return;
  const ctx = canvas.getContext('2d');
  if (!ctx || !canvas.clientWidth || !canvas.clientHeight) return;

  const ratio = canvas.width / canvas.clientWidth;
  const background = getComputedStyle(canvas).getPropertyValue('--bg').trim() || '#111314';
  ctx.save();
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  for (const pin of collection.pins) {
    const node = nodeMap.get(pin.nodeId);
    if (!node) continue;
    const x = node.x * camera.scale + camera.x, y = node.y * camera.scale + camera.y;
    if (x < -35 || y < -35 || x > canvas.clientWidth + 35 || y > canvas.clientHeight + 35) continue;
    const world = node.isKeystone ? 145 : node.isNotable ? 125 : node.isJewelSocket ? 110 : 82;
    const radius = Math.max(8, world * camera.scale * (node.ascendancyId ? 1.35 : 1) / 2 + 9);
    const color = pinColors[pinColor(pin, collection.folders)];
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = background; ctx.lineWidth = 4.5; ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.stroke();
    const dotX = x + radius * Math.SQRT1_2, dotY = y - radius * Math.SQRT1_2;
    ctx.beginPath(); ctx.arc(dotX, dotY, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = background; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.restore();
}
