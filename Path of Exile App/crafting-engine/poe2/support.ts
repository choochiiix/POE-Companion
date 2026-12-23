import { currencyCategories, currencyNames } from './identities.ts';

export type EvidenceStatus = 'verified' | 'simulated' | 'partial' | 'unavailable' | 'historical';
export interface CurrencyEvidence {
  readonly status: EvidenceStatus;
  readonly limitation?: string;
  readonly guide: string;
}

// Classification is for the identity as a whole. A particular target can still fail legality.
// Any new identity needs a real witness or a reviewed reason in the coverage generator.
const unavailable = new Map([
  ['CurrencyCorruptedEssenceDelirium', 'The Body Armour prefix allocates a random Notable. The eligible Notable pool is missing.'],
  ['CurrencyIncursionCorruptTablet', 'The added-use range and Tablet transformation pools are incomplete.'],
  ['CurrencyIncursionDoubleCorruptGem', 'No consistent gem corruption table establishes the legal double-corruption outcomes.'],
  ['CurrencySetKalguuranSkillGemLevel1', 'The pin describes an upgrade to level 1. No eligible gem below level 1 is verified.'],
]);
const complete = new Set(["Artificer's Orb", 'Mirror of Kalandra', 'Orb of Extraction',
  "Gemcutter's Prism"]);
const partial = new Map([
  ['Preserved Vertebrae', 'Whether Desecration is available on Waystones is disputed by the pinned evidence. The simulated pool and odds do not establish eligibility.'],
  ['Omen of the Ancients', 'Only ordinary, unmodified Foci at item level 75+ have a reviewed same-class pool. The eight outcomes use estimated odds.'],
  ['Vaal Cultivation Orb', 'Only The Adorned has a verified replaceable modifier and complete matching pool. Other Unique transformations are unverified.'],
  ['Vaal Siphoner', 'Only ordinary positive numeric tiers on corrupted Rare Rings and Amulets. Completion skips the unknown kill count and monster-level threshold.'],
  ['Orb of Chance', 'Only bases with complete reviewed pools are included. Relative weights and failure odds are unknown.'],
  ['Omen of Chance', 'Prevents destruction on reviewed Chance bases only. Failure odds are unknown.'],
  ['Vaal Orb', 'Equipment and Jewel samples only. Gem, Waystone, Relic, Tablet and Unique tables are incomplete.'],
  ['Omen of Corruption', 'Applies to the supported Vaal Orb outcome tables only.'],
  ["Architect's Orb", 'Limited to verified corruption enchantments on equipment and Jewels.'],
  ['Omen of Sanctification', 'The 78–122% interval is sourced. Per-line sampling and half-value rounding are assumptions.'],
  ['Omen of Catalysing Exaltation', 'The catalyst multiplier is experimental.'],
  ['Omen of Putrefaction', 'Only the regular reveal pool is modeled for the remaining slots.'],
  ['Perfect Flux', 'Only recorded grants on verified bases and Uniques can reach level 20. Some Unique grants remain ambiguous.'],
  ['Core Destabiliser', 'Only tiered inputs have verified same-tier groups. Theses are outputs only.'],
  ['Omen of Sinistral Necromancy', 'A forced side on a full item lacks a verified removal rule.'],
  ['Omen of Dextral Necromancy', 'A forced side on a full item lacks a verified removal rule.'],
]);

function guide(category: string, name: string) {
  if (category === 'Essences' || /Crystallisation/.test(name)) return 'ESSENCES';
  if (category === 'Abyssal materials' || /Abyssal Echoes|Necromancy|Putrefaction|Liege|Blackblooded|Sovereign$|of Light/.test(name)) return 'ABYSS';
  if (category === 'Runeforging') return 'RUNEFORGING';
  if (category === 'Forgemarks' || name.endsWith('Recombination')) return 'BENCHES';
  if (category === 'Distilled emotions') return 'DISTILLATION';
  if (name.includes("Jeweller's Orb") || name === 'Perfect Flux') return 'GRANTS';
  if (category === 'Fluxes' || category === 'Alloys') return 'ARTIFICE';
  if (/Chance|Ancients/.test(name)) return 'CHANCE-AUDIT';
  if (name.endsWith('Infuser') && category === 'Quality') return 'INFUSERS';
  if (/Jeweller|Thaumaturgic|of Chaotic|Gemcutter|Glassblower/.test(name)) return 'TARGETS';
  if (/Ancient Infuser|Siphoner|Cultivation|Sanctification|Destabiliser/.test(name)) return 'INCURSION';
  if (/Vaal Orb|Architect|Sacrifice|Corruption/.test(name)) return 'CORRUPTION';
  if (/Mirror|Hinekora|Extraction/.test(name)) return 'SPECIAL';
  return 'ORB-RULES';
}

function classify(id: string, category: string, name: string): CurrencyEvidence {
  const doc = 'POE2-WORKSHOP-' + guide(category, name) + '.md';
  const blocked = unavailable.get(id.slice(id.lastIndexOf('/') + 1));
  if (blocked) return { status: 'unavailable', limitation: blocked, guide: doc };
  if (name === 'Omen of Recombination') return { status: 'historical', guide: doc,
    limitation: 'GGG removed this Omen and disabled the Recombinator in 0.5.0. Only the historical bench experiment remains.' };
  const gap = partial.get(name) ??
    (name.includes("Jeweller's Orb") ? 'Standalone gems and recorded item skills are supported. Some Unique grants remain ambiguous.' :
    category === 'Distilled emotions' ? 'Community effect text and ranges are stored separately. Raw stat identities are unavailable.' :
    category === 'Fluxes' ? 'Only the mapped resistance equivalents are available. Void tier correspondence is provisional.' :
    category === 'Runeforging' ? 'Only reconciled recipes are enabled. Some Unique input identities remain unresolved.' :
    category === 'Catalysts' || (category === 'Quality' && !name.includes('Infuser') && !complete.has(name)) ?
      'The simulation uses +1 quality. The level-dependent increment is unverified.' :
    name.includes('of Sacrifice') ? 'Limited to documented enchantment upgrades. Unmatched enchantments are blocked.' :
    category === 'Alloys' ? 'The class effects are pinned. Removal weights and the conservative modifier-level floor are unverified.' :
    category === 'Forgemarks' ? 'Only the pinned tier and replacement pools are included. Unmapped outcomes are blocked.' :
    undefined);
  if (gap) return { status: 'partial', limitation: gap, guide: doc };
  return { status: complete.has(name) || name.startsWith('Thaumaturgic Flux') ? 'verified' : 'simulated', guide: doc };
}
const byId = new Map([...currencyNames].map(([id,name]) => [id,classify(id,currencyCategories.get(id)!,name)]));
export const currencyEvidence = (id: string) => byId.get(id);
export function unavailableReason(id: string): string | undefined {
  const row = byId.get(id);
  return row?.status === 'unavailable' || row?.status === 'historical' ? row.limitation : undefined;
}
