import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const revision = '5fd57bd592f1d08a9768e3283aa14ba7fbc71511';
const source = resolve(root, '.validation/poe2-pinned/poe2-' + revision + '/data');
const raw = resolve(root, 'data-sources/poe2/augments');
const output = resolve(root, 'renderer/public/poe2/augments');
await mkdir(raw, {recursive: true});
await mkdir(output + '/art', {recursive: true});
const bytes = await readFile(resolve(raw, '../items/raw/augments.json'));

const bases = JSON.parse(await readFile(resolve(raw, '../items/raw/base_items.json'), 'utf8'));
const augments = JSON.parse(bytes);
const clean = str => str?.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1');
const entries = [];
const missing = [];
const excluded = [];
for (const [id, augment] of Object.entries(augments)) {
  const base = bases[id];
  if (base?.release_state !== 'released') {
    excluded.push(id);
    continue;
  }
  const art = base.visual_identity?.dds_file?.replace(/\.dds$/i, '.webp');
  let icon = null;
  if (art && /^Art\/[\w\/.-]+\.webp$/.test(art) && !art.includes('..')) {
    try {
      const image = await readFile(resolve(source, art));
      const filename = createHash('sha256').update(image).digest('hex').slice(0, 24) + '.webp';
      await writeFile(resolve(output, 'art', filename), image);
      icon = '/poe2/augments/art/' + filename;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  if (!icon) missing.push(id);
  entries.push({
    id, name: base.name, icon, type: clean(augment.type_name), level: augment.required_level,
    limit: clean(augment.limit),
    targets: Object.entries(augment.categories).map(([category, data]) => ({
      category, effects: data.stat_text?.map(clean) ?? [], bonded: data.bonded_stat_text?.map(clean) ?? [],
    })),
  });
}
const report = { revision, version: '1.0.0.2.8', total: Object.keys(augments).length,
  included: entries.length, excluded, missing };
await writeFile(resolve(output, 'index.json'), JSON.stringify({report, entries}));
console.log(report);
