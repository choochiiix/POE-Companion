import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildIndex } from '../poe2/discovery/index.ts';
import { normalizeCatalog } from '../poe2/discovery/catalog.ts';
import { masteryRules } from '../poe2/discovery/mastery.ts';
import type { Catalog, Clause, Entity } from '../poe2/discovery/types.ts';

function entity(
  kind: Entity['kind'],
  rawId: string,
  name: string,
  lines: Array<[string, string, string?]>,
  fields: Partial<Entity> = {},
): Entity {
  const clauses: Clause[] = lines.map(([id, text, definition]) => ({
    id,
    text,
    refs: [id],
    stats: {},
    statIds: [],
    ...(definition ? { definition } : {}),
  }));
  return {
    id: `${kind}:${rawId}`,
    rawId,
    kind,
    name,
    artifact: 'pinned fixture',
    revision: 'fixture',
    clauses,
    ...fields,
  };
}
const catalog = (entities: Entity[]): Catalog => ({
  entities,
  revision: 'fixture',
  issues: [],
  manifest: { tree: 'fixture', items: 'fixture', skills: 'fixture' },
});

test('Pillar and Hand map exact per-attribute clauses into scoped attack and weapon rules', () => {
  const pillar = entity(
    'unique',
    'unique:203',
    'Pillar of the Caged God',
    [
      ['pob:Pillar of the Caged God:shared:2', '10% increased Weapon Damage per 10 Strength'],
      ['pob:Pillar of the Caged God:2:3', '1% increased Attack Speed per 10 Dexterity'],
      [
        'pob:Pillar of the Caged God:2:2',
        '1% increased Area of Effect for Attacks per 10 Intelligence',
      ],
    ],
    { slot: 'Quarterstaff', weapon: 'Quarterstaff' },
  );
  const hand = entity('unique', 'unique:253', 'Hand of Wisdom and Action', [
    [
      'pob:Hand of Wisdom and Action:shared:2',
      'Adds 1 to 10 Lightning Damage to Attacks per 20 Intelligence',
    ],
    ['pob:Hand of Wisdom and Action:2:3', '1% increased Attack Speed per 20 Dexterity'],
  ]);
  const index = buildIndex(catalog([pillar, hand]), [masteryRules]);
  const gives = index.rules.map((rule) => rule.gives);
  assert.ok(gives.includes('scale:weapon-damage-per-strength'));
  assert.ok(gives.includes('scale:attack-speed-per-dexterity'));
  assert.ok(gives.includes('scale:attack-area-per-intelligence'));
  assert.ok(gives.includes('hit:lightning'));
  const handRule = index.rules.find(
    (rule) => rule.entity === hand.id && rule.gives === 'hit:lightning',
  );
  assert.deepEqual(handRule?.threshold, { key: 'attribute:intelligence', min: 20 });
  assert.equal(handRule?.clause.refs[0], 'pob:Hand of Wisdom and Action:shared:2');
  assert.ok(handRule?.needs?.includes('hit:attack'));
  assert.equal(handRule?.scope?.hand, undefined);
});

test('attribute mappings follow full mechanics across renamed entities and reject changed text or scope', () => {
  const renamed = entity(
    'unique',
    'renamed-quarterstaff',
    'A Different Relic',
    [['line:strength', '10% increased Weapon Damage per 10 Strength']],
    { weapon: 'Quarterstaff' },
  );
  const wrongScope = entity(
    'unique',
    'same-name-wrong-weapon',
    'Pillar of the Caged God',
    [['line:strength', '10% increased Weapon Damage per 10 Strength']],
    { weapon: 'Two Hand Mace' },
  );
  const changed = entity(
    'unique',
    'changed-line',
    'Pillar of the Caged God',
    [['line:strength', '10% increased Weapon Damage per 10 Dexterity']],
    { weapon: 'Quarterstaff' },
  );
  const unsupported = entity(
    'unique',
    'unsupported-line',
    'Pillar of the Caged God',
    [['line:strength', 'Weapon Damage scales with Strength']],
    { weapon: 'Quarterstaff' },
  );
  const index = buildIndex(catalog([renamed, wrongScope, changed, unsupported]), [masteryRules]);
  const renamedRule = index.rules.find(
    (rule) => rule.entity === renamed.id && rule.gives === 'scale:weapon-damage-per-strength',
  );
  const wrongScopeRule = index.rules.find(
    (rule) => rule.entity === wrongScope.id && rule.gives === 'scale:weapon-damage-per-strength',
  );
  assert.ok(renamedRule?.needs?.includes('weapon:quarterstaff'));
  assert.ok(wrongScopeRule?.needs?.includes('weapon:two-hand-mace'));
  assert.equal(wrongScopeRule?.needs?.includes('weapon:quarterstaff'), false);
  const changedRule = index.rules.find(
    (rule) => rule.entity === changed.id && rule.gives === 'scale:weapon-damage-per-dexterity',
  );
  assert.ok(changedRule?.needs?.includes('weapon:quarterstaff'));
  assert.equal(
    index.rules.some((rule) => rule.entity === unsupported.id),
    false,
  );
});

test('Final Strike repetition follows mechanics while preserving exact source clauses', () => {
  const conviction = entity(
    'passive',
    '13437',
    'Weapon Mastery: Conviction',
    [
      ['13437:0', '20% of Blood Loss on enemies Leeched as Life on Killing Blow'],
      ['13437:1', 'Physical Damage with Hits is Lucky'],
      ['13437:2', 'Final Strikes can be performed twice in succession'],
    ],
    { choice: 'weapon-mastery-group' },
  );
  const renamed = entity('passive', 'synthetic', 'Unrelated display name', [
    ['synthetic:0', 'Final Strikes can be performed twice in succession'],
  ]);
  const index = buildIndex(catalog([conviction, renamed]), [masteryRules]);
  const repeat = index.rules.find(
    (rule) => rule.entity === conviction.id && rule.gives === 'attack:final-strike-repeat',
  );
  assert.equal(repeat?.entity, conviction.id);
  assert.ok(repeat?.needs?.includes('attack:final-strike'));
  assert.ok(
    index.rules.some(
      (rule) => rule.entity === renamed.id && rule.gives === 'attack:final-strike-repeat',
    ),
  );
});

test('Sand of the Dunes has a named periodic Disk, requires a Heavy Stun, and cannot self-trigger', () => {
  const sand = entity(
    'skill',
    'Metadata/Items/Gems/SkillGemAscendancySandOfTheSlums',
    'Sand of the Dunes',
    [
      [
        'sand:trigger',
        'Barely scraping a living surrounded by the sands of a harsh desert has taught you many tricks. Trigger a Sand Disk when you Heavy Stun a target.',
        'triggered_sand_disk',
      ],
      ['sand:hits', 'Disks Hit every 0.15 seconds', 'triggered_sand_disk'],
      ['sand:cannot', 'Cannot Stun enemies', 'triggered_sand_disk'],
    ],
  );
  const scour = entity('skill', 'Metadata/Items/Gems/SkillGemSandScour', 'Sand Scour', [
    [
      'scour:description',
      'Step backwards and slash forward while flinging sand, Blinding enemies and Heavy Stunning enemies that are Primed for Stun.',
      'channelled_sand_scour',
    ],
  ]);
  const wrongIdentity = entity('skill', 'fake:other-sand-disk', 'Other Sand Disk', [
    ['other:hit', 'Disks Hit every 0.15 seconds', 'other_disk'],
  ]);
  const index = buildIndex(catalog([sand, scour, wrongIdentity]), [masteryRules]);
  const trigger = index.rules.find((rule) => rule.entity === sand.id && rule.effect === 'triggers');
  const disk = index.rules.find(
    (rule) => rule.entity === sand.id && rule.gives === 'hit:sand-disk-of-the-dunes',
  );
  const producer = index.rules.find(
    (rule) => rule.entity === scour.id && rule.gives === 'event:heavy-stun',
  );
  assert.deepEqual(trigger?.needs, ['event:heavy-stun', 'grant:triggered-sand-disk']);
  assert.ok(
    !disk?.forbids?.includes('stun:cannot'),
    'Cannot Stun does not suppress the periodic damage hit',
  );
  assert.equal(trigger?.forbids?.includes('event:heavy-stun') ?? false, false);
  assert.equal(disk?.scope?.definition, 'triggered_sand_disk');
  assert.ok(disk?.needs?.includes('event:sand-disk-created'));
  assert.ok(producer?.needs?.includes('enemy:primed-for-stun'));
  assert.equal(producer?.forbids?.includes('stun:cannot') ?? false, false);
  assert.equal(
    index.rules.some((rule) => rule.entity === sand.id && rule.gives === 'event:heavy-stun'),
    false,
  );
  assert.equal(
    index.rules.some((rule) => rule.entity === wrongIdentity.id),
    false,
  );
});

test('pinned snapshots preserve benchmark D paths and reject a self-stun claim', () => {
  const load = (path: string) =>
    JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as unknown;
  const normalized = normalizeCatalog({
    catalog: { items: load('../../renderer/public/poe2/items/items.json') },
    skills: load('../../renderer/public/poe2/skills/data.json'),
    tree: load('../../renderer/public/poe2/tree/tree.json'),
  });
  const index = buildIndex(normalized, [masteryRules]);
  const has = (entity: string, fact: string) =>
    index.rules.some((rule) => rule.entity.includes(entity) && rule.gives === fact);
  assert.ok(has('unique:203@variant-2', 'scale:weapon-damage-per-strength'));
  assert.ok(has('unique:203@variant-1', 'scale:attack-speed-per-dexterity'));
  assert.ok(has('unique:203@variant-2', 'scale:attack-speed-per-dexterity'));
  assert.ok(has('unique:253@variant-2', 'hit:lightning'));
  assert.ok(has('unique:372@variant-2', 'scale:spell-damage-per-intelligence'));
  assert.ok(has('unique:372@variant-1', 'scale:spell-damage-per-intelligence'));
  assert.ok(has('unique:416', 'scale:unarmed-damage-per-strength'));
  assert.ok(has('unique:416', 'scale:armour-per-strength'));
  const facebreaker = index.rules.find(
    (rule) =>
      rule.entity.includes('unique:416') && rule.gives === 'scale:unarmed-damage-per-strength',
  );
  assert.deepEqual(facebreaker?.threshold, { key: 'attribute:strength', min: 5 });
  assert.ok(has('unique:409', 'scale:life-regeneration-per-intelligence'));
  assert.ok(has('unique:431', 'hit:fire'));
  assert.ok(has('unique:431', 'trigger:molten-shower:chance'));
  assert.ok(
    has('Metadata/Items/Gems/SkillGemAscendancySupportingFire', 'scale:minion-damage-per-strength'),
  );
  assert.ok(
    has(
      'Metadata/Items/Gems/SkillGemAscendancySupportingFire',
      'scale:minion-area-of-effect-per-dexterity',
    ),
  );
  assert.ok(
    has(
      'Metadata/Items/Gem/SkillGemAscendancyAncestralSpirits',
      'scale:minion-damage-per-strength',
    ),
  );
  assert.ok(
    has('Metadata/Items/Gems/SkillGemAzmerianSwarm', 'scale:minion-attack-speed-per-dexterity'),
  );
  assert.ok(!has('16618', 'scale:damage-per-lowest-attribute'));
  assert.ok(has('Metadata/Items/Gems/SkillGemAscendancySandOfTheSlums', 'event:sand-disk-created'));
  assert.ok(has('Metadata/Items/Gems/SkillGemSandScour', 'event:heavy-stun'));
  assert.ok(has('Metadata/Items/Gems/SkillGemBoneshatter', 'event:heavy-stun'));
  assert.ok(has('Metadata/Items/Gems/SkillGemIceStrike', 'attack:final-strike'));
  assert.ok(has('13437', 'attack:final-strike-repeat'));
  assert.ok(has('SupportGemCrescendo', 'attack:final-strike-repeat'));
  assert.ok(has('32805', 'hit:strike-splash'));
  assert.ok(has('37', 'inflict:wind-blade'));
  const iceId = index.entities.find((e) => e.rawId === 'Metadata/Items/Gems/SkillGemIceStrike')!.id;
  const ice = index.byEntity.get(iceId)?.find((r) => r.gives === 'attack:final-strike');
  assert.equal(ice?.scope?.window, 'third-quick-use');
  assert.ok(
    ice?.gaps?.some((gap) => /does not simulate whether the player has achieved it/i.test(gap)),
  );
  assert.equal(ice?.needs?.includes('condition:three-quick-uses'), false);
  assert.deepEqual(ice?.needs, ['attack:final-strike-enabled', 'event:third-quick-use']);
  assert.ok(
    index.byEntity
      .get(iceId)
      ?.some((r) => r.gives === 'attack:final-strike-enabled' && r.needs?.includes('hit:strike')),
  );
  assert.equal(
    has('Metadata/Items/Gems/SkillGemAscendancySandOfTheSlums', 'event:heavy-stun'),
    false,
  );
});
