# Compendium definition review

Reviewed 29 December 2026. This is a reading guide for the offline dictionary. The
calculator, save formats and bundled game files remain on their existing versions.

## Coverage

The [pinned export](https://github.com/repoe-fork/poe2/tree/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data)
matches the three local raw glossary tables byte for byte. I compared all 6,200 records with
[export 1.0.1.2.2](https://github.com/repoe-fork/poe2/commit/cc38b76790fe8acd7443188a16d52139c8c7eba8).
The comparison is against published data. It cannot determine which internal records are
enabled in the live game.

| Pinned table | Records | Review |
| --- | ---: | --- |
| Keywords | 1,171 | Compared names and descriptions with the [PoE2DB keyword index](https://poe2db.tw/us/Keywords). Of the 911 populated definitions, 902 matched after normalizing markup, punctuation and spacing. Seven had changed. The test entry and an unnamed monster stat had no corresponding public entry. |
| Status effects | 3,665 | Compared the raw descriptions, categories and stat fields. 1,964 descriptions were empty, including 248 records marked visible. Reviewed ambiguous labels separately from their similarly named keywords. |
| Item tags | 1,364 | No definitions were supplied. Cross-referenced the crafting flag and exact catalog tags. 79 tags occur on catalog items and 24 have a positive crafting flag, with one overlap. |

The reference layer preserves all 15,580 original record IDs. That includes 1,398 gem
records, 5,592 passive records, 1,892 bases and 498 unique items. Catalog checks cover
presence, source text and placeholder handling. These checks do not simulate every skill
or establish item and passive balance on a different patch.

## Decisions

- Updated Buried Blade, Electrified Impale, Festering Wounds, Killstreak, Ready Stance,
  Reaper’s Touch and Trap. Buried Blade included a wording fix. The reader retains the
  original text under **Source and record details**.
- Reviewed all 24 changed status records. The reader updates Fury, the Beast beam,
  Incinerate stages and the temporal aura. Other changes were metadata, markup, minor
  wording or internal records. The newer export adds four described keywords and eleven
  described statuses. Its blank records are omitted. The removed `scepter` tag remains
  available by its original ID.
- Defined the nine named empty attribute and handedness abbreviations. Replaced the
  placeholder for [Time-Lost Jewels](https://poe2db.tw/us/Time-Lost_Jewels) with a
  description grounded in their radius modifiers.
- Added 34 short explanations for common actions, conditions and modifier language.
  Examples distinguish [skill triggers](https://poe2db.tw/us/Triggered_Skills), [immunity](https://mobalytics.gg/poe-2/guides/immune)
  and [damage modifiers](https://mobalytics.gg/poe-2/guides/damage-defence-calc-order).
  Each entry carries a source link. The seven [ailments](https://poe2db.tw/us/Ailments)
  show defaults separately from application rules.
- Added summaries for eleven command skills without usable descriptions. Their
  individual reference links are in the reader. Squire commands identify the action
  without inferring numerical values.
- Kept variants separate. Necrotic Poison from gas clouds has its own limit. A hex
  and a chance-to-ignite effect share the name Flammability. A linked immunity does
  not inherit the duration or damage of the ailment it prevents.
- Scorched and Sapped have stat identifiers without a magnitude. The reader identifies
  that uncertainty. It gives neither a default value nor a place among the seven
  standard ailments. **Source only** retains unconfirmed records, unused tags,
  internal states and placeholders for inspection by ID.

The resulting library has 15,629 IDs. Of these, 3,937 are source-only. Grouping related
versions of same-name statuses gives 11,500 browsable results. Selecting a variant or
searching the full ID opens that exact record.

## Maintenance

The import still owns the JSON. Review the reader overrides in
[`updates.ts`](../../../renderer/src/features/poe2/compendium/updates.ts) when upgrading
the pinned data. Retire superseded changes and check additions for duplicate IDs.

From the app directory, run the following commands. Browser checks use a temporary
loopback origin and fresh Edge profiles.

```sh
node --experimental-strip-types --test renderer/src/features/poe2/compendium/*.test.ts
pnpm --dir renderer build
node scripts/test-poe2-compendium.mjs
```
