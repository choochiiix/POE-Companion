import test from 'node:test';
import assert from 'node:assert/strict';
import { appendLayout, normalizeArrangement, parseLayouts, readLayoutSnapshot, removeLayout, sameArrangement, saveLayout, suggestedLayouts, workflowLayouts, type LayoutRoute } from './layouts.ts';

const allowed: LayoutRoute[] = ['studio','character','crafting','tree','skills','theorycrafting','canvas','notes','items','compendium','market'];
const arrangement = { left: 'character' as const, right: 'tree' as const, ratio: 40 };

test('layouts validate real routes, unique names, pane arrangement and integer ratios', () => {
  assert.equal(normalizeArrangement('settings', null, 50, allowed), null);
  assert.equal(normalizeArrangement('studio', 'studio', 54.4, allowed)?.right, null);
  assert.equal(normalizeArrangement('studio', 'skills', 80, allowed)?.ratio, 70);
  assert.equal(normalizeArrangement('studio', 'settings', 50, allowed), null);
  assert.ok(workflowLayouts.every(layout => normalizeArrangement(layout.left, layout.right, layout.ratio, allowed)));
  const presets = appendLayout([], ' My plan ', arrangement, 'one', allowed);
  assert.equal(presets[0].name, 'My plan');
  assert.throws(() => appendLayout(presets, 'my plan', arrangement, 'two', allowed));
  assert.throws(() => parseLayouts(JSON.stringify({ version: 1, layouts: [{ ...presets[0], ratio: 29 }] }), allowed));
  assert.throws(() => parseLayouts(JSON.stringify({ version: 1, layouts: [{ ...presets[0], right: 'settings' }] }), allowed));
  assert.throws(() => parseLayouts(JSON.stringify({ version: 1, layouts: [{ ...presets[0], right: 'character' }] }), allowed));
  assert.deepEqual(parseLayouts(JSON.stringify({ version: 1, layouts: presets }), allowed), presets);
  assert.equal(sameArrangement({ left:'studio', right:null, ratio:30 }, { left:'studio', right:null, ratio:70 }), true);
});

for (const retired of ['play', 'filters']) test('retired ' + retired + ' panes leave other saved workspaces and the surviving pane usable', () => {
  const split = { ...arrangement, id: 'one', name: 'My plan' };
  const layouts = [
    split,
    { id: 'two', name: 'Journal', left: retired, right: 'notes', ratio: 58 },
    { id: 'three', name: 'Prices', left: 'market', right: retired, ratio: 42 },
    { id: 'four', name: 'Clock', left: retired, right: null, ratio: 50 },
  ];
  assert.deepEqual(parseLayouts(JSON.stringify({ version: 1, layouts }), allowed), [
    split,
    { id: 'two', name: 'Journal', left: 'notes', right: null, ratio: 58 },
    { id: 'three', name: 'Prices', left: 'market', right: null, ratio: 42 },
  ]);
});

test('layout storage denial keeps independent session layouts usable and reports fallback', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable:true, value: { getItem: () => { throw new Error('Denied'); } } });
  try {
    assert.match(readLayoutSnapshot(allowed).warning, /session/);
    saveLayout('Session plan', arrangement, allowed);
    const saved = readLayoutSnapshot(allowed);
    assert.equal(saved.layouts[0]?.name, 'Session plan');
    assert.match(saved.warning, /session/);
    removeLayout(saved.layouts[0]!.id, allowed);
    assert.deepEqual(readLayoutSnapshot(allowed).layouts, []);
  } finally { if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else Reflect.deleteProperty(globalThis, 'localStorage'); }
});

test('layout suggestions favor the current tools without changing template order', () => {
  const ids = workflowLayouts.map(layout => layout.id);
  const list = suggestedLayouts({ left: 'skills', right: 'character', ratio: 50 }, allowed);
  assert.equal(list[0]?.id, 'character-skills');
  assert.equal(list[1]?.id, 'studio-skills');
  assert.equal(suggestedLayouts(arrangement, allowed)[0]?.id, 'character-tree');
  assert.equal(suggestedLayouts(null, ['compendium', 'notes']).length, 1);
  assert.deepEqual(workflowLayouts.map(layout => layout.id), ids);
  for (const left of allowed) {
    const first = suggestedLayouts({ left, right: null, ratio: 50 }, allowed)[0];
    assert.ok(first && [first.left, first.right].includes(left), left + ' has a matching layout');
  }
});
