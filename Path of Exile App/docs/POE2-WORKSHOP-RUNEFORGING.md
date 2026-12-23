# PoE 2 Workshop Runeforging

## Supported operations

The workshop reads a pinned Runeforging table and exposes a row-specific recipe
selection. A recipe is tied to its exact input base (and, where required, exact
unique identity), output base, and material IDs/quantities. `availableRecipes`,
`canRuneforge`, and `applyRuneforge` provide the recipe list, validation, and
application. Selecting a material alone does not select a recipe.

For base conversions, the engine checks the exact source base and output item
level, then validates retained explicit modifiers and sockets against the output
base. It preserves valid existing implicit rolls and rolls the target base's
implicit when needed. For unique recipes, the item must be the listed unique on
the exact listed base; a unique template must provide the exact explicit lines
and values. The result is validated against the output base before the session
spends inputs. A Hinekora's Lock blocks Runeforging. Runeforging does not use the
Orb of Chance pool.

## Current check result

The pinned 1.0.0.2.8 Runeforging table contains 811 source rows. The offline
generator check currently reports **803 matched transformations, 6 blocked rows,
and 2 excluded rows**. The 803 figure is recipe-table validation against pinned
base, unique and material records; it is not a statement that all item effects
in Path of Exile 2 are modeled.

The six blocked rows and reasons are:

| Row | Unique | Reason |
| ---: | --- | --- |
| 550 | Gatecrasher | Pinned unique base or explicit effects are missing. |
| 553 | Sanson’s Pillars | Pinned unique identity is missing. |
| 613 | Geofri’s Sanctuary | Pinned unique base conflicts with the recipe input. |
| 615 | Loreweave | Pinned unique base or explicit effects are missing; variants are not resolved. |
| 655 | Heretic’s Veil | Pinned unique identity is missing. |
| 691 | Horror’s Flight | More than one plausible normal base remains. |

Rows 479 and 480 are excluded encounter-access entries: the table does not
consume or create a Workshop item for them.

## Unique evidence and limits

[`runeforging-unique-evidence.json`](../data-sources/poe2/items/runeforging-unique-evidence.json)
records 20 current unique/base mappings for 23 exact recipe rows. It is checked
against pinned raw unique identities, catalog base IDs, recipe rows and the
renamed PoB2 detail identities. Linked current item pages were checked on
2026-12-22, but the live pages are not byte-pinned. Factual `explicitLines` in
that evidence file are not modifier definitions and cannot by themselves be
used as rolled effects.

[`workshop-unique-corrections.json`](../data-sources/poe2/items/workshop-unique-corrections.json)
holds further raw modifier identity evidence for Voll’s Protector, Killjoy,
Thunderstep, Beetlebite and Nightfall. Its granted-skill entries are reference
text without an invented skill level or simulated roll. That correction dataset
does not override the recipe table, or make an incomplete unique template
actionable by itself. A unique requires a complete, validated template before it
can be produced or retained by the engine.

The Runeforging table source is a dated PoE2DB capture with linked base tooltip
hashes; the captured HTML itself is staged locally for explicit imports. Current
unique item pages linked in the evidence JSON are live references. Unknown
recipe rows remain blocked instead of inferring a unique's base from a similar
name. The engine does not claim parity for unavailable unique variants,
unresolved skills, or unsupported modifier calculations.

## Verification

From `Path of Exile App/`, run:

```powershell
node scripts/poe2-workshop-runeforging.mjs --check
node scripts/poe2-workshop-unique-evidence.mjs --check
```

The current outputs are `Runeforging table 811 matched 803 blocked 6 excluded 2`
and `Unique evidence verified: 20 identities, 23 exact recipe rows.` Focused
coverage is in `crafting-engine/test/poe2-runeforging.test.ts`.

## Sources

- [Captured Runeforging source page](https://poe2db.tw/us/Runeforging) — recipe rows and costs, retrieved 2026-12-22.
- [PoE2DB Runeforging reference](https://poe2db.tw/us/Runeforging) — current item/base names.
- [Pinned RePoE PoE2 data](https://github.com/repoe-fork/poe2/tree/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data) — item and modifier identities.
- [Unique evidence guide](POE2-WORKSHOP-UNIQUE-EVIDENCE.md) — row-level linked evidence and unresolved cases.
