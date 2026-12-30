import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import type { TheoryIndex } from '../theory-data.ts';
import { keywordGuide } from './keyword-guide.ts';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../..');
const indexPath = resolve(appRoot, 'renderer/public/poe2/theory/index.json');
const rawKeywordsPath = resolve(appRoot, 'data-sources/poe2/theory/raw/keywords.json');

async function readPinnedTerms() {
  const index = JSON.parse(await readFile(indexPath, 'utf8')) as TheoryIndex;
  const raw = JSON.parse(await readFile(rawKeywordsPath, 'utf8')) as Record<
    string,
    { term: string; definition: string }
  >;
  return { terms: index.terms.filter(term => term.id.startsWith('keyword:')), raw };
}

test('covers every keyword in the pinned 1.0.0 Hotfix 9 index safely', async () => {
  const { terms, raw } = await readPinnedTerms();
  assert.equal(terms.length, 1171);

  const unnamedIds = Object.entries(raw)
    .filter(([, keyword]) => !keyword.term)
    .map(([id]) => id);
  assert.equal(unnamedIds.length, 252);
  const placeholderIds = unnamedIds.filter(id => !raw[id].definition.trim());
  assert.equal(placeholderIds.length, 251);
  const placeholders = placeholderIds.map(id => terms.find(term => term.id === `keyword:${id}`));
  assert.equal(placeholders.length, 251);
  for (const term of placeholders) {
    assert.ok(term);
    assert.deepEqual(keywordGuide(term), { internal: true }, term.id);
  }
  const unnamedWithDefinition = unnamedIds.filter(id => raw[id].definition.trim());
  assert.equal(unnamedWithDefinition.length, 1);
  assert.equal(keywordGuide(terms.find(term => term.id === `keyword:${unnamedWithDefinition[0]}`)), undefined);

  const filled = terms.filter(term => keywordGuide(term)?.definition);
  assert.deepEqual(
    filled.map(term => term.id).sort(),
    [
      'keyword:Dex',
      'keyword:DexInt',
      'keyword:Int',
      'keyword:OneHanded',
      'keyword:Str',
      'keyword:StrDex',
      'keyword:StrDexInt',
      'keyword:StrInt',
      'keyword:TimeLostJewel',
      'keyword:TwoHanded',
    ],
  );

  for (const term of filled) {
    const guide = keywordGuide(term);
    assert.ok(guide?.definition?.trim(), term.id);
    assert.match(guide?.sourceUrl || '', /^https:\/\/(?:www\.poe2wiki\.net|poe2db\.tw)\//, term.id);
  }
  assert.equal(keywordGuide(terms.find(term => term.id === 'keyword:TwoHanded'))?.aliases?.includes('Two-Handed'), true);

  const explicitlyInternal = [
    'ChargedSparks', 'DanceWithDeath', 'DanceWithDeathBuff', 'EdictDeclaration',
    'ModerateGlacialAffinity', 'SpiritOfTheFoxPossessedPlayer', 'Test',
  ];
  assert.match(keywordGuide(terms.find(term => term.id === 'keyword:TimeLostJewel'))?.definition || '', /within its radius/);
  for (const id of explicitlyInternal) {
    assert.deepEqual(keywordGuide(terms.find(term => term.id === `keyword:${id}`)), { internal: true }, id);
  }
});

test('does not classify named records or unrelated terms as internal placeholders', async () => {
  const { terms, raw } = await readPinnedTerms();
  const namedEmptyIds = Object.entries(raw)
    .filter(([, keyword]) => !!keyword.term && !keyword.definition.trim())
    .map(([id]) => id);
  const namedEmpty = namedEmptyIds
    .map(id => terms.find(term => term.id === `keyword:${id}`))
    .filter((term): term is TheoryIndex['terms'][number] => !!term);
  assert.equal(namedEmpty.length, 9);
  assert.equal(namedEmpty.every(term => keywordGuide(term)?.definition), true);

  assert.equal(
    keywordGuide({ id: 'status:Example', name: 'Example', category: 'Status', definition: '', sourceRefs: [] }),
    undefined,
  );
  assert.equal(
    keywordGuide({ id: 'keyword:Example', name: 'Example', category: 'Keyword', definition: '', sourceRefs: [] }),
    undefined,
  );
});
