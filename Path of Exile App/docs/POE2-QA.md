# PoE2 QA record

Entries below are dated evidence from earlier PoE2 releases. Some checks ran while the app still
contained PoE1 routes; those checks are historical and do not describe current product scope.
Use the current code and scripts for fresh verification after the PoE2-only cleanup.

## December 22, 2026 · Skills and Character component calculations

The production renderer build and both typechecks passed. The application, calculation and recursive renderer suites passed 670, 526 and 581 tests respectively. These suites overlap. The [command record](../calculation-engine/poe2/validation/phase34-commands.json) distinguishes the focused checks from the full suites.

Two isolated Edge scripts passed at 1,440 and 390 pixels with reduced motion. [Component QA](../scripts/test-poe2-component-scenarios.mjs) verified the selected active gem and support, unspecified and inactive conditions, level and quality changes, invalid values, keyboard controls and reload. It checked that preview inputs left saved data unchanged. [Encounter QA](../scripts/test-poe2-phase34-encounter.mjs) exercised the changed enemy condition, independent effect windows and post-hit Armour break.

All 12 consumer workflows and the independence check passed. They included eight approved Doctor recommendations, rejected comparisons, reservation checks, item previews and import round trips. This evidence applies to the tested PoE2 build. The [strict checks](../calculation-engine/poe2/validation/PHASE34-FINAL-REVIEW.md) still report unresolved skill and Spirit work. The historical migration baseline remains unavailable.

## December 15, 2026 crafting workshop

The production renderer build, both type checks, 191 app tests and 46 renderer tests passed.

Both isolated Edge suites passed. Workspace QA decoded artwork for all 188 entries and checked offline use, save isolation and denied storage. Build flow covered search at three widths, seeded replay, equip, a directional Omen with Perfect Regal, undo, essence crafting, fracturing and quality. Engine checks covered all 42 implemented essences and eight jewel bases. The strict source manifest and crafting audit passed.

See [crafting coverage and assumptions](POE2-CRAFTING.md) for the 107 supported operations, 81 reference entries and limits on matching live game odds.

## December 14, 2026 skill parts

Renderer build, six focused tests and build handoffs passed. The workspace test used arrow keys and clicks to check Ice Shot and Plague Bearer at 1440, 768 and 390 px. It verified that the second panel showed its distinct effects and that switching back removed them. The check covers navigation and display only.

## December 14, 2026 gem cards

The renderer build, five focused gem tests, build handoffs and strict 3,042-file manifest passed. Isolated Edge checked Cull The Weak at level 3 and Trinity at level 23, both at 20% quality, at 1440, 768 and 390 px. The card tests use the pinned patch values. The sample screenshots show different values. Quality and bonus levels are display previews.

## December 14, 2026 artwork review

Renderer typecheck and production build passed. The isolated workspace test passed at 1440, 768 and 390 px. At every width it selected a missing gem and then a gem with artwork, checked the initials, decoded the detail image, verified contain sizing and checked square list and detail frames. All seven routes passed the visual sweep without logged request failures.

## December 14, 2026 planning and UI follow-up

Both TypeScript checks and the production renderer build passed. The full app run passed 174 of 174 tests. The renderer run passed 44 of 44, including the isolated legacy Skills workflow. New cases cover copying a group within its weapon set, explicit critical multiplier inputs, all-elemental resistance, paired speed modifiers and rejection of unsupported conditional stat lines.

The expanded test-poe2-build-flow.mjs passed. It checks group duplication, exact Fireball lookup, conditional links to Doedre's Tenure, the unique filter and equip handoff. The existing retry, seeded crafting, tree editing and reload cases also passed. The click path exercises allocation and undo. Hover rendering and item filter combinations still need broader interactive coverage.

The final isolated Edge workspace check passed all seven routes at 1440, 768 and 390 px, including denied storage and offline requests. Tree visits took 739, 316 and 290 ms respectively. Skill visits took 661, 277 and 292 ms. Item visits took 692, 318 and 300 ms. The separate visual sweep covered all 21 route and width combinations without page-wide overflow or logged request failures. These are single observations with warm caches at later widths.

## December 14, 2026 initial integration

The app typecheck passed across crafting, data and calculation projects. All 173 app tests passed. The renderer production build passed TypeScript and Vite and refreshed renderer/dist. Vite reported a large chunk warning. The renderer run passed 41 of 42 tests before regenerating the sword slot rules. The affected item suite then passed all five tests, including the earlier failure.

The strict source manifest passed for 3,037 files with no unmapped files, missing outputs or hash mismatches. The crafting audit counted 1,869 bases with affix pools and 274,962 per-base links. All 11 pinned PoB2 Lua comparisons passed for armour and attack hit chance.

## Isolated Edge checks

- test-poe2-transfer.mjs --production-port passed on 127.0.0.1 port 4317. The test edited and exported a build, rejected a cross-game file, imported the valid file and checked persistence across switches and reload.
- test-poe2-workspace-qa.mjs passed across seven routes at 1440, 768 and 390 px. It checked the accessible toggle, route memory, reload, new tabs, denied storage, offline requests and page errors.
- test-poe2-build-flow.mjs passed again after the final tree rebuild. It covers failed-data retry, identity edits, seeded replay and equip, Fireball support and unique handoffs, allocation, refund, undo and session clearing.

| Observed route time in ms | 1440 px | 768 px | 390 px |
| --- | ---: | ---: | ---: |
| Tree | 645 | 354 | 247 |
| Skills | 634 | 309 | 260 |
| Items | 670 | 312 | 248 |

These are single sequential observations. Later widths benefit from cache reuse. The width sweep preceded final tree and catalog corrections. Captures remain local. See [coverage and open issues](POE2.md) and [source reproduction](POE2-SOURCES.md). Whole-build PoB2 parity, exhaustive currency outcomes and packaged Electron behavior remain unverified. No installer was built.
