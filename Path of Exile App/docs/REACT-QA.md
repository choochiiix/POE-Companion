# React migration QA evidence

This record preserves selected results from the React migration and shared renderer redesign.
It describes earlier application versions; the current product is PoE2-only. For current product
verification, use the dated [PoE2 QA record](POE2-QA.md) and the specific calculation or Workshop
evidence linked there.

The [desktop workspace preview](POE2-QA.md#december-23-2026--desktop-workspace-preview)
records the focused renderer build, model and isolated Edge review. The
[desktop guide](INNOVATION-LAB.md) includes keyboard shortcuts and a reproducible walkthrough.

## Preservation boundary

The original React migration SHA baseline is missing. The requested comparison cannot run because
`.validation/react-engines-before.json` is absent from this isolated worktree. The manifest was
not recreated. Later calculation and product changes mean the current tree cannot establish
equality with the pre-migration state.

Historical migration QA covered the previous dual-game React cutover with isolated builds,
temporary local servers and fresh browser profiles. The worktree recorded stale PoB capture
failures during that period. Those old workflows and checks are not current product requirements
or release evidence for the PoE2-only app.

## Renderer design snapshot — December 23, 2026

The Carbon and Ink interface was built and checked in the tracked renderer. At that time, the
recorded pass covered 158 design captures, 81 overlay states, responsive layouts, preference
storage, keyboard interaction, motion, enlarged text and isolated Electron at 200% zoom. It also
recorded Workshop flows, item transfers, Market states, calculator independence and source-backed
evidence checks. These are dated results from the application version then under review, not a
fresh verification of the PoE2-only cleanup.

Known limits from that review still apply to its evidence: contrast samples were targeted computed
color checks, not a WCAG certification; captured viewport images were representative samples; and
strict calculation coverage remained incomplete. The separate Phase 3.4 item snapshot pin check
stopped before its measurements because the expected and actual hashes differed. The tracked data
and reference guard were unchanged at that time.

## Earlier migration record

The migration report recorded 145 passing Node tests on November 21, including 57 calculation
tests and 190 matching selected values across seven PoB Community 2.68.1 fixtures. That comparison
belongs to the retained historical reference evidence and is not part of current PoE2 calculations.

The archived migration browser checks covered the then-current Character, Crafting, Item library,
tree, Skills, Compendium and Settings screens. Their code and scripts were later retired. Preserve
those results as history only; follow the current [renderer guide](../renderer/README.md) and
[PoE2 QA record](POE2-QA.md) for present workflows.

### Paused tree suggestions

Normal builds omit the entire Tree intelligence panel, including snapshot comparison.
Run `node scripts/test-poe2-tree-wheel.mjs` against the normal build to check the map and allocation.
For historical checks that require the path optimizer (tree deferred data and item demand),
build in `renderer/` with `pnpm exec vite build --mode tree-intelligence-qa`.
Restore the normal bundle with `pnpm build` before committing.
