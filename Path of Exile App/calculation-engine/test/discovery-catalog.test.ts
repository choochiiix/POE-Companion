import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeCatalog } from '../poe2/discovery/catalog.ts';
import type { Sources } from '../poe2/discovery/types.ts';

const read = (file: string) =>
  JSON.parse(readFileSync(new URL(`../../renderer/public/poe2/${file}`, import.meta.url), 'utf8'));
const real: Sources = {
  catalog: read('items/items.json'),
  skills: read('skills/data.json'),
  tree: read('tree/tree.json'),
  theory: read('theory/index.json'),
  augments: read('augments/index.json'),
  character: read('character/classes.json'),
};

test('normalizes current and historical item variants without mixing clauses', () => {
  const catalog = normalizeCatalog(real);
  assert.ok(!catalog.issues.some((issue) => issue.includes('Required source payload unavailable')));
  assert.ok(
    !catalog.issues.some((issue) => issue.startsWith('Malformed ')),
    catalog.issues.filter((issue) => issue.startsWith('Malformed ')).join('\n'),
  );
  const yokeCurrent = catalog.entities.find((e) => e.id === 'unique:unique:270@variant-2');
  const yokeOld = catalog.entities.find((e) => e.id === 'unique:unique:270@variant-1');
  assert.ok(yokeCurrent && yokeOld);
  assert.equal(yokeCurrent.family, 'unique:270');
  assert.equal(yokeCurrent.selectable, true);
  const life = yokeCurrent.clauses.filter((c) => c.text === '+(30-40) to maximum Life');
  assert.equal(life.length, 1);
  assert.equal(life[0]!.stats.base_maximum_life, 30);
  assert.equal(life[0]!.refs.length, 2);
  const silks = catalog.entities.find((e) => e.id === 'unique:unique:294@variant-2');
  assert.ok(silks?.clauses.some((c) => c.stats.additional_maximum_infusion_stacks === 1));
  const hidden = catalog.entities
    .find((e) => e.id === 'unique:unique:345@variant-2')
    ?.clauses.find((c) => c.id === 'BowImplicitBaseChaosDamage3');
  assert.equal(hidden?.stats.local_weapon_implicit_hidden_added_minimum_chaos_damage, 28);
  assert.ok(
    !catalog.entities
      .find((e) => e.id === 'unique:unique:345@variant-1')
      ?.clauses.some((c) => c.id === hidden?.id),
  );
  assert.equal(yokeOld.selectable, false);
  const payoff = yokeCurrent.clauses.find((c) =>
    c.text.includes('each Elemental Ailment type among'),
  );
  assert.match(payoff?.text ?? '', /your Ailments on them$/);
  assert.equal(payoff?.refs.length, 2);
  assert.ok(!yokeOld.clauses.some((c) => c.id === payoff?.id && c.text === payoff.text));
});

test('preserves source skill definitions, weapon cards, mastery choices and variant effects', () => {
  const catalog = normalizeCatalog(real);
  const findSkill = (name: string) => catalog.entities.find((e) => e.name === name);
  for (const name of ['Cyclone', 'Lightning Arrow', 'Ice Strike'])
    assert.ok(findSkill(name), `${name} exists`);
  assert.ok(findSkill('Cyclone')?.weapons?.length);
  const fireball = findSkill('Fireball');
  assert.ok(fireball?.types?.includes('Spell'));
  assert.ok(
    fireball?.clauses.some((c) => c.id.endsWith(':identity') && c.text.includes('1200 ms')),
  );
  assert.ok(catalog.entities.find((e) => e.name === 'Bramblejack')?.tags?.includes('body armour'));
  const volcanic = catalog.entities.find((e) => e.name === 'Volcanic Eruption');
  const volcanicDefinition = volcanic?.definitions?.find(
    (d) => d.id === 'triggered_volcanic_eruption',
  );
  assert.ok(volcanicDefinition?.levels.length);
  assert.ok(
    volcanicDefinition.levels.every((level) => level.cooldownMs === 400 && level.storedUses === 1),
  );
  assert.ok(catalog.entities.some((e) => e.clauses.some((c) => c.quality === 'qualityLines')));
  const option = catalog.entities.find((e) => e.name === 'Maraketh Artefacts');
  assert.equal(option?.kind, 'passive');
  assert.ok(option?.choice);
  assert.ok(option?.className && option.ascendancy);
  assert.ok(
    catalog.entities.some((e) => e.clauses.some((c) => c.definition?.startsWith('variant:'))),
  );
  const heat = catalog.entities.find((e) => e.id === 'passive:22541');
  assert.ok(heat?.grants?.includes('Fire Spell on Hit'));
  assert.ok(
    heat?.clauses.some(
      (c) => c.definition === 'granted:Fire Spell on Hit' && c.text.includes('maximum Energy'),
    ),
  );
  const threads = catalog.entities.find((e) => e.name === 'Threads of Chaos');
  assert.ok(threads);
  assert.ok(!threads.clauses.some((c) => c.definition?.startsWith('variant:')));
  assert.ok(
    catalog.entities.some(
      (e) =>
        e.rawId === threads.rawId &&
        e.id.includes('@') &&
        e.clauses.some((c) => c.definition?.startsWith('variant:')),
    ),
  );
});

test('de-marks alternatives but keeps original wording and deterministic revisions', () => {
  const catalog = normalizeCatalog(real),
    again = normalizeCatalog(real);
  assert.equal(catalog.revision, again.revision);
  const clause = catalog.entities
    .flatMap((e) => e.clauses)
    .find((c) => c.original?.includes('[Hit|Hits]'));
  assert.ok(clause);
  assert.equal(clause?.text.includes('[Hit|Hits]'), false);
  assert.equal(clause?.original?.includes('[Hit|Hits]'), true);
});

test('catalog revision is independent of source entity ordering', () => {
  const items = real.catalog as Record<string, unknown>;
  const skills = real.skills as Record<string, unknown>;
  const tree = real.tree as Record<string, unknown>;
  const theory = real.theory as Record<string, unknown>;
  const shuffledTreeNodes = Object.fromEntries(
    Object.entries(tree.nodes as Record<string, unknown>).reverse(),
  );
  const shuffled: Sources = {
    ...real,
    catalog: {
      ...items,
      bases: (items.bases as unknown[]).slice().reverse(),
      uniques: (items.uniques as unknown[]).slice().reverse(),
      mods: (items.mods as unknown[]).slice().reverse(),
    },
    skills: { ...skills, gems: (skills.gems as unknown[]).slice().reverse() },
    tree: { ...tree, nodes: shuffledTreeNodes },
    theory: { ...theory, terms: (theory.terms as unknown[]).slice().reverse() },
  };
  assert.equal(normalizeCatalog(real).revision, normalizeCatalog(shuffled).revision);
  const skillSnapshot = real.skills as Record<string, unknown>;
  const changedRevision: Sources = {
    ...real,
    skills: { ...skillSnapshot, sourceVersion: 'new-pinned-dataset' },
  };
  assert.notEqual(normalizeCatalog(real).revision, normalizeCatalog(changedRevision).revision);
});

test('catalog clauses have stable unique identities and source references', () => {
  const catalog = normalizeCatalog(real);
  for (const entity of catalog.entities) {
    const clauseIds = entity.clauses.map((clause) => clause.id);
    assert.equal(new Set(clauseIds).size, clauseIds.length, `${entity.id} has unique clause IDs`);
    for (const clause of entity.clauses) {
      assert.ok(clause.text.trim(), `${entity.id} ${clause.id} has text`);
      assert.ok(clause.refs.length, `${entity.id} ${clause.id} has a source ref`);
    }
  }
});

test('reports malformed collection shapes by family while preserving other valid collections', () => {
  const catalog = normalizeCatalog({
    catalog: {
      bases: 'not-an-array',
      uniques: [
        { id: 'fixture', name: 'Fixture Unique', itemClass: 'Amulet', implicit: [], explicit: [] },
      ],
      mods: {},
    },
    skills: { gems: { unexpected: true } },
    tree: { nodes: 'not-an-object-map', jewelSlots: {} },
    theory: { terms: null },
    augments: { entries: { unexpected: true } },
    character: { classes: 17 },
  });
  assert.ok(
    catalog.entities.some((entity) => entity.id === 'unique:fixture@unversioned'),
    'valid unique rows survive bad sibling collections',
  );
  for (const family of ['items', 'skills', 'tree', 'theory', 'augments', 'character']) {
    const issue = catalog.issues.find((value) =>
      value.startsWith(`Malformed ${family} source collection payload`),
    );
    assert.ok(issue, `${family} has a malformed example`);
  }
  assert.ok(catalog.issues.some((issue) => issue.includes('bases must be an array')));
  assert.ok(catalog.issues.some((issue) => issue.includes('terms must be an array')));
});

test('keeps partial synthetic snapshots compatible and diagnoses missing collections in versioned snapshots', () => {
  const fixture = {
    id: 'fixture',
    name: 'Fixture Unique',
    itemClass: 'Amulet',
    implicit: [],
    explicit: [],
  };
  const partial = normalizeCatalog({ catalog: { uniques: [fixture] }, skills: { gems: [] } });
  assert.ok(partial.entities.some((entity) => entity.id === 'unique:fixture@unversioned'));
  assert.ok(
    !partial.issues.some((issue) => issue.startsWith('Malformed items source collection payload')),
  );

  const versioned = normalizeCatalog({ skills: { sourceVersion: 'fixture-v1' } });
  assert.ok(
    versioned.issues.some(
      (issue) =>
        issue.startsWith('Malformed skills source collection payload') &&
        issue.includes('required collection gems is missing'),
    ),
  );
});

test('uses crafting-engine verified socket target classes only for the exact jewellery base and unique base ID', () => {
  const items = real.catalog as Record<string, unknown>;
  const bases = items.bases as Record<string, unknown>[];
  const uniqueFixture = {
    id: 'fixture-jewel-socket-amulet',
    name: 'Fixture Amulet',
    itemClass: 'Amulet',
    baseType: 'Corona Amulet',
    baseId: 'Metadata/Items/Amulets/FourAmuletB2',
    implicit: [],
    explicit: [],
  };
  const catalog = normalizeCatalog({
    ...real,
    catalog: {
      ...items,
      uniques: [...(items.uniques as Record<string, unknown>[]), uniqueFixture],
    },
  });
  assert.equal(
    catalog.entities.find((entity) => entity.id === 'base:Metadata/Items/Amulets/FourAmuletB2')
      ?.socketClass,
    'Helmet',
  );
  assert.equal(
    catalog.entities.find((entity) => entity.id === 'base:Metadata/Items/Rings/FourRingB6')
      ?.socketClass,
    'Gloves',
  );
  assert.equal(
    catalog.entities.find((entity) => entity.id === 'base:Metadata/Items/Belts/FourBeltB1')
      ?.socketClass,
    'Boots',
  );
  assert.equal(
    catalog.entities.find(
      (entity) => entity.id === 'unique:fixture-jewel-socket-amulet@unversioned',
    )?.socketClass,
    'Helmet',
  );

  const malformedBases = bases.map((base) =>
    base.id === 'Metadata/Items/Amulets/FourAmuletB2'
      ? { ...base, implicit: { id: 'AmuletImplicitHelmetSocket1' } }
      : base,
  );
  const malformed = normalizeCatalog({ ...real, catalog: { ...items, bases: malformedBases } });
  assert.equal(
    malformed.entities.find((entity) => entity.id === 'base:Metadata/Items/Amulets/FourAmuletB2')
      ?.socketClass,
    undefined,
  );
  assert.ok(
    malformed.issues.some(
      (issue) => issue.includes('bases[') && issue.includes('.implicit must be an array'),
    ),
  );
});

test('adds a Jewel Socket identity clause only for exact source nodes listed in jewelSlots', () => {
  const catalog = normalizeCatalog({
    tree: {
      jewelSlots: ['100', '101', '102', '103', '104', '106'],
      nodes: [
        {
          id: '100',
          sourceId: 'socket-source',
          name: 'Jewel Socket',
          type: 'jewelSocket',
          isJewelSocket: true,
          stats: [],
          description: [],
          links: [],
          variantEffects: [],
        },
        {
          id: '101',
          sourceId: 'not-a-socket-source',
          name: '[Jewel] Socket',
          type: 'jewelSocket',
          isJewelSocket: false,
          stats: [],
          description: [],
          links: [],
          variantEffects: [],
        },
        {
          id: '102',
          sourceId: 'sinister-source',
          name: '[SinisterJewelSockets|Sinister] [Jewel] Socket',
          type: 'jewelSocket',
          isJewelSocket: true,
          stats: [],
          description: [],
          links: [],
          variantEffects: [],
        },
        {
          id: '103',
          sourceId: 'phylactery-source',
          name: '[Jewel] Socket',
          type: 'jewelSocket',
          isJewelSocket: true,
          stats: ['Special socket effect'],
          description: [],
          links: [],
          variantEffects: [],
        },
        {
          id: '104',
          sourceId: 'ascendancy-source',
          name: 'Jewel Socket',
          type: 'jewelSocket',
          isJewelSocket: true,
          stats: [],
          ascendancyName: 'Lich',
          description: [],
          links: [],
          variantEffects: [],
        },
        {
          id: '105',
          sourceId: 'unlisted-socket-source',
          name: '[Jewel] Socket',
          type: 'jewelSocket',
          isJewelSocket: true,
          stats: [],
          description: [],
          links: [],
          variantEffects: [],
        },
        {
          id: '106',
          sourceId: 'wrong-type-source',
          name: 'Jewel Socket',
          type: 'notable',
          isJewelSocket: true,
          stats: [],
          description: [],
          links: [],
          variantEffects: [],
        },
      ],
    },
  });
  const socket = catalog.entities.find((entity) => entity.id === 'passive:100');
  assert.deepEqual(
    socket?.clauses.find((clause) => clause.id === '100:jewel-socket'),
    {
      id: '100:jewel-socket',
      text: 'Passive definition: Jewel Socket.',
      original: 'Passive definition: Jewel Socket.',
      refs: ['socket-source', '100'],
      stats: {},
      statIds: [],
      definition: 'identity:jewel-socket',
    },
  );
  assert.ok(
    !catalog.entities
      .find((entity) => entity.id === 'passive:101')
      ?.clauses.some((clause) => clause.id.endsWith(':jewel-socket')),
  );
  assert.ok(
    !catalog.entities
      .find((entity) => entity.id === 'passive:102')
      ?.clauses.some((clause) => clause.id.endsWith(':jewel-socket')),
  );
  for (const id of ['103', '104', '105', '106'])
    assert.ok(
      !catalog.entities
        .find((entity) => entity.id === `passive:${id}`)
        ?.clauses.some((clause) => clause.id.endsWith(':jewel-socket')),
    );
});
