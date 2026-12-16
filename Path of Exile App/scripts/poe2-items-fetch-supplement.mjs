import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceRoot = path.join(appRoot, 'data-sources/poe2/items/raw/pob2');
const sourceId = 'path-of-building-community-poe2';
const revision = '3d6df1a6600976d50131baa5698e606f31e51db5';
const version = 'v0.26.0';
const repository = 'https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2';
const rawRoot = `https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/${revision}/`;
const apiUrl = `https://api.github.com/repos/PathOfBuildingCommunity/PathOfBuilding-PoE2/git/trees/${revision}?recursive=1`;

const response = await fetch(apiUrl, { headers: { 'User-Agent': 'POE-Companion item data archive' } });
if (!response.ok) throw new Error(`Unable to read pinned PoB2 source tree (${response.status})`);
const tree = await response.json();
const paths = (tree.tree ?? [])
  .map(entry => entry.path)
  .filter(file => file.startsWith('src/Data/Uniques/') && file.endsWith('.lua'))
  .sort();
if (!paths.length) throw new Error('Pinned PoB2 tree did not contain unique item records');
paths.push('LICENSE.md');

const files = [];
for (const relativePath of paths) {
  const fileUrl = `${rawRoot}${relativePath.split('/').map(encodeURIComponent).join('/')}`;
  const fileResponse = await fetch(fileUrl, { headers: { 'User-Agent': 'POE-Companion item data archive' } });
  if (!fileResponse.ok) throw new Error(`Unable to download ${relativePath} (${fileResponse.status})`);
  const bytes = Buffer.from(await fileResponse.arrayBuffer());
  const outputPath = path.join(sourceRoot, relativePath);
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, bytes);
  files.push({
    path: path.relative(appRoot, outputPath).replaceAll(path.sep, '/'),
    sourcePath: relativePath,
    url: fileUrl,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  });
}

const manifest = {
  sourceId,
  repository,
  revision,
  version,
  retrievedOn: new Date().toISOString().slice(0, 10),
  files,
};
const manifestPath = path.join(appRoot, 'data-sources/poe2/items/pob2-provenance.json');
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Archived ${files.length - 1} unique data files and license from ${version} (${revision.slice(0, 7)}).`);
