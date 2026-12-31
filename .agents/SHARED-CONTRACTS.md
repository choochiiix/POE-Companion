# Shared contracts

Use only the section affected by the change. Check the current producer, consumer and nearest
test before changing a boundary.

## Interfaces

Before parallel work, name the producer, consumers and one owner for each shared file or
generated output. Agree on identifiers, types, units, eligibility, missing values, errors and
save compatibility. Give both sides the same success and failure examples with expected results.
If the interface changes, alert consumers and revise their acceptance checks before continuing.

## Calculations

- For a wrong total, start at `renderer/src/features/poe2/evaluation.ts`. Check
  `calculations-adapter.ts` for input mapping, `calculation-engine/poe2/provider.ts` and
  `calculation-engine/poe2/engine.ts` for evaluation, or `calculation-engine/poe2/eligibility.ts`
  for whether the result applies. Preserve legality, weapon set, skill part and encounter context.
- PoB2 XML and codes are interchange data. Imported totals stay inert. Path of Building is
  an external development reference only. Adding a calculation provider, runtime, worker, API,
  sidecar, fallback or automatic selection requires an explicit owner change to the architecture.
- Preserve the difference between unavailable and zero. Show unresolved effects. A single hit
  cannot establish sustained DPS. Keep unverified previews out of recommendations.
  Preserve [validation evidence](../Path%20of%20Exile%20App/calculation-engine/poe2/validation/README.md)
  and [readiness criteria](../Path%20of%20Exile%20App/calculation-engine/poe2/validation/PHASE4-READINESS.md).
  Passing selected fixtures does not establish full game parity.

## Saves and transfers

- Start at `renderer/src/features/poe2/platform.ts` and `platform.test.ts` for the active build.
  Check the affected key in the [storage inventory](../Path%20of%20Exile%20App/docs/POE2-STORAGE-AUDIT.md).
  Preserve `poe-companion.poe2.build.v1`, JSON shapes, per-slice validation, the session-memory
  fallback when storage fails and the `poe-companion:build-change` event.
- Keep native builds, private archives and shareable guides distinct. Check an old save,
  invalid input and a round trip in an isolated profile when changing transfer behavior.
  `localhost` and alternate ports have separate storage. Crafting history lives in memory.

## Runtime and data

- `crafting-ui/server.mjs` serves the tracked `renderer/dist/` bundle, curated `renderer/public/poe2/`
  data and artwork, and `/api/market/`. Preserve loopback binding and narrow allowlists.
  `desktop/main.cjs` wraps the same server on Windows.
- Keep Market sync opt-in and cached data available offline. Validate API inputs and stored
  values. Keep SQLite files outside production source. Use fixtures and a temporary `POE_MARKET_DIR`.
- Find each output's generator in `scripts/` and its inputs before editing. Regenerate from
  source. Preserve IDs, pins, hashes, artwork, archives, provenance and licenses. Keep public
  PoE2 data alongside the bundle. Coordinate schema changes with renderer consumers.
