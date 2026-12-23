import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { emitWorkshopAsset } from './poe2-workshop-output.mjs';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root));
const hash = data => createHash('sha256').update(data).digest('hex');
const directory = 'renderer/public/poe2/crafting/';
const targets = JSON.parse(await read(directory + 'targets.provenance.json'));
const inputs = {
  ...targets.sourceHashes,
  'data-sources/poe2/items/alloy-targets.json': '9a3f3e7eff63d6f8d3f988422f09d074d3a98195fc3aa35da4b27e97871621e5',
  'data-sources/poe2/items/runeforging-table.json': '16d2781f646edebc5074befa76ae52c6d9226aef246de5c8e636b6aab382105d',
};
for (const [path, sha256] of Object.entries(inputs)) {
  assert.match(path, /^(?:data-sources|renderer\/public)\/poe2\/[A-Za-z0-9_/-]+\.json$/);
  assert.equal(hash(await read(path)), sha256, path);
}
assert.equal(hash(await read(directory + 'targets.json')), targets.outputSha256);
const record = {
  sourceId: 'repoe-poe2-data',
  revision: targets.sourceRevision,
  sourceVersion: targets.patch,
  generator: { path: 'scripts/poe2-workshop-provenance.mjs', version: 1 },
  inputs: Object.entries(inputs).map(([path, sha256]) => ({ path, sha256 })),
  outputs: [
    { path: directory + 'targets.json', sha256: targets.outputSha256 },
    { path: directory + 'targets.provenance.json' },
    { path: directory + 'target-art/', kind: 'directory' },
  ],
  normalization: [
    'scripts/poe2-workshop-targets.mjs joins standalone gems, consumables and map bases by pinned metadata ID. The public provenance lists each image digest and exclusion.',
    'scripts/poe2-workshop-artifice.mjs joins the reviewed PoE2DB class and modifier keys to pinned RePoE rows. See the individual URLs and retrieval date in alloy-targets.json.',
    'scripts/poe2-workshop-runeforging.mjs resolves recipe targets, ingredient quantities and base properties from the dated table at https://poe2db.tw/us/Runeforging. Unresolved joins remain blocked.',
  ],
};
await emitWorkshopAsset(new URL('data-sources/poe2/items/workshop-provenance.json', root),
  JSON.stringify(record, null, 2) + '\n');
console.log('Checked', record.inputs.length, 'pinned Workshop inputs and', targets.counts.bases, 'targets.');
