import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const appRoot = resolve(import.meta.dirname, '..');
const inputPath = resolve(appRoot, 'data-sources/poe2/items/raw/mods.json');
const outputPath = resolve(appRoot, 'crafting-engine/poe2/augment-conversion-mods.generated.ts');
const raw = JSON.parse(readFileSync(inputPath, 'utf8'));
const generatedFamilies = [
  /^ConvertedSpellDamageGainedAsChaos(?:TwoHand)?\d+$/,
  /^ConvertedLocalAddedChaosDamage(?:TwoHand)?\d+$/,
  /^ConvertedNearbyAlliesAddedChaosDamage\d+$/,
];
const records = Object.entries(raw).filter(([id, source]) =>
  generatedFamilies.some(pattern => pattern.test(id)) && source.domain === 'item' &&
  ['prefix', 'suffix'].includes(source.generation_type)).map(([id, source]) => ({
    id,
    name: source.name ?? null,
    text: source.text ?? null,
    domain: source.domain ?? null,
    affixType: source.generation_type,
    groups: source.groups ?? [],
    tags: source.implicit_tags ?? [],
    requiredLevel: source.required_level ?? null,
    spawnWeights: source.spawn_weights ?? [],
    levelRange: null,
    tier: null,
    stats: source.stats ?? [],
    sourceRecord: source,
  }));
const output = `// Generated from data-sources/poe2/items/raw/mods.json by scripts/poe2-conversion-mods.mjs.\n` +
  `import type { ModRecord } from './engine.ts';\n\n` +
  `export const CONVERTED_CHAOS_AFFIX_MODS = ${JSON.stringify(records, null, 2)} as const satisfies readonly ModRecord[];\n`;
if (process.argv.includes('--check')) {
  let current;
  try { current = readFileSync(outputPath, 'utf8'); }
  catch { throw new Error(`Generated conversion file is missing: ${outputPath}`); }
  if (current !== output) throw new Error('Aldur conversion data is stale; run node scripts/poe2-conversion-mods.mjs.');
} else {
  writeFileSync(outputPath, output);
}
