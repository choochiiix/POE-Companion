import { readFileSync } from 'node:fs';

const path = 'data-sources/poe2/items/raw/base_items.json';
const rows = JSON.parse(readFileSync(path, 'utf8'));
const omenId = 'Metadata/Items/Currency/OmenRecombination';
const omen = rows[omenId];
if (!omen) throw new Error(`Missing pinned Omen record: ${omenId}`);
const benches = Object.entries(rows)
  .filter(([id]) => /AbyssalBenchTicket/.test(id))
  .map(([id, record]) => ({ id, displayName: record.name ?? null }));
const forgemarks = Object.entries(rows)
  .filter(([id]) => /Metadata\/Items\/Currency\/ConquerorsReforge/.test(id))
  .map(([id, record]) => ({
    id,
    displayName: record.name ?? null,
    description: record.properties?.description ?? null,
    directions: record.properties?.directions ?? null,
    itemClass: record.item_class ?? null,
    releaseState: record.release_state ?? null,
    visualIdentity: record.visual_identity?.id ?? null,
  }));
const report = {
  game: 'poe2',
  patch: 'project-pinned 1.0.0 Hotfix 9',
  recombinator: {
    kind: 'bench',
    costs: null,
    odds: null,
    requirements: ['two non-unique equipment items', 'same item class', 'explicit affix choices from both'],
    onFailure: 'both input items destroyed',
    output: 'rare item based on one input',
  },
  namedOmen: { id: omenId, name: omen.name ?? 'Omen of Recombination', description: omen.description ?? null,
    status: 'historical, removed in 0.5.0', source: 'https://www.pathofexile.com/forum/view-thread/3932540' },
  forgemarks,
  abyssalBenchTicketRecords: benches,
  unresolved: ['recombination weight table', 'Artifact cost schedule'],
};
console.log(JSON.stringify(report, null, 2));
