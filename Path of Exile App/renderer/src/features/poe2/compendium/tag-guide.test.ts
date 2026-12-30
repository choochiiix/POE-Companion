import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createTagGuide } from './tag-guide.ts';
import type { Poe2ReferenceData, TheoryTerm } from '../theory-data.ts';

const appRoot = new URL('../../../../../', import.meta.url);
const snapshot = (path: string) => JSON.parse(readFileSync(new URL(path, appRoot), 'utf8'));
const theory = snapshot('renderer/public/poe2/theory/index.json');
const catalog = snapshot('renderer/public/poe2/items/items.json');
const data: Poe2ReferenceData = { theory, catalog, issues: [] };
const tags = theory.terms.filter((term: TheoryTerm) => term.category === 'Item tag');

test('provides a source-bounded explanation for every tag missing a pinned definition', () => {
  const lookup = createTagGuide(data);
  const missing = tags.filter((term: TheoryTerm) => !term.definition.trim());
  assert.equal(tags.length, 1364);
  assert.equal(missing.length, 1364);
  for (const term of missing) {
    const guide = lookup(term);
    assert.ok(guide.definition.trim(), term.id);
    assert.ok(Array.isArray(guide.relatedIds), term.id);
    assert.equal(guide.sourceUrl, term.sourceRefs.find((source: { url?: string }) => source.url)?.url, term.id);
  }
});

test('uses pinned crafting facts and real catalog examples without interpreting tags as skill keywords', () => {
  const lookup = createTagGuide(data);
  const weapon = tags.find((term: TheoryTerm) => term.id === 'tag:weapon')!;
  const weaponGuide = lookup(weapon);
  assert.match(weaponGuide.definition, /not used in crafting/);
  assert.match(weaponGuide.definition, /454 bases and 67 uniques/);
  assert.match(weaponGuide.definition, /Golden Blade/);
  assert.equal(weaponGuide.internal, undefined);
  assert.ok(weaponGuide.relatedIds.includes('tag:onehand'));
  assert.doesNotMatch(weaponGuide.definition, /skill keyword|skill tag/i);

  const crafting = tags.find((term: TheoryTerm) => term.id === 'tag:armour')!;
  assert.match(lookup(crafting).definition, /used in crafting/);
  assert.equal(lookup(crafting).internal, undefined);

  const opaque = tags.find((term: TheoryTerm) => term.id === 'tag:Arrow_onhit_audio')!;
  const opaqueGuide = lookup(opaque);
  assert.equal(opaqueGuide.name, 'Arrow on-hit Audio');
  assert.equal(opaqueGuide.internal, true);
  assert.match(opaqueGuide.definition, /No item in the pinned base and unique catalog uses this tag/);
});