// Offline verifier for exact unique identity/base evidence used by Runeforging.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const readJson = name => JSON.parse(readFileSync(new URL(name, root), 'utf8'));
const evidence = readJson('data-sources/poe2/items/runeforging-unique-evidence.json');
const recipes = readJson('data-sources/poe2/items/runeforging-table.json');
const catalog = readJson('renderer/public/poe2/items/items.json');
const raw = readJson('data-sources/poe2/items/raw/uniques.json');
const rawRoot = fileURLToPath(new URL('data-sources/poe2/items/raw/pob2/src/Data/Uniques/', root));
const errors = [];
const check = (condition, message) => {
  if (!condition) errors.push(message);
};

function allFiles(directory) {
  return readdirSync(directory).flatMap(name => {
    const file = path.join(directory, name);
    return statSync(file).isDirectory() ? allFiles(file) : [file];
  });
}

function resolveBase(name, hintIndex) {
  let matches = catalog.bases.filter(base => base.name === name);
  if (hintIndex == null) return matches.length === 1 ? matches[0] : undefined;
  const hint = recipes.tooltips[hintIndex];
  if (!hint) return undefined;
  matches = matches.filter(base => (!hint.level || !base.level || base.level === hint.level) &&
    Object.entries(hint.stats).every(([key, value]) =>
      Math.abs(base.baseStats[key] - value) <= (key === 'attack_time' ? 4 : 0)));
  if (matches.length > 1 && hint.implicitHint)
    matches = matches.filter(base => base.implicit.some(mod => mod.id.includes(hint.implicitHint)));
  return matches.length === 1 ? matches[0] : undefined;
}

check(evidence.patch === catalog.patch, 'Evidence patch differs from the pinned item catalog.');
check(evidence.recipeSource === 'https://poe2db.tw/us/Runeforging', 'Unexpected recipe source.');
check(Array.isArray(evidence.records), 'Evidence records must be an array.');
const uniqueIds = new Set();
const recipeRows = new Set();
let rowCount = 0;
const detailText = new Map();
for (const file of allFiles(rawRoot)) {
  if (!file.endsWith('.lua')) continue;
  detailText.set(file, readFileSync(file, 'utf8'));
}

for (const record of evidence.records) {
  const label = `${record.name} (raw ${record.recordId})`;
  check(typeof record.recordId === 'string' && /^\d+$/.test(record.recordId), `${label}: invalid raw ID.`);
  check(!uniqueIds.has(record.recordId), `${label}: duplicate evidence record.`);
  uniqueIds.add(record.recordId);
  check(typeof record.name === 'string' && record.name.length > 0, `${label}: missing official name.`);
  check(typeof record.baseId === 'string' && record.baseId.length > 0, `${label}: missing exact base ID.`);
  check(typeof record.baseType === 'string' && record.baseType.length > 0, `${label}: missing exact base name.`);
  check(Array.isArray(record.recipeRows) && record.recipeRows.length > 0, `${label}: missing recipe row link.`);
  check(typeof record.sourceUrl === 'string' && /^https:\/\/poe2db\.tw\//.test(record.sourceUrl),
    `${label}: source URL is not a PoE2DB HTTPS page.`);

  const identity = raw[record.recordId];
  check(!!identity, `${label}: raw unique identity is absent.`);
  check(identity?.name === record.name, `${label}: name differs from the pinned raw unique identity.`);
  const base = catalog.bases.find(item => item.id === record.baseId);
  check(!!base, `${label}: correction base ID is absent from the pinned catalog.`);
  check(base?.name === record.baseType, `${label}: correction base name does not match its base ID.`);

  for (const rowNumber of record.recipeRows ?? []) {
    check(Number.isSafeInteger(rowNumber) && rowNumber > 0, `${label}: invalid recipe row number.`);
    check(!recipeRows.has(rowNumber), `${label}: recipe row ${rowNumber} is assigned twice.`);
    recipeRows.add(rowNumber);
    rowCount++;
    const row = recipes.records.find(item => item.row === rowNumber);
    check(!!row, `${label}: source recipe row ${rowNumber} is absent.`);
    check(row?.unique === record.name, `${label}: source recipe row ${rowNumber} names another unique.`);
    check(row?.from === record.baseType,
      `${label}: source recipe row ${rowNumber} uses a different base name.`);
    const resolved = row && resolveBase(row.from, row.fromHint);
    check(resolved?.id === record.baseId,
      `${label}: source recipe row ${rowNumber} does not resolve to the correction base ID.`);
  }

  if (record.detailName !== undefined) {
    check(typeof record.detailName === 'string' && record.detailName.length > 0,
      `${label}: invalid detail alias.`);
    const found = [...detailText.values()].some(text => text.includes(`\n${record.detailName}\n`));
    check(found, `${label}: detail alias is absent from pinned PoB2 unique sources.`);
  }
  if (record.explicitLines !== undefined) {
    check(Array.isArray(record.explicitLines) && record.explicitLines.length > 0,
      `${label}: explicit line correction is empty.`);
    for (const line of record.explicitLines ?? []) {
      check(typeof line === 'string' && line.length > 0 && line.length <= 220 && !/[\r\n]/.test(line),
        `${label}: invalid factual modifier line.`);
      check(!/[“”]/.test(line), `${label}: quoted prose is not allowed in modifier corrections.`);
    }
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
console.log(`Unique evidence verified: ${evidence.records.length} identities, ${rowCount} exact recipe rows.`);
}
