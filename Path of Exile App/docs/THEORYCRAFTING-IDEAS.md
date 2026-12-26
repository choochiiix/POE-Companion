# Discovery ideas and local catalog changes

Open **Theorycrafting → Discover** and choose **Find ideas** with an empty
question. Try a family filter or exclude a piece and run it again. **Cancel search** cancels
a running scan. Select a result to inspect the same clauses, conditions and trials
as a seeded search.

## Compare your own catalogs

In **Library → Catalog changes**, choose **Keep current catalog** to retain one
local baseline. This requires every source family. With a compatible later catalog, follow these steps.

1. Click **Compare records** to inspect additions, removals, mechanic edits and
   wording changes. Both revisions use the installed rules.
2. Select a saved idea or the current question and choose **Replay both**. The
   comparison shows changes in paths found within the search bounds. For a
   build-aware query, both runs use the current character. Recheck allocations,
   eligibility and socket costs in a fresh trial.
3. Replacing the original baseline requires a second confirmation. Cancel with
   **Keep earlier copy** to preserve it. A replay never updates a saved idea.

An empty store has no earlier snapshot. A denied or full store reports a
session-only copy. A changed or malformed prior record prevents silent replacement.
There is no remote history. The Edge comparison test changes only an isolated
local fixture, so its simulated changes do not appear in player results.

## Domain layer

The offline discovery helpers live in `calculation-engine/poe2/discovery/ideas.ts`,
`changes.ts` and `phrasing.ts`. They operate on the normalized catalog and indexed rules.
They do not load game data, perform network requests or treat names as mechanical evidence.

`findIdeas` considers entities that have indexed rules, prioritizes rule families that
change permissions or connect mechanics, limits the number of starting searches, and
diversifies the returned concepts across mechanic families. Every result still comes from
the ordinary bounded discovery search. Equivalent results are deduplicated by their
mechanical proof shape. The scan yields after each start and checks the caller's abort
signal between searches. Progress reports the cumulative visited-state count.

`compareCatalogs` requires both snapshots to contain the same source families. Explicitly
different game patches are incompatible. Distinct dataset revisions within the same source
families and game patch remain comparable. It reports absent history and incompatible
snapshots as separate states. Added and removed records are semantic changes. For edited
records it compares stable normalized mechanics and metadata, including grants and
selectability, socket target and definition evidence, skill timing and support rules, affix
pool evidence, and instillation recipe order. Emotion order is significant for instillation
recipes. Source references are kept for provenance and ignored when comparing mechanics.
Record revisions, clause IDs and original display wording are also ignored. Text punctuation
and spacing are normalized while decimal values and signs are preserved. `wording-only` is
reserved for presentation edits that preserve normalized mechanic content.
`affectedEntityIds` identifies records whose mechanics or availability changed.

`comparingCatalogs` is a cooperative generator that yields after each 64 record IDs.
`compareCatalogs` consumes that generator synchronously and keeps its simple call shape.
`compareReplay` accepts completed before/after reports for a saved query and classifies
proof changes without rerunning search. Socket-host placements remain part of the query
evidence, including the equipped set, host, socket positions and selected targets.

`replaySavedConcepts` builds isolated indexes for the prior and current snapshots, then
runs each saved `Query` against both. It compares proof shapes through `mechanismKey`, so
source naming, tiers, ordering, and catalog revision strings do not define a connection.
Each result identifies newly opened, broken, and retained connections. Inputs are never
mutated. If there is no earlier snapshot, it returns current results and a direct
`no-earlier-snapshot` status for the UI.

`findIdeas` filters single-source generic delivery and scaling matches, drops loop warnings,
and deduplicates equivalent concepts by their normalized proof mechanism. High-value
single-rule permissions, conversions, triggers and payoff rules remain eligible.
A drawback can start a search, but an unseeded recommendation must carry it
through to an answer. An ordinary passive with only a generic regeneration
rate stays in targeted recovery searches. For equivalent mechanisms the scan
retains the stronger ranked explanation. It shows each exact set of pieces
once, favors new outcomes and repeats a family only after the first pass.
It is covered with synthetic controls and the pinned local catalog in
`calculation-engine/test/discovery-ideas.test.ts`.
The real-catalog scan also verifies unrelated charge scaling and Fire-to-Lightning
conversion examples from their shared mapped mechanics. It does not use a patch feed or
query-specific production recipes.
