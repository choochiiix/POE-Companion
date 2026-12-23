# PoE2 Crafting Workshop implementation review

## Starting point

Work began at `003d160d` on `codex/poe2-phase34-component-coverage`, with merge base
`3fc236c2` against `origin/main`. Both Git diffs were clean. The two owner prompt files
were untracked. The original local UI put the item and currencies below the initial desktop
viewport. Original captures use an isolated Edge profile at 1440 and 390 CSS pixels.

The original crafting audit reported 1,870 equipment bases, 1,869 populated pools,
3,108 modifiers and 274,962 links. The original Node crafting suite passed 37/37 and the
renderer augment suite passed 5/5. The menu listed 188 currency identities with 107
actions and 81 reference entries. All had art from 183 distinct files. The augment catalog
listed 318 identities with 300 local images.

The pin remains `poe2-1.0.0-hotfix9`, RePoE revision
`5fd57bd592f1d08a9768e3283aa14ba7fbc71511`, export `1.0.0.2.8`.
The reused archive SHA-256 is
`978838924c7281c3f21a6f06c5241f044d55de7f0bf6e0db346ec12c7e988788`.
This work uses Node 24.24.0, pnpm 11.25.0, the existing lockfiles and the installed Edge.

## Category ledger

| Batch | Evidence and implementation | Verification or limitation |
| --- | --- | --- |
| Inventory | [Raw namespace disposition](POE2-WORKSHOP-INVENTORY.md), stable action IDs and a regression fixture for the original 188 | 295 catalogued, 1 candidate, 17 quarantined and 715 excluded from 1,028 currency records. [Art audit](POE2-WORKSHOP-ART.md) covers all 578 milestone assets offline. |
| Natural rolls | [Orb sources](POE2-WORKSHOP-ORB-RULES.md), exact links, tags, family conflicts, tier floors and capacity | Rawhide Belt has 12, 43, 111, 113 and 140 eligible records at levels 1, 20, 64, 65 and 85. Binary spawn flags supply no odds. |
| Augments | [Placement](POE2-WORKSHOP-AUGMENTS.md), [transformations](POE2-WORKSHOP-AUGMENT-SPECIAL.md) and [six Warping Runes](POE2-WORKSHOP-INFLUENCE.md) | Validate IDs, bound sockets, replacement, shared limits, origin and effect. Confirmed six independent influence pools against the raw first-match order. Character requirements remain separate. |
| Abyss | [Bone evidence](POE2-WORKSHOP-ABYSS.md) and interactive Well of Souls | Twelve bones, side reservations, optional Echoes, hidden rolls, fork and priority replay. Reject uncertain full-side overrides. |
| Targets | [Additional target classes](POE2-WORKSHOP-TARGETS.md) and the original equipment catalog with Trap Tools restored | Distinct Waystones, flasks, Tablets, Relics, logbooks, charms and skill gems. No invented logbook pool. |
| Essences | [Forced rules and base witnesses](POE2-WORKSHOP-ESSENCES.md) | 145 source/target rows with 898 session witnesses. Hysteria on Gloves and Perfect Haste on weapons stay in forced pools. Delirium lacks a verified Notable pool. |
| Special outcomes | [Chance](POE2-WORKSHOP-CHANCE-AUDIT.md), Mirror, Extraction, Hinekora, [Incursion](POE2-WORKSHOP-INCURSION.md), Infusers and corruption | Isolate second outputs and protected failures. 101 Chance outcomes on 81 bases. Ancients supports 23 Foci and eight outcomes. [Item grants](POE2-WORKSHOP-GRANTS.md) cover 56 bases and 55 Uniques. |
| Benches | [Forgemarks](POE2-WORKSHOP-BENCHES.md), [Emotions](POE2-WORKSHOP-DISTILLATION.md), recombination and [Runeforging recipes](POE2-WORKSHOP-RUNEFORGING.json) | 803 matched input/output recipes from 811 rows. Preserve explicit selections, amounts and extra outputs. |
| Integration | Shared session, versioned recipes, Worker and [recovery](POE2-WORKSHOP-RECOVERY.md) | [Offline Edge journeys](POE2-WORKSHOP-BROWSER.json) include two belt paths, all categories, mobile, cancellation and replay. |

## Delivery assessment

The [coverage matrix](POE2-WORKSHOP-COVERAGE.md) links to 4,305 paid examples and
rejections for the pinned identities. The original 107 actions still execute. Another
79 of the original 81 references work, plus 104 of 107 additions. Of 295 total,
23 are deterministic, 144 use simulated odds, 123 have partial targets or rules,
four lack a safe outcome and one is historical. The last three groups prevent a
claim of complete current-game coverage. Each registry entry has its own evidence guide.

| Blocked identity | Evidence needed |
| --- | --- |
| Essence of Delirium | Establish the set of Body Armour Notables and exclusions. Examples alone cannot define the pool. |
| Ancient Infuser | Verify the added-use interval and legal Tablet transformations. |
| Crystallised Corruption | Resolve conflicting gem corruption ranges and the legal second-outcome combinations. |
| Thaumaturgic Flux (Level 1) | Establish an eligible gem below level 1 or evidence allowing another initial state. |
| Omen of Recombination | The [0.5.0 notes](https://www.pathofexile.com/forum/view-thread/3932540) removed the Recombinator. The separately labeled historical experiment cannot count for current availability. |

Orb of Horizons remains a candidate because the pin lacks the named map-type targets
needed for its operation. Seventeen [quarantined raw records](POE2-WORKSHOP-INVENTORY.md)
need availability or exact-identity evidence. Their presence in a source file is
insufficient. Six [Runeforging rows](POE2-WORKSHOP-RUNEFORGING.md) need identity,
base or modifier evidence. Two quest rows are excluded.

All 318 Augments have executable witnesses. Of these, 308 have supported placement
coverage and ten have [partial mappings](POE2-WORKSHOP-SOCKETS.md). The four Aldur
equivalents and Aldur's Legacy have unresolved mappings. Cadigan's Epiphany, Vorana's
Carnage, Katla's Gloom, Kolr's Hunt and Uhtred's Sidereus lack specific native jewellery
rules. The audit compares 64,855 tag cases and 2,862 native socket cases. It exercises
2,999 runtime examples across 27 item classes, including rejection and replacement paths.

The [natural pool report](POE2-WORKSHOP-POOLS.json) covers 2,302 selectable bases,
42,171 eligibility intervals and 228,600 state checks. The [Well audit](POE2-WORKSHOP-WELL-AUDIT.json)
independently tests 45,556 side/level cases and 2,030,111 reveal candidates.
The [stress report](POE2-WORKSHOP-STRESS.md) counts 100,173 validated transitions,
8,778 rejection/restoration checks and zero failures across 329 scenarios.
The [performance samples](POE2-WORKSHOP-PERFORMANCE.json) measure startup, search,
pool inspection and 500-trial batches on one development machine. Timing is excluded
from deterministic comparisons. See [React QA](REACT-QA.md) for checks on the built UI.

## Reproduction

From the app directory after installing the locked dependencies, use the existing
pinned inputs. These commands refresh evidence and do not fetch a live game catalog.

```powershell
node scripts/poe2-items.mjs
node scripts/poe2-augments.mjs
node scripts/poe2-crafting-art.mjs
node scripts/poe2-crafting-audit.mjs
node scripts/poe2-conversion-mods.mjs
$rules = @('targets','provenance','identities','abyss','artifice','bloodforged',
  'corruption','cultivation','distillation','essence-hysteria-mod','essences',
  'influence','unique-evidence','grants','special','chance-audit','runeforging',
  'inventory','pools','well-audit','sockets','essence-audit','coverage','performance','stress')
foreach ($rule in $rules) {
  node --experimental-strip-types "scripts/poe2-workshop-$rule.mjs"
  if ($LASTEXITCODE -ne 0) { throw "Failed $rule" }
}
node scripts/poe2-manifest.mjs --strict --out docs/POE2-SOURCES-MANIFEST.json
pnpm run typecheck
pnpm test
pnpm -C renderer run typecheck
pnpm -C renderer run build
pnpm run poe2:workshop:art
pnpm run poe2:workshop:qa
pnpm run poe2:workshop:check
pnpm run poe2:workshop:verify
```

Use `check` on the checked-in files before choosing to regenerate anything.
It runs 37 checks and rejects stale data, zero witnesses, missing guide files,
build drift, invalid outcomes, broken in-scope art and browser failures. The
`verify` command repeats those checks and returns exit 1 for the unresolved
coverage above. Keep the strict gate in place. Never hand-edit generated reports.
