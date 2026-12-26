import assert from 'node:assert/strict';
import test from 'node:test';
import { hitTreeNode, zoomTree } from './tree-canvas.ts';
import type { IndexedTreeNode } from './tree-model.ts';

const camera = { x: 250, y: 300, scale: 0.25 };
const notable = { id: '18826', x: 0, y: 0, isNotable: true, ascendancyId: 'Monk3' } as IndexedTreeNode;

test('hit testing covers the visible ascendancy rim and ignores hidden mastery markers', () => {
  const marker = { ...notable, id: 'marker', type: 'masteryMarker' as const, x: 80 };
  assert.equal(hitTreeNode([marker, notable], 270, 300, camera), notable);
  assert.equal(hitTreeNode([marker, notable], 275, 300, camera), undefined);
  const zoomed = zoomTree(camera, 1.6, 270, 300);
  assert.equal(hitTreeNode([notable], 270, 300, zoomed), notable);
});

test('close nodes use the nearest center while empty space stays draggable', () => {
  const other = { ...notable, x: 100, id: 'other' };
  const overview = { ...camera, scale: 0.05 };
  assert.equal(hitTreeNode([notable, other], 254, 300, overview), other);
  assert.equal(hitTreeNode([other, notable], 251, 300, overview), notable);
  assert.equal(hitTreeNode([notable, other], 250, 308, overview), undefined);
});

test('a compact map can zoom out past the full workspace minimum', () => {
  const small = { x: 155, y: 150, scale: 0.007 };
  const smaller = zoomTree(small, 0.8, 155, 150, 0.004);
  assert.ok(smaller.scale < small.scale);
  assert.equal(zoomTree(small, 0.2, 155, 150, 0.004).scale, 0.004);
  assert.equal(zoomTree(small, 0.2, 155, 150).scale, 0.012);
});
