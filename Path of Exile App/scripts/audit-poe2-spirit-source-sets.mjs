import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const data = JSON.parse(readFileSync(new URL('../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
const raw = JSON.parse(readFileSync(new URL('../data-sources/poe2/skills/raw/skills.json', import.meta.url), 'utf8'));
const gems = JSON.parse(readFileSync(new URL('../data-sources/poe2/skills/raw/skill_gems.json', import.meta.url), 'utf8'));
const provenance = JSON.parse(readFileSync(new URL('../data-sources/poe2/skills/provenance.json', import.meta.url), 'utf8'));
for (const path of ['raw/skills.json', 'raw/skill_gems.json']) {
  const bytes = readFileSync(new URL('../data-sources/poe2/skills/' + path, import.meta.url));
  if (createHash('sha256').update(bytes).digest('hex') !== provenance.inputs.find(input => input.path === path)?.sha256) {
    throw new Error(`Hash mismatch: ${path}`);
  }
}
const references = ['act_int', 'act_str', 'act_dex'].map(name => {
  const path = `pob2/${name}.lua`;
  const bytes = readFileSync(new URL(`../data-sources/poe2/skills/${path}`, import.meta.url));
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (sha256 !== provenance.inputs.find(input => input.path === path)?.sha256) throw new Error(`Hash mismatch: ${path}`);
  return bytes.toString('utf8');
});
// Optional pinned upstream file, fetched separately for the extended investigation.
if (process.env.POE2_POB_OTHER_LUA) {
  const bytes = readFileSync(process.env.POE2_POB_OTHER_LUA);
  if (createHash('sha256').update(bytes).digest('hex') !== '7df28949cdf4112ee7bcb9089d80b242e2d122007c1eb571ba799806a82ad6a6') {
    throw new Error('Pinned other.lua hash mismatch');
  }
  references.push(bytes.toString('utf8'));
}
const blocks = new Map(references.flatMap(source => [...source.matchAll(/^skills\["([^"]+)"\] = \{([\s\S]*?)^\}/gm)]
  .map(([, id, body]) => [id, body])));
const rows = [];
for (const gem of data.gems.filter(gem => gem.gemType === 'spirit')) {
  for (const definition of gem.skillDefinitions ?? []) {
    // Support variants are separate definitions and are retained in the inventory.
    for (const set of definition.statSets ?? []) {
      const grantId = gems[gem.id]?.grants_skills?.find(id => raw[id]?.active_skill?.id === definition.id)
        ?? (raw[definition.id]?.is_support === true ? definition.id : undefined);
      const source = raw[grantId];
      const reference = blocks.get(grantId);
      const levels = set.levels ?? [];
      const costs = levels.filter(level => Number.isFinite(level.reservations?.spirit));
      const lines = [...(set.staticLines ?? []), ...levels.flatMap(level => level.statLines ?? [])];
      const socketIds = [...new Set(lines.flatMap(line => line.sourceIds ?? [])
        .filter(id => /base_spirit_reservation_per_socketed_(curse|banner)/.test(id)))];
      const classification = costs.length ? 'explicit-spirit'
        : socketIds.length ? 'socket-count-required'
        : (definition.types ?? []).some(type => ['HasReservation', 'Persistent', 'OngoingSkill'].includes(type))
          ? 'persistent-cost-missing' : 'no-reservation-evidence';
      rows.push({ gemId: gem.id, name: gem.name, definitionId: definition.id,
        statSetId: set.id, grantId, sourceIsSupport: source?.is_support === true,
        sourceTypes: source?.active_skill?.types ?? [],
        sourceHasReservation: source?.active_skill?.types?.includes('HasReservation') ?? false,
        pobReference: reference ? {
          hasReservationType: reference.includes('SkillType.HasReservation'),
          flatCosts: [...new Set([...reference.matchAll(/spiritReservationFlat\s*=\s*([\d.]+)/g)].map(match => Number(match[1])))],
        } : null,
        classification, levelRows: levels.length, costRows: costs.length,
        zeroRows: costs.filter(level => level.reservations.spirit === 0).length, socketIds });
    }
  }
}
const counts = Object.fromEntries([...new Set(rows.map(row => row.classification))]
  .map(kind => [kind, rows.filter(row => row.classification === kind).length]));
console.log(JSON.stringify({ sourceCommit: data.sourceCommit,
  gems: new Set(rows.map(row => row.gemId)).size, statSets: rows.length, counts,
  costGems: new Set(rows.filter(row => row.costRows).map(row => row.gemId)).size,
  costRows: rows.reduce((sum, row) => sum + row.costRows, 0),
  zeroRows: rows.reduce((sum, row) => sum + row.zeroRows, 0),
  ...(process.argv.includes('--summary') ? {} : { rows }),
  limitations: [
    'No reservation evidence is not proof of zero cost. Definitions can describe support or secondary effects.',
    'Per-socketed curse and banner costs require socketed skill relationships. Saved groups contain support IDs and metadata but no socketed skill links.',
  ] }, null, 2));
