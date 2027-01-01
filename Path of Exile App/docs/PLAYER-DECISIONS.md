# Check a change before spending currency

Companion uses the installed **PoE2 1.0.0 Hotfix 9** data and the independent TypeScript
engine. The passive tree is 1.0.0. A verified metric covers the modeled effects for that
metric. A displayed number alone does not qualify a comparison.

## Start a plan

Open **Build Studio → New build**. Choose **Start fresh**, **Import my character** or **Compare with a guide**.
For a genuine level-one start without an ascendancy, Studio saves a class-matched empty tree,
zero budgets and all 18 rewards marked absent. The evaluator verifies that evidence again
after loading. A character gains a lower bound of one ordinary passive point for each
level after the first. The tree must be connected, choices valid and each spend covered.
Manual entries are planning limits. Quest, weapon-set and ascendancy points require
their own evidence. Existing allocations stay visible if you lower the level.

For a direct level-two start, confirm campaign choices in **Character**. Use **Assume
unrecorded rewards absent** only if that describes your plan. It leaves existing choices
alone. A normal level edit preserves the explicit rewards from the starting character.

The New build form uses 757,271 bytes of pinned JSON with ten classes, 22 gems and eight bases.
The previous five requests totaled 69,465,688 bytes on disk. This comparison excludes artwork,
JavaScript and later evaluation data. The browser test verifies that the large catalogs are
deferred while the form opens and that switching tabs preserves the draft. All 30 starter
outputs match the full catalogs after a JSON round trip.

### Evidence after normal save and reload

The test uses all three level-one kit choices for each class. Each starts on set 1 with no
ascendancy or supports, zero campaign penalty and zero enemy resistance.

| Metric | Eligible | Unknown | Rejected | Attempts |
| --- | ---: | ---: | ---: | ---: |
| Life | 30 | 0 | 0 | 30 |
| Cold resistance | 30 | 0 | 0 | 30 |
| Remaining Spirit | 30 | 0 | 0 | 30 |
| Average hit | 2 | 23 | 5 | 30 |
| Hit DPS | 0 | 25 | 5 | 30 |

The same named results survive editing to level two and setting a manual one-point
budget. The three Huntress kits now recognize Hardwood Spear's exact statless Spear
Throw implicit. Unknown grants still require review. Direct starts above level one need
reward states before these metrics are verifiable. These counts describe the fixtures only.
Inspect passive points by source and confirm campaign choices in the campaign planner.

Expand **Show calculation** in **Build readiness** for the arithmetic or the reason a
subtotal cannot be used. In a comparison, expand the change to inspect both sets of
sources, the cap and any interaction left after the direct flat changes.

### Try an encounter

- For level-one Monk or Sorceress **Ice Nova**, choose **Review skill setup**. Set
  **Consumed infusion** to **None** and **Nova origin** to **Player**. At zero enemy
  resistance the expected hit and existing hit DPS are both 7.84. Clear either choice
  to withdraw the result. Spark still lacks repeat and projectile-contact evidence.
- In **Character → Calculations**, use a four-second window, 14 starting Mana and zero
  recovery. Two 7-Mana casts finish for 15.68 damage. The model assumes one target
  in range at release. It excludes the endpoint, extra contacts and indefinite sustain.
- Level-one Witch **Contagion** at quality zero and zero Chaos resistance applies
  1.95 Chaos per second for five seconds. In the conditional window, times `0, 2000`
  and a 7,000 ms window give 13.65 damage for one equal-strength nonstacking effect.
  The separate **Chaos debuff** scenario uses unmitigated source values and prior spreads.
- In **Combat Sandbox**, expand the build for per-type mitigation and adjacent
  survivable and lethal integer hits. It starts at full Life. Energy Shield, Ward
  and unresolved routing withhold the survival verdict. The chart shows the first
  type alone. A second damage type affects the temporary hit breakdown and boundary.

## Find the gear behind a stat

In **Character → Equipment**, choose your weapon set and select a filled slot in **Outfit**.
To see which pieces supply Cold, select **Cold** under **Bonuses from gear**. The same slots
stay in place and show the amounts. Select a source to read its item, or select another stat
to switch the trace. **Back** or **Escape** returns to the item. Inspection leaves the build
unchanged. **Card & actions** opens the full item, Vault capture and removal.

Gear Life counts direct flat bonuses. Strength, level and increased Life also affect the
character total. For resistances, compare the uncapped amount with the cap and effective
value. The elemental campaign penalty applies to the character. **Full calculations** lists
the sources and any limits on the result. A partial subtotal includes only confirmed values.

## Compare a ring

1. Open a saved build and choose **Item library → Paste item**, or select a ring in
   **Character → Equipment** and choose **Compare → Paste item**. Paste full English
   equipment text. **Compare** also lets you inspect a Vault alternative.
2. Read **New ring** on the left. The card groups the name and base, quality, level,
   requirements and individual modifiers. When available, **P** and **S** identify
   prefixes and suffixes. Hover a tier for its source. A rank inferred from the
   modifier pool is marked **Estimated tiers**.
3. In **Swap preview**, choose the equipped item to replace. If two items share a
   name, use the slot and its distinguishing rolls. Choosing **Ring 2** leaves
   **Ring 1** equipped. The totals on the right describe that one change.
4. Open **Edit goals & penalty**, set each elemental floor to 75 and choose
   **Increase Life**. Change the campaign penalty and use **Compare all slots** to
   see the same candidate tried in each position. Each column is a separate outcome.
   Goals belong to the build and can also cover Energy Shield, Chaos resistance,
   Strength, Dexterity, Intelligence and remaining Spirit.
5. Check **Build checks**, **Requirements** and **Hit DPS** for missing evidence.
   A missing requirement, unsupported property or unverified slot cannot pass. A
   replacement minimum is a search estimate. **Legal resistance rolls** checks each
   integer in a supported tier against every pinned goal for the selected slot.
6. **Try on a copy** creates a separate build and preserves the original. **Save
   item plan** records the destination. You can also find a matching item or draft
   a craft. Recheck the plan after a restore or a change to the build, equipment,
   encounter, weapon set, goals, protection setting or referenced Vault copy.

### When the ring has no resistances

Try an item with Intelligence and Mana. **Swap preview** can show changes in both
totals, as well as an elemental resistance lost by taking off the old ring. It also
checks Armour, Evasion, Accuracy, average hit and hit DPS where the engine has enough
evidence. **Item modifiers** compares the rolls themselves, including cast speed
or item rarity that may have no verified character total. When there is no verified
change to show, the preview falls back to these rolls and explains why.

### Worked example

The regression uses the level 100 Monk and an item level 82 Iron Ring with 120 Life, 28
Strength and 31–35 cold resistance. The Life floor is 3,069. The current setup has 3,068
Life and three 75% elemental resistances. The exact item is reconstructed through both Paste
and the saved Vault reference and must have the same modifiers as the item editor draft.

| Swap | Penalty | Cold roll | Life | Fire | Cold | Lightning | Outcome |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Ring 1 | 0 | 31 | 3,074 | 70 | 75 | 70 | Short 5 fire and lightning |
| Ring 2 | 0 | 31 | 3,074 | 75 | 75 | 75 | Meets goals |
| Ring 1 | −30 | 31 | 3,074 | 40 | 75 | 40 | Short 35 fire and lightning |
| Ring 2 | −30 | 31 | 3,074 | 75 | 71 | 75 | Short 4 cold |
| Ring 2 | −30 | 35 | 3,074 | 75 | 75 | 75 | Meets goals |

The 40 choices cover two positions, five cold rolls and four penalties (0, −10, −20, −30).
Each of the four metrics has 40 eligible comparisons, zero unknown and zero rejected.
Sixteen choices meet all four goals and 24 miss at least one. Negative controls for
incomplete text, unresolved requirements and unsupported sets are separate from that grid.
For weapons, check the removed off hand, secondary set and resulting requirements.
Only unambiguous text that round-trips the base, implicits and rolls can supply an exact
clipboard candidate. Partial listings, unsupported unique transfers and unverified local
weapon properties remain references.

At −30 penalty, use **Target → Swap order** with the +31 ring as Ring 2 and item-level
82 Rough Greaves with +120 Life, +28 Strength, +35 Fire and +6 Cold. Ring first leaves
71% Cold. Boots first leaves 81% before the cap and 75% effective. Each step adds six
Life. Both orders finish at 3,080 Life and 77% Cold before the cap. The temporary
miss is separate from a failed requirement. +35 is the smallest Cold roll in this
ring tier that preserves the cap on its own.

## Follow a guide

In **Build Studio → Target**, choose a character and a saved stage or checkpoint. Use
**Import guide stage** to review native JSON, official guidance or PoB2 and pair a new
variant. Guidance can contain hints without exact gear or verified configuration.
Choose a stage by its level and setup. A budget can be included in the stage name.

- Continue and Target use the same saved Vault copies. A matching assignment opens that
  copy with keyboard focus. A single item cannot satisfy two positions simultaneously.
- Inspect missing gem assignments and their exact level requirements. Continue can also
  focus a gem assignment or a missing notable.
- In swap order, include only the intended changes. Inspect both orders for adjacent
  items and check every intermediate character. A new requirement failure halfway
  through remains visible even when a later swap fixes it. Optionally stage the guide’s
  selected skill link after the included items. This keeps the current level, rewards,
  allocations and other skill groups. Future-level projections stay separate.
- Use **Import my character** to preview match counts, changes and assumptions. Confirm
  re-import to retain the pairing and notes and save the previous build separately.
- **Guide → Share guide** previews a checklist of selected stages, goals, assumptions and
  gaps. Keep the [private archive](WORKSPACE-ARCHIVE.md) for your own recovery.

## Review compatibility and interactions

Settings shows the installed snapshot. Reviewed 1.0.1 notes describe the Stormweaver
merge, Entwined Realities radius and Adaptive Skin change. They do not install new game
data. Discover intersects reviewed IDs with saved work. When importing a different native
snapshot, inspect or download the original before considering a separate compatible copy.
Missing IDs and unresolved topology block the copy. No passive is silently remapped.

Unfurled Finger (Ritualist passive 34785) enables Ring 3. Refunding the grant retains the
item inactive, including across reload, and removes it from calculations. Reallocating the
grant reactivates it. Review warnings on partial transfers to other formats.

In Discover, open the Voltaxic Rift, Beyond Reach and Yoke of Suffering result and choose
**Protect this interaction**. The same controls are below Equipment in **Character**.
Search for **Protected interactions** with **Ctrl+K** or use the shield beside the active
build when protection is on. Inspect the evidence on the active build and candidate previews.
Removing Beyond Reach loses the Freeze and Electrocute buildup sources. Voltaxic Rift
can retain a Shock rule. Elemental Focus on the selected link conflicts with elemental
ailments. Xoph’s Pyre offers an alternate Ignite rule. A permission alone cannot establish
application, boss overlap or sustained damage. Source-removal trials leave saved work intact.

## Compare spending choices

Use **Draft a craft** from the Ring 2 comparison. In **Spending decision**, inspect owned
copies first, then keeping current gear, the Workshop item and an optional full pasted
offer with a manual ask. Select solo self-found to omit buying and count owned materials.

Replay one or two recipes for the planned base and level. Confirm league, currency, base
cost, material prices and timestamp. A missing price leaves costs incomplete. Quotes older
than 24 hours need a new check. Changing inputs invalidates the prior result. Each recipe
uses 40 seeded samples with at most 50 attempts per sample. Choose keep, retry, salvage or
abandon. Salvage records a decision without promising recovered currency.

Review each recipe’s median and P90 for all priced samples, recipe successes and samples
meeting the build goals. Check stopped runs, exclusions and the individual resource
ledgers. Failed attempts consume replacement bases and materials. A cold roll that breaks
fire fails the plan. These are observations from the local simulator with provisional
weights and rolls. They cannot establish game odds or guaranteed costs.

The optional desktop hotkey captures one item on a manual press. **Compare locally** asks
the main window for fresh context. Pricing requires a separate action. See
[Market](POE2-MARKET.md) for data sent, quotes and provider limitations.

## Reproduce the checks

Run from the app directory with both dependency sets installed.

```powershell
npm run preflight
npm run verify:integration
npm run poe2:decisions
npm run desktop:decisions -- --exe "C:\path\to\Exile Companion.exe"
```

Preflight checks both generators, three TypeScript projects, Node regressions including
desktop, Discover coverage and strict benchmark output, and production independence.
Integration rebuilds the tracked renderer and runs the browser workflows. The decision
script can also be rerun against that bundle on its own. The [desktop check](DESKTOP-DECISION-QA.md)
uses two isolated profiles. No background telemetry is collected.

### Optional usability session

Use a disposable profile and the same fixtures. Ask a volunteer to start a character and
identify a stat they trust. Record time to the first usable result and their explanation for
a blocked stat. Next ask them to compare the ring at zero and −30 penalty. Record the slot
they choose, whether they notice the four-point gap and the minimum saved into Workshop.
Finally ask them to follow a guide that uses an owned item. Record whether they locate the
exact Vault copy, notice an unsafe intermediate change and can return to their original
build. Record outcomes separately from the automated counts and omit identifying information.

### Local validation on 26 December 2026

Offline preflight passed 2,061 tests, including the desktop suites. The fresh integration
run passed 2,054 Node tests and exercised the three fixture tasks at 1,440 and 390 pixels.
The local overlay test used a simulated bridge and blocked trade routes. The workspace smoke
covered 1,440, 768 and 390 pixels. A separate comparison against the ten captured reference
fixtures yielded 42 matches, 48 mismatches, 10 unavailable and 160 non-comparable entries.
A fresh run from base commit `32bcd455` produced the same report apart from its timestamp.
That corpus measures partial engine coverage. The general optimizer remains closed.

These are local automatic checks. No voluntary player sessions, live game, provider pricing
or registration checks were performed.

### Windows desktop measurements

One run of the unsigned Windows x64 unpacked build used a clean source profile, then a
second empty profile. Native import, ring comparison, archive download, catalog checks
and linked recovery passed. The 61,708-byte fixture archive preserved the +35 cold plan,
guide link, notes, Vault loadout, recipe and Iron Ring filter.

| Measured interval | Elapsed |
| --- | ---: |
| Process launch to usable class selection | 2,195 ms |
| Opening New build to usable class selection | 576 ms |
| Choosing Monk to available starter skills with data loaded | 466 ms |
| Opening Paste item to the first verified Ring 2 result | 1,198 ms |
| Changing the penalty to −30 through the updated +35 target | 340 ms |

| Sampling point | Renderer JS heap | Sum of Electron process working sets |
| --- | ---: | ---: |
| Starter selection | 17.9 MiB | 1,306 MiB |
| Character | 247.4 MiB | 1,754 MiB |
| Skills | 255.7 MiB | 1,787 MiB |
| Skill tree | 241.1 MiB | 1,811 MiB |
| Items | 239.1 MiB | 1,824 MiB |
| Return to Studio | 253.9 MiB | 1,833 MiB |

The working-set sum can count shared pages more than once. The JavaScript heap is a
separate measurement. This is one local observation under automation. It establishes
neither a performance target nor a before-and-after launch speedup.
