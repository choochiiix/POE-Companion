import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const raw = JSON.parse(fs.readFileSync(path.join(root, 'data-sources/poe2/items/raw/mods.json'), 'utf8'));
const mod = raw.CriticalMultiplier4;
if (!mod || mod.domain !== 'item' || mod.generation_type !== 'suffix' || mod.required_level !== 45 ||
    !mod.groups?.includes('CriticalStrikeMultiplier') || mod.stats?.[0]?.id !== 'base_critical_strike_multiplier_+')
  throw new Error('Pinned CriticalMultiplier4 no longer matches the verified Hysteria Gloves target.');
const record = {
  id: 'CriticalMultiplier4', name: mod.name, text: mod.text, domain: mod.domain,
  affixType: mod.generation_type, groups: mod.groups, tags: mod.implicit_tags,
  requiredLevel: mod.required_level, spawnWeights: mod.spawn_weights,
  levelRange: null, tier: null,
  stats: mod.stats.map(({ id, min, max }) => ({ id, min, max })), sourceRecord: mod,
};
const output = `import type { ModRecord } from './engine.ts';\n\n// Generated from pinned RePoE data for the forced-only Hysteria Gloves outcome.\nexport const HYSTERIA_GLOVES_MOD: ModRecord = Object.freeze(${JSON.stringify(record, null, 2)});\n`;
const target = path.join(root, 'crafting-engine/poe2/essence-hysteria-mod.generated.ts');
if (process.argv.includes('--check')) {
  if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== output) {
    console.error('Generated Hysteria modifier is stale. Run node scripts/poe2-workshop-essence-hysteria-mod.mjs.');
    process.exitCode = 1;
  } else console.log('PASS forced-only Hysteria Gloves modifier matches the pinned CriticalMultiplier4 record.');
} else {
  fs.writeFileSync(target, output);
  console.log('Wrote essence-hysteria-mod.generated.ts from pinned CriticalMultiplier4.');
}
