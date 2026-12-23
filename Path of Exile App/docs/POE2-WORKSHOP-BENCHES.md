# PoE2 Workshop benches

## Recombinator

The [official 0.5.0 Expedition notes](https://www.pathofexile.com/forum/view-thread/3932540)
disable the Recombinator. The [1.0 review](https://www.poe2forge.com/guides/path-of-exile-2-crafting-guide/)
finds no reinstatement. Both were checked on 2026-12-22. This is a **historical
experiment**, kept separate from current currency witnesses.

The engine accepts two concrete items, requires Magic or Rare rarity, matching item
classes, and an explicit selection of at least one modifier from each input. Its
current sampled mode further restricts both inputs to the same base and item level. The
preview lists the actual modifiers and selection state without rolling or mutation.
Fractured, quality-modified, socketed, crafted, instilled and special-origin inputs
are rejected because output retention for those states is not modeled. On
application, both inputs can be destroyed on failure; successful output is Rare
and based on one of the inputs.

The engine exposes an explicitly labeled **uniform success/failure sample** for
the narrow case of two inputs with the exact same base and item level and any
explicit selection that passes sequential affix legality checks. It does not claim this 50/50 sample is
the game's chance. The game UI's actual chance depends on side, modifier weights,
item level and legality; those weights are absent from the pinned catalog. Both
inputs are consumed in either simulated outcome. A successful sample produces a
Rare item carrying the selected modifiers; a failed sample returns no item. The
Artifact cost is unknown and is not deducted. Exact selection law, output tier
rules, fractured interactions and cross-base legality remain unmodeled.
Community references describe the game rule at the same-item-class level. This
simulator remains narrower because the pinned data lacks cross-base recombination
pool and legality data; it does not claim that equal base IDs are required by the
game.

## Omen of Recombination

The local currency record is `Metadata/Items/Currency/OmenRecombination`, with no
effect description in the pinned item data. The [PoE2 Wiki page](https://www.poe2wiki.net/wiki/Omen_of_Recombination)
describes it as removed and says existing copies are deleted on login. The official removal takes precedence over guides
describing a historical Lucky outcome. The original identity stays in the
catalog with a reason and cannot be armed or consumed.

## Other named bench-like records

The local raw item data has no item named for the Recombinator itself; it is a
bench interaction rather than a currency token. `AbyssalBenchTicket*` are internal
IDs for named bones (Gnawed/Preserved/Ancient Jawbone, Rib and Collarbone, plus
Cranium, Vertebrae and Altered Collarbone variants). These belong to the Well of
Souls workflow and are handled separately; they are not recombination inputs.
Forgemarks are a different Reforging Bench workflow: applied to a chosen modifier
first, then resolved at the Reforging Bench. They must not be treated as
Recombinator costs.

The pinned raw currency records confirm three mark strengths for weapons/quivers,
armour/belts and jewellery (Greater and Perfect variants have minimum modifier
levels 35 and 50), plus Raw Bloodstone for jewels. Crimson Copper/Leather/Silver
apply an Upgrading Forgemark; its bench operation keeps the selected modifier and
raises its tier. The engine records the pending marked modifier; it samples the
replacement uniformly from the legal side and level filtered pool. It cannot
reproduce game spawn weights. The upgrade operation finds the next stronger tier
in the same verified family where the local family and level links support it.

| Target | Normal / Greater / Perfect | Upgrade |
| --- | --- | --- |
| Weapon or quiver | Crimson Iron / Sanguine Iron / Sovereign Iron | Crimson Copper |
| Armour or belt | Scarlet Hide / Incurable Hide / Undying Hide | Crimson Leather |
| Amulet or ring | Vermilion Gold / Auric Gold / Eternal Gold | Crimson Silver |
| Jewel | Raw Bloodstone | — |

Bloodvials apply a Bloodmark in place of an explicitly selected suffix. The
pinned `mods.json` has a `conquerors` domain containing exactly 70 outcomes.
65 have non-null finalized text and a positive target-tag weight; these resolve
to the exact raw modifier IDs, groups, tags, and stat ranges. The engine samples
from matching base tags using the sum of the pinned positive spawn weights (the
supported rows have weight 1 for each applicable target tag), rolls the real
raw stat ranges, and marks the result fractured. Items must be Rare, unfractured
and item level 65 or higher. Bloodvial applicability uses positive exact raw
tags per base, including a compatibility alias from pinned `scepter` to base
tag `sceptre`. Active assigned-record counts are 27 Komaki, 17 Eldra, 11 Rithva
and 12 Sevira rows; Unleash and Impurity are shared by the two amulet pools.
The public count differences are explained by unresolved entries: the 28th
Komaki row is the null-text Sceptre Rage effect, and the 13th Sevira row is the
unfinished Utility Flask placeholder.
One third-party list gives the Sevira Opening Blows leech line as 30%, while
the pinned `ConquerorsAmuletOpeningStrikeLeech1` stat is exactly 1% and another
guide reports 1%; the engine preserves the pinned modifier and value.

Five raw records remain excluded and are listed in the generated audit registry:
`ConquerorsAmuletNewDazeOnBlind1` and `ConquerorsSceptreAlliesGainRage1` have
null raw text; `ConquerorsGrantsTriggerBoneShrapnelOnPin1` and
`ConquerorsGrantsSpendFrenzyChargeToTriggerBuriedBladeOnHit1` have only
zero-weight targets; `ConquerorsBeltMagebloodLegacy1` has unfinished
`Legacy of <Utility Flask>` placeholder text. Community tables include some of
these unresolved rows in their displayed pool counts. They are not actionable
outcomes here. `domain: reforged` has 14 generic hash-placeholder rows, not
additional Bloodforged outcomes. `ConquerorsReforgeVampireJewel`
(Bloodstone of Sevira) has no local usage description and remains blocked;
`ConquerorsReforgeWeaponLowQuest` is a quest record that shares display name
Crimson Copper but has a different upgrading description. It is not treated as a
second crafting currency.

The currency descriptions say Komaki can target a weapon or quiver and Eldra
can target armour or a belt. The pinned Bloodforged spawn tags contain no
positive `quiver` or `belt` target for those respective vials, so those two
targets are rejected before a Bloodmark is applied. Armour bases with no
matching positive row are blocked by exact spawn tags. Some Focus and shield
bases do have outcomes: Focus has the elemental damage recoup row, Targe has the
Armour Break and Evasion conversion rows, Buckler has the Evasion conversion
row, and Tower Shield has the Armour Break row. Talisman and Trap Tool outcomes
are supported by their pinned `talisman` and `trap` tags. Recombination also
includes `TrapTool` as a supported equipment class.

## Mark resolution details

Selecting a normal, Greater or Perfect Forgemark removes one chosen, unfractured
explicit prefix or suffix and records a pending mark. The selected affix side
and minimum modifier level constrain the replacement pool. Ordinary replacement
weights are absent from the pinned export, so the engine samples that pool
uniformly. Crimson Copper, Crimson Leather and Crimson Silver instead retain the
selected modifier and move it to the next recorded stronger tier in its family;
these marks are limited to item level 35 or lower.

Bloodmarks require a Rare, unfractured item at item level 65 or higher and an
explicitly selected suffix. Their replacement is chosen by the applicable
positive raw `conquerors` spawn weights and rolled from that record's stat
ranges. Only text-finalized rows with positive target weights are actionable;
the five unresolved entries described above remain excluded. Input target class
labels do not override actual base spawn tags.

## Verification

Run focused coverage with
`node --experimental-strip-types --test crafting-engine/test/poe2-workshop-benches.test.ts`.
Unknown recombination odds/cost, ordinary Forgemark replacement weights, and
unmodeled special-state retention remain explicit limitations. The current
Recombinator path is a historical uniform success/failure simulation because the
official 0.5.0 update disabled the mechanic.

## Sources

- [PoE2 Wiki: Recombinator](https://www.poe2wiki.net/wiki/Recombinator) (community mechanics reference; retrieval 2026-12-22).
- [PoE2DB: Recombinator](https://poe2db.tw/Recombinator) (same-class equipment, selected modifiers, input destruction; retrieval 2026-12-22).
- [Pinned RePoE PoE2 data](https://github.com/repoe-fork/poe2/tree/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data), imported item/mod records. This export does not include the recombination odds or Artifact fee schedule.
- [PoE2 Wiki: Omen of Recombination](https://www.poe2wiki.net/wiki/Omen_of_Recombination) (removal claim; patch applicability unresolved).
- [PoE2 Wiki: Reforging Bench recipes](https://www.poe2wiki.net/wiki/Recipe) (three-input bench distinction; recipe exceptions require separate validation).
- [Atziri's Temple rooms](https://pathofexile2.th.gl/guides/all-atziris-temple-rooms) (Temple bench names and stated effects; individual outcome weights remain outside this module).
- [Reforging Bench guide](https://poe2crafting.com/guides/poe2-reforging-bench-forgemarks) (community mechanics reference for mark tiers and Bloodforged behavior; retrieval 2026-12-22).
- [Bloodmark Suffixes](https://poe2page.com/poe2/guides/release-1-0/guide-article-content-update-10-bloodmark-suffixes/) (1.0 community reference with item-family effect text and counts; no raw modifier IDs or weights).
- [ConquestCapped Reforging guide](https://conquestcapped.com/guides/path-of-exile-2/fractured-reforging/) (claims all 70 outcomes were pulled from 1.0 game files; it does not publish raw IDs).
- Pinned raw evidence: `data-sources/poe2/items/raw/mods.json`, domains `conquerors` (70) and `reforged` (14); source revision and SHA-256 are embedded in `bloodforged.generated.json`.
