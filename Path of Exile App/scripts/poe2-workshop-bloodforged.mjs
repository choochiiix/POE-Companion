import { readFileSync } from 'node:fs';
import { emitWorkshopFile } from './poe2-workshop-output.mjs';
import { createHash } from 'node:crypto';

const sourcePath = 'data-sources/poe2/items/raw/mods.json';
const outPath = 'crafting-engine/poe2/bloodforged.generated.json';
const tsPath = 'crafting-engine/poe2/bloodforged.generated.ts';
const sourceText = readFileSync(sourcePath, 'utf8');
const sourceHash = createHash('sha256').update(sourceText).digest('hex');
if (sourceHash !== 'f07c3b90cecd2167eb282117fc8cff62a1745b2150fbe8bb452c120c921a0ef3')
  throw new Error('Pinned raw/mods.json checksum changed; review the source before regenerating.');
const raw = JSON.parse(sourceText);
const currencyPrefix = 'Metadata/Items/Currency/ConquerorsReforge';
const currency = Object.freeze({
  komaki: `${currencyPrefix}Karui`,
  eldra: `${currencyPrefix}Ezomyte`,
  rithva: `${currencyPrefix}Maraketh`,
  sevira: `${currencyPrefix}VampireJewellery`,
});

function currencies(id) {
  if (/^Conquerors(?:Helmet|BodyArmour|Gloves|Boots)/.test(id)) return [currency.eldra];
  if (id.startsWith('ConquerorsBelt')) return [currency.sevira];
  if (id.startsWith('ConquerorsMarakethRing')) return [currency.rithva];
  if (id === 'ConquerorsAmuletUnleash1' || id === 'ConquerorsAmuletImpurty1')
    return [currency.rithva, currency.sevira];
  if (id.startsWith('ConquerorsAmulet')) {
    return /(?:Spellslinger|SigilOfPower|BlindOnWarcry|WarcrySkillLevels)/.test(id)
      ? [currency.rithva] : [currency.sevira];
  }
  if (/^Conquerors(?:Trap|Dagger|Sword|Spear|Caster|Talisman|Melee|Mace|Crossbow|Bow|Quarterstaff|Sceptre|Grants)/.test(id))
    return [currency.komaki];
  throw new Error(`No Bloodvial identity mapping for ${id}.`);
}

const all = Object.entries(raw).filter(([, row]) => row.domain === 'conquerors')
  .sort(([a], [b]) => a.localeCompare(b));
if (all.length !== 70) throw new Error(`Expected 70 pinned conquerors records, found ${all.length}.`);

const rows = [];
const excluded = [];
for (const [id, row] of all) {
  const targets = row.spawn_weights.filter(weight => weight.weight > 0).map(weight => weight.tag);
  const reason = !row.text
    ? 'raw outcome text is null'
    : !targets.length ? 'all pinned spawn weights are zero'
      : id === 'ConquerorsBeltMagebloodLegacy1' ? 'raw text is an unfinished Utility Flask placeholder'
        : null;
  if (reason) { excluded.push({ id, reason }); continue; }
  rows.push({
    id,
    currencyIds: currencies(id),
    targetTags: targets,
    mod: {
      id,
      name: row.name || null,
      text: row.text,
      domain: row.domain,
      affixType: row.generation_type,
      groups: row.groups,
      tags: row.implicit_tags,
      requiredLevel: row.required_level,
      spawnWeights: row.spawn_weights,
      levelRange: { min: row.required_level, max: null },
      tier: null,
      stats: row.stats,
      sourceRecord: { ...row, id, identityKind: 'pinned-mod-id', mechanic: 'bloodforged' },
    },
  });
}
if (rows.length !== 65 || excluded.length !== 5)
  throw new Error(`Expected 65 resolvable records and 5 exclusions, found ${rows.length}/${excluded.length}.`);
if (rows.some(row => row.mod.affixType !== 'suffix' || row.targetTags.some(tag =>
  row.mod.spawnWeights.find(weight => weight.tag === tag)?.weight !== 1)))
  throw new Error('Expected every actionable Bloodforged outcome to be a suffix with raw target weight 1.');

const payload = {
  source: sourcePath,
  sourceRevision: '5fd57bd592f1d08a9768e3283aa14ba7fbc71511',
  sourceSha256: sourceHash,
  rawDomainCount: all.length,
  supportedCount: rows.length,
  excluded,
  rows,
};
emitWorkshopFile(outPath, `${JSON.stringify(payload, null, 2)}\n`);
emitWorkshopFile(tsPath, `// Generated from ${sourcePath} by scripts/poe2-workshop-bloodforged.mjs.\nexport const BLOODFORGED_RECORDS = ${JSON.stringify(rows)} as const;\nexport const BLOODFORGED_EXCLUSIONS = ${JSON.stringify(excluded)} as const;\n`);
console.log(`Verified ${rows.length} resolvable Bloodforged rows (${excluded.length} excluded) from ${all.length} raw records.`);
