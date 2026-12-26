import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { poe2VersionManifest } from '../renderer/src/features/poe2/patch-review/manifest.generated.ts';
import { starts } from '../renderer/src/features/poe2/studio/model.ts';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = async relative => JSON.parse(await readFile(resolve(app, relative), 'utf8'));
const [characters, skills, items] = await Promise.all([
  readJson('renderer/public/poe2/character/classes.json'),
  readJson('renderer/public/poe2/skills/data.json'),
  readJson('renderer/public/poe2/items/items.json'),
]);

const classNames = Object.keys(starts);
const classes = characters.classes.filter(row => classNames.includes(row.name));
const gemIds = new Set(Object.values(starts).flatMap(row => row.gems));
const gems = skills.gems.filter(row => [...gemIds].some(id => row.id.endsWith('/SkillGem' + id)));
const weaponNames = new Set(Object.values(starts).map(row => row.weapon));
const bases = items.bases.filter(row => weaponNames.has(row.name));
if (classes.length !== classNames.length || gems.length !== 22 || bases.length !== 8) {
  throw new Error(`Starter source parity failed: ${classes.length} classes, ${gems.length} gems, ${bases.length} weapon bases.`);
}
const payload = {
  snapshotId: poe2VersionManifest.active.snapshotVersion,
  patch: poe2VersionManifest.active.patch,
  characters,
  skills: { gems },
  items: { bases },
};
const output = resolve(app, 'renderer/public/poe2/studio/starter-data.json');
await mkdir(dirname(output), { recursive: true });
const encoded = JSON.stringify(payload) + '\n';
if (process.argv.includes('--check')) {
  if ((await readFile(output, 'utf8')).replaceAll('\r\n', '\n') !== encoded) throw Error('Regenerate the starter catalog.');
} else await writeFile(output, encoded);
console.log(`Validated ${output} (${Buffer.byteLength(JSON.stringify(payload))} bytes)`);
