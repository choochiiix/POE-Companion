import { getWorkshopTargetKind } from './targets.ts';
import { mutationBlock, type ApplyResult, type Engine, type Item, type Rng } from './engine.ts';

export const vaalTargetIds = Object.freeze({
  vaalOrb: 'Metadata/Items/Currency/CurrencyCorrupt',
  omenOfCorruption: 'Metadata/Items/Currency/OmenOnVaalRemoveDoNothingOutcome',
  crystallisedCorruption: 'Metadata/Items/Currency/CurrencyIncursionDoubleCorruptGem',
  ancientInfuser: 'Metadata/Items/Currency/CurrencyIncursionCorruptTablet',
});

export const vaalTargetNames: ReadonlyMap<string, string> = new Map([
  [vaalTargetIds.vaalOrb, 'Vaal Orb'],
  [vaalTargetIds.omenOfCorruption, 'Omen of Corruption'],
  [vaalTargetIds.crystallisedCorruption, 'Crystallised Corruption'],
  [vaalTargetIds.ancientInfuser, 'Ancient Infuser'],
]);

export const vaalTargetOmenNames: readonly string[] = Object.freeze(['Omen of Corruption']);

export interface VaalTargetEvidence {
  readonly status: 'blocked';
  readonly reason: string;
  readonly sourceUrls: readonly string[];
  readonly patchApplicability: string;
}

/**
 * Every currently discovered non-equipment corruption path is held here with its specific
 * evidence gap. No successful branch is simulated until its complete legal outcome set is
 * compatible with the pinned 1.0.0.2.8 data.
 */
export const vaalTargetEvidence: Readonly<Record<string, VaalTargetEvidence>> = Object.freeze({
  gem: {
    status: 'blocked',
    reason: 'The pinned 1.0 source has no complete gem Vaal table. Current sources conflict on the quality delta: -7..+3 versus up to ±10, and current PoE2DB marks the value unconfirmed. A partial table would distort the legal outcome set.',
    sourceUrls: Object.freeze([
      'https://poe2db.tw/us/Corrupted',
      'https://vaalcore.com/guides/mechanics-items-and-crafting',
      'https://conquestcapped.com/guides/path-of-exile-2/corruption/',
      'https://mobalytics.gg/poe-2/guides/vaal-corrupting',
      'https://guides-factory.com/guides/poe2-skill-gems-guide',
    ]),
    patchApplicability: 'Gem level ±1 and support socket ±1 are corroborated, with level floor 1 and socket cap 5. Community quality ranges conflict and no source ties the full outcome set to pin 1.0.0.2.8; disabled.',
  },
  waystone: {
    status: 'blocked',
    reason: 'The 1.0 Waystone guide explicitly says the Vaal outcome list is not confirmed for 1.0. Tier, modifier conversion, and over-limit affix behavior are not enabled from pre-1.0 or newer-patch candidates.',
    sourceUrls: Object.freeze([
      'https://guides.craftman.dev/poe2/1.0/knowledge/waystone-and-tablet-crafting/',
      'https://poe2db.tw/us/Corrupted',
    ]),
    patchApplicability: 'The Waystone guide is for 1.0 but uses a newer RePoE export (1.0.0.4.3); it states that no 1.0 source confirms the full Vaal result set. PoE2DB is current and not pin-specific.',
  },
  tablet: {
    status: 'blocked',
    reason: 'Tablets use the Ancient Infuser. Its added-use range and transformation pools are incomplete in the pinned data.',
    sourceUrls: Object.freeze([
      'https://poe2db.tw/us/Corrupted',
      'https://poe2db.tw/us/Precursor_Tablet',
      'https://www.poe2wiki.net/wiki/Precursor_Tablet',
      'https://vaal.tools/patch-notes/0.4.0c',
      'https://conquestcapped.com/guides/path-of-exile-2/corruption/',
    ]),
    patchApplicability: 'Patch 0.4.0c removed destruction. Current Tablet outcomes include extra modifiers, added uses or a new Tablet type and rerolled modifiers. The lower bound for uses remains unverified.',
  },
  relic: {
    status: 'blocked',
    reason: 'A current guide reports a Sanctum Relic Vaal outcome, but the pinned corruption table has no relic result set and the workshop item state does not model its exact enchantment pool.',
    sourceUrls: Object.freeze([
      'https://conquestcapped.com/guides/path-of-exile-2/corruption/',
      'https://poe2db.tw/us/Corrupted',
    ]),
    patchApplicability: 'Community report is current but not tied to pin 1.0.0.2.8; the pinned source does not define its legal modifier pool or numerical range.',
  },
  crystallisedGem: {
    status: 'blocked',
    reason: 'Crystallised Corruption applies only to an already corrupted Skill Gem and can destroy it, but safe simulation needs persisted prior corruption outcomes so a repeat is excluded. Item.special has no verified outcome history contract.',
    sourceUrls: Object.freeze([
      'https://poe2db.tw/us/Corrupted',
      'https://poe2wiki.net/wiki/Corrupted',
    ]),
    patchApplicability: 'The pinned raw currency description confirms the target and unpredictable-or-destroy behavior; exact outcome history and legal second-roll set are not present in the pinned data or Item state.',
  },
});

const gemReason = vaalTargetEvidence.gem!.reason;
const waystoneReason = vaalTargetEvidence.waystone!.reason;
const tabletReason = vaalTargetEvidence.tablet!.reason;

function isStandaloneSkillGem(item: Item): boolean {
  return (item.base.itemClass === 'Active Skill Gem' || item.base.itemClass === 'Meta Skill Gem') &&
    (item.base.id.startsWith('Metadata/Items/Gem/') || item.base.id.startsWith('Metadata/Items/Gems/')) &&
    !item.base.id.includes('Ascendancy');
}

/** Returns an evidence-bound reason. Current eligible classes remain disabled until their full
 * pinned-patch result table can be represented and validated. */
export function canApplyVaalTarget(
  _engine: Engine,
  item: Item,
  id: string,
  omens: readonly string[] = [],
): string | null {
  if (id === vaalTargetIds.omenOfCorruption)
    return 'Omen of Corruption is an applied meta-craft, not a standalone item action; it only changes the next Vaal Orb outcome.';
  if (id === vaalTargetIds.crystallisedCorruption) {
    if (!isStandaloneSkillGem(item)) return 'Crystallised Corruption can only target a corrupted Skill or Spirit Gem.';
    if (!item.special?.corrupted) return 'Crystallised Corruption requires an already corrupted Skill Gem.';
    return vaalTargetEvidence.crystallisedGem!.reason;
  }
  if (id === vaalTargetIds.ancientInfuser) {
    if (getWorkshopTargetKind(item) !== 'tablet') return 'Ancient Infuser can only target a Tablet.';
    // The Infuser can affect already corrupted Tablets. The evidence gap remains.
    const blocked = mutationBlock({ ...item, special: { ...item.special, corrupted: false } });
    return blocked ?? tabletReason;
  }
  if (id !== vaalTargetIds.vaalOrb) return 'This special target currency is not supported.';
  if (!vaalTargetNames.has(id)) return 'This special target currency is not supported.';
  const blocked = mutationBlock(item);
  if (blocked) return blocked;
  const kind = getWorkshopTargetKind(item);
  if (kind === 'gem') {
    if (!isStandaloneSkillGem(item)) return 'No pin-matched Vaal outcome table is verified for this gem class.';
    // Omen removes only the no-change result. It does not resolve the disputed quality range.
    if (omens.some(omen => omen !== 'Omen of Corruption')) return 'This Omen does not apply to a Vaal Orb.';
    return gemReason;
  }
  if (kind === 'waystone') return waystoneReason;
  if (kind === 'tablet') return tabletReason;
  if (kind === 'relic') return vaalTargetEvidence.relic!.reason;
  return `No pinned non-equipment Vaal outcome table is verified for ${kind} targets.`;
}

/** Returns the same evidence blocker as the preview path; no RNG is consumed on a blocked use. */
export function applyVaalTarget(
  engine: Engine,
  item: Item,
  id: string,
  _rng: Rng,
  omens: readonly string[] = [],
): ApplyResult {
  return { ok: false, reason: canApplyVaalTarget(engine, item, id, omens) ?? 'No Vaal outcome is executable.' };
}
