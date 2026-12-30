import type { TheoryTerm } from '../theory-data.ts';

export type KeywordGuide = {
  name?: string;
  definition?: string;
  aliases?: string[];
  sourceUrl?: string;
  internal?: boolean;
};

const attributeSource = 'https://www.poe2wiki.net/wiki/Attributes';
const keywordSource = 'https://www.poe2wiki.net/wiki/List_of_keywords';

const explicitlyInternal = new Set([
  'ChargedSparks',
  'DanceWithDeath',
  'DanceWithDeathBuff',
  'EdictDeclaration',
  'ModerateGlacialAffinity',
  'SpiritOfTheFoxPossessedPlayer',
  'Test',
]);

const guides: Record<string, KeywordGuide> = {
  TimeLostJewel: {
    name: 'Time-Lost Jewel',
    definition: 'A [Jewel] whose modifiers can give extra bonuses to Small or Notable passive skills within its radius. Read each modifier to see which passives it affects.',
    aliases: ['Time Lost Jewel', 'Time-Lost Jewels'],
    sourceUrl: 'https://poe2db.tw/us/Time-Lost_Jewels',
  },
  Dex: {
    definition: 'Dex stands for [Dexterity] in skill and item requirements.',
    aliases: ['Dexterity'],
    sourceUrl: attributeSource,
  },
  DexInt: {
    definition: 'Dex/Int denotes a requirement that uses both [Dexterity] and [Intelligence].',
    aliases: ['Dexterity/Intelligence', 'Dexterity and Intelligence'],
    sourceUrl: attributeSource,
  },
  Int: {
    definition: 'Int stands for [Intelligence] in skill and item requirements.',
    aliases: ['Intelligence'],
    sourceUrl: attributeSource,
  },
  OneHanded: {
    definition:
      'A one-handed weapon occupies one hand. Eligible weapon types can also be held in your off hand.',
    aliases: ['One-Handed'],
    sourceUrl: keywordSource,
  },
  Str: {
    definition: 'Str stands for [Strength] in skill and item requirements.',
    aliases: ['Strength'],
    sourceUrl: attributeSource,
  },
  StrDex: {
    definition: 'Str/Dex denotes a requirement that uses both [Strength] and [Dexterity].',
    aliases: ['Strength/Dexterity', 'Strength and Dexterity'],
    sourceUrl: attributeSource,
  },
  StrDexInt: {
    definition: 'Str/Dex/Int denotes a requirement that uses [Strength], [Dexterity], and [Intelligence].',
    aliases: ['Strength/Dexterity/Intelligence'],
    sourceUrl: attributeSource,
  },
  StrInt: {
    definition: 'Str/Int denotes a requirement that uses both [Strength] and [Intelligence].',
    aliases: ['Strength/Intelligence', 'Strength and Intelligence'],
    sourceUrl: attributeSource,
  },
  TwoHanded: {
    definition: 'A two-handed weapon normally requires both hands. Specific effects can override this requirement.',
    aliases: ['Two-Handed', 'Two-Hander'],
    sourceUrl: keywordSource,
  },
};

/** Adds player-facing wording for incomplete pinned keywords and hides unnamed internal placeholders. */
export function keywordGuide(term: TheoryTerm | undefined): KeywordGuide | undefined {
  if (!term || typeof term.id !== 'string' || !term.id.startsWith('keyword:')) return;

  const sourceId = term.id.slice('keyword:'.length);
  const guide = guides[sourceId];
  if (guide) return guide;
  if (explicitlyInternal.has(sourceId)) return { internal: true };

  // The importer uses the source ID as a fallback name only when the source term is unnamed.
  // An empty definition plus that exact fallback identifies the unnamed item/data placeholders.
  if (
    term.name === sourceId &&
    !term.definition?.trim() &&
    term.sourceRefs?.some(source => source.table === 'keywords')
  ) {
    return { internal: true };
  }

  return undefined;
}
