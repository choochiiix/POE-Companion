# Next-task guide

## December 23, 2026 · Desktop branch review

Use the [walkthrough](INNOVATION-LAB.md) and [QA scope](POE2-QA.md) when reviewing
[PR #29](https://github.com/choochiiix/POE-Companion/pull/29). Check complex imported
characters, restricted links, storage conflicts and keyboard navigation across split panes.
The review can use an isolated browser profile without changing existing 4317 saves. The
remaining calculation work below has the same evidence requirements.

## December 22, 2026 · Remaining calculation work

The owner’s target of at most 100 unresolved source groups has been met. Start with the [44 documented cases](../calculation-engine/poe2/validation/PHASE34-REMAINING.md). Pick a case with a reproducible observation and follow its inventory ID to the exact levels and source tuple. The 23 hit-only groups need evidence of repeat timing, state changes, costs or target behavior before enabling DPS. Fifteen further cases have uncertain units, virtual hits or flags. Six depend on the parked reservation work.

Keep the [scenario scope](../calculation-engine/poe2/validation/PHASE34-CONTINUATION.md) explicit. To promote a formula to an automatic build metric, establish its actor and dependencies, implement the ordered interaction, then test changes on previously unseen builds and a negative control. Preserve prior eligible profiles and the Phase 4 boundary. Rebuild the renderer and run both strict verifiers in sequence.

The owner has parked further Spirit research. Retain the existing unknowns, eligibility checks and [recorded experiments](PHASE33-SPIRIT-SOURCE-EVIDENCE.md) while advancing independent mechanics.

## Earlier priority — Phase 3.3 closure

The [project roadmap](../../POE2-PROJECT-ROADMAP.md) tracks completed and planned phases. PR #7 is merged (`e0eda95`), and PR #8 (`f434417`) retains 50 qualifying active DPS gems, 101 support identities and four passing mandatory gates. Its strict verifier exits 1 due to 2,483 unresolved skill/support source-family groups and 680 Spirit cost rows across 17 grants.

The next implementation task is to resolve those two blockers through bulk interpretation of mechanically equivalent ordinary modifiers, source-backed deferred classifications and authoritative reservation data. Preserve current legal coverage, canonical evaluation, offline independence and existing source provenance. Finish with `npm run poe2:verify-phase33 -- --require-complete` exiting 0 and all five gates passing. The [final blocker prompt](../../POE2-PHASE3.3-LAST-TWO-GATES-PROMPT.md) describes the work. General Phase 4 optimization follows only after readiness is verified.

## Historical next-task notes

See the [Build Intelligence coverage record](BUILD-INTELLIGENCE.md). Production PoE2 calculations must remain in the Companion TypeScript engine. The captured-reference TypeScript report now identifies the open work: 48 resource/resistance mismatches across ten fixtures, alongside 40 unavailable entries and 160 non-comparable offence/reference fields. The next bounded calculation task should trace those mismatches to class/level baseline resources and ordinary item contributions, then change only mechanics backed by sources and focused tests. PoB mapping is a file-interchange task, never a calculation dependency. Retain working-save isolation and rerun the isolated lab workflow after changes.

December 18, 2026. Phase 1.5 restored the TypeScript-only production calculation boundary. Review the local diff with the owner before pushing. [PoE2 guide](POE2.md) · [QA record](POE2-QA.md)

Other open PoE2 work includes broader requirement checks, milestone intervals and inventory hints for guidance export, verified modifier weights, level-dependent quality gains, and wider recipe/mechanic coverage. For the 81 reference-only currencies and missing essence pairings, check the [workshop coverage](POE2-CRAFTING.md) before adding rules. Include eligible and rejected targets, undo and seeded replay in regression coverage.

## On the next request

1. Read the project [README](../README.md) and [current handoff](HANDOFF.md); inspect `git status` and preserve all existing edits.
2. Identify the affected React screen, shared component, domain model, save key, and data/source boundaries before editing.
3. Prefer shared components for changes that should apply across screens. Use `lucide-react` via `renderer/src/components/ui/icons.ts` for all future generic UI icons.
4. Keep the UI compact and calm. Avoid blocky layouts and forceful motion. Respect reduced motion, accessibility, small viewports, and the local-only runtime.
5. Preserve saved-data keys/formats, engines, datasets, artwork, provenance, and licenses unless the user explicitly requests a change.
6. Update `renderer/dist/` with a production build when changing the React source. Do not commit, push, or reset user data unless asked.

Ask for clarification only when the user's requested behavior cannot be inferred safely from the app or prior directions. Do not invent a major task from this handoff.

## Recorded checks and known limits

The results in this section are a December 18 baseline, not fresh validation of the PoE2-only
cleanup.

- Renderer typecheck/build: run from `renderer/` (`pnpm typecheck`, `pnpm build`).
- Current React browser checks: `scripts/test-react-*.mjs`.
- Latest recorded full app Node regression: 203 passing tests on December 18, including production-boundary guards. Renderer source tests and PoE2 browser checks also passed. See the [PoE2 validation guide](../calculation-engine/poe2/validation/README.md).
- Isolated Edge checks covered PoE2 build flow, transfer/import, Build Intelligence, workspace layout at 1440/768/390px, item vault, item cards and offline requests. These are focused browser checks, not broad release acceptance.
- [React QA](REACT-QA.md) separates historical browser checks from later evidence. The original preservation baseline remains absent; do not claim broad release acceptance from targeted checks.
- Keep browser QA in isolated profiles/servers. Do not use tests that modify the user's live browser storage.
# Phase 2 continuation — completed December 18, 2026

Implemented and verified the Phase 2 PoB2 interchange continuation. Passive tree imports and exports preserve allocated generic attribute overrides, recognized variants and numeric mastery effect IDs when source-node associations validate. Imported tree budgets carry `unverified` provenance; passive, ascendancy and weapon-set budget controls mark manual values explicitly, and budget-based legality recommendations stay paused until a user supplies a budget. Do not infer quest rewards or claim an imported tree is legal.

The source-associated merge preserves active edits plus inactive specs, skill/item/configuration sets and notes, remapping referenced item IDs including jewel references. It rejects ambiguous duplicate/missing item IDs and does not resurrect deleted active items. Safe unknown attributes and extension elements remain on their associated source records; unsupported fields stay inert and reported. Equipment parsing retains raw properties, quality and socket references; exact Rare Editor recovery requires unique local affix matches, supported quality/socket/lock semantics and normal design validation. Unequipped references can be explicitly batch-saved atomically. Encounter presets use a separate bounded v1 key; recognized penalty/resistance inputs can be applied, while other imported inputs remain inert references. GGG guidance export carries canonical tree/skill edits when saved and preserves unrelated source-plan metadata.

Historical Phase 2 verification recorded 203 app regression tests, 102 renderer unit tests, app and renderer TypeScript checks and a production Vite build. The semantic roundtrip covered item edit/Vault isolation, weapon sets, skill/support edits, tree budget and choice, deletion/no resurrection, safe unknown fields, encounter preset save/apply/reference retention and XML/code reimport. Seven PoE2 Edge workflows passed. Captured PoE2 comparison reproduced 12/48/40/160 and its report remained unchanged. No PoB/Python/Lua runtime was run. Partial export and external-client acceptance remained unverified. See [PoE2 interchange limits](POE2-INTERCHANGE.md).

Deferred evidence-bound work: GGG `.build` inventory hints and level intervals are kept from original guidance only; canonical data has no verified mapping for generating new hints/intervals. PoB2 local/socket/affix annotations and missing mastery effect records remain inert references. Do not infer them. Broader formula parity is Phase 3, not an interchange acceptance target.
