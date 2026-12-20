import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const readJson = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const provenance = await readJson('data-sources/poe2/items/pob2-provenance.json');
const source = provenance.files.find(entry => entry.sourcePath === 'src/Data/Bases/sceptre.lua');
assert.ok(source, 'pinned sceptre base source is listed in provenance');
const raw = await readFile(new URL(`data-sources/poe2/items/raw/pob2/${source.sourcePath}`, root));
assert.equal(createHash('sha256').update(raw).digest('hex'), source.sha256, 'source hash matches provenance');

const sourceSpirit = new Map();
for (const match of raw.toString('utf8').matchAll(/itemBases\["([^"]+)"\]\s*=\s*\{([\s\S]*?)\n\}/g)) {
  const spirit = match[2].match(/\bspirit\s*=\s*(\d+)\s*,/);
  if (spirit) sourceSpirit.set(match[1], Number(spirit[1]));
}
const catalog = await readJson('renderer/public/poe2/items/items.json');
const sceptres = catalog.bases.filter(base => /sceptre/i.test(base.itemClass));
assert.ok(sceptres.length > 0, 'released sceptre bases exist in the generated catalog');
for (const base of sceptres) {
  assert.equal(sourceSpirit.get(base.id), 100, `${base.id} source declares 100 Spirit`);
  assert.equal(base.baseStats.spirit, 100, `${base.id} output preserves 100 Spirit`);
}
console.log(`PASS ${sceptres.length} released sceptre bases have pinned Spirit 100.`);
