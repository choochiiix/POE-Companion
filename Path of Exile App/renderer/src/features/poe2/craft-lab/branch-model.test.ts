import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createEngine, parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { startWorkshop } from '../../../../../crafting-engine/poe2/session.ts';
import { actionIdentity } from '../../../../../crafting-engine/poe2/workshop.ts';
import type { SessionState } from '../workshop-model.ts';
import { branchCosts, freezeCheckpoint, liveBranchCount, openCheckpointBranch } from './branch-model.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const base = catalog.bases.find(row => row.name === 'Rawhide Belt')!;
const engine = createEngine(catalog, base);
const source = (): SessionState => ({
  id: 'source', label: 'Belt', engine, session: startWorkshop(engine, 85, 42),
  initialRarity: 'normal', seed: 42,
});

test('frozen checkpoint retains exact Workshop RNG and armed Omen after independent route edits', () => {
  const original = source();
  assert.ok(original.session.apply('transmutation').ok);
  original.session.toggleOmen('Omen of Sinistral Coronation');
  const checkpoint = freezeCheckpoint(original, 'checkpoint', 'Common start', original.session.step);
  const left = openCheckpointBranch(checkpoint, 'left', 'Route A');
  const right = openCheckpointBranch(checkpoint, 'right', 'Route B');
  assert.deepEqual(left.session.item, right.session.item);
  assert.deepEqual(left.session.activeOmens, original.session.activeOmens);
  const frozen = checkpoint.baseline.session.checkpoint();

  assert.ok(left.session.apply('regal').ok);
  assert.ok(right.session.apply('regal').ok);
  assert.deepEqual(left.session.item, right.session.item);
  assert.equal(original.session.step, 1);
  assert.deepEqual(checkpoint.baseline.session.item, frozen.item);
  assert.deepEqual(checkpoint.baseline.session.activeOmens, frozen.activeOmens);
  assert.equal(checkpoint.baseline.session.checkpoint().rng.next(), frozen.rng.next());
  assert.deepEqual(branchCosts(checkpoint, left).costs, {
    [actionIdentity('regal')!]: 1,
    [actionIdentity('Omen of Sinistral Coronation')!]: 1,
  });

  assert.ok(right.session.apply('annulment').ok);
  assert.equal(left.session.step, 2);
  assert.equal(right.session.step, 3);
  assert.equal(checkpoint.baseline.session.step, 1);
});

test('historical checkpoint branches stay usable after original advances; divergent spending is total', () => {
  const original = source();
  assert.ok(original.session.apply('transmutation').ok);
  assert.ok(original.session.apply('regal').ok);
  const checkpoint = freezeCheckpoint(original, 'checkpoint', 'Historical start', 1);
  const branch = openCheckpointBranch(checkpoint, 'branch', 'Divergent route');
  assert.equal(branch.session.step, 1);
  assert.equal(original.session.step, 2);
  assert.equal(branchCosts(checkpoint, branch).commonPoint, true);
  assert.deepEqual(branchCosts(checkpoint, branch).costs, {});
  assert.ok(branch.session.undo());
  assert.equal(branchCosts(checkpoint, branch).commonPoint, false);
  assert.ok(branch.session.apply('alchemy').ok);
  assert.equal(branchCosts(checkpoint, branch).commonPoint, false);
  assert.deepEqual(branchCosts(checkpoint, branch).costs, { [actionIdentity('alchemy')!]: 1 });
  const linked = { ...checkpoint, branchIds: [branch.id, 'closed'] };
  assert.equal(liveBranchCount([linked], [original, branch]), 1);
});

test('checkpoint and route names are bounded and whitespace is normalized', () => {
  const original = source();
  assert.throws(() => freezeCheckpoint(original, 'checkpoint', '   ', 0), /name/);
  const checkpoint = freezeCheckpoint(original, 'checkpoint', '  start  ', 0);
  assert.equal(checkpoint.label, 'start');
  assert.equal(openCheckpointBranch(checkpoint, 'branch', '  alternate  ').label, 'alternate');
  assert.throws(() => openCheckpointBranch(checkpoint, 'branch', 'a'.repeat(49)), /name/);
});
