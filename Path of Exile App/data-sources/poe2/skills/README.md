# PoE2 gem and skill snapshot

Run `node scripts/poe2-skills.mjs` from `Path of Exile App/` to regenerate the
offline catalog and copy matching local WebP icons to
`renderer/public/poe2/skills/`. The generator reads the pinned RePoE gem and
skill files in `raw/`, the shared pinned `../items/raw/base_items.json`, and
the archived WebP assets in `assets/`.

`skill_gems.json` at this directory's root is a retained duplicate input
snapshot; the generator consumes `raw/skill_gems.json`. Both copies and the
snapshot notes are mapped and hashed in `provenance.json` so the duplicate is
visible in the source manifest.

The generator retains released gems whose corresponding base is also released,
excluding DNT and unused records. Active and spirit gems also need at least one
resolved granted skill definition. It preserves the source grant IDs and exact
support type rules. Source damage lines and cast time are normalized into the
calculation fields only for spells with explicit per-level damage ranges.
Quality stat rows and alternate quality rows remain visible in the catalog;
the current calculation adapter does not model quality effects.

The pinned RePoE source version is 1.0.0.2.8. The workspace labels its patch
target separately as PoE2 1.0.0 Hotfix 9. The RePoE export predates that hotfix;
no claim of exact hotfix alignment is made. `provenance.json` records input
hashes, generated output paths, data counts, artwork coverage, exclusions and
unresolved records. Missing art remains absent and is reported in the Skills
screen and provenance record.

## Gem cards

The importer also reads pinned PoB2 v0.26.0 files under pob2/. Gems.lua supplies tags, types, natural level caps and weapon requirements by gameId. The three active skill tables supply required character levels by granted effect. CalcTools.lua records the reference for attribute and quality scaling. The importer reads the tables as text. See provenance.json for upstream paths and hashes and ../reference/LICENSE.md for notices.
