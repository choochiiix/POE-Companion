import assert from 'node:assert/strict';
import test from 'node:test';

test('unreadable guide stores survive edits and the session remains usable', async () => {
  const values = new Map<string, string>();
  const itineraryKey = 'poe-companion.poe2.guide-itinerary.v1:build';
  const outlineKey = 'poe-companion.poe2.guide-outline.v1';
  values.set(itineraryKey, '{"version":2,"future":"keep"}');
  values.set(outlineKey, '{"version":2,"future":"keep all builds"}');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  } });
  const itinerary = await import('./itinerary-store.ts');
  assert.match(itinerary.readItinerary('build').warning, /preserved/);
  itinerary.updateItinerary('build', () => ({
    version: 1, steps: [{ id: 'step', kind: 'custom', level: 3, title: 'Try boots', instruction: '' }],
  }));
  assert.equal(values.get(itineraryKey), '{"version":2,"future":"keep"}');
  assert.equal(itinerary.readItinerary('build').save.steps[0].title, 'Try boots');
  assert.match(itinerary.readItinerary('build').warning, /session/);

  const outline = await import('./outline.ts');
  outline.changeOutline('build', { title: 'Session draft' });
  assert.equal(values.get(outlineKey), '{"version":2,"future":"keep all builds"}');
});
