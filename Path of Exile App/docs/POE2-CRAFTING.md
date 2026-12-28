# PoE2 Crafting Workshop

The Workshop is a local simulator for the project's PoE2 1.0.0 Hotfix 9 snapshot.
Open **PoE2 → Crafting**. The desktop view keeps the library, current item and action
inspector together. The narrow layout separates those views into tabs. Start a fresh
copy with **New item** or open **Vault & equipment** or **Paste item**. A session never overwrites its source.

## Try the Well of Souls

1. Choose **Equipment → Belt → Rawhide Belt**, item level **85**, **Rare**, seed **42**.
   Choose **Create item**. The four starting rolls are free. Open **Item tools → Modifier pool**
   to inspect tier bounds, sides, family conflicts and reasons for exclusion.
2. In **Abyss**, choose **Preserved Collarbone** and apply it. The pending prefix reserves
   its side. No unrevealed numerical values are shown.
3. Arm **Omen of Abyssal Echoes** before choosing **Reveal at Well of Souls**. Pick one
   of three offers or **Reroll once**. Closing or switching screens preserves the offers.
   Rerolling clears the selection. Use the arrow keys to select and **Confirm choice**.
4. Inspect the Desecrated roll, then **History**. The bone and Omen cost one each.
   **Undo** returns to those same offers. **Redo** restores the exact result. **Fork**
   keeps an independent copy. Try saving a separate Vault item or previewing a comparison.

A full rare may lose a modifier. The preview explains possible losses. A fractured roll
is protected. Forced-side removal with no established rule stays blocked. See the
[Abyss rules](POE2-WORKSHOP-ABYSS.md) and [recovery boundaries](POE2-WORKSHOP-RECOVERY.md).

## What works

| Area | Current behavior |
| --- | --- |
| Currency library | Search names and effects, narrow by category and tier, or show usable actions. The inspector explains costs, target failures, risks and sampling. |
| Ordinary and exclusive rolls | Natural modifiers follow pinned base links, item-level gates, side limits and group conflicts. Essence, Desecrated, influence, bench and corruption results have separate eligibility. |
| Additional targets | [449 supplemental bases](POE2-WORKSHOP-TARGETS.md) cover gems, Waystones, Tablets, Relics, flasks, charms and Logbooks. [Item skills](POE2-WORKSHOP-GRANTS.md) keep support sockets separate from Augment slots. |
| Socketing | Select a slot to inspect the target-specific effect, replacement loss, binding and limits for [all five families](POE2-WORKSHOP-AUGMENTS.md). |
| Bench decisions | Select a marked roll, ordered emotions, a second copy, a tiered Soul Core, or an exact [Runeforging recipe](POE2-WORKSHOP-RUNEFORGING.md). Review all inputs and additional outputs. |
| Special cases | [Chance](POE2-WORKSHOP-CHANCE-AUDIT.md), [corruption](POE2-WORKSHOP-CORRUPTION.md), [Incursion](POE2-WORKSHOP-INCURSION.md), Mirror, extraction, forecasting and transformations have source-specific limits. |
| Experiments | Use [Build Intelligence](BUILD-INTELLIGENCE.md) for targets, comparisons, saved recipes, replay and cancellable batches up to 500 trials. Unavailable choices, invalid recipes, destruction, completion and actual simulated spend are distinct. |

History and pending decisions stay in memory and clear on refresh. Use **Experiments → Recipes** to save
supported sequences. Replaying an unavailable priority pauses at that decision. A consumer
that cannot preserve the item receives a specific reason. Equipping requires an explicit
action. The independent character calculator and existing save keys are unchanged.

## Craft Lab and route planning

Open the Workshop's **Experiments → Simulation lab** drawer on a current item. Configure a precise
modifier target, tier and independent trial count. Review the observed outcomes,
effective rolls, resource accounting and sample items. Trials replay the local engine in
a worker. The results are simulated under the pinned coverage and sampling assumptions.
The practice bench allows rehearsal before committing an action to the original session.

Use **Experiments → Branch bench** to freeze a named checkpoint and open independent routes from the
same item and seed state. Compare their recorded outcomes and resource spend. Up to four
checkpoints and eight live branches are supported. These branches and the practice
bench belong to the in-memory Workshop state.

The **Recipe designer** builds a bounded sequence of up to 24 steps with explicit inputs,
targets and stopping conditions. Save or resume the local draft, run independent trials,
and inspect individual samples. The current design is stored under
`poe-companion.poe2.crafting-design.v1`. Character Fit evaluates up to 40 replayed
samples for a selected slot and supported metric. Invalid handoffs, incompatible slots,
unavailable metrics and replay failures are reported as exclusions. Results do not
establish exact in-game odds or guarantee the selected craft can be made.

The History cost panel can use exact matching cached Market estimates or manual prices.
Unpriced inputs remain visible and totals are conditional estimates. Item Vault copies
and the existing Workshop session remain independent. See the [innovation overview](INNOVATION-LAB.md).

## Evidence and limits

The [category ledger](POE2-WORKSHOP-COVERAGE.md) counts 290 paid identities among 295.
It separates 23 deterministic, 144 simulated and 123 partial identities. Each
[registry row](POE2-WORKSHOP-COVERAGE.json) includes target examples and limitations.
A usable identity can still have unsupported targets. The [implementation review](POE2-WORKSHOP-REVIEW.md)
lists all four unavailable identities, one historical identity and the remaining evidence gaps.

Pinned spawn flags are often binary. Sampling eligible IDs uniformly, drawing branches
with equal weights, and rolling inclusive numerical intervals give repeatable examples.
Real crafting rates and costs may differ. Most quality increments use a provisional
one-point gain. Catalyst multipliers, particular Forge and Flux mappings, and some
corruption branches remain estimates. The simulator does not price items or automate a client.

## Verification

Use Node 22.18+ and pnpm from the app directory. Follow the
[source guide](POE2-SOURCES.md) before rebuilding owned data.

```powershell
pnpm run typecheck
pnpm test
pnpm -C renderer run typecheck
pnpm -C renderer run build
pnpm run poe2:workshop:check-coverage
pnpm run poe2:workshop:check
pnpm run poe2:workshop:verify
```

The check command compares evidence, reproduces the production bundle in memory, and runs
fresh isolated browser and integrity checks. The strict verifier also fails on unresolved
coverage. See the [QA record](REACT-QA.md) for the measured results and
[implementation review](POE2-WORKSHOP-REVIEW.md) for regeneration commands.

## Sources

- The [pinned export](https://github.com/repoe-fork/poe2/tree/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data) provides item classes, currency descriptions, modifier pools and most artwork. The [crafting provenance](../data-sources/poe2/crafting/provenance.json) records hashes and two supplemental images from [Necrotic Catalyst](https://poe2db.tw/us/Necrotic_Catalyst) and [Refined Necrotic Catalyst](https://poe2db.tw/us/Refined_Necrotic_Catalyst).
- [Crafting rules](https://poe2db.tw/us/Crafting), [fractured modifiers](https://poe2db.tw/us/Fractured_Modifiers), [Blessed](https://poe2db.tw/us/Omen_of_the_Blessed) and [Homogenising](https://www.poe2wiki.net/wiki/Omen_of_Homogenising_Exaltation) inform the eligibility checks.
- [Essences](https://www.poe2wiki.net/wiki/Essences) are matched to local mod IDs in [essences.ts](../crafting-engine/poe2/essences.ts), with wiki revision IDs by name. See [Quality](https://poe2db.tw/us/Quality) for equipment effects.
