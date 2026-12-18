# Next-task guide

See the [Build Intelligence coverage record](BUILD-INTELLIGENCE.md). Production PoE2 calculations must remain in the Companion TypeScript engine. The captured-reference TypeScript report now identifies the open work: 48 resource/resistance mismatches across ten fixtures, alongside 40 unavailable entries and 160 non-comparable offence/reference fields. The next bounded calculation task should trace those mismatches to class/level baseline resources and ordinary item contributions, then change only mechanics backed by sources and focused tests. PoB mapping is a file-interchange task, never a calculation dependency. Retain working-save isolation and rerun the isolated lab workflow after changes.

December 18, 2026. Phase 1.5 restored the TypeScript-only production calculation boundary and rebuilt the dual-game renderer. Review the local diff with the owner before pushing. [PoE2 guide](POE2.md) · [QA record](POE2-QA.md)

Other open PoE2 work includes broader requirement checks, milestone intervals and inventory hints for guidance export, verified modifier weights, level-dependent quality gains, and wider recipe/mechanic coverage. For the 81 reference-only currencies and missing essence pairings, check the [workshop coverage](POE2-CRAFTING.md) before adding rules. Include eligible and rejected targets, undo and seeded replay in regression coverage.

## On the next request

1. Read the project [README](../README.md) and [current handoff](HANDOFF.md); inspect `git status` and preserve all existing edits.
2. Identify the affected React screen, shared component, domain model, save key, and data/source boundaries before editing.
3. Prefer shared components for changes that should apply across screens. Use `lucide-react` via `renderer/src/components/ui/icons.ts` for all future generic UI icons.
4. Keep the UI compact and calm. Avoid blocky layouts and forceful motion. Respect reduced motion, accessibility, small viewports, and the local-only runtime.
5. Preserve saved-data keys/formats, engines, datasets, artwork, provenance, and licenses unless the user explicitly requests a change.
6. Update `renderer/dist/` with a production build when changing the React source. Do not commit, push, or reset user data unless asked.

Ask for clarification only when the user's requested behavior cannot be inferred safely from the app or prior directions. Do not invent a major task from this handoff.

## Current checks and known limits

- Renderer typecheck/build: run from `renderer/` (`pnpm typecheck`, `pnpm build`).
- Current React browser checks: `scripts/test-react-*.mjs`.
- Latest full app Node regression: 203 passing tests on December 18, including the new production-boundary guards. All renderer source tests passed, including the isolated skills browser workflow. The seven-fixture PoE1 release comparison passed 190/190 checks; PoE2 analytical defence comparison passed 11/11. See [PoB comparison evidence](../calculation-engine/reference/v2.68.1/README.md) and [PoE2 validation](../calculation-engine/poe2/validation/README.md).
- Isolated Edge checks passed for PoE2 build flow, transfer/import, Build Intelligence, seven-route workspace layout at 1440/768/390px, item vault, item cards, PoE1 storage and PoE1 crafting. These are focused browser checks, not broad release acceptance.
- [React QA](REACT-QA.md) separates historical browser checks from later evidence. The original preservation baseline remains absent; do not claim broad release acceptance from targeted checks.
- Keep browser QA in isolated profiles/servers. Do not use tests that modify the user's live browser storage.
