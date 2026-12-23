/** The same visible tier badge is used in the library, search and offline contact sheets. */
export function workshopTier(row: { id: string; name: string; coreTier?: number }) {
  if (row.coreTier !== undefined) return row.coreTier ? 'Tier ' + row.coreTier : 'Ancient Thesis';
  const token = row.id.slice(row.id.lastIndexOf('/') + 1);
  if (token.startsWith('RuneOlrothsLegacy')) return 'Legacy';
  if (token.startsWith('RuneWarping')) return 'Warping';
  if (token.startsWith('RuneOfTheAncients')) return 'Ancient';
  if (token.startsWith('RuneConvert')) return 'Conversion';
  if (/^(Rune(?:Ward)?Special|RuneUpgrade|Augment|IdolCorrupted)/.test(token)) return 'Special';
  if (token.startsWith('CurrencyCorruptedEssence')) return 'Corrupted';
  if (token.startsWith('CurrencySetKalguuranSkillGemLevel')) return row.name.match(/Level \d+/)?.[0] ?? 'Basic';
  return /^(Lesser|Greater|Perfect|Ancient Potent|Ancient|Gnawed|Preserved|Altered|Refined|Potent|Exceptional)\b/.exec(row.name)?.[1] ?? 'Basic';
}
