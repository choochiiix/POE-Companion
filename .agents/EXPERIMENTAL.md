# Experimental

Start with a question, the baseline behavior and a measurable reason to adopt the change.
Use the smallest experiment that can answer it.

| Task | Where to start |
| --- | --- |
| Interaction or layout concept | A dedicated folder in `prototypes/`. Compare with the affected screen in `renderer/src/features/poe2/`. |
| Search performance | `scripts/poe2-discovery-performance.mjs` for timings, `scripts/poe2-discovery-benchmarks.mjs` for result quality |
| Formula or mechanic hypothesis | One matching case in `calculation-engine/test/` or `crafting-engine/test/` and the relevant rule |
| New source or catalog idea | The specific generator in `scripts/` and a small disposable input fixture |

Keep experiments isolated from production imports, bundles, live saves, databases and
pinned source or reference files. Use [isolated QA](CHECKS.md#local-runtime). For Discover,
`npm run poe2:discovery:performance` measures timings and `npm run poe2:discovery:benchmarks -- --check`
checks existing examples. Keep measurements separate from correctness evidence.

Compare the same inputs and environment. Record the base revision, reproduction steps,
results, failure cases and tradeoffs. Label estimates. Recommend adoption, revision or
rejection and name affected interfaces. Max and the owning production lead review adoption
separately. Production integration requires an explicit user request and the production team's checks.
