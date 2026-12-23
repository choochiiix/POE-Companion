# PoE2 Abyss and Well of Souls

## Evidence snapshot

This guide was checked on **2026-12-22**. The local RePoE export is data version **1.0.0.2.8**, retrieved **2026-12-12**. Its provenance labels the game patch “1.0.0 Hotfix 9” but explicitly says exact Hotfix 9 alignment is not established. The 470 raw `domain: "desecrated"` records come from `data-sources/poe2/items/raw/mods.json` (SHA-256 `f07c3b90cecd2167eb282117fc8cff62a1745b2150fbe8bb452c120c921a0ef3`) and are normalized by `scripts/poe2-workshop-abyss.mjs` into `crafting-engine/poe2/abyss-mods.ts`. The [pinned RePoE data tree](https://github.com/repoe-fork/poe2/tree/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data) is revision `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`.

External mechanics references checked on that date: [PoE2DB Desecrated Modifiers](https://poe2db.tw/us/Desecrated_Modifiers), [PoE2DB Omens](https://poe2db.tw/us/Omen), and the [PoE2DB 0.4.0 patch notes](https://poe2db.tw/us/Version_0.4.0). The current item-page descriptions list bone targets, Gnawed’s item-level cap, Ancient’s minimum modifier level, the Well’s three choices, and the relevant Omens. The notes say Preserved Vertebrae no longer drops. Separately, a [2026-12-09 summary of the 0.4 update announcement](https://mobalytics.gg/poe-2/guides/0-4-the-last-of-the-druids-content-livestream-summary) says maps would no longer be craftable with Abyss Desecration modifiers; that announcement summary is the source of the Waystone conflict below.

## Bone targets

| Raw bone ID family | Display names | Target in the engine |
| --- | --- | --- |
| `AbyssalBenchTicketWeapon{Low,High}` and base ID | Gnawed, Preserved, Ancient Jawbone | Weapons and Quivers |
| `AbyssalBenchTicketArmour{Low,High}` and base ID | Gnawed, Preserved, Ancient Rib | Armour, helmets, gloves, boots, shields and foci |
| `AbyssalBenchTicketJewellery{Low,High}` and base ID | Gnawed, Preserved, Ancient Collarbone | Rings, amulets and belts |
| `AbyssalBenchTicketJewel` | Preserved Cranium | Jewels |
| `AbyssalBenchTicketBreach` | Altered Collarbone | Rings, amulets and belts; adds eligible `breach_desecration` records to the pool |
| `AbyssalBenchTicketWaystone` | Preserved Vertebrae | `Map` / Waystone in current code; see the patch mismatch below |

Gnawed bones are rejected above item level 64. Ancient bones apply a minimum modifier level of 40, with the implementation also retaining the highest available tier of a modifier family when that family has no level-40 candidate. That fallback is a model choice, not confirmed in-game behavior.

## Engine and UI flow

The Workshop requires a Rare item and starts with `beginAbyss`: it fixes the prefix or suffix side, removes an unlocked modifier only when replacement is needed, and stores a pending choice with no revealed options. A full item cannot lose its fractured modifier. An Essence of the Abyss Mark is the explicit replacement case: only the Mark is removed, and its side is reused. Existing Desecrated modifiers block another bone.

`revealAbyss` produces three choices from legal ordinary and Desecrated modifiers, with one choice per modifier family. Option IDs include the offer, reroll count, slot and modifier identity. The UI displays side, level, name, text, pool type and tags, while keeping each numeric roll hidden until confirmation. Closing the Well leaves choices pending. `chooseAbyss` accepts only an exact current option ID and stores the selected rolled values with `origin: "desecrated"` and the full currency ID in `sourceId`.

Omen handling in `workshop.ts` supports:

- Omen of the Liege, the Sovereign or the Blackblooded to guarantee an Amanamu, Ulaman or Kurgal choice. The engine requires weapons or jewellery and permits one Lich guarantee at a time.
- Omen of Sinistral or Dextral Necromancy to force a prefix or suffix. Both together are rejected. On a full item, a forced side is rejected because the removal-side interaction is unverified, except for replacing the Essence Mark.
- Omen of Abyssal Echoes armed before reveal to permit one reroll. Reroll replaces all three options; old option IDs then fail validation.
- Omen of Putrefaction to remove every unlocked modifier, preserve a fracture, corrupt the item and reserve available prefix/suffix slots. The model processes these as sequential reveal-and-choose steps and uses ordinary eligible modifiers only.
- Omen of Light with an Annulment to restrict removal to Desecrated modifiers.

Previews do not draw random values. `session.ts` applies costs, RNG snapshots, history, undo and redo around the Workshop calls. The Well dialog is in `renderer/src/features/poe2/WellOfSouls.tsx`.

## Pool audit and confidence

The [generated Well audit](POE2-WORKSHOP-WELL-AUDIT.json) compares the normalized 470 records with raw RePoE data across base, bone, level and side combinations. The latest checked report covers **45,784 cases**, **2,042,478 total candidates**, and **162,552 Desecrated candidates**, with **zero errors** and zero cases for its six negative controls (invalid side, source veto, Lich tag used as base eligibility, wrong class, level and group conflict). This establishes consistency with the pinned inputs and code rules; it does not establish live game odds.

Pool construction joins records by positive spawn weights and base tags; faction tags are used for the Lich guarantee, not as base eligibility. The audit lists **134 raw records with no supported reveal path**: 10 have no display text, 91 use the `unique` side, 16 have all-zero spawn weights, and 17 have no supported base/bone/level combination. The latter group consists of `UniqueWatcherVeiled...` and `UniqueKulemak...` records. Those records remain visible in the audit rather than being silently offered.

## Known gaps and patch mismatch

- **Waystones:** `abyss.ts` currently permits `AbyssalBenchTicketWaystone` on Rare Maps, and the audit includes 16 Map bases. PoE2DB’s 0.4.0 notes state that Preserved Vertebrae no longer drops; its current Desecrated Modifiers page still says it desecrates Rare Waystones. The 2026-12-09 announcement summary says maps cannot be crafted with Abyss Desecration modifiers. These sources and the implementation conflict, so current-game Waystone bone crafting is unresolved and must not be presented as verified support. The raw records may be legacy data.
- **Putrefaction:** the source describes up to six unrevealed modifiers. The app models a reserved queue and exposes one Well choice at a time; it does not model six simultaneously pending offers.
- **Odds:** the raw spawn weights are binary eligibility flags, not outcome probabilities. The engine samples candidate branches, modifier IDs and numeric rolls uniformly as a deterministic simulation assumption. Altered Collarbone also has no separately sourced probability for entering its “otherworldly” pool.
- **Ancient minimum level:** the top-tier fallback described above may differ from a strict minimum-level interpretation.

## Reproduce

From `Path of Exile App/`:

```sh
node scripts/poe2-workshop-abyss.mjs --check
node scripts/poe2-workshop-well-audit.mjs --check
node --experimental-strip-types --test crafting-engine/test/poe2-workshop-abyss.test.ts
```
