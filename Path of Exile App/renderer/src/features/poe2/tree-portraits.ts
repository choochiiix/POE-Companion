import type { Camera } from './tree-canvas';
import { branchOverview, branchRadius, type Branch } from './tree-layout.ts';
import { portraitCell } from './character-model.ts';

export type WheelArt = {
  branches: Branch[];
  art: Map<string, HTMLCanvasElement>;
  active?: string;
  hovered?: string;
  selected?: string;
  counts?: Map<string, number>;
  heat?: Map<string, string>;
  pinned?: Set<string>;
};

export function drawBranches(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  wheel: WheelArt,
  width: number,
  height: number,
  accent: string,
  gold: string,
) {
  const radius = camera.scale * branchRadius;

  for (const branch of wheel.branches) {
    const { id, name, className } = branch;
    const atOrigin = branch.x === 0 && branch.y === 0;
    const overview = !atOrigin && camera.scale < branchOverview;
    const cx = camera.x + branch.x * camera.scale;
    const cy = camera.y + branch.y * camera.scale;
    if (cx < -radius || cx > width + radius || cy < -radius - 22 || cy > height + radius) continue;
    const image = wheel.art.get(className + portraitCell(id));
    const focus = wheel.hovered === id || wheel.active === id || wheel.selected === id;
    const count = wheel.counts?.get(id);
    const pinned = wheel.pinned?.has(id);
    const temperature = overview && wheel.heat?.get(id);
    const ring = focus || pinned ? accent : temperature || (count ? gold : '#b79766');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#161a1e';
    ctx.fill();
    ctx.save();
    ctx.clip();
    if (image) ctx.drawImage(image, -radius, -radius, radius * 2, radius * 2);
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    shade.addColorStop(0, overview ? '#09101500' : '#070a1052');
    shade.addColorStop(0.76, overview ? '#09101508' : '#070a1070');
    shade.addColorStop(1, '#06080db0');
    ctx.fillStyle = shade;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    ctx.restore();
    ctx.lineWidth = focus || temperature ? 2.5 : Math.max(1, Math.min(2.5, radius * 0.04));
    ctx.strokeStyle = ring;
    ctx.stroke();
    if (radius > 17) {
      ctx.beginPath();
      ctx.arc(0, 0, radius + Math.max(2.5, radius * 0.025), 0, Math.PI * 2);
      ctx.strokeStyle = focus ? ring : '#856643aa';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (!image) {
      ctx.font = 'bold ' + Math.min(24, Math.round(radius * 0.8)) + 'px serif';
      ctx.fillStyle = ring;
      ctx.fillText(name[0], 0, 0);
    }
    if (overview && count) {
      const r = Math.max(6, Math.min(10, radius * 0.34));
      const x = radius * 0.76,
        y = radius * 0.72;
      ctx.fillStyle = pinned ? accent : gold;
      ctx.strokeStyle = '#171414';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (pinned) ctx.rect(x - r, y - r, r * 2, r * 2);
      else ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#15130f';
      ctx.font = 'bold ' + Math.max(9, r + 1) + 'px system-ui';
      ctx.fillText(String(count), x, y + 0.5);
    }
    const centered = cx > 0 && cx < width && cy > 0 && cy < height;
    if (!atOrigin && centered && (!overview || wheel.hovered === id)) {
      const font = overview ? 11 : Math.min(18, Math.max(12, radius * 0.068));
      ctx.font = '600 ' + font + 'px system-ui';
      const label = className + ' · ' + name;
      const available = overview ? width - 24 : Math.min(width - 24, radius * 2.7);
      const w = ctx.measureText(label).width;
      if (w <= available) {
        const y = cy + radius + font + 16 < height ? radius + font + 5 : -radius - font - 5;
        const x = Math.max(w / 2 + 8 - cx, Math.min(0, width - cx - w / 2 - 8));
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#0c0e10';
        ctx.strokeText(label, x, y);
        ctx.fillStyle = focus ? accent : '#ecdbbb';
        ctx.fillText(label, x, y);
      }
    }
    ctx.restore();
  }
}
