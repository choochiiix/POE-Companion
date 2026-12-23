# PoE2 Workshop: Vaal targets outside equipment corruption

## Decision

This document covers standalone Gem, Waystone, Tablet, and Relic Vaal actions. The adapter exposes exact pinned currency identities and target-specific diagnostics, but commits no successful non-equipment Vaal result. A complete legal result set is required before sampling; selecting only familiar branches would distort outcomes. General supported equipment and Jewel corruption, including Architect's Orb, is documented in [POE2-WORKSHOP-CORRUPTION.md](POE2-WORKSHOP-CORRUPTION.md). Special non-equipment actions such as Cultivation and Siphoning are in [POE2-WORKSHOP-SPECIAL.md](POE2-WORKSHOP-SPECIAL.md).

The selected data pin is RePoE export `1.0.0.2.8`, revision `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`, retrieved 2026-12-12. Its raw base-item SHA-256 is `8116f0177c49cf6bf657fc416bdabb3bba43ee2e34efdacf546ef2e247012475`. Provenance does not independently identify Hotfix 9, so exact Hotfix 9 alignment is not claimed.

## Target status

| Target/action | Evidence-supported facts | Why commit remains blocked |
| --- | --- | --- |
| Active/Meta Skill Gems + Vaal Orb | Community sources agree on broad no-change, ±1 level, ±1 support socket, and quality-change categories; level floor 1 and a five-socket cap are reported. | No complete pin-matched outcome set. Sources disagree on quality change (−7…+3 versus up to ±10), while current PoE2DB marks the value unconfirmed. Support gems are separately blocked because their result table is unverified. |
| Omen of Corruption + Vaal Orb | Pinned text says the next Vaal Orb always results in a change. | Removes only the no-change branch. It cannot fill in missing Gem, Waystone, Tablet, or Relic outcomes. Omen alone is rejected as a standalone action. |
| Crystallised Corruption | Pinned description requires an already-corrupted Skill Gem and allows unpredictable modification or destruction. | A second corruption needs persisted prior-result history to prevent repeating an already-hit outcome. Current `Item.special.corrupted` state cannot identify that history, so even the apparently simple level/socket branches stay blocked. |
| Waystone + Vaal Orb | The 1.0 Waystone guide discusses possible Vaal outcomes but says the full 1.0 result list is unconfirmed. | The available guide references RePoE `1.0.0.4.3`, newer than the pin. Tier shifts, modifier changes, and over-limit affixes are not enabled from post-pin candidates. `special.waystoneTier` is not written here. |
| Tablet + Ancient Infuser | Pinned currency identity proves Tablet target and corruption. Current descriptions report adding a modifier beyond the usual limit, adding uses, or transforming to another Tablet type with rerolled modifiers. | Pinned data has no complete transform mapping. The current engine lacks a Tablet-use state and canonical routing for every Tablet base; the documented added-use lower bound is unresolved. This action is separate from Vaal Orb on a Tablet. |
| Sanctum Relic + Vaal Orb | Current community reporting identifies relic corruption as a possibility. | No pinned complete enchantment pool, numeric ranges, or modeled exact relic state is available. |

The blockers are returned by `canApplyVaalTarget`; `applyVaalTarget` returns the same failure and consumes no RNG. Omen names and target checks are still available to the preview/UI so users see why an action is unavailable.

## Evidence links and applicability

- [PoE2DB Corrupted](https://poe2db.tw/us/Corrupted) is a current overview and explicitly leaves gem quality uncertainty. It is not patch-pin-specific.
- Gem sources: [VaalCore](https://vaalcore.com/guides/mechanics-items-and-crafting) and [ConquestCapped](https://conquestcapped.com/guides/path-of-exile-2/corruption/) describe `−7…+3`; [Mobalytics](https://mobalytics.gg/poe-2/guides/vaal-corrupting) describes up to ±10; [Guides Factory's 1.0 Gem guide](https://guides-factory.com/guides/poe2-skill-gems-guide) corroborates broad categories but does not settle the delta for RePoE `1.0.0.2.8`. This disagreement is why no quality branch is enabled.
- The [patch 1.0 Waystone and Tablet guide](https://guides.craftman.dev/poe2/1.0/knowledge/waystone-and-tablet-crafting/) says the full Waystone corruption outcome list is not confirmed for 1.0 and identifies a newer RePoE export (`1.0.0.4.3`). [PoE2DB Precursor Tablet](https://poe2db.tw/us/Precursor_Tablet) and the current [PoE2DB corruption page](https://poe2db.tw/us/Corrupted) provide corroboration, not pin-complete transforms.
- The Tablet patch change removing destruction is recorded in [PoE2DB 0.4.0c notes](https://poe2db.tw/us/Version_0.4.0c). Its applicability is newer than the selected pin's archive metadata and does not establish all legal output mappings or use bounds.
- [PoE2 Wiki: Corrupted](https://poe2wiki.net/wiki/Corrupted) and the [ConquestCapped corruption guide](https://conquestcapped.com/guides/path-of-exile-2/corruption/) are current references for Relic and second-corruption context, but do not supply the pinned complete Relic table or prior-result history contract.

## API and ownership

`vaalTargetIds`, `vaalTargetNames`, and `vaalTargetOmenNames` expose the pinned identities. `vaalTargetEvidence` records each blocked target's reason, sources, and patch applicability. `canApplyVaalTarget(engine, item, id, omens)` validates target class and prerequisites, and `applyVaalTarget(...)` is failure-only until evidence and model state are complete. Vaal Orb on equipment/Jewels and Architect's Orb are owned by `corruption.ts`; Vaal Infusers, Cultivation, and Siphoner have their own modules.

Focused coverage is in `crafting-engine/test/poe2-workshop-vaal-targets.test.ts`. It asserts raw IDs, class distinctions, blocker reasons, and unchanged RNG for every blocked use. It does not claim non-equipment Vaal coverage.
