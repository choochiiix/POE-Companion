import type { Camera } from '../tree-canvas';
import { rasterizeHeat } from './heat-field.ts';
import type { StatHeatmap } from './stat-heatmap';

interface Layer {
  canvas: HTMLCanvasElement;
  left: number;
  top: number;
  step: number;
}

// A filter produces one world-space texture. Panning, zoom, inspection and
// route previews only composite it, never read pixels from the tree canvas.
const layers = new WeakMap<StatHeatmap, Layer>();

export function drawHeatmap(
  ctx: CanvasRenderingContext2D, camera: Camera, heatmap: StatHeatmap, opacity: number,
) {
  if (!opacity || !heatmap.hits.size) return;
  let layer = layers.get(heatmap);
  if (!layer) {
    const field = rasterizeHeat([...heatmap.hits.values()], heatmap.radius);
    if (!field) return;
    const canvas = document.createElement('canvas');
    canvas.width = field.width;
    canvas.height = field.height;
    const paint = canvas.getContext('2d');
    if (!paint) return;
    paint.putImageData(new ImageData(field.pixels, field.width, field.height), 0, 0);
    layer = { canvas, left: field.left, top: field.top, step: field.step };
    layers.set(heatmap, layer);
  }
  const { canvas, left, top, step } = layer;
  const scale = camera.scale * step;
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(canvas, camera.x + left * camera.scale, camera.y + top * camera.scale,
    canvas.width * scale, canvas.height * scale);
  ctx.restore();
}
