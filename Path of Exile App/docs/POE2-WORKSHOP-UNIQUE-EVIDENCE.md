# PoE 2 Runeforging unique evidence

This correction set records current unique identities and normal input base IDs for Runeforging rows whose pinned unique template data is missing or disagrees with the recipe source. It is source evidence for integration; it does not create engine templates or convert displayed modifier text into simulated modifiers.

The byte-pinned Runeforging table is [`data-sources/poe2/items/runeforging-table.json`](../data-sources/poe2/items/runeforging-table.json). Row numbers in [`runeforging-unique-evidence.json`](../data-sources/poe2/items/runeforging-unique-evidence.json) refer to that table and every base ID is checked against the pinned item catalog. Current item pages were checked on 2026-12-22. Those live pages are linked per entry, but are not archived or represented as byte-pinned evidence.

## Evidence covered

| Unique | Runeforging row(s) | Current item evidence |
| --- | ---: | --- |
| Shiversting | 496 | [item page](https://poe2db.tw/us/Shiversting) |
| Agnar | 497–500 | [item page](https://poe2db.tw/us/Agnar) |
| Hiltless | 501 | [item page](https://poe2db.tw/Hiltless) |
| The Biting Gale | 566 | [item page](https://poe2db.tw/us/The_Biting_Gale) |
| Silks of Veneration | 592 | [item page](https://poe2db.tw/us/Silks_of_Veneration) |
| Irongrasp | 595 | [item page](https://poe2db.tw/us/Irongrasp) |
| Pragmatism | 598 | [item page](https://poe2db.tw/us/Pragmatism) |
| Voll’s Protector | 608 | [item page](https://poe2db.tw/us/Volls_Protector) |
| Vow of Naoma | 620 | [item page](https://poe2db.tw/Vow_of_Naoma) |
| Zerphi’s Serape | 622 | [item page](https://poe2db.tw/Reckoner_Jacket) |
| Horns of Brynden | 629 | [item page](https://poe2db.tw/Horns_of_Brynden) |
| Pledge of Absolution | 703 | [item page](https://poe2db.tw/us/Pledge_of_Absolution) |
| Hand of Wisdom and Action | 709 | [item page](https://poe2db.tw/us/Hand_of_Wisdom_and_Action) |
| Killjoy | 710 | [item page](https://poe2db.tw/Killjoy) |
| Thunderstep | 721 | [item page](https://poe2db.tw/us/Thunderstep) |
| Beetlebite | 737 | [item page](https://poe2db.tw/Beetlebite) |
| Nightfall | 746 | [item page](https://poe2db.tw/us/Nightfall) |
| The Surrender | 747 | [item page](https://poe2db.tw/us/The_Surrender) |
| Prism Guardian | 755 | [item page](https://poe2db.tw/us/Prism_Guardian) |
| Seeing Stars | 789 | [item page](https://poe2db.tw/us/Seeing_Stars) |

`detailName` values identify old names in pinned PoB unique files. `explicitLines` contain only short item/stat lines from the linked current page; they fill a source-text gap and are not normalized modifier records. Any unavailable or ambiguous numeric mechanics remain unresolved by this evidence set.

## Explicitly left unresolved

Loreweave has variant-dependent details; Horror’s Flight has multiple normal-base possibilities; Geofri’s Crest does not yet have an unambiguous exact input mapping; Gatecrasher’s available page lacks the full effect text needed for a template. Sanson’s Pillars and Heretic’s Veil lack enough pinned identity/detail corroboration. These remain blocked. No source text, base, or effect is inferred from a name similarity alone.

## Check

From `Path of Exile App/`, run:

```powershell
node scripts/poe2-workshop-unique-evidence.mjs --check
```

The check verifies raw unique IDs and names, catalog base IDs and names, exact recipe row/unique/base matches, unambiguous base resolution, alias presence in pinned PoB2 unique files, and that no row is assigned twice. The dataset patch must match the pinned item catalog. It performs no network requests.
