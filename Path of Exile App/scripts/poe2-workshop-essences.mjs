import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const root = path.resolve(import.meta.dirname, '..');
const raw = JSON.parse(fs.readFileSync(path.join(root, 'data-sources/poe2/items/raw/base_items.json'), 'utf8'));
const rawMods = JSON.parse(fs.readFileSync(path.join(root, 'data-sources/poe2/items/raw/mods.json'), 'utf8'));
const evidence = JSON.parse(fs.readFileSync(path.join(root, 'crafting-engine/poe2/essence-witnesses.json'), 'utf8'));
const hash = (relative) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, relative))).digest('hex');
const actualHashes = {
  baseItems: hash('data-sources/poe2/items/raw/base_items.json'),
  mods: hash('data-sources/poe2/items/raw/mods.json'),
  modsByBase: hash('data-sources/poe2/items/raw/mods_by_base.json'),
};
const ids = Object.entries(raw).filter(([, row]) => row.item_class === 'StackableCurrency' && /Essence/.test(row.name))
  .map(([id]) => id).sort();
const witnessed = evidence.records.map(row => row.id).sort();
const missing = ids.filter(id => !witnessed.includes(id));
const orphaned = witnessed.filter(id => !ids.includes(id));
const missingMods = evidence.records.flatMap(row => row.targets.flatMap(target => target.modifierIds))
  .filter(id => !rawMods[id]);
const badHashes = Object.keys(actualHashes).filter(key => actualHashes[key] !== evidence.sourceHashes?.[key]);
const badCurrencyNames = evidence.records.filter(row => raw[row.id]?.name !== row.name || raw[row.id]?.item_class !== 'StackableCurrency');
const malformedTargets = evidence.records.flatMap(row => row.targets.map(target => ({ row: row.name, target })))
  .filter(({ target }) => !target.target || !target.text || !target.status || !Array.isArray(target.modifierIds));
const badLevelWitnesses = evidence.records.flatMap(row => row.targets.flatMap(target =>
  Object.entries(target.minimumItemLevelByModifierId || {}).filter(([id, gate]) =>
    !target.modifierIds.includes(id) || !Number.isInteger(gate.linkedBaseCount) ||
    (gate.linkedBaseCount > 0 && !Number.isInteger(gate.minimumItemLevelAcrossPinnedBases)) ||
    (gate.linkedBaseCount === 0 && gate.minimumItemLevelAcrossPinnedBases !== null))
    .map(([id]) => `${row.name}/${target.target}/${id}`)));
const hysteriaGloves = evidence.records.find(row => row.name === 'Essence of Hysteria')?.targets
  .find(target => target.target === 'Gloves');
const badHysteriaWitness = !hysteriaGloves || hysteriaGloves.status !== 'matched-forced-only' ||
  hysteriaGloves.forcedOnly !== true || !hysteriaGloves.modifierIds.includes('CriticalMultiplier4') ||
  hysteriaGloves.characterRequiredLevel !== 36 || hysteriaGloves.rawModifierRequiredLevel !== 45 ||
  !String(hysteriaGloves.secondaryEvidenceUrl || '').includes('exilenexus.com');
if (missing.length || orphaned.length || missingMods.length || badHashes.length || badCurrencyNames.length || malformedTargets.length || badLevelWitnesses.length || badHysteriaWitness) {
  console.error(JSON.stringify({ missing, orphaned, missingMods: [...new Set(missingMods)], badHashes,
    badCurrencyNames: badCurrencyNames.map(row => row.id), malformedTargets: malformedTargets.map(row => row.row), badLevelWitnesses,
    badHysteriaWitness }, null, 2));
  process.exitCode = 1;
} else {
  console.log(`PASS ${ids.length} stable essence IDs; ${evidence.records.reduce((n, row) => n + row.targets.length, 0)} target witnesses; raw modifier IDs, item-level summaries and pinned source hashes resolve.`);
}
