import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const app = fileURLToPath(new URL('../', import.meta.url));
export const files = {
  items: 'renderer/public/poe2/items/items.json',
  skills: 'renderer/public/poe2/skills/data.json',
  tree: 'renderer/public/poe2/tree/tree.json',
  theory: 'renderer/public/poe2/theory/index.json',
  augments: 'renderer/public/poe2/augments/index.json',
  character: 'renderer/public/poe2/character/classes.json',
};

/** Hash outside the normalized records so the offline checks and UI have one identity. */
export async function readSources({ hash = false } = {}) {
  const data = {};
  const hashes = {};
  let bytes = 0;
  for (const [key, relative] of Object.entries(files)) {
    const buffer = await readFile(path.join(app, relative));
    bytes += buffer.byteLength;
    if (hash) hashes[relative] = createHash('sha256').update(buffer).digest('hex');
    data[key === 'items' ? 'catalog' : key] = JSON.parse(buffer);
  }
  return { data, hashes, bytes };
}

export async function writeOrCheck(relative, report) {
  const output = path.join(app, relative);
  const expected = JSON.stringify(report, null, 2) + '\n';
  if (process.argv.includes('--check')) {
    const saved = (await readFile(output, 'utf8')).replaceAll('\r\n', '\n');
    if (saved !== expected)
      throw new Error(relative + ' has drifted. Regenerate it and review the change.');
  } else {
    await writeFile(output, expected);
  }
}
