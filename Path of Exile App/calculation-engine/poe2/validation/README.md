# PoE2 calculation validation

This corpus separates analytical formula checks from external Path of Building comparisons. `report.json` records current fixture coverage and statuses; an analytical result is not an external parity pass. No whole-build PoB capture is claimed here.

The executable analytical fixture inputs live in `../reference-fixtures.ts` and are exercised by `calculation-engine/test/poe2-calculation.test.ts`. The existing external comparison script, `scripts/compare-poe2-defence.mjs`, covers defence primitives only. It does not establish build-wide parity or validate adapter assembly.

## Status meanings

- **analytical**: expected value is hand-derived from a formula implemented independently in TypeScript.
- **verified externally**: a separately captured reference output was compared with the recorded tolerance.
- **unverified**: no independent expected output was available; this is not a pass.

## Current coverage limits

The executable fixtures cover a physical armour hit, a capped fire resistance, and a mixed physical/fire attack with increased and more damage, attack speed, and critical chance. Whole-build fixtures for ungeared characters, equipped attacks, linked spells, persistent skills, and weapon set isolation remain unverified. Do not infer those results from synthetic formula cases. Reference target: PoE2 1.0.0 Hotfix 9; external comparison target: PoB2 v0.26.0. These labels identify the snapshots, not complete mechanical equivalence.

Run the focused suite from the application directory with `node --experimental-strip-types --test calculation-engine/test/poe2-calculation.test.ts`. Run defence reference checks with `node --experimental-strip-types scripts/compare-poe2-defence.mjs`. Keep new reference captures separate from analytical expectations and record input, versions, source/provenance, tolerance, observed value, and unsupported mechanics before marking a comparison verified.
