import test from 'node:test';
import assert from 'node:assert/strict';
import type { Item } from '@legacy/market/model.ts';
import { calculateCraftCost, exactCostMatch, parseCostAmount } from './craft-cost-model.ts';

const price = (name: string, value: number, id = name): Item => ({
  id, name, type: 'Currency', price: value, primary: 'exalted-orb', time: 1000, fetched: 1000,
});

test('maps only complete, unambiguous exact identities', () => {
  const item = price('Divine Orb', 20, 'divine-orb');
  const results = { items: [item], total: 1 };
  assert.equal(exactCostMatch('Divine Orb', results, 'exalted-orb').rate, 20);
  assert.equal(exactCostMatch('divine-orb', results, 'exalted-orb').rate, 20);
  assert.equal(exactCostMatch('Divine', results, 'exalted-orb').rate, null);
  assert.equal(exactCostMatch('Divine Orb', results, 'chaos-orb').rate, null);
  assert.equal(exactCostMatch('Divine Orb', { items: [item, { ...item, id: 'other', type: 'Essences' }], total: 2 }, 'exalted-orb').rate, null);
  assert.equal(exactCostMatch('Divine Orb', { items: [item], total: 101 }, 'exalted-orb').rate, null);
});

test('keeps partial spend separate and calculates break-even only from complete prices', () => {
  const costs = { 'Divine Orb': 2, 'Unknown Omen': 3 };
  const matches = new Map([['Divine Orb', { item: price('Divine Orb', 20), rate: 20, reason: 'Exact cached match' }]]);
  const partial = calculateCraftCost(costs, matches, new Map(), 100);
  assert.equal(partial.known, 40);
  assert.equal(partial.total, null);
  assert.equal(partial.margin, null);
  const complete = calculateCraftCost(costs, matches, new Map([['Unknown Omen', '5']]), 100);
  assert.equal(complete.total, 55);
  assert.equal(complete.margin, 45);
});

test('manual values supersede cache, clear to restore, and support explicit zero', () => {
  const costs = { Orb: 3 };
  const matches = new Map([['Orb', { rate: 5, reason: 'Exact cached match' }]]);
  assert.equal(calculateCraftCost(costs, matches, new Map([['Orb','7']]), 30).total, 21);
  assert.equal(calculateCraftCost(costs, matches, new Map([['Orb','0']]), 30).total, 0);
  assert.equal(calculateCraftCost(costs, matches, new Map([['Orb','bad']]), 30).total, null);
  assert.equal(calculateCraftCost(costs, matches, new Map([['Orb','']]), 30).total, 15);
  assert.equal(parseCostAmount('-1'), null);
  assert.equal(parseCostAmount('Infinity'), null);
});
