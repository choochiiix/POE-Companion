import { readFileSync } from 'node:fs';
import { parsePoe2StatLine } from '../renderer/src/features/poe2/calculations-adapter.ts';

const read = path => JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + path, import.meta.url), 'utf8'));
const items = read('items/items.json');
const tree = read('tree/tree.json');
const skills = read('skills/data.json');
const families = new Map();
const errors = [];
function inspect(text, id, domain, family) {
  let status;
  try {
    const effects = parsePoe2StatLine(text, id);
    status = effects.length ? 'textRecognized' : 'unrecognized';
  } catch (error) {
    status = 'exception';
    errors.push({ id, message: String(error) });
  }
  const key = JSON.stringify([domain, family, status]);
  const row = families.get(key) ?? { domain, family, status, count: 0, examples: [] };
  row.count++;
  if (row.examples.length < 3) row.examples.push({ id, text });
  families.set(key, row);
  return status;
}
const counts = { bases: items.bases.length, uniqueItems: items.uniques.length, modifiers: items.mods.length,
  treeNodes: Object.keys(tree.nodes).length, statBearingNodes: 0, treeLines: 0,
  selectableSkills: skills.gems.filter(g => g.selectable && g.gemType === 'active').length,
  selectableSupports: skills.gems.filter(g => g.selectable && g.gemType === 'support').length,
  selectableSpirit: skills.gems.filter(g => g.selectable && g.gemType === 'spirit').length };
for (const mod of items.mods) inspect(mod.text ?? '', mod.id, 'itemModifier', mod.family ?? 'unknown');
for (const [id, node] of Object.entries(tree.nodes)) {
  const lines = Array.isArray(node.stats) ? node.stats.filter(line => typeof line === 'string' && line.trim()) : [];
  if (lines.length) counts.statBearingNodes++;
  for (const [index, line] of lines.entries()) {
    counts.treeLines++;
    const plain = line.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_match, key, display) => display ?? key);
    const family = plain.replace(/\d+(?:\.\d+)?/g, '#');
    inspect(line, `${id}:${index}`, 'passiveLine', family);
  }
}
const rows = [...families.values()].sort((a,b) => a.domain.localeCompare(b.domain) || a.family.localeCompare(b.family) || a.status.localeCompare(b.status));
const totals = {};
for (const row of rows) {
  const key = `${row.domain}.${row.status}`;
  totals[key] = (totals[key] ?? 0) + row.count;
}
console.log(JSON.stringify({ schemaVersion: 1, counts, totals, ...(!process.argv.includes('--summary') ? { families: rows } : {}), errors,
  limitations: ['Text recognition only. Structured stat identity, scope, legality, quality, variants and numerical verification require separate checks.',
    'Skill counts describe selectable records only. No skill or support is declared eligible by this inventory.'] }, null, 2));
if (errors.length) process.exitCode = 1;
