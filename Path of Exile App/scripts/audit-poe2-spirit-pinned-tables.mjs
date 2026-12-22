import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pob = 'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/3d6df1a6600976d50131baa5698e606f31e51db5/src/';
const repo = 'https://raw.githubusercontent.com/repoe-fork/poe2/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data/';
const tables = [
  [pob, 'Data/Minions.lua', 'e7179200509d57cc16bcea700ac8ded80514daff740293ef079d901045ab74d3'],
  [pob, 'Data/Costs.lua', 'bccd61c9124166faffa172658179c15710450ceea8567d139f132f483f417b71'],
  [pob, 'Data/Skills/minion.lua', 'cb506cc85bb26364f7d44bec522ace7dfe2e82d1bdb02340fd8468dffbf61ccd'],
  [pob, 'Data/Skills/spectre.lua', '1fe29d11a5339c4a1ee13289794fe04fcf0ac078697efd7672b356f48498dbb3'],
  [pob, 'Data/Skills/other.lua', '7df28949cdf4112ee7bcb9089d80b242e2d122007c1eb571ba799806a82ad6a6'],
  [repo, 'stat_translations/meta_gem_stat_descriptions.json', '7aae4754f9c4f2cdc23c81e70dbd45aec330bfa21a9414a70eb01f2e0118468c'],
  [repo, 'stat_translations/active_skill_gem_stat_descriptions.json', '3c1f7a79d510ada7dd2c2dbf6fc566abd3f9902d2cc230e40406e41c2877b44f'],
  [repo, 'stat_translations/skill_stat_descriptions.json', '7acaf1eb3ff0cae6c8aa86183b7474133a1258a3aa0dd3149e834cb5b3355e1f'],
];
const sources = new Map();
for (const [base, path, hash] of tables) {
  const response = await fetch(base + path);
  if (!response.ok) throw new Error(path + ': HTTP ' + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== hash) throw new Error('Hash mismatch: ' + path);
  sources.set(path, bytes.toString('utf8'));
}
const audit = JSON.parse(execFileSync(process.execPath, ['--experimental-strip-types',
  fileURLToPath(new URL('./audit-poe2-spirit-source-sets.mjs', import.meta.url))],
  { encoding: 'utf8', maxBuffer: 20_000_000 }));
const raw = JSON.parse(readFileSync(new URL('../data-sources/poe2/skills/raw/skills.json', import.meta.url)));
const minionIds = new Set([...sources.get('Data/Minions.lua').matchAll(/^minions\["([^"]+)"\] = \{/gm)].map(m => m[1]));
const skillSources = ['Data/Skills/minion.lua', 'Data/Skills/spectre.lua', 'Data/Skills/other.lua']
  .map(path => sources.get(path)).concat(['act_int', 'act_str', 'act_dex'].map(name =>
    readFileSync(new URL('../data-sources/poe2/skills/pob2/' + name + '.lua', import.meta.url), 'utf8')));
const blocks = new Map(skillSources.flatMap(s => [...s.matchAll(/^skills\["([^"]+)"\] = \{([\s\S]*?)^\}/gm)].map(([, id, body]) => [id, body])));
const rows = audit.rows.filter(r => r.classification === 'persistent-cost-missing' && r.sourceHasReservation)
  .map(row => {
    const body = blocks.get(row.grantId);
    const rawKeys = new Set();
    const visit = value => {
      if (!value || typeof value !== 'object') return;
      for (const [key, child] of Object.entries(value)) {
        if (/spirit|reserv/i.test(key)) rawKeys.add(key);
        visit(child);
      }
    };
    visit(raw[row.grantId]);
    return { name: row.name, grantId: row.grantId, skillBlockFound: body !== undefined,
      rawReservationKeys: [...rawKeys], directMinionIdentity: minionIds.has(row.grantId),
      flatCosts: [...(body ?? '').matchAll(/spiritReservationFlat\s*=\s*([\d.]+)/g)].map(m => Number(m[1])),
      percentCosts: [...(body ?? '').matchAll(/spiritReservationPercent\s*=\s*([\d.]+)/g)].map(m => Number(m[1])),
      minionReferences: [...(body ?? '').matchAll(/(?:minionId|MinionId)\s*=\s*"([^"]+)"/g)].map(m => m[1]),
    };
  });
console.log(JSON.stringify({ rows, tables: tables.map(([, path, sha256]) => ({ path, sha256 })),
  scope: 'Exact grant identity and explicit numeric fields only. Minion default values are not skill costs.' }));
