# React QA evidence

## December 23, 2026 · Carbon and Ink

Run from the app directory with installed frozen packages, Edge and Node 22.18 or later. This pass used Node 24.24.0 and pnpm 11.25.0. The local npm CLI was invoked via Node. For a pnpm store that cannot be revalidated in the sandbox, use the installed packages with `pnpm --config.verifyDepsBeforeRun=false -C renderer run build`. No dependency changes are required.

```powershell
pnpm -C renderer run typecheck
pnpm -C renderer run build
npm run typecheck
npm test
node --experimental-strip-types --test "renderer/src/**/*.test.ts" "renderer/src/**/*.test.mjs"
$env:PLAYWRIGHT_MODULE = 'playwright'
$env:DESIGN_QA_DIR = Join-Path $env:TEMP ("companion-design-" + [Guid]::NewGuid())
node scripts/test-react-design-qa.mjs
node scripts/test-react-runtime-qa.mjs --electron
node scripts/test-react-aurora-migration.mjs after
node scripts/test-react-theme-qa.mjs
node scripts/test-carbon-workflows.mjs
node scripts/test-market-states.mjs
npm run market:test
npm run market:qa
npm run market:runtimes
npm run poe2:check-independence
npm run poe2:workshop:check-coverage
npm run poe2:workshop:check
```

The design sweep uses the preview with an isolated Market store. Set `DESIGN_QA_PORT` if 4341 is busy. The full run writes a result table, JSON, screenshots of the routes and selected menus at desktop and phone sizes, plus key states at 1920, 1366, 1280, 1100 and 768px. Use `--routes=Character,Crafting,Market` for targeted iteration. Check the images as well as the assertions. Contrast samples use computed opaque text and composited RGB surfaces. They do not measure artwork pixels or certify WCAG compliance. Runtime QA starts a separate production origin. The optional Electron pass uses a fresh profile and port, tests 200% zoom, then closes the app. Browser captures remain local.

### Verification record

| Gate | Result | Evidence |
| --- | --- | --- |
| 1 · Density and opaque surfaces | Verified | Compared both seeded Workshop captures with the references. Root colors, visible chrome, menus, control heights and decorative filters passed the sweep. |
| 2 · Both games and responsive views | Verified | 158 design captures, 81 overlay states, both games at 1440 × 900 and 390 × 844. Inspected both palettes, narrow views, full game cards, editors, menus, expanded charts and errors. Critical widths included 1920 × 1080, 1366 × 768, 1280 × 800, 1100 × 800 and 768 × 800. |
| 3 · Preferences and state | Verified | 11 palette presets and 5 font styles, retained custom choices, reload and cross-tab changes, malformed and denied storage, live drafts, keyboard interaction, motion, compact density, large text and Electron at 200% zoom. |
| 4 · Workflows | Verified | All 19 Workshop journeys and item transfers. React foundation, theme, storage, SpringSelect, defence, gear, crafting, items, tree, theorycrafting, screens, wave, Plan Switch and visual sweep passed. PoE2 workspace, build flow, item cards and Vault, tree keyboard and artwork, scenarios, transfer, consumer and encounter journeys passed. Market covered 24 categories, local chart history, expanded charts and keyboard return, archived, stale, missing, offline and failure states. |
| 5 · Builds, regressions and evidence | Verified | Both typechecks, Vite, 911 app tests, 604 colocated tests, 66 Market tests, Market runtime and browser checks, calculator independence, Workshop coverage and all 37 integrated evidence checks passed. The stress test verified 100,173 transitions. The independent Phase 3.4 pin issue is described below. |
| 6 · Distribution and documentation | Verified | The production guard matched the 37 renderer files against a fresh in-memory build. The normal server, preview and isolated desktop app used the rebuilt UI. The current UI standard, renderer guide, storage notes and handoff describe this implementation. |

**Seeded Workshop measurements.** At 1440 × 900, the 184px rail, 45px utility row and 20px inset put the first panel at x=204. The pane widths were 304 / 548 / 340px with 12px Carbon gaps and 310 / 559 / 347px with shared Ink edges. The 41px headings start just inside the board at y=228. The board begins 19px below the study to keep the session notice next to its controls. The art well is 94 × 61px. The first modifier begins at y=447 and the final row ends at y=771, above the footer at y=797. The selected currency starts at y=557 because the live tier filter remains available. The 34px action begins at y=451 below the assumptions. Six Omens fit below it. The real level 85, seed 42 Rare Rawhide Belt supports Preserved Collarbone. The live model includes a separate Charm Slot implicit. Unsupported item levels use a dash. The footer retains the equip destination and comparison preview. No example-only sessions or computed odds were added.

### What changed in the checks

- The former Aurora assertions now require the selected Carbon or Ink palette, opaque menus, readable controls, working focus and no decorative glass. The archived runs below remain historical. The same-tab Settings URL retains Item library following the catalog alias. A new tab without a prior route still opens Settings over Character.
- SpringSelect uses the gear editor's actual **Equipment Base** accessible name. The glossary journey includes Drafts to find the current unreviewed Ignite record. Workshop quality lives in the item header. Live Magic inspection opens **Full item card** before checking the rendered bands against equipment. The gameplay, storage and numerical assertions remain in force.
- Use the [Workshop evidence workflow](POE2-WORKSHOP-REVIEW.md) for intentional bundle changes. Run `npm run poe2:workshop:qa` only when recording new browser evidence, review the diff and rerun the guard. The new record retains the previous 19 checks, 11 capture names, inventory and empty diagnostics. The performance recorder refreshed a stale source fingerprint with unchanged workload digests. Strict mechanics coverage remains incomplete.
- The optional Phase 3.4 component quality check stops before measurements on the existing item snapshot pin (expected `0c529660…`, actual `8b46a5ec…`). The tracked data and the reference guard have no changes. No updated Phase 3.4 numerical acceptance is implied.

## December 22, 2026 · Crafting Workshop

This verification used the tracked production build, Node 24.24.0, pnpm 11.25.0,
isolated Edge contexts and ephemeral loopback ports. The older migration records
below remain historical. No personal saves or browser captures are committed.

- The app typecheck, renderer typecheck and production build passed. The app suite
  passed 901 tests. The separate recursive PoE2 renderer run passed 590 tests.
  Calculator independence passed on both loopback servers and the offline renderer.
- [Workshop journeys](POE2-WORKSHOP-BROWSER.json) passed 18 checks at 1440, 1100 and
  390 CSS pixels, including keyboard focus, reduced motion, stable and stale Well
  offers, Echoes, replay, canceled batches, special outcomes, support sockets,
  target changes and a PoE1 return. All 578 milestone icons decoded offline.
  Desktop and mobile captures were inspected locally. See the [art audit](POE2-WORKSHOP-ART.md).
- The separate build flow, seven-screen workspace, Vault, item card, Build Intelligence,
  consumer and Workshop transfer journeys passed. They cover denied storage, reload,
  archived copies, stale proposals, both weapon sets and consumer restrictions.
- The integrated verifier passed all 37 evidence checks. Strict mode reports
  incomplete coverage and exits 1. The [implementation review](POE2-WORKSHOP-REVIEW.md)
  lists the precise gaps and generator order.

```powershell
node --experimental-strip-types --test crafting-engine/test/poe2*.test.ts
node --experimental-strip-types --test "renderer/src/features/poe2/**/*.test.ts" "renderer/src/features/poe2/**/*.test.mjs"
node scripts/test-poe2-workshop.mjs --check
node scripts/test-poe2-workshop-transfer.mjs
node scripts/test-poe2-build-flow.mjs
node scripts/test-poe2-workspace-qa.mjs
node scripts/test-poe2-item-vault.mjs
node scripts/test-poe2-item-cards.mjs
node scripts/test-build-intelligence.mjs
node scripts/test-poe2-consumer-qa.mjs
pnpm run poe2:check-independence
```

## Earlier evidence

For the separate PoE2 implementation and its verification, see the linked guides. [PoE2 guide](POE2.md) · [QA record](POE2-QA.md)

## Latest recorded verification — November 21, 2026

The calculation upgrade records **145 passing Node tests**, including 57 calculation-engine tests, 190 selected matching PoB Community 2.68.1 values across seven fixtures, and passing archived trial/corpus comparisons (26 fields / 288 comparisons). Renderer typecheck/build, isolated Edge smoke at 1440px and 390px, and the ten-slot gear-editor regression passed. See the [reproduction and coverage guide](../calculation-engine/reference/v2.68.1/README.md). These recorded results supersede the stale capture failures below; no fresh execution is claimed by this documentation update.

The original migration SHA baseline remains missing. Later calculation changes intentionally modify engines, so current files cannot establish equality to the pre-migration state. Broad release acceptance and full PoB parity remain unclaimed.

## Historical migration QA

Status: **React is now the default UI; broad release acceptance is not claimed**. The user directed the same-origin cutover with open acceptance gates waived. Historical checks below use isolated React builds, temporary local servers, and fresh browser profiles. The vanilla screen code and its browser scripts were removed after those runs; the full Node suite had not yet been rerun after cleanup at the time of this record.

## Migration-era blockers and preservation

- The requested SHA-256 comparison cannot run: `.validation/react-engines-before.json` is absent from this isolated worktree, and `scripts/check-react-engine-preservation.mjs` exits with `ENOENT`. The user chose to leave the check blocked rather than stage a copy; the manifest was not recreated. The migration diff at that time contained no engine/data paths, but this does not prove equality to the pre-migration baseline.
- Full Node regression rerun after these fixes: **128/130**. The failures are unchanged: `sixteen independent pinned PoB builds match 288 intermediate/final comparisons` throws `Stale corpus tooling` from `calculation-engine/corpus/run.ts:14`, and `local source adapters match 26 fields from an actually executed pinned PoB build` throws `Reference tooling changed; recapture PoB trial` from `calculation-engine/trial/run.ts:12`. The other 128 tests pass, including route-alias/import validation and local engine-serving restrictions. No engine/data changes were made to bypass the stale captures.
- The normal entrypoint in `crafting-ui/server.mjs` serves `renderer/dist` at the established `127.0.0.1:4317` origin. The standalone renderer server remains at port 4321. No automatic save migration occurred.
- Independent post-fix QA was pending at cutover. Only entries marked **Retested** ran in the latest documented QA round; earlier passing results are labeled **Prior pass** and are not the independent review.
- The renderer typecheck and production build passed after the latest UI/test changes. The Crafting, Items, and visual-sweep browser suites were rerun and passed. The Settings screenshot was refreshed after verifying the dialog contains exactly one Settings heading.

## Browser results

The latest review fixes were checked against the rebuilt renderer with the Crafting, Items and visual-sweep browser suites. The other results below are from the preceding successful browser run and were not repeated this round.

| Check | Latest status | Evidence |
| --- | --- | --- |
| `test-react-spring-select-qa.mjs` | Prior pass | Pointer/keyboard selection, Home/End/typeahead, single active menu, reduced-motion visibility, nested Escape, focus return and adapter cleanup. Asserts native select text remains hidden beneath the value overlay. |
| `test-react-gear-worker.mjs` | Prior pass | Gear draft discard, validated affix save/equip/card, seeded RNG replay/undo, worker odds and non-mutating spend. |
| `test-react-crafting-qa.mjs` | Retested | Captures the exact payload sent to the odds worker, recomputes it on the main thread with the worker's `SeededRng(2026)`, `maxNodes: 2000`, and identical sample count, then asserts the displayed probability, method and confidence interval/outcome count agree. Odds do not mutate RNG; history and undo work. |
| `test-react-items-qa.mjs` | Retested | Asserts Tabula Rasa is compared in `body-armour`, `energyShield` changes from 0 to 17 (+17), then equips it and verifies the handoff/save. |
| `test-react-tree-qa.mjs` | Prior pass | Mastery allocation/save/undo and independent Marauder/Ranger tree saves. |
| `test-react-storage-qa.mjs` | Prior pass | Under write-only and read/write denial, Ranger level 42 and gear remain in session memory; equipped base changes calculated defence. |
| `test-react-theme-qa.mjs` | Prior pass | All 11 palettes and 5 font styles; item/gem reference colors stay fixed. |
| `test-react-foundation-qa.mjs` | Prior pass | Six-page mobile navigation, Settings as a modal, Escape/backdrop/focus, drag-from-inside protection, overflow and no external requests. |
| `test-react-wave-qa.mjs` | Prior pass | Skills-to-Character calculation handoff and Compendium workflow without page errors. |
| `test-react-plan-switch.mjs` | Prior pass | Stopped-rAF settlement, reversals, unmount/remount, keyboard and reduced motion. |
| `test-react-screens-qa.mjs` | Prior pass | Six screens at desktop/mobile sizes without horizontal overflow, page errors or external requests. |
| `test-react-visual-sweep.mjs` | Retested | Six screens at desktop/mobile sizes without horizontal overflow, page errors or external requests. Character class dropdown End/Enter, confirmation, nested Escape and Settings modal passed; the refreshed Settings capture has one heading. |
| Retired legacy dropdown/dialog checks | Historical pass; scripts removed | Covered the previous vanilla interface only and are no longer part of the current frontend workflow. |

Renderer `tsc --noEmit` and Vite production build passed. Visual captures were inspected at `docs/previews/react-migration/final/`; the dropdown and Settings captures wait for animations to settle. The screenshots are representative viewport captures, not a review of every scroll position.

## Acceptance boundary

Tested flows cover the migration findings that were previously open: Character progression/gear drafts, deterministic crafting replay and odds, Items compare/equip, mastery/class-specific tree saves, palettes and fixed card colors, dialog/backdrop/focus, storage-denied behavior, reduced motion and responsive overflow. Automated checks and representative captures do not establish full PoB mechanics parity, full visual equivalence, or release acceptance.

The normal launcher now serves the built React entry and assets from `renderer/dist` at the existing `127.0.0.1:4317` origin. Other requests go through the narrow data, engine-source, and artwork routes in `crafting-ui/server.mjs`; legacy screen-module aliases were removed. The user directed this cutover and waived its outstanding gates. The engine/data SHA comparison remains blocked, the two PoB reference-capture checks were stale in the migration-era run, and independent post-fix QA was pending at cutover. Existing save keys and formats were retained; no save migration or reset occurred. The cutover was manually confirmed in the browser, but the open gates mean broad release acceptance is not claimed.

## Character Defence verification — November 25, 2026

Fresh verification for the Defence addition (separate from the historical migration evidence): app engine/data typechecks and renderer typecheck passed; the production renderer was rebuilt. Full Node regression passed 145/145 with loopback access. The initial sandbox run passed 143/145, with the two server tests blocked by loopback EACCES; both passed on rerun. Vite retained its existing module-directive and bundle-size warnings.

The focused browser check is `node scripts/test-react-character-defence-qa.mjs`, with `PLAYWRIGHT_MODULE` pointing to an available Playwright module. It uses headless Edge, an ephemeral server port and isolated browser storage. Captures belong under ignored `.validation/character-defence/`, preserving historical reference captures. Coverage includes baseline outputs, scenario validation and zero-damage reasons, amount/type changes, keyboard focus/selection, build-level recalculation, unchanged saves during scenario changes, reload reset, desktop/narrow layouts, reduced motion and all three Aurora palettes. These checks do not establish full PoB parity or release acceptance.

Final rebuilt-bundle Edge checks passed: `test-react-character-defence-qa.mjs` and `test-react-gear-editor-qa.mjs` (all ten slots). All six Defence captures were refreshed; desktop/narrow views were inspected, including inline checkbox layout and distinct palette focus colors. No horizontal overflow or page errors occurred. Scenario interactions left saves unchanged, and reload reset the scenario while retaining the saved build level.

Defence copy refinement: longer explanations now live in a hover/focus tooltip using Lucide `InfoIcon` through the shared icon entry point. The panel retains the short higher-is-better heading; assumptions stay collapsed. Renderer typecheck/build and isolated Character Defence QA passed again, including tooltip hover and Escape dismissal, three palettes and narrow layouts.

### Paused tree suggestions

Normal builds omit the entire Tree intelligence panel, including snapshot comparison.
Run `node scripts/test-poe2-tree-wheel.mjs` against the normal build to check the map and allocation.
For historical checks that require the path optimizer (tree deferred data and item demand),
build in `renderer/` with `pnpm exec vite build --mode tree-intelligence-qa`.
Restore the normal bundle with `pnpm build` before committing.
