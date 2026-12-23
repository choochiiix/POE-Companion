import { readFile, writeFile } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';

/** Reproduce the output in memory for --check. Never rewrite a stale file while verifying. */
export function emitWorkshopFile(path, contents) {
  if (typeof contents !== 'string' || !contents.trim()) throw Error('Empty Workshop output ' + path);
  if (process.argv.includes('--check')) {
    if (readFileSync(path, 'utf8').replaceAll('\r\n', '\n') !== contents.replaceAll('\r\n', '\n'))
      throw Error('Stale Workshop output ' + path);
  } else {
    writeFileSync(path, contents);
  }
}

/** Public data and bundled art are byte-pinned, including line endings. */
export async function emitWorkshopAsset(path, value) {
  const expected = Buffer.from(value);
  if (!expected.length) throw new Error('Empty Workshop asset ' + path);
  if (!process.argv.includes('--check')) return writeFile(path, expected);
  // Never let an absent output look like an absent raw image to the importer's ENOENT handler.
  const actual = await readFile(path).catch(error => {
    throw new Error('Missing or unreadable Workshop asset ' + path, { cause: error });
  });
  if (!expected.equals(actual)) throw new Error('Stale Workshop asset ' + path);
}
