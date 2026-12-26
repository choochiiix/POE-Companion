import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeCatalog } from '../poe2/discovery/catalog.ts';
import { buildIndex } from '../poe2/discovery/index.ts';
import { discover } from '../poe2/discovery/search.ts';
import { replay } from '../poe2/discovery/replay.ts';
import { auditCatalog } from '../poe2/discovery/audit.ts';
import type { Clause, Entity } from '../poe2/discovery/types.ts';

const gem = (id: string, name: string) => ({
  id,
  name,
  kind: 'active',
  gemType: 'active',
  selectable: true,
  craftingLevel: 0,
  grantIds: ['cast'],
  skillDefinitions: [
    {
      id: 'cast',
      types: ['Spell', 'Hit'],
      manuallyCasted: true,
      statSets: [
        {
          id: 'main',
          levels: [
            { level: 1, requiredLevel: 6 },
            { level: 2, requiredLevel: 10 },
          ],
        },
      ],
    },
  ],
});
function items(skills: unknown[], uniques: unknown[]) {
  return buildIndex(normalizeCatalog({ skills: { gems: skills }, catalog: { uniques } }));
}
const wand = (text: string, skillsGranted: string[] = []) => ({
  name: 'Not a grant',
  id: '4',
  itemClass: 'Wand',
  allowedSlots: ['main-hand'],
  skillsGranted,
  explicit: [{ text, id: 'slot-1' }],
});
const w = 'unique:4@unversioned',
  s = 'skill:one';

test('reported and structured item grants can be connected to a released skill by exact identity', () => {
  const idx = items([gem('one', 'Foo')], [wand('Grants Skill: Level (1-20) Foo', ['one'])]);
  const grant = idx.producers.get('access:one')![0]!;
  assert.equal(grant.entity, w);
  assert.deepEqual(grant.clause.refs, ['slot-1', 'one', '4:skillsGranted:0']);
  assert.equal(grant.mapping, 'structured');
  assert.equal(idx.byId.get(s)?.acquisition, 'equipment');
  const r = discover(idx, { seeds: [w, s], mode: 'connect', maxPieces: 0 });
  assert.deepEqual(
    r.results[0]?.steps.map((x) => x.rule.gives),
    ['access:one', 'hit:spell'],
  );
  assert.equal(replay(idx, [s], { seeds: [s] }).facts.has('hit:spell'), false);
  assert.ok(
    replay(idx, [s, w], {
      seeds: [s],
      skill: s,
      level: 9,
      skillLevel: 2,
      part: 'main',
    }).conflicts.some((x) => x.includes('character level 10')),
  );
  assert.equal(
    replay(idx, [s, w], { seeds: [s], skill: s, level: 10, skillLevel: 2, part: 'main' }).conflicts
      .length,
    0,
  );
});

test('grant grammar rejects incidental text, malformed ranges, aliases, missing data and conflicting structured grants', () => {
  const active = [gem('one', 'Foo'), gem('two', 'Other')];
  for (const row of [
    wand('This item never Grants Skill: Foo'),
    wand('Grants Skill: Foo when hit'),
    wand('Grants Skill: Level (20-1) Foo'),
    wand('Grants Skill: Foo', ['two']),
    wand('Grants Skill: Foo', ['gone']),
    wand('Multiple choices', ['two', 'one']),
  ]) {
    const index = items(active, [row]);
    assert.equal(index.rules.filter((r) => r.effect === 'grants').length, 0, row.explicit[0]!.text);
  }
  const ambiguous = items([...active, gem('three', 'Foo')], [wand('Grants Skill: Foo')]);
  assert.ok(ambiguous.byId.get(w)?.issues?.length);
  assert.equal(ambiguous.producers.has('access:one'), false);
  const textOnly = items(active, [wand('Grants Skill: Foo')]);
  assert.equal(textOnly.producers.get('access:one')?.[0]?.mapping, 'reviewed');
  const old = items(active, [
    { ...wand('', ['one']), variantId: 'a', variants: [{ id: 'a' }, { id: 'b' }] },
  ]);
  assert.deepEqual(
    old.producers.get('access:one')?.map((x) => x.entity),
    ['unique:4@a'],
  );
});

test('an incompatible patch label refuses the whole join and incomplete definitions remain visible', () => {
  const mixed = normalizeCatalog({ skills: { patch: 'A' }, theory: { gamePatch: 'B' } });
  assert.equal(mixed.entities.length, 0);
  assert.ok(mixed.issues.some((s) => s.startsWith('Incompatible game patches')));
  const missing = items([{ ...gem('one', 'Foo'), grantIds: ['cast', 'other'] }], []);
  assert.ok(missing.issues.some((s) => s.includes('no delivered skill definition')));
});

test('audit counts level rows and attributes a shared keyword to its real source once', () => {
  const c = (id: string): Clause => ({ id, text: 'clause', refs: [id], stats: {}, statIds: [] });
  const levels = [c('level1'), c('level2')],
    word = c('word');
  const record: Entity = {
    kind: 'skill',
    id: s,
    rawId: 'one',
    name: 'A',
    artifact: 'skill',
    revision: '1',
    clauses: levels,
  };
  const catalog = {
    entities: [record, { ...record, id: 'lookup', kind: 'term' as const, clauses: [word] }],
    issues: [],
    revision: 'r',
    manifest: {},
  };
  const index = buildIndex(catalog, [
    (e, emit) => {
      if (e.id !== s) return;
      emit(levels[0]!, {
        family: 'delivery',
        effect: 'adds',
        gives: 'hit:cold',
        levels,
        summary: 'A',
      });
      for (const f of ['chill', 'freeze'])
        emit(word, {
          family: 'ailment',
          effect: 'contributes',
          gives: 'can:' + f,
          summary: 'B',
          clauseOwner: 'lookup',
        });
    },
  ]);
  const audit = auditCatalog(catalog, index);
  assert.equal(audit.mappedClauseCount, 3);
  assert.equal(audit.entitiesByKind.term?.mapped, 1);
  assert.equal(audit.entitiesByKind.skill?.mapped, 2);
  assert.equal(audit.coverage.unboundEvidence, 0);
});
