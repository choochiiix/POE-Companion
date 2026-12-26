import test from 'node:test';
import assert from 'node:assert/strict';
import {
  idsFromCanvasBoard,
  idsFromResearchBoard,
  maxCanvasTransfer,
  maxResearchTransfer,
  referenceBatch,
  resolveConceptPiece,
} from './concept-transfer.ts';
import type { Poe2ReferenceData } from '../theory-data.ts';

const data = {
  catalog: {
    uniques: [
      {
        id: 'item-id',
        name: 'Example unique',
        variants: [{ id: 'current', label: 'Current form' }],
      },
    ],
    bases: [],
  },
  skills: { gems: [{ id: 'skill-id', name: 'Example skill', kind: 'active', grantIds: [] }] },
  tree: {
    nodes: [
      { id: 'passive-id', name: 'Example passive' },
      {
        id: '3781',
        name: 'Threads of Chaos',
        variantEffects: [{ effectId: 63530, stats: ['Chaos Hits contribute to Ignite'] }],
      },
    ],
  },
  theory: { terms: [{ id: 'term-id', name: 'Example mechanic' }], relations: [] },
  issues: [],
} as unknown as Poe2ReferenceData;

test('variant references resolve the exact active catalog variant and preserve its identity in Canvas notes', () => {
  const active = resolveConceptPiece('unique:item-id@current', data);
  assert.equal(active.card?.sourceId, 'item-id');
  assert.match(active.card?.title ?? '', /Current form/);
  assert.equal(active.card?.note, 'Theory reference: unique:item-id@current');
  assert.match(resolveConceptPiece('unique:item-id@removed', data).reason ?? '', /exact variant/i);
});

test('unversioned and unsupported records are handled explicitly', () => {
  const unversioned = {
    ...data,
    catalog: { ...data.catalog, uniques: [{ id: 'plain', name: 'Plain unique', variants: [] }] },
  } as Poe2ReferenceData;
  assert.equal(
    resolveConceptPiece('unique:plain@unversioned', unversioned).card?.sourceId,
    'plain',
  );
  assert.match(resolveConceptPiece('augment:missing', data).reason ?? '', /not represented/i);
  assert.match(resolveConceptPiece('skill:missing', data).reason ?? '', /unavailable/i);
});

test('passive effect variants require and preserve an exact effect ID', () => {
  const effect = resolveConceptPiece('passive:3781@63530', data);
  assert.equal(effect.card?.sourceId, '3781');
  assert.match(effect.card?.title ?? '', /contribute to Ignite/i);
  assert.equal(effect.card?.note, 'Theory reference: passive:3781@63530');
  assert.match(resolveConceptPiece('passive:3781@40404', data).reason ?? '', /unavailable/i);
  assert.match(resolveConceptPiece('passive:3781', data).reason ?? '', /unavailable/i);
});

test('current variant-2 uniques and explicitly unversioned items match catalog source IDs', () => {
  const catalog = {
    ...data,
    catalog: {
      ...data.catalog,
      uniques: [
        {
          id: 'unique:345',
          name: 'Voltaxic Rift',
          variantId: 'variant-2',
          variant: 'Current',
          variants: [
            { id: 'variant-1', label: 'Pre 0.4.0' },
            { id: 'variant-2', label: 'Current' },
          ],
        },
        { id: 'unique:254', name: 'Beyond Reach', variants: [] },
      ],
    },
  } as Poe2ReferenceData;
  const current = resolveConceptPiece('unique:unique:345@variant-2', catalog);
  assert.equal(current.card?.sourceId, 'unique:345');
  assert.match(current.card?.title ?? '', /Current/);
  const historic = resolveConceptPiece('unique:unique:345@variant-1', catalog);
  assert.equal(historic.card, undefined);
  assert.match(historic.reason ?? '', /historical or inactive/i);
  assert.match(historic.label, /Pre 0\.4\.0/);
  assert.equal(
    resolveConceptPiece('unique:unique:254@unversioned', catalog).card?.sourceId,
    'unique:254',
  );
  assert.match(
    resolveConceptPiece('unique:unique:345@removed', catalog).reason ?? '',
    /exact variant/i,
  );
});

test('Canvas and research board references can be staged back into namespaced IDs', () => {
  assert.deepEqual(
    idsFromCanvasBoard({
      nodes: [
        { kind: 'unique', sourceId: 'item-id', note: 'Theory reference: unique:item-id@current' },
        { kind: 'skill', sourceId: 'skill-id' },
      ],
    }),
    ['unique:item-id@current', 'skill:skill-id'],
  );
  assert.deepEqual(
    idsFromResearchBoard({
      id: 'r',
      name: 'Research',
      note: '',
      pins: [
        {
          id: 'p',
          skillId: 'skill-id',
          skillName: 'Skill',
          targetId: 'item-id',
          targetName: 'Unique',
          branch: 'item',
          status: 'open',
          evidenceStatus: 'research',
          explanation: '',
          conditions: [],
          evidence: [],
          sources: [],
          version: 'v',
          note: '',
        },
      ],
    }),
    ['skill:skill-id', 'unique:item-id'],
  );
});

test('reference batching exposes every ID and board limits without truncating silently', () => {
  const ids = Array.from({ length: 451 }, (_, index) => `skill:${index}`);
  const first = referenceBatch(ids, 0);
  const second = referenceBatch(ids, 1);
  const third = referenceBatch(ids, 2);
  assert.equal(first.pages, 3);
  assert.equal(first.ids.length, 200);
  assert.equal(second.ids.length, 200);
  assert.equal(third.ids.length, 51);
  assert.equal(new Set([...first.ids, ...second.ids, ...third.ids]).size, 451);
  assert.equal(maxCanvasTransfer, 80);
  assert.equal(maxResearchTransfer, 150);
});
