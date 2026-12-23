import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createEngine, equipmentForWorkshop, parseCatalog, SeededRng, validateItem } from '../poe2/engine.ts';
import { gearGrants, grantNames, uniqueGrants } from '../poe2/grants.generated.ts';
import { grantedLevels, initialSupportSockets, validateGrantedSkills } from '../poe2/granted-skills.ts';
import { createUniqueInput } from '../poe2/runeforge.ts';
import { CraftSession, startWorkshop } from '../poe2/session.ts';
import { parseRecipe, prepareRecipe, recipeFromSession } from '../poe2/recipe.ts';

const raw = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const catalog = equipmentForWorkshop(raw);
const base = (id: string) => createEngine(catalog, catalog.bases.find(b => b.name === id || b.id === id)!);
const flux = 'Metadata/Items/Currency/CurrencyUpgradeInherentTo20';
const jeweller = (n: number) => 'Metadata/Items/Currency/CurrencyAddSkillGemSocket' + n;

test('equipment grants use overlapping drop intervals and actual level socket thresholds', () => {
  assert.deepEqual(grantedLevels(61), [14]);
  assert.deepEqual(grantedLevels(62), [14, 15]);
  assert.deepEqual(grantedLevels(80), [17, 18, 19, 20]);
  assert.deepEqual(grantedLevels(85), [19, 20]);
  for (let i = 1; i <= 100; i++) assert.ok(grantedLevels(i).length);
  assert.deepEqual([1, 9, 10, 14, 15, 19, 20].map(initialSupportSockets), [2, 2, 3, 3, 4, 4, 5]);
  assert.equal(raw.bases.length - catalog.bases.length, 39);
  for (const [id, options] of Object.entries(gearGrants)) {
    const e = base(id);
    const s = startWorkshop(e, 85, 7);
    const grant = s.item.grantedSkills!;
    assert.equal(grant.ids.length, 1);
    assert.ok(options.includes(grant.ids[0]!));
    assert.equal(validateItem(e, s.item), null);
    if (options.length > 1) {
      assert.equal(e.base.itemClass, 'Amulet');
      assert.ok(validateGrantedSkills({ ...s.item, grantedSkills: { ...grant, ids: options } }));
    }
    assert.equal(s.apply(flux).ok, grant.level < 20);
  }
});

test('all mapped Unique grants remain exact and share a support count, including three Heralds', () => {
  for (const [id, ids] of Object.entries(uniqueGrants)) {
    const u = catalog.uniques!.find(row => row.id === id)!;
    const e = base(u.baseId);
    const rng = new SeededRng(15);
    const s = new CraftSession(e, createUniqueInput(e, id, Math.max(e.base.dropLevel ?? 1, 60), rng), rng);
    assert.deepEqual(s.item.grantedSkills?.ids, ids, u.name);
    const { grantedSkills, ...missing } = s.item;
    assert.ok(grantedSkills);
    assert.ok(validateItem(e, missing));
    if (id === 'unique:285') {
      assert.equal(ids.length, 3);
      for (const skill of ids) assert.match(grantNames[skill]!, /Herald/);
    }
    const before = s.item.grantedSkills!;
    assert.ok(s.apply(flux).ok, u.name);
    assert.deepEqual(s.item.perfectFlux?.skillIds, ids);
    assert.equal(s.item.grantedSkills!.sockets, before.sockets);
    assert.ok(s.apply(jeweller(5)).ok, u.name);
    assert.equal(s.item.grantedSkills!.sockets, 5);
    assert.equal(s.item.supportSockets, undefined);
    assert.deepEqual(s.spentById, { [flux]: 1, [jeweller(5)]: 1 });
    assert.ok(!s.apply('alchemy').ok);
    assert.ok(!s.apply(flux).ok);
    assert.equal(validateItem(e, s.item), null);
  }
});

test('equipment Jewellers preserve augment slots and replay with Perfect Flux', () => {
  const engine = base('Pyrophyte Staff');
  const session = startWorkshop(engine, 16, 42);
  const original = session.item;
  assert.equal(original.grantedSkills?.level, 5);
  for (const n of [3, 4, 5]) {
    assert.ok(session.apply(jeweller(n)).ok);
    const state = session.checkpoint();
    assert.equal(session.item.grantedSkills?.sockets, n);
    assert.ok(!session.apply(jeweller(n)).ok);
    assert.deepEqual(session.checkpoint(), state);
  }
  assert.ok(session.apply(flux).ok);
  assert.deepEqual(session.item.sockets, original.sockets);
  assert.equal(session.item.grantedSkills?.level, 5);
  assert.equal(session.item.perfectFlux?.level, 20);
  const grant = session.item.grantedSkills!;
  for (const edit of [{ level: 20 }, { sockets: 2 }, { jewellerId: jeweller(3) }, { ids: ['unknown'] }])
    assert.ok(validateItem(engine, { ...session.item, grantedSkills: { ...grant, ...edit } }));
  const recipe = recipeFromSession({ engine, session, seed: 42, initialRarity: 'normal' },
    { name: 'Staff', targets: [], anyTier: false, anyTarget: false });
  const replay = prepareRecipe(catalog, parseRecipe(JSON.stringify(recipe)))();
  assert.equal(replay.stop, undefined);
  assert.deepEqual(replay.session.checkpoint(), session.checkpoint());
});
