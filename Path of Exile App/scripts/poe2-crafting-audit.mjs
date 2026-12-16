import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEngine, parseCatalog } from '../crafting-engine/poe2/index.ts';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const catalogPath = resolve(root, 'renderer/public/poe2/items/items.json');
const catalog = parseCatalog(JSON.parse(await readFile(catalogPath, 'utf8')));
const equipmentBases = catalog.bases.filter((base) => base.allowedSlots.length > 0 && base.modPool.length > 0);
let linkedModifiers = 0;
let linkedBases = 0;

for (const base of equipmentBases) {
  const engine = createEngine(catalog, base);
  assert.equal(engine.base.id, base.id);
  assert.equal(engine.mods.length, base.modPool.length);
  if (base.modPoolLinks) {
    linkedBases++;
    linkedModifiers += base.modPoolLinks.length;
    assert.deepEqual(new Set(base.modPoolLinks.map((link) => link.id)), new Set(base.modPool));
  }
}

console.log(JSON.stringify({
  game: catalog.game,
  patch: catalog.patch,
  bases: catalog.bases.length,
  modifiers: catalog.mods.length,
  equipmentBasesWithPools: equipmentBases.length,
  basesWithPerBaseAffixRules: linkedBases,
  perBaseAffixLinks: linkedModifiers,
}, null, 2));
