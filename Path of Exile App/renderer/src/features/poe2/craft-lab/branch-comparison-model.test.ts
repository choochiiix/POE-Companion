import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createEngine, parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { startWorkshop } from '../../../../../crafting-engine/poe2/session.ts';
import { actionIdentity } from '../../../../../crafting-engine/poe2/workshop.ts';
import type { SessionState } from '../workshop-model.ts';
import { comparePoints, comparisonPoint } from './branch-comparison-model.ts';
const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json','utf8')));
const engine = createEngine(catalog, catalog.bases.find(row => row.name === 'Rawhide Belt')!);
function source(): SessionState {
  return {id:'a',label:'Belt',engine, session:startWorkshop(engine,85,42),initialRarity:'normal',seed:42};
}
test('historical diff adds and removes actual modifiers and reports signed cumulative materials without changing session', () => {
  const row = source();
  assert.ok(row.session.apply('transmutation').ok);
  assert.ok(row.session.apply('regal').ok);
  const before = row.session.checkpoint();
  const a = comparisonPoint(row,0), b = comparisonPoint(row,2);
  const diff = comparePoints(a,b);
  const added = diff.mods.filter(line => line.change === 'Added');
  assert.equal(added.length, row.session.item.modifiers.length);
  assert.ok(added.every(line => line.after?.rolls.every(roll => roll.raw !== undefined)));
  const spent = diff.spend.find(r => r.id === actionIdentity('regal'));
  assert.equal(spent?.delta,1);
  const reversed = comparePoints(b,a);
  assert.equal(reversed.mods.filter(line => line.change === 'Removed').length, added.length);
  assert.equal(reversed.spend.find(r => r.id === actionIdentity('regal'))?.delta,-1);
  assert.equal(row.session.checkpoint().rng.next(), before.rng.next());
  assert.deepEqual(row.session.item,b.item);
  assert.equal(row.session.step,2);
});
test('identical history points preserve unchanged records and zero spend deltas', () => {
  const row = source(); assert.ok(row.session.apply('transmutation').ok);
  const point = comparisonPoint(row);
  const diff = comparePoints(point,point);
  assert.ok(diff.mods.every(line => line.change === 'Unchanged'));
  assert.ok(diff.spend.every(line => line.delta === 0));
  assert.deepEqual(diff.facts, []);
  assert.throws(() => comparisonPoint(row,2), /unavailable/i);
});
