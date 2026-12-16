# PoE2 Theorycrafting reference inputs

`raw/buffs.json`, `raw/keywords.json`, and `raw/tag_details.json` are copied from
the immutable RePoE PoE2 commit in `provenance.json`. The source records provide
status-effect, keyword, and item-tag text; the importer preserves source IDs
and does not rewrite game mechanics. The snapshot is for PoE2 1.0.0 Hotfix 5
(`1.0.0.2.8`).

RePoE is a data extraction project, not a license grant for Path of Exile game
data. The generated data remains GGG-owned and governed by GGG Terms of Use.
The upstream repository and its tooling license are recorded separately from
the ownership and terms for generated game data.

Run `node scripts/poe2-theory-import.mjs` from `Path of Exile App/` to verify
the raw inputs and generate `renderer/public/poe2/theory/index.json`. The
importer emits input SHA-256 values, term counts, and stable source references.
Add a cross-skill, item, passive, or ascendancy interaction to `relations.json`
only when its conditions and source record IDs have been reviewed.
