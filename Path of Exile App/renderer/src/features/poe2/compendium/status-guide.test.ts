import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { statusGuide } from './status-guide.ts';
import type { TheoryIndex, TheoryTerm } from '../theory-data.ts';

const indexUrl = new URL('../../../../public/poe2/theory/index.json', import.meta.url);
const buffsUrl = new URL('../../../../../data-sources/poe2/theory/raw/buffs.json', import.meta.url);
const index = JSON.parse(await readFile(indexUrl, 'utf8')) as TheoryIndex;
const rawBuffs = JSON.parse(await readFile(buffsUrl, 'utf8')) as Record<string, unknown>;

const byId = new Map(index.terms.map(term => [term.id, term]));
const statuses = index.terms.filter(term => term.id.startsWith('status:'));

test('reviews the full pinned status collection and keeps all keyword links resolvable', () => {
  assert.equal(statuses.length, 3665);
  assert.equal(Object.keys(rawBuffs).length, 3665);
  for (const term of statuses) {
    const sourceId = term.sourceRefs.find(source => source.table === 'buffs')?.recordId;
    assert.ok(sourceId && Object.hasOwn(rawBuffs, sourceId), `${term.id} has no raw buff source row`);
    const guide = statusGuide(term);
    if (guide?.keywordId) {
      assert.ok(byId.has(guide.keywordId), `${term.id} links to missing ${guide.keywordId}`);
      assert.ok(guide.keywordId.startsWith('keyword:'), `${term.id} link is not a keyword id`);
    }
    if (guide?.internal) assert.equal(guide.summary, undefined, `${term.id} should not imply player mechanics`);
  }
});

test('adds concise guides to common ailments and preserves sparse player effects', () => {
  const term = (id: string) => {
    const found = byId.get(id);
    assert.ok(found, `missing pinned term ${id}`);
    return found;
  };
  assert.match(statusGuide(term('status:ignited'))?.summary ?? '', /Fire ailment/);
  assert.equal(statusGuide(term('status:ignited'))?.keywordId, 'keyword:Ignite');
  assert.match(statusGuide(term('status:bleeding'))?.summary ?? '', /bypasses Energy Shield/);
  assert.equal(statusGuide(term('status:curse_temporal_chains'))?.keywordId, 'keyword:TemporalChains');
  assert.equal(statusGuide(term('status:flask_bonus_armour')), undefined);
  assert.equal(statusGuide({ id: 'status:future', name: 'Future', category: 'Debuff', definition: '', sourceRefs: [] } as TheoryTerm), undefined);
});
