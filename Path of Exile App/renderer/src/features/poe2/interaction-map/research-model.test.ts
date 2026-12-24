import assert from 'node:assert/strict';
import test from 'node:test';
import type { MapConnection } from './model.ts';
import {
  activeResearchBoard, addResearchPin, compareResearchConnections, createResearchBoard,
  defaultResearchStore, editResearchPin, makeResearchPin, parseResearchStore, removeResearchPin,
} from './research-model.ts';

const connection = (targetId: string, branch: MapConnection['branch'] = 'item', recommended = false): MapConnection => ({
  id: targetId, name: targetId, branch, target: { id: targetId, name: targetId },
  status: 'conditional', explanation: 'Matching modifier scope', conditions: ['Equip the item'],
  evidence: [], sources: [], linked: false, sourceRecommended: recommended,
});
const fire = { id: 'fire', name: 'Fireball' };
const cold = { id: 'cold', name: 'Frostbolt' };

test('named boards keep distinct skill relationships and independent review notes', () => {
  const edge = connection('gloves');
  const first = makeResearchPin(fire, edge, '0.4', ['source']);
  const second = makeResearchPin(cold, edge, '0.4', ['source']);
  let store = createResearchBoard(defaultResearchStore(), 'plan', '  Elemental caster ');
  store = addResearchPin(store, first);
  store = addResearchPin(store, first);
  store = addResearchPin(store, second);
  assert.equal(activeResearchBoard(store).name, 'Elemental caster');
  assert.equal(activeResearchBoard(store).pins.length, 2);
  store = editResearchPin(store, first.id, { status: 'planned', note: 'Check requirements' });
  assert.equal(activeResearchBoard(store).pins[0]?.status, 'planned');
  assert.equal(activeResearchBoard(store).pins[1]?.status, 'open');
  assert.equal(store.boards[0]?.pins.length, 0);
  assert.deepEqual(parseResearchStore(JSON.parse(JSON.stringify(store))), store);
  store = removeResearchPin(store, second.id);
  assert.equal(activeResearchBoard(store).pins.length, 1);
});

test('storage validation rejects unknown version, deduplicates and normalizes damaged fields', () => {
  const pin = makeResearchPin(fire, connection('gloves'), '0.4', ['source']);
  const parsed = parseResearchStore({
    version: 1, activeId: 'missing',
    boards: [
      { id: 'plan', name: 'Plan', pins: [{ ...pin, status: 'invalid' }, pin, { ...pin, branch: 'mystery' }] },
      { id: 'plan', name: 'duplicate' },
      { id: 'invalid', name: '' },
    ],
  })!;
  assert.equal(parsed.boards.length, 1);
  assert.equal(parsed.activeId, 'plan');
  assert.equal(parsed.boards[0]?.pins.length, 1);
  assert.equal(parsed.boards[0]?.pins[0]?.status, 'open');
  assert.equal(parseResearchStore({ version: 99, boards: [] }), undefined);
});

test('comparison matches branch and target identity, excludes saved-only links and retains both skill conditions', () => {
  const sharedLeft = connection('gloves');
  const sharedRight = { ...connection('gloves'), explanation: 'Matches Cold scope' };
  const result = compareResearchConnections(
    [sharedLeft, connection('shared', 'support', true), connection('saved', 'support'), connection('tree', 'passive')],
    [sharedRight, connection('shared', 'support', true), connection('saved', 'support', true), connection('tree', 'ascendancy')],
  );
  assert.equal(result.common.length, 2);
  const shared = result.common.find(row => row.left?.target.id === 'gloves');
  assert.equal(shared?.left?.explanation, 'Matching modifier scope');
  assert.equal(shared?.right?.explanation, 'Matches Cold scope');
  assert.deepEqual(result.leftOnly.map(row => row.left!.branch), ['passive']);
  assert.deepEqual(result.rightOnly.map(row => row.right!.branch), ['support', 'ascendancy']);
});
