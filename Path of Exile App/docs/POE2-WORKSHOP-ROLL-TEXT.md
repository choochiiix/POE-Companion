# PoE2 Workshop rolled modifier text

The Workshop stores rolled modifier values in the source stat units. The bridge
formats a separate display string through
[`roll-text.ts`](../crafting-engine/poe2/roll-text.ts); it does not rewrite the
stored values or the catalog modifier records.

## Supported source-backed formatting

- A stat with a negative stored range is shown as a positive magnitude only
  when the pinned modifier template uses that positive range. Any sign outside
  the range remains in the template. For example, `-3` in the maximum resistance
  stat renders as `-3%`, while `-9` flask charges used renders as `9% reduced`.
- Per-minute stat IDs are divided by 60 only when the modifier template says
  `per second`. This covers life regeneration, nearby ally regeneration, flask
  charge generation, and player/minion life regeneration percentages.
- Per-myriads are divided by 100 only when their template shows a percentage.
- The pinned Sanctum dodge distance stat is divided by 10 to match its metre
  text. The Heist lockdown timer stat named `..._halved` uses floor of half,
  matching its integer range endpoints.
- Templates may repeat a range for one stat or repeat a group of ranges for
  several stats. The formatter associates each occurrence with source stat IDs
  and preserves source order. Fixed ranges can also be rendered when their
  fixed value matches the saved roll.

Each conversion must reproduce the template's pinned range endpoints before it
is used. If there is no unique exact mapping, the formatter leaves the roll
unresolved and includes the raw stat values for review.

Seven modifiers have exact English text in current PoE2DB tables while their
pinned 1.0.0 Hotfix 9 modifier records have `text: null`: three Prospero's Coin
modifiers and four Heist equipment flask-charge suffixes. The narrow modifier
ID overrides are recorded in `roll-text.ts`. The coin descriptions were fixed
in client patch 1.0.0C; their templates and ranges match current PoE2DB tables
and the pinned source stat IDs/ranges. The four Heist strings likewise match
the current `heist_equipment_ranged` modifier table and the pinned local names,
domains, and ranges. These exceptions do not derive display wording from stat
IDs. References: [PoE2DB Mana](https://poe2db.tw/us/Mana), [Power charge](https://poe2db.tw/us/Power_charge), and [Gain](https://poe2db.tw/us/Gain). The repository's pinned `data-sources/poe2/items/raw/mods.json` remains the authority for raw local IDs and numeric stat bounds; its `text: null` values reflect the earlier pinned version.

`MapMonsterArmoured1` and `MapMonsterEvasive1` each have a variable internal
monster stat that is not part of the game's visible modifier text. The
formatter validates those raw values against their source ranges, but leaves
them out of the returned display string. No numeric value is invented for the
static phrase “Monsters are Armoured/Evasive.” Current display text is
corroborated by [PoE2DB Armour](https://poe2db.tw/us/Armour) and
[PoE2DB Waystones](https://poe2db.tw/Waystones_low_tier); the source stat
definitions are preserved in the same pinned `mods.json` snapshot.

For Sanctification, call
`formatSanctifiedModifierText(mod, effectiveValues, originalValues)`. The
function validates `originalValues` using the normal pinned bounds first, then
renders the already-scaled, safe-integer `effectiveValues` against the same
source template without requiring effective values to fit the original raw
range. It requires matching stat keys and does not mutate either object.
`effectiveValues` should be the result of `sanctifiedValues`; this formatter
does not scale rolls itself.

## Audit result and remaining gaps

The focused test scans all **3,108** modifiers in the pinned
`renderer/public/poe2/items/items.json`. It resolves 3,104 midpoint samples
and leaves 4 unsupported identities unresolved because the available record
has no exact roll placeholder or unit mapping:

- `FishingLureType`, `FishingHookType`: named item text has no numeric roll
  translation.
- `HeistContractNemesisModOnRares` and
  `HeistContractBloodlinesModOnMagics_`: these records have multiple effects
  and no exact current display template could be verified for the local records.

The pinned `advanced_mod_stat_descriptions.json` has 18 entries and no English
templates. The formatter uses pinned modifier text/stat IDs except for the
seven exact client text overrides noted above. Re-run with
`node --experimental-strip-types --test crafting-engine/test/poe2-roll-text.test.ts`
after updating source snapshots or formatter rules.
