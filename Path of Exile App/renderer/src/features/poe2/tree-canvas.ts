import { drawBranches, type WheelArt } from './tree-portraits.ts';
import { branchOverview } from './tree-layout.ts';
import type { IndexedTreeNode } from './tree-model';
import type { TreeDiff, TreeDiffStatus } from './tree-planner/tree-diff';
import { drawHeatmap } from './tree-planner/draw-heatmap.ts';
import { heatColor, heatOpacity } from './tree-planner/heat-field.ts';
import type { StatHeatmap } from './tree-planner/stat-heatmap';
import type { Poe2Sprite, Poe2SpriteLookup } from './tree-assets';

export type Camera = { scale: number; x: number; y: number };
const dpr = () => window.devicePixelRatio || 1;

export function fitTree(canvas: HTMLCanvasElement, nodes: IndexedTreeNode[]): Camera {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!nodes.length || !width || !height) return { scale: .04, x: width / 2, y: height / 2 };
  const xs = nodes.map(n => n.x), ys = nodes.map(n => n.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.min(width / (maxX - minX + 1600), height / (maxY - minY + 1600));
  return { scale, x: width / 2 - (minX + maxX) / 2 * scale, y: height / 2 - (minY + maxY) / 2 * scale };
}

export function zoomTree(camera: Camera, factor: number, x: number, y: number, minimum = .012): Camera {
  const scale = Math.max(minimum, Math.min(.45, camera.scale * factor));
  return { scale, x: x - (x - camera.x) * scale / camera.scale, y: y - (y - camera.y) * scale / camera.scale };
}

function treeNodeSize(node: IndexedTreeNode, unit: number) {
  const minSize = node.isKeystone ? 5 : node.isNotable ? 3.5 : node.type === 'classStart' ? 6 : 2.1;
  const worldSize = node.isKeystone ? 145 : node.isNotable ? 125 : node.isJewelSocket ? 110 : node.type === 'classStart' ? 210 : 82;
  return Math.max(minSize, worldSize * unit * (node.ascendancyId ? 1.35 : 1));
}

export function hitTreeNode(nodes: IndexedTreeNode[], x: number, y: number, camera: Camera) {
  let nearest: IndexedTreeNode | undefined, distance = Infinity;
  for (const node of nodes) {
    if (node.type === 'masteryMarker') continue;
    const dx = node.x * camera.scale + camera.x - x, dy = node.y * camera.scale + camera.y - y;
    const d = dx * dx + dy * dy;
    if (d >= distance) continue;
    const radius = Math.max(6, treeNodeSize(node, camera.scale) / 2 + 2);
    if (d <= radius * radius) { nearest = node; distance = d; }
  }
  return nearest;
}

// The six starting nodes sit roughly 1,470 tree units from the origin.
function drawPortrait(ctx: CanvasRenderingContext2D, camera: Camera, sprite: Poe2Sprite, dim: boolean) {
  const { image, rect } = sprite;
  ctx.save();
  ctx.translate(camera.x, camera.y);
  ctx.scale(camera.scale, camera.scale);
  ctx.drawImage(image, rect.x, rect.y, rect.w, rect.h, -1260, -1260, 2520, 2520);
  if (dim) {
    ctx.beginPath();
    ctx.arc(0, 0, 1250, 0, 2 * Math.PI);
    ctx.fillStyle = 'rgba(7, 9, 14, .46)';
    ctx.fill();
  }
  const gold = ctx.createLinearGradient(0, -1340, 0, 1340);
  gold.addColorStop(0, '#efcf91');
  gold.addColorStop(.46, '#916438');
  gold.addColorStop(.72, '#d8ac6d');
  gold.addColorStop(1, '#79502a');
  ctx.strokeStyle = gold;
  ctx.fillStyle = gold;
  for (const radius of [1250, 1320]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.lineWidth = radius === 1250 ? 20 : 10;
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.beginPath();
    ctx.arc(0, 0, 1285, .055, Math.PI / 6 - .055);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(1230, 0);
    ctx.lineTo(1290, -42);
    ctx.lineTo(1350, 0);
    ctx.lineTo(1290, 42);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

const backgrounds = new WeakMap<Poe2Sprite, CanvasPattern>();

export function drawPoe2Tree(
  canvas: HTMLCanvasElement,
  nodes: IndexedTreeNode[],
  nodeMap: Map<string, IndexedTreeNode>,
  allocated: Set<string>,
  reachable: Set<string>,
  camera: Camera,
  sprites?: Poe2SpriteLookup,
  highlighted = new Set<string>(),
  selected?: string,
  route: readonly string[] = [],
  portrait?: Poe2Sprite,
  hovered?: string,
  plannedRoutes: readonly (readonly string[])[] = [],
  goals: readonly string[] = [],
  diff?: TreeDiff,
  heatmap?: StatHeatmap,
  wheel?: WheelArt,
) {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height) return;
  const ratio = dpr(), w = Math.round(width * ratio), h = Math.round(height * ratio);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const styles = getComputedStyle(canvas);
  const color = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  const lineColor = color('--line', '#33373b');
  const muted = color('--text-secondary', '#c3c8cb');
  const canvasBg = color('--bg', '#111314');
  const accent = color('--accent', '#79d4be');
  const rare = color('--rare', '#e1bb7b');
  const text = color('--text', '#ededec');
  const diffColors: Record<TreeDiffStatus, string> = {
    shared: color('--tree-diff-shared', '#b5c0c7'),
    current: color('--tree-diff-current', '#f28b87'),
    reference: color('--tree-diff-reference', '#c4a2f8'),
    changed: color('--tree-diff-changed', '#efc775'),
  };
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.fillStyle = canvasBg; ctx.fillRect(0, 0, width, height);
  const bg = sprites?.('background', 'Background2');
  if (bg) {
    let fill = backgrounds.get(bg);
    if (!fill) {
      const tile = document.createElement('canvas');
      tile.width = bg.rect.w;
      tile.height = bg.rect.h;
      const paint = tile.getContext('2d');
      if (paint) {
        paint.drawImage(bg.image, bg.rect.x, bg.rect.y, bg.rect.w, bg.rect.h, 0, 0, tile.width, tile.height);
        fill = ctx.createPattern(tile, 'repeat') ?? undefined;
        if (fill) backgrounds.set(bg, fill);
      }
    }
    if (fill) { ctx.globalAlpha = .22; ctx.fillStyle = fill; ctx.fillRect(0, 0, width, height); ctx.globalAlpha = 1; }
  }
  const unit = camera.scale;
  const radius = 1350 * unit;
  if (portrait && camera.x > -radius && camera.y > -radius &&
      camera.x < width + radius && camera.y < height + radius) {
    drawPortrait(ctx, camera, portrait, !wheel && nodes.some(n => n.ascendancyId));
  }
  const heatAlpha = heatmap?.hits.size ? heatOpacity(unit) : 0;
  const overview = wheel && unit < branchOverview;
  const centerId = wheel?.branches.find(branch => branch.x === 0 && branch.y === 0)?.id;
  const expanded = (node: IndexedTreeNode) => !overview || !node.ascendancyId || node.ascendancyId === centerId;
  if (overview && heatmap && heatAlpha) drawHeatmap(ctx, camera, heatmap, heatAlpha);
  if (wheel) drawBranches(ctx, camera, wheel, width, height, accent, rare);
  if (!overview && heatmap && heatAlpha) drawHeatmap(ctx, camera, heatmap, heatAlpha);
  const visible = (n: IndexedTreeNode) => {
    const x = n.x * unit + camera.x, y = n.y * unit + camera.y;
    return x > -40 && x < width + 40 && y > -40 && y < height + 40;
  };
  function traceLink(path: CanvasRenderingContext2D | Path2D, node: IndexedTreeNode, other: IndexedTreeNode) {
    // Class starts and ascendancy starts are logically linked, never a travel line.
    if (node.ascendancyId !== other.ascendancyId) return;
    path.moveTo(node.x * unit + camera.x, node.y * unit + camera.y);
    const arc = node.arcCenters?.get(other.id);
    if (!arc) {
      path.lineTo(other.x * unit + camera.x, other.y * unit + camera.y);
      return;
    }
    const [cx, cy] = arc;
    const start = Math.atan2(node.y - cy, node.x - cx);
    const end = Math.atan2(other.y - cy, other.x - cx);
    path.arc(cx * unit + camera.x, cy * unit + camera.y,
      Math.hypot(node.x - cx, node.y - cy) * unit, start, end, Math.sin(end - start) < 0);
  }
  const visibleNodes = nodes.filter(node => node.type !== 'masteryMarker' && expanded(node) && visible(node));
  const visibleIds = new Set(visibleNodes.map(node => node.id));
  for (const node of visibleNodes) {
    for (const id of node.links) {
      const other = nodeMap.get(id);
      if (!visibleIds.has(id) || !other || other.id < node.id) continue;
      const onPath = allocated.has(node.id) && allocated.has(id);
      ctx.beginPath();
      traceLink(ctx, node, other);
      const branch = node.ascendancyId || other.ascendancyId;
      ctx.lineWidth = Math.max(branch ? .85 : .45, unit * 14);
      ctx.strokeStyle = onPath || branch ? rare : lineColor;
      ctx.globalAlpha = onPath ? .95 : (branch ? .79 : .55) * (1 - .52 * heatAlpha);
      if (diff) {
        const onReference = diff.referenceAllocated.has(node.id) && diff.referenceAllocated.has(id);
        if (onPath || onReference) {
          ctx.strokeStyle = diffColors[onPath && onReference ? 'shared' : onPath ? 'current' : 'reference'];
          ctx.lineWidth = Math.max(1.7, unit * 18);
          ctx.globalAlpha = .9;
          if (!onPath) ctx.setLineDash([4, 3]);
        }
      }
      ctx.stroke();
      if (diff) ctx.setLineDash([]);
    }
  }
  ctx.globalAlpha = 1;
  // Paint only consecutive edges, above crossing links and beneath the node artwork.
  if (route.length > 1) {
    const path = new Path2D();
    for (let i = 1; i < route.length; i++) {
      const from = nodeMap.get(route[i - 1]);
      const to = nodeMap.get(route[i]);
      if (from && to && expanded(from) && from.links.has(to.id)) traceLink(path, from, to);
    }
    const weight = Math.max(2.5, unit * 14 + 2);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = weight + 3;
    ctx.strokeStyle = canvasBg;
    ctx.stroke(path);
    ctx.lineWidth = weight;
    ctx.strokeStyle = accent;
    ctx.stroke(path);
    ctx.restore();
  }
  if (plannedRoutes.length) {
    const displayedIds = new Set(nodes.map(node => node.id));
    const path = new Path2D();
    for (const planned of plannedRoutes) {
      for (let i = 1; i < planned.length; i++) {
        const from = nodeMap.get(planned[i - 1]), to = nodeMap.get(planned[i]);
        if (from && to && displayedIds.has(from.id) && displayedIds.has(to.id) && from.links.has(to.id)) traceLink(path, from, to);
      }
    }
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(4, unit * 14 + 3);
    ctx.strokeStyle = canvasBg;
    ctx.stroke(path);
    ctx.lineWidth = Math.max(2.5, unit * 14 + 1);
    ctx.strokeStyle = accent;
    ctx.setLineDash([5, 3]);
    ctx.stroke(path);
    ctx.restore();
  }
  const goalSet = new Set(goals);
  let hoverRadius: number | undefined;
  for (const node of visibleNodes) {
    const x = node.x * unit + camera.x, y = node.y * unit + camera.y;
    const size = treeNodeSize(node, unit);
    const match = heatmap?.hits.get(node.id);
    // At inspection scale leave the sprite completely clear and mark the rim.
    if (match && unit > .05 && selected !== node.id && hovered !== node.id && !highlighted.has(node.id)) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (unit - .05) / .045);
      ctx.strokeStyle = heatColor(match.heat);
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(x, y, size / 2 + 2.5, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    const diffStatus = diff?.statuses.get(node.id);
    if (diffStatus) {
      const rim = size / 2 + (diffStatus === 'shared' ? 2 : 4);
      ctx.save();
      ctx.beginPath();
      ctx.strokeStyle = diffColors[diffStatus];
      ctx.lineWidth = diffStatus === 'shared' ? 1.3 : 2;
      if (diffStatus === 'current') {
        ctx.rect(x - rim, y - rim, rim * 2, rim * 2);
      } else if (diffStatus === 'changed') {
        const corner = rim * Math.SQRT2;
        ctx.moveTo(x, y - corner);
        ctx.lineTo(x + corner, y);
        ctx.lineTo(x, y + corner);
        ctx.lineTo(x - corner, y);
        ctx.closePath();
      } else {
        if (diffStatus === 'reference') ctx.setLineDash([3, 2]);
        ctx.arc(x, y, rim, 0, Math.PI * 2);
      }
      ctx.stroke();
      ctx.restore();
    }
    if (goalSet.has(node.id)) {
      ctx.beginPath();
      ctx.arc(x, y, size / 2 + 8, 0, Math.PI * 2);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    const keyType = node.isKeystone ? 'keystone' : node.isNotable ? 'notable' : 'normal';
    const state = allocated.has(node.id) ? 'Active' : 'Inactive';
    const sheet = allocated.has(node.id) ? 'skills' : 'skills-disabled';
    const icon = unit > .065 && node.type !== 'classStart' && node.type !== 'ascendancyStart' && node.icon
      ? sprites?.(sheet, `${keyType}${state}:${node.icon}`) ?? sprites?.(sheet, `normal${state}:${node.icon}`) : undefined;
    const frameKey = node.type === 'ascendancyStart' ? 'AscendancyStartNode' :
      node.ascendancyId && !node.isKeystone ? `AscendancyFrame${node.isNotable ? 'Notable' : 'Normal'}${allocated.has(node.id) ? 'Allocated' : reachable.has(node.id) ? 'CanAllocate' : 'Unallocated'}` :
      node.isJewelSocket ? `JewelFrame${allocated.has(node.id) ? 'Allocated' : reachable.has(node.id) ? 'CanAllocate' : 'Unallocated'}` :
      node.isKeystone ? `KeystoneFrame${allocated.has(node.id) ? 'Allocated' : reachable.has(node.id) ? 'CanAllocate' : 'Unallocated'}` :
      node.isNotable ? `NotableFrame${allocated.has(node.id) ? 'Allocated' : reachable.has(node.id) ? 'CanAllocate' : 'Unallocated'}` :
      `PSSkillFrame${allocated.has(node.id) ? 'Active' : reachable.has(node.id) ? 'Highlighted' : ''}`;
    const frame = unit > .065 ? sprites?.('frame', frameKey) : undefined;
    const draw = (sprite: NonNullable<ReturnType<Poe2SpriteLookup>>, s = size) =>
      ctx.drawImage(sprite.image, sprite.rect.x, sprite.rect.y, sprite.rect.w, sprite.rect.h, x - s / 2, y - s / 2, s, s);
    if (unit <= .065) {
      ctx.beginPath(); ctx.arc(x, y, size / 2, 0, Math.PI * 2);
      ctx.fillStyle = allocated.has(node.id) ? accent : node.isKeystone ? rare : node.ascendancyId ? rare : node.isNotable ? muted : lineColor;
      if (heatAlpha && !allocated.has(node.id) && !highlighted.has(node.id) && selected !== node.id) {
        ctx.globalAlpha = 1 - heatAlpha * (match ? .83 : .53);
      }
      ctx.fill();
      ctx.globalAlpha = 1;
      if (selected === node.id || highlighted.has(node.id)) {
        ctx.beginPath(); ctx.arc(x, y, size / 2 + (selected === node.id ? 3 : 1.5), 0, Math.PI * 2);
        ctx.strokeStyle = selected === node.id ? text : rare; ctx.lineWidth = 1.5; ctx.stroke();
      }
      continue;
    }
    if (icon && !node.isJewelSocket) {
      // Skill sprites have opaque square corners. Clip only the icon so ornate
      // frame details and the selection ring can extend beyond the circle.
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, size * .34, 0, Math.PI * 2);
      ctx.clip();
      draw(icon, size * .68);
      ctx.restore();
    } else if (frame && !node.isJewelSocket) {
      ctx.beginPath(); ctx.arc(x, y, size * .34, 0, Math.PI * 2);
      ctx.fillStyle = allocated.has(node.id) ? accent : rare; ctx.fill();
    }
    if (frame) draw(frame, size);
    else {
      ctx.beginPath(); ctx.arc(x, y, size / 2, 0, Math.PI * 2);
      if (icon && !node.isJewelSocket) { ctx.strokeStyle = allocated.has(node.id) ? accent : rare; ctx.lineWidth = 1; ctx.stroke(); }
      else { ctx.fillStyle = allocated.has(node.id) ? accent : rare; ctx.fill(); }
    }
    // Ascendancy frames have transparent padding outside their gold rim.
    const rimRadius = frame && frameKey.startsWith('AscendancyFrame') ? size * .4 + 2.5 : undefined;
    if (hovered === node.id) hoverRadius = rimRadius;
    if (selected === node.id || highlighted.has(node.id)) {
      const radius = rimRadius ?? size / 2 + (selected === node.id ? 6 : 4);
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = selected === node.id ? text : rare;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  const target = hovered && hovered !== selected && visibleIds.has(hovered) && nodeMap.get(hovered);
  if (target) {
    ctx.beginPath();
    ctx.arc(target.x * unit + camera.x, target.y * unit + camera.y,
      hoverRadius ?? treeNodeSize(target, unit) / 2 + 3, 0, Math.PI * 2);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

// At overview scale the normal search rings are smaller than a pointer target.
// Paint the match layer last so neighbouring nodes cannot obscure the markers.
export function drawTreeMatches(
  canvas: HTMLCanvasElement, camera: Camera, matches: IndexedTreeNode[],
  pins: IndexedTreeNode[], selected?: IndexedTreeNode, hovered?: IndexedTreeNode,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const style = getComputedStyle(canvas);
  const color = (name: string) => style.getPropertyValue(name).trim();
  const gold = color('--rare') || '#e1bb7b';
  const mint = color('--accent') || '#79d4be';
  const foreground = color('--text') || '#ededec';
  const bg = color('--bg') || '#111314';
  const width = canvas.clientWidth, height = canvas.clientHeight;
  ctx.save();
  ctx.setTransform(dpr(), 0, 0, dpr(), 0, 0);
  const overview = camera.scale <= .065;
  if (overview && matches.length) {
    ctx.fillStyle = bg;
    ctx.globalAlpha = .4;
    ctx.beginPath();
    ctx.arc(camera.x, camera.y, 13300 * camera.scale, 0, 2*Math.PI);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  const mark = (node: IndexedTreeNode, tone: string, kind: 'match' | 'pin' | 'focus') => {
    if (node.ascendancyId && camera.scale < branchOverview) return;
    const x = node.x * camera.scale + camera.x, y = node.y * camera.scale + camera.y;
    if (x < -65 || y < -65 || x > width + 65 || y > height + 65) return;
    const size = treeNodeSize(node, camera.scale);
    const major = node.isNotable || node.isKeystone;
    const radius = overview ? Math.max(major ? 3.6 : 1.6, size / 2 + (major ? 1 : 0)) : size / 2 + 3;
    const outer = radius + (kind === 'focus' ? 6 : kind === 'pin' ? 2 : 0);
    ctx.beginPath();
    if (kind === 'pin') ctx.rect(x - outer, y - outer, outer * 2, outer * 2);
    else ctx.arc(x, y, outer, 0, 2 * Math.PI);
    ctx.strokeStyle = bg;
    ctx.lineWidth = overview && !major ? 2 : 3.5;
    ctx.stroke();
    if (overview && kind !== 'focus') {
      ctx.fillStyle = tone;
      ctx.fill();
    }
    ctx.strokeStyle = tone;
    ctx.lineWidth = overview && kind !== 'focus' ? 1 : 2;
    ctx.stroke();
  };
  for (const node of matches) mark(node, gold, 'match');
  for (const node of pins) mark(node, mint, 'pin');
  if (selected) mark(selected, foreground, 'focus');
  if (hovered && hovered !== selected) mark(hovered, mint, 'focus');
  ctx.restore();
}
