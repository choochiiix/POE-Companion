import assert from 'node:assert/strict';
import { milestoneArt } from './poe2-workshop-art-scope.mjs';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { workshopTier as tierOf } from '../crafting-engine/poe2/tier.ts';
import { makeServer } from '../crafting-ui/server.mjs';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const reportFile = join(root, 'docs/POE2-WORKSHOP-ART.json');
const outputRoot = join(root, '.validation/poe2-workshop-art');
const profileRoot = join(outputRoot, 'edge-profile');
const check = process.argv.includes('--check');
const strict = process.argv.includes('--strict');
const publicMode = process.argv.includes('--public');
const mode = publicMode ? 'public' : 'built';
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = async (path) => JSON.parse(await readFile(join(root, path), 'utf8'));
const require = createRequire(import.meta.url);
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

export function verifyWebpBytes(bytes) {
  if (!Buffer.isBuffer(bytes)) bytes = Buffer.from(bytes);
  if (bytes.length < 16 || bytes.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      bytes.subarray(8, 12).toString('ascii') !== 'WEBP') return {ok: false, reason: 'invalid-webp-signature'};
  return {ok: true, sha256: sha(bytes), bytes: bytes.length};
}

export function verifyDecodedPixels({width, height, opaquePixels, distinctColors, colorRange, expectedSha256, actualSha256}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0)
    return {ok: false, reason: 'invalid-dimensions'};
  if (opaquePixels <= 0 || distinctColors <= 1 || colorRange < 3)
    return {ok: false, reason: 'blank-image'};
  if (expectedSha256 && actualSha256 !== expectedSha256)
    return {ok: false, reason: 'identity-digest-mismatch'};
  return {ok: true};
}

async function negativeControls(page) {
  const broken = verifyWebpBytes(Buffer.from('not a webp'));
  assert.equal(broken.ok, false);
  assert.equal(broken.reason, 'invalid-webp-signature');
  const blankDataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 32; canvas.height = 32;
    const context = canvas.getContext('2d'); context.fillStyle = '#222'; context.fillRect(0, 0, 32, 32);
    return canvas.toDataURL('image/webp');
  });
  const blankBytes = Buffer.from(blankDataUrl.split(',')[1], 'base64');
  const blankSignature = verifyWebpBytes(blankBytes);
  assert.equal(blankSignature.ok, true);
  const blankPixels = await page.evaluate(async (src) => {
    const image = new Image(); image.src = src; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
    const {data} = context.getImageData(0, 0, canvas.width, canvas.height);
    const distinct = new Set(); let min = 255, max = 0, opaquePixels = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] >= 8) {
      opaquePixels++; const value = Math.round((data[i] + data[i + 1] + data[i + 2]) / 3);
      min = Math.min(min, value); max = Math.max(max, value); distinct.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
    }
    return {width: canvas.width, height: canvas.height, opaquePixels, distinctColors: distinct.size, colorRange: max - min};
  }, blankDataUrl);
  const blank = verifyDecodedPixels({...blankPixels, expectedSha256: blankSignature.sha256, actualSha256: blankSignature.sha256});
  assert.equal(blank.reason, 'blank-image');
  const wrong = verifyDecodedPixels({width: 48, height: 48, opaquePixels: 100, distinctColors: 6,
    colorRange: 90, expectedSha256: 'a'.repeat(64), actualSha256: 'b'.repeat(64)});
  assert.equal(wrong.reason, 'identity-digest-mismatch');
  const dimensions = verifyDecodedPixels({width: 0, height: 1, opaquePixels: 1, distinctColors: 5,
    colorRange: 50, expectedSha256: undefined, actualSha256: undefined});
  assert.equal(dimensions.reason, 'invalid-dimensions');
  return [
    {fixture: 'broken-webp-signature', detectedAs: broken.reason},
    {fixture: 'uniform-blank-image', detectedAs: blank.reason},
    {fixture: 'wrong-identity-hash', detectedAs: wrong.reason},
    {fixture: 'zero-dimensions', detectedAs: dimensions.reason},
  ];
}

const currencyCatalog = await readJson('renderer/public/poe2/currency/catalog.json');
const augmentCatalog = await readJson('renderer/public/poe2/augments/index.json');
const currencyProv = await readJson('data-sources/poe2/crafting/provenance.json');
const augmentProv = await readJson('data-sources/poe2/augments/provenance.json');
const rawBases = await readJson('data-sources/poe2/items/raw/base_items.json');
const augmentAssets = new Map(augmentProv.assets.map(row => [row.id, row]));
const currencyAssets = new Map((currencyProv.assets ?? []).map((asset) => [asset.id, asset]));
const currencyMissing = new Map((currencyProv.missingArt ?? currencyProv.unresolved ?? []).map((entry) => [entry.id, entry]));
const all = [
  ...currencyCatalog.currencies.map((entry) => ({...entry, group: 'currency', category: entry.category || 'Uncategorized'})),
  ...augmentCatalog.entries.map((entry) => ({...entry, group: 'augment', category: entry.type || 'Uncategorized'})),
];

const server = makeServer();
await new Promise((resolveListen, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolveListen);
});
const address = server.address();
const origin = `http://127.0.0.1:${address.port}`;
let context;
let failureCount = 0;
const entries = [];
const errors = [];
const sheets = [];
const duplicateGroups = new Map();
const serverRequests = new Map();

try {
  await mkdir(outputRoot, {recursive: true});
  if (!check) await rm(profileRoot, {recursive: true, force: true});
  context = await playwright.chromium.launchPersistentContext(profileRoot, {
    channel: 'msedge', headless: true, viewport: {width: 1260, height: 980},
    reducedMotion: 'reduce', args: ['--disable-extensions'],
  });
  const page = context.pages()[0] ?? await context.newPage();
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/poe2/')) serverRequests.set(path, (serverRequests.get(path) ?? 0) + 1);
  });
  if (!publicMode) {
    const response = await page.goto(origin, {waitUntil: 'domcontentloaded'});
    assert.ok(response?.ok(), `Built renderer failed to load at ${origin}`);
  } else {
    const response = await page.goto(`${origin}/poe2/augments/index.json`, {waitUntil: 'domcontentloaded'});
    assert.ok(response?.ok(), 'Loopback server did not expose public catalog assets');
  }

  for (const item of all) {
    const id = item.id;
    const icon = item.icon ?? null;
    const source = item.group === 'currency' ? currencyAssets.get(id) : augmentAssets.get(id);
    const lead = item.group === 'augment' ? augmentProv.unresolvedArt?.find((row) => row.id === id) :
      currencyMissing.get(id);
    if (!icon) {
      entries.push({group: item.group, category: item.category, id, name: item.name, tier: tierOf(item),
        icon: null, status: 'missing', reason: item.artReason || lead?.reason || lead?.rights || 'No catalog artwork',
        provenance: lead ?? null});
      continue;
    }
    const safe = /^\/poe2\/[a-z0-9/_-]+\.[a-z0-9]+$/i.test(icon) && !icon.includes('..');
    if (!safe) {
      entries.push({group: item.group, category: item.category, id, name: item.name, tier: tierOf(item), icon,
        status: 'invalid', reason: 'unsafe-icon-path'});
      errors.push(`${id}: unsafe icon path ${icon}`); failureCount++;
      continue;
    }
    let bytes;
    try {
      const response = await page.request.get(origin + icon);
      if (!response.ok()) throw new Error(`HTTP ${response.status()}`);
      bytes = Buffer.from(await response.body());
    } catch (error) {
      entries.push({group: item.group, category: item.category, id, name: item.name, tier: tierOf(item), icon,
        status: 'invalid', reason: `asset-unavailable: ${error.message}`});
      errors.push(`${id}: ${error.message}`); failureCount++;
      continue;
    }
    const byteResult = verifyWebpBytes(bytes);
    const digest = sha(bytes);
    const expectedDigest = source?.sha256;
    const expectedValid = typeof expectedDigest === 'string' && /^[a-f\d]{64}$/i.test(expectedDigest);
    const dds = rawBases[id]?.visual_identity?.dds_file;
    const expectedMatch = digest === expectedDigest && !!dds && source.id === id &&
      (item.group === 'currency'
        ? source.ddsPath === dds && source.name === item.name &&
          icon === '/poe2/crafting/currency/' + source.output
        : source.icon === icon && source.dds === dds);
    const validation = byteResult.ok && expectedValid && expectedMatch ? {ok: true} :
      !byteResult.ok ? byteResult : {ok: false, reason: expectedValid ? 'identity-digest-mismatch' : 'missing-provenance-digest'};
    if (!validation.ok) {
      entries.push({group: item.group, category: item.category, id, name: item.name, tier: tierOf(item), icon,
        status: 'invalid', sha256: digest, expectedSha256: expectedDigest ?? null, reason: validation.reason});
      errors.push(`${id}: ${validation.reason}`); failureCount++;
      continue;
    }
    const imageQuality = await page.evaluate(async ({src}) => {
      const image = new Image(); image.src = src;
      try { await image.decode(); } catch { return {ok: false, reason: 'decode-failed'}; }
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      if (!canvas.width || !canvas.height) return {ok: false, reason: 'invalid-dimensions'};
      const ctx = canvas.getContext('2d', {willReadFrequently: true});
      if (!ctx) return {ok: false, reason: 'canvas-unavailable'};
      ctx.drawImage(image, 0, 0);
      const {data} = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let opaquePixels = 0, transparentPixels = 0, min = 255, max = 0;
      const colors = new Set();
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 8) { transparentPixels++; continue; }
        opaquePixels++;
        const value = Math.round((data[i] + data[i + 1] + data[i + 2]) / 3);
        min = Math.min(min, value); max = Math.max(max, value);
        colors.add(`${data[i] >> 4},${data[i + 1] >> 4},${data[i + 2] >> 4}`);
      }
      return {width: canvas.width, height: canvas.height, opaquePixels, transparentPixels, distinctColors: colors.size,
        colorRange: max - min};
    }, {src: icon});
    const decoded = imageQuality.transparentPixels === 0
      ? {ok:false, reason:'missing-icon-transparency'}
      : verifyDecodedPixels({...imageQuality, expectedSha256: expectedDigest, actualSha256: digest});
    if (!decoded.ok) {
      entries.push({group: item.group, category: item.category, id, name: item.name, tier: tierOf(item), icon,
        status: 'invalid', sha256: digest, dimensions: [imageQuality.width, imageQuality.height], reason: decoded.reason});
      errors.push(`${id}: ${decoded.reason}`); failureCount++;
      continue;
    }
    const result = {group: item.group, category: item.category, id, name: item.name, tier: tierOf(item), icon,
      status: 'verified', sha256: digest, expectedSha256: expectedDigest, dimensions: [imageQuality.width, imageQuality.height],
      transparentPixels: imageQuality.transparentPixels, visiblePixels: imageQuality.opaquePixels,
      provenance: item.group === 'currency' ? {path: 'data-sources/poe2/crafting/provenance.json', id,
        revision: currencyProv.revision, dds, output: source.output, sha256: source.sha256} :
        {path: 'data-sources/poe2/augments/provenance.json', revision: augmentProv.revision,
          dds: source.dds, sha256: source.sha256}};
    entries.push(result);
    const group = duplicateGroups.get(digest) ?? [];
    group.push({group: item.group, category: item.category, id, name: item.name});
    duplicateGroups.set(digest, group);
  }

  const duplicateAnalysis = [...duplicateGroups.entries()].filter(([, items]) => items.length > 1)
    .map(([digest, items]) => ({sha256: digest, count: items.length, sharedAcross: [...new Set(items.map((item) => item.category))].length > 1,
      items})).sort((a, b) => a.sha256.localeCompare(b.sha256));

  const groups = new Map();
  for (const item of all) {
    const key = `${item.group}-${item.category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const values = groups.get(key) ?? [];
    values.push(item); groups.set(key, values);
  }
  for (const [name, items] of groups) {
    const segmentSize = 60;
    for (let offset = 0; offset < items.length; offset += segmentSize) {
      const batch = items.slice(offset, offset + segmentSize);
      const filename = `${name}${items.length > segmentSize ? `-${Math.floor(offset / segmentSize) + 1}` : ''}.png`;
      const cells = batch.map((item) => `<article><div class="icon">${item.icon ? `<img src="${origin}${item.icon}">` : '<span class="missing">MISSING ART</span>'}</div><b>${escapeHtml(item.name)}</b><small>${escapeHtml(tierOf(item))}</small><code>${escapeHtml(item.id)}</code></article>`).join('');
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;padding:18px;background:#101218;color:#eee;font:13px Segoe UI,Arial}.title{font-size:18px;margin:0 0 14px}.grid{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}article{min-height:146px;padding:8px;background:#1d212a;border:1px solid #454b58;border-radius:7px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:4px}.icon{height:76px;width:92px;display:grid;place-items:center;background:#11151b;border-radius:5px}.icon img{max-width:64px;max-height:68px;object-fit:contain;image-rendering:auto}.missing{color:#ff7979;font-weight:700;font-size:11px}b{font-size:12px;line-height:1.2}small{color:#b9c3d3}code{font-size:8px;color:#96a5bb;overflow-wrap:anywhere}</style></head><body><h1 class="title">POE Companion · ${escapeHtml(name)} · ${offset + 1}–${offset + batch.length} of ${items.length}</h1><main class="grid">${cells}</main></body></html>`;
      await page.setViewportSize({ width: 1260, height: 180 });
      await page.setContent(html, {waitUntil: 'load'});
      await page.evaluate(async () => Promise.all([...document.images].map(img => img.decode())));
      assert.equal(await page.locator('article').count(), batch.length);
      const target = join(outputRoot, 'sheets', filename);
      await mkdir(dirname(target), {recursive: true});
      const png = await page.screenshot({path: target, fullPage: true});
      const bounds = await page.locator('article').last().boundingBox();
      assert.ok(bounds && png.readUInt32BE(20) >= bounds.y + bounds.height, 'Contact sheet clipped ' + name);
      sheets.push({file: `.validation/poe2-workshop-art/sheets/${filename}`, category: name,
        itemCount: batch.length, missingCount: batch.filter((item) => !item.icon).length});
    }
  }
  const counts = {
    total: entries.length,
    verified: entries.filter((entry) => entry.status === 'verified').length,
    missing: entries.filter((entry) => entry.status === 'missing').length,
    invalid: entries.filter((entry) => entry.status === 'invalid').length,
    byGroup: Object.fromEntries(['currency', 'augment'].map((group) => [group, {
      total: entries.filter((entry) => entry.group === group).length,
      verified: entries.filter((entry) => entry.group === group && entry.status === 'verified').length,
      missing: entries.filter((entry) => entry.group === group && entry.status === 'missing').length,
    }])),
  };
  const milestone = milestoneArt(entries);
  const report = {schemaVersion: 1, mode, milestone, inputs: {
    currencyCatalogSha256: sha(Buffer.from(JSON.stringify(currencyCatalog))),
    augmentCatalogSha256: sha(Buffer.from(JSON.stringify(augmentCatalog))),
    currencyProvenanceSha256: sha(Buffer.from(JSON.stringify(currencyProv))),
    augmentProvenanceSha256: sha(Buffer.from(JSON.stringify(augmentProv))),
  }, counts, duplicateAnalysis, negativeControls: await negativeControls(page), sheets, entries,
    server: {adapter: 'crafting-ui/server.mjs makeServer', origin: '127.0.0.1 loopback', requests: serverRequests.size}, errors};
  const text = `${JSON.stringify(report, null, 2)}\n`;
  if (check) {
    const existing = await readFile(reportFile, 'utf8');
    assert.equal(sha(Buffer.from(existing.replaceAll('\r\n','\n'))), sha(Buffer.from(text)), 'Art audit drift detected. Rerun without --check.');
  }
  else await writeFile(reportFile, text);
  console.log(JSON.stringify({mode, counts, duplicateGroups: duplicateAnalysis.length,
    sheets: sheets.length, strict, errors}, null, 2));
  if (failureCount > 0 || strict && milestone.verified !== milestone.required) process.exitCode = 1;
} finally {
  await context?.close();
  await new Promise((resolveClose) => server.close(resolveClose));
  server.closeAllConnections?.();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));
}
