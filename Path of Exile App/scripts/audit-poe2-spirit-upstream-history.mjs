import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const revision = '09b676c5f088b17f57b56087a6102ab59e25bbad';
const hashes = {
  act_int: 'f40a48f8190a19140f94359600b63801b84b89bb33c2ae6aa4986662a54723a0',
  act_str: 'eb1950bb682b8e7174f0c232021fdccbaa5918cb50aaeeee3f117346de9ad764',
  act_dex: '2f7a06638aa37f750e17a45624425d8f52c61bc21072b23e7702cdbc594e4537',
  other: '0a53192e4d5960053f5b40f286defbaa078b79e48f208f791ba3e51a8db9bc94',
};
const { rows } = JSON.parse(execFileSync(process.execPath,
  [fileURLToPath(new URL('./audit-poe2-spirit-source-sets.mjs', import.meta.url))],
  { maxBuffer: 20_000_000 }));
const blocks = new Map();
for (const [name, hash] of Object.entries(hashes)) {
  const url = `https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/${revision}/src/Data/Skills/${name}.lua`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== hash) throw new Error(`Hash mismatch: ${name}`);
  for (const [, id, body] of bytes.toString('utf8').matchAll(/^skills\["([^"]+)"\] = \{([\s\S]*?)^\}/gm)) {
    blocks.set(id, body);
  }
}
console.log(JSON.stringify({ revision, rows: rows.filter(row => row.classification === 'persistent-cost-missing')
  .map(row => {
    const body = blocks.get(row.grantId);
    return { name: row.name, grantId: row.grantId, statSetId: row.statSetId, found: !!body,
      flatCosts: [...(body ?? '').matchAll(/spiritReservationFlat\s*=\s*([\d.]+)/g)].map(match => Number(match[1])),
      reservationLines: (body ?? '').split('\n').filter(line => /spirit.*reserv|reserv.*spirit/i.test(line)).map(line => line.trim()) };
  }) }, null, 2));
