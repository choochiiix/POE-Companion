import { safeCardArtwork, type CardSnapshot, type Sections } from './build-card-model';

const W = 1200;
const pad = 44;
const inner = W - pad * 2;
const theme = { background: '#11191e', panel: '#1b272c', line: '#3b5058', text: '#f6f2e9', dim: '#b4c2c4', accent: '#87ddc5', amber: '#f1d197' };
type Painter = CanvasRenderingContext2D;

function loadArtwork(url: string | null | undefined): Promise<HTMLImageElement | null> {
  const source = safeCardArtwork(url);
  if (!source) return Promise.resolve(null);
  return new Promise(resolve => {
    const image = new Image();
    const timer = window.setTimeout(() => { image.onload = null; image.onerror = null; resolve(null); }, 3000);
    image.onload = () => { clearTimeout(timer); resolve(image); };
    image.onerror = () => { clearTimeout(timer); resolve(null); };
    image.src = source;
  });
}
function panel(ctx: Painter, x: number, y: number, width: number, height: number) {
  ctx.fillStyle = theme.panel;
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = theme.line;
  ctx.strokeRect(x + .5, y + .5, width - 1, height - 1);
}
function text(ctx: Painter, value: string, x: number, y: number, font: string, color = theme.text) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}
function fit(ctx: Painter, value: string, x: number, y: number, width: number, font: string, color = theme.text) {
  ctx.font = font;
  let result = value;
  if (ctx.measureText(result).width > width) {
    while (result && ctx.measureText(result + '…').width > width) result = result.slice(0, -1);
    result += '…';
  }
  text(ctx, result, x, y, font, color);
}
function wrap(ctx: Painter, content: string, x: number, y: number, width: number, lineHeight: number, maxLines: number, font: string, color = theme.text) {
  const words = content.trim().split(/\s+/);
  ctx.font = font;
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const attempt = current ? current + ' ' + word : word;
    if (current && ctx.measureText(attempt).width > width) {
      lines.push(current); current = word;
    } else current = attempt;
  }
  if (current) lines.push(current);
  lines.slice(0, maxLines).forEach((line, index) =>
    fit(ctx, line + (index === maxLines - 1 && lines.length > maxLines ? '…' : ''), x, y + index * lineHeight, width, font, color));
}
function contained(ctx: Painter, img: HTMLImageElement | null, x: number, y: number, width: number, height: number, label: string) {
  if (!img) {
    text(ctx, label.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase() || '—',
      x + 10, y + height * .65, '600 20px "Segoe UI", sans-serif', theme.dim);
    return;
  }
  const scale = Math.min(width / img.naturalWidth, height / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.drawImage(img, x + (width - w) / 2, y + (height - h) / 2, w, h);
}
function title(ctx: Painter, label: string, y: number) {
  text(ctx, label.toUpperCase(), pad, y, '600 19px "Segoe UI", sans-serif', theme.amber);
  ctx.strokeStyle = theme.line; ctx.beginPath(); ctx.moveTo(pad, y + 12); ctx.lineTo(W - pad, y + 12); ctx.stroke();
}

export async function renderBuildCard(snapshot: CardSnapshot, name: string, sections: Sections, notes: string): Promise<HTMLCanvasElement> {
  const linked = snapshot.linked.slice(0, 6);
  const gear = snapshot.gear.slice(0, 10);
  const statsHeight = sections.stats ? (snapshot.stats.length ? 328 : 110) : 0;
  const skillHeight = sections.skill ? 180 : 0;
  const gearHeight = sections.gear ? 74 + Math.max(1, Math.ceil(gear.length / 2)) * 68 : 0;
  const notesHeight = sections.notes && notes.trim() ? 158 : 0;
  const h = 330 + statsHeight + skillHeight + gearHeight + notesHeight + 110;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Canvas rendering unavailable.');
  const [portrait, skill, ...icons] = await Promise.all([
    loadArtwork(snapshot.portrait?.url), loadArtwork(sections.skill ? snapshot.skill.url : null),
    ...linked.map(row => loadArtwork(sections.skill ? row.url : null)),
    ...gear.map(row => loadArtwork(sections.gear ? row.url : null)),
  ]);
  const gradient = ctx.createLinearGradient(0, 0, W, h);
  gradient.addColorStop(0, '#18262a'); gradient.addColorStop(.48, theme.background); gradient.addColorStop(1, '#17232a');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, W, h);
  ctx.strokeStyle = theme.accent; ctx.strokeRect(18.5, 18.5, W - 37, h - 37);
  ctx.fillStyle = theme.amber; ctx.fillRect(pad, 42, 72, 4);
  text(ctx, 'POE COMPANION   /   BUILD SNAPSHOT', pad + 88, 49, '600 17px "Segoe UI", sans-serif', theme.amber);
  panel(ctx, pad, 78, 260, 226);
  if (portrait) {
    const cols = snapshot.portrait?.size === 'cover' ? 1 : Number(snapshot.portrait?.size.split('%')[0]) / 100 || 1;
    const rows = cols === 1 ? 1 : 2;
    const cellW = portrait.naturalWidth / cols, cellH = portrait.naturalHeight / rows;
    const pos = snapshot.portrait?.position.split(' ').map(Number.parseFloat) ?? [];
    const cellX = cols === 1 ? 0 : (pos[0] || 0) / 100 * (cols - 1);
    const cellY = rows === 1 ? 0 : (pos[1] || 0) / 100 * (rows - 1);
    const scale = Math.max(260 / cellW, 226 / cellH);
    const sourceW = 260 / scale, sourceH = 226 / scale;
    ctx.drawImage(portrait, cellX * cellW + (cellW - sourceW) / 2, cellY * cellH + (cellH - sourceH) / 2,
      sourceW, sourceH, pad, 78, 260, 226);
  } else {
    wrap(ctx, snapshot.className, pad + 18, 175, 224, 34, 2, '600 30px Georgia, serif', theme.dim);
    text(ctx, 'Artwork unavailable', pad + 18, 275, '19px "Segoe UI", sans-serif', theme.dim);
  }
  const tx = 336;
  wrap(ctx, name, tx, 135, W - pad - tx, 54, 2, '600 48px Georgia, serif');
  fit(ctx, [snapshot.className, snapshot.ascendancy].filter(Boolean).join(' · '), tx, 245, W - pad - tx,
    '600 28px "Segoe UI", sans-serif', theme.accent);
  fit(ctx, 'Level ' + snapshot.level + '  /  Weapon set ' + snapshot.set, tx, 279, W - pad - tx,
    '22px "Segoe UI", sans-serif', theme.dim);
  let y = 345;
  if (sections.stats) {
    title(ctx, 'Modeled character stats', y);
    if (!snapshot.stats.length) {
      text(ctx, 'Calculation unavailable for this snapshot.', pad, y + 57, '22px "Segoe UI", sans-serif', theme.amber);
    } else {
      const width = (inner - 30) / 4;
      snapshot.stats.forEach((stat, index) => {
        const x = pad + (index % 4) * (width + 10);
        const top = y + 26 + Math.floor(index / 4) * 93;
        panel(ctx, x, top, width, 84);
        fit(ctx, stat.label, x + 13, top + 19, width - 26, '18px "Segoe UI", sans-serif', theme.dim);
        fit(ctx, stat.value, x + 13, top + 51, width - 26, '600 30px "Segoe UI", sans-serif');
        text(ctx, stat.status, x + 13, top + 72, '16px "Segoe UI", sans-serif', stat.status === 'Verified' ? theme.accent : theme.amber);
      });
    }
    y += statsHeight;
  }
  if (sections.skill) {
    title(ctx, 'Selected skill & enabled support links', y);
    panel(ctx, pad, y + 26, 370, 115);
    contained(ctx, skill, pad + 10, y + 40, 75, 80, snapshot.skill.name);
    wrap(ctx, snapshot.skill.name, pad + 100, y + 63, 255, 25, 2, '600 22px "Segoe UI", sans-serif');
    text(ctx, 'Lv. ' + snapshot.skillLevel + ' · Quality ' + snapshot.skillQuality, pad + 100, y + 124, '17px "Segoe UI", sans-serif', theme.dim);
    linked.forEach((row, index) => {
      const x = 435 + index * 120;
      contained(ctx, icons[index], x, y + 31, 74, 65, row.name);
      wrap(ctx, row.name, x, y + 116, 112, 18, 2, '15px "Segoe UI", sans-serif', theme.dim);
    });
    if (!linked.length) text(ctx, 'No enabled support links', 435, y + 92, '20px "Segoe UI", sans-serif', theme.dim);
    if (snapshot.linked.length > linked.length) text(ctx, '+' + (snapshot.linked.length - linked.length) + ' more', 435, y + 155, '17px "Segoe UI", sans-serif', theme.dim);
    y += skillHeight;
  }
  if (sections.gear) {
    title(ctx, 'Equipped items · active weapon set', y);
    const width = (inner - 10) / 2;
    gear.forEach((row, index) => {
      const x = pad + (index % 2) * (width + 10);
      const top = y + 26 + Math.floor(index / 2) * 68;
      panel(ctx, x, top, width, 61);
      contained(ctx, icons[linked.length + index], x + 8, top + 4, 55, 53, row.name);
      text(ctx, row.slot, x + 78, top + 21, '16px "Segoe UI", sans-serif', theme.dim);
      fit(ctx, row.name, x + 78, top + 45, width - 91, '600 22px "Segoe UI", sans-serif');
    });
    if (!gear.length) text(ctx, 'No equipment recorded', pad, y + 60, '21px "Segoe UI", sans-serif', theme.dim);
    y += gearHeight;
  }
  if (notesHeight) {
    title(ctx, 'Build notes', y);
    wrap(ctx, notes, pad, y + 48, inner, 26, 4, '22px "Segoe UI", sans-serif', theme.dim);
    y += notesHeight;
  }
  title(ctx, snapshot.calculationStatus + ' · ' + snapshot.patch, y);
  fit(ctx, 'Campaign penalty ' + snapshot.penalty + '  /  Enemy resistance ' + snapshot.enemy +
    '  /  ' + snapshot.diagnosticCount + ' unresolved effects', pad, y + 43, inner, '19px "Segoe UI", sans-serif', theme.dim);
  fit(ctx, 'Independent Companion engine · Provisional values are incomplete mechanical subtotals.', pad, y + 73, inner,
    '18px "Segoe UI", sans-serif', theme.dim);
  return canvas;
}
