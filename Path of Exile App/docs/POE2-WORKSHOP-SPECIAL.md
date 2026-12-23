# PoE2 Workshop special currencies and Incursion actions

## Evidence boundary

Item identities and base/modifier data come from the pinned RePoE `1.0.0.2.8` export (`poe2-1.0.0-hotfix9`), recorded in [`data-sources/poe2/items/provenance.json`](../data-sources/poe2/items/provenance.json). Corroborating community pages can describe later patches and are cited for mechanics only where stated. Unknown weights are never presented as game odds: where the legal set is known, the preview uses a labelled uniform sample.

Chance pool membership and counts are maintained in [POE2-WORKSHOP-CHANCE-AUDIT.md](POE2-WORKSHOP-CHANCE-AUDIT.md); this guide defers to that audit and does not freeze counts here.

## Supported actions

| Action | Implemented behavior and limits |
| --- | --- |
| Orb of Chance | Uses only the complete, reviewed chanceable pool for the exact base. A successful result stores the canonical unique identity and rolled modifier text; a failed result destroys the item. Omen of Chance protects the base on failure but does not guarantee a unique. Exact odds are unknown; legal unique results and failure are sampled uniformly. See the [Chance audit](POE2-WORKSHOP-CHANCE-AUDIT.md). |
| Omen of the Ancients + Orb of Chance | Implemented only for reviewed ordinary Focus bases, at or above the pool's minimum reviewed item level. Produces a random unique of the same item class from the reviewed class-wide pool. Runeforged bases, transfer of sockets/quality, and lower-level eligibility are blocked. The Omen does not select a particular unique. |
| Mirror of Kalandra | Accepts supported equipable, non-unique items and emits an immutable mirrored secondary copy while retaining the original as primary. Mirrored copies cannot be modified. |
| Hinekora's Lock | Sets `special.hinekoraLock`. Forecasting calls `forecastNextCurrency`, which rolls against a cloned RNG; previewing does not advance committed RNG. A committed modification clears the lock. |
| Vaal Infusers | Armourer's Infuser supports armour/shields/foci; Blacksmith's supports martial weapons; Arcanist's supports wand/staff/sceptre; Catalysing supports rings/amulets. Requires quality at its current maximum and adds +1 or +2, capped at ten over that maximum. Corruption is sampled separately. These legal increments and the corruption branch are simulated uniformly; actual weights are unknown. |
| Omen of Sanctification + Divine Orb | Accepts a Rare item with validated numeric rolls. Keeps original implicit and explicit rolls unchanged and records a 78–122% multiplier per modifier in `sanctification.rolls`; `sanctifiedValues` derives rounded display values. It permanently marks the item sanctified. This keeps original rows available to validators. |
| Vaal Siphoner | Starts a pending kill step on a Corrupted Rare Ring or Amulet with ordinary numeric explicit modifiers and verified tier neighbours. `Complete Vaal Siphoner` manually completes it: selects an explicit modifier, lowers its tier by one where possible, and samples other explicit values from their current values through 110% of their tier maximum. It stores original/before/effective values and validates the history. Kill threshold, enemy level, and actual outcome weights are not known; completion assumes the requirement was met and is labelled accordingly. |
| Vaal Cultivation Orb | Supported only for a corrupted, unmodified The Adorned with its original modifier. It replaces that one modifier with one of ten verified cultivated effects and numeric ranges, sampled uniformly. A second cultivation is blocked. Other Vaal uniques and non-Vaal unique transformations remain blocked because their complete per-base mapping is not verified. |
| Orb of Extraction | Marks an eligible equipment item destroyed and returns only socketed, non-socket-bound Augments as secondary outputs. Socket-bound items remain with the destroyed history record. |

The Siphoner does not accept fractured/crafted/special-origin modifiers, quality, or an item already waiting for completion. This avoids assuming how those sources interact with its random modifier and tier rules. The generated pool requires exact base, class, item-level, and pinned modifier text checks.

## Reference evidence

- The [PoE2DB Vaal Siphoner page](https://poe2db.tw/us/Vaal_Siphoner) describes a kill threshold, one modifier tier downgrade, and the other rolls ranging from current through 10% above maximum; [Mobalytics' Siphoner guide](https://mobalytics.gg/poe-2/guides/vaal-siphoner) corroborates those effects. Neither gives a verified kill count/level threshold, so the UI requires an explicit manual completion step.
- [PoE2DB The Adorned](https://poe2db.tw/us/The_Adorned) lists its one original modifier and ten current cultivated outcomes. [P2K The Adorned](https://poe2k.com/db/uniques/the-adorned) confirms the current replaceable line. Pinned `mods.json` contains the same ten cultivation records and bounds; negative ranges are normalized to equivalent signed values. The Adorned's 1.0 patch history is on both sources. Other unique candidate lists are not treated as proof of eligibility.
- The [PoE2 Wiki Vaal Cultivation Orb page](https://www.poe2wiki.net/wiki/Vaal_Cultivation_Orb) describes replacement on Vaal-themed uniques and same-class transformation of ordinary uniques. That establishes plausible additional mechanic families, but not complete eligible-input lists and per-base destination mappings for the pinned workshop data; those cases stay blocked.
- [PoE2DB Sanctified Items](https://poe2db.tw/Sanctified_Items) documents the sanctification multiplier and item restriction. Numeric rolls are retained; displayed effective values use integer rounding. The per-modifier independent uniform multiplier is a simulation assumption, not a claim about game weighting.
- The [PoE2 Wiki Ancient Infuser page](https://www.poe2wiki.net/wiki/Ancient_Infuser) describes extra Tablet modifiers, added uses, a Tablet-type transformation with rerolled modifiers, and destruction. Its destruction entry is historical: [0.4.0c patch notes](https://vaal.tools/patch-notes/0.4.0c) say the Research Vault Infuser can no longer destroy Tablets. The pinned runtime has no Tablet use-count field or complete destination routing, so it remains blocked; no use range is invented.
- The [PoE2DB Orb of Extraction](https://poe2db.tw/us/Orb_of_Extraction) description establishes item destruction and extraction; the pinned currency data and socket-bound flag determine which returned Augments this app can represent.
- [PoE2DB Chance](https://poe2db.tw/us/Crafting), [PoE2DB Omens](https://poe2db.tw/us/Omen), and the [PoE2 Wiki Chance rules](https://www.poe2wiki.net/wiki/Orb_of_Chance) corroborate normal-to-unique-or-destroy, the Ancients and Chance Omen triggers, and rejection of bases with no chanceable unique. These current community pages are not a substitute for the pinned candidate audit.
- **Bramblejack** is a positive reference case: the [PoE2 Wiki](https://www.poe2wiki.net/wiki/Bramblejack) says it can be chanced, and [ExileDB](https://exiledb.com/uniques/bramblejack) identifies Rusted Cuirass as its only unique base. The local 1.0 catalog verifies that base and complete roll text; the [Chance audit](POE2-WORKSHOP-CHANCE-AUDIT.md) records the cross-patch applicability limits. This witness is not used to infer eligibility for other bases.

## Explicitly blocked actions

Sanctification is supported only through the Incursion/Divine Omen path above. Omen of Sanctification by itself is a meta-craft and cannot commit an item. Combining it with Omen of the Blessed is blocked because that interaction is not verified.

Core Destabiliser, Ancient Infuser, and Vaal Cultivation on any other item remain blocked. Core Destabiliser's full Soul Core mutation set is not mapped. Ancient Infuser's Tablet transforms and extra-use bounds are incomplete. Vaal Cultivation's other per-unique replacement sets and ordinary-unique transformation destinations are not complete. See [non-equipment Vaal target evidence](POE2-WORKSHOP-VAAL-TARGETS.md).

## Integration and validation

`special.ts` exposes the raw-ID `specialNames`, `specialOmenNames`, `canApplySpecial`, and `applySpecial`. `incursion.ts` exposes `canApplyIncursion`, `applyIncursion`, `sanctifiedValues`, and `validateSanctificationState`. Chance outcomes validate against canonical ID/base/item class and exact modifier templates/ranges; cultivation and Siphoner persist enough source and roll history to reject forged state. The common engine validator rejects destroyed items and locked states that cannot be operated on.

Focused suites are `crafting-engine/test/poe2-workshop-special.test.ts`, `crafting-engine/test/poe2-workshop-incursion.test.ts`, `crafting-engine/test/poe2-workshop-corruption.test.ts`, and `crafting-engine/test/poe2-workshop-siphoner.test.ts`.
