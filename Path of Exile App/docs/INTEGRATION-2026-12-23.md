# Small integration improvements — December 23, 2026

Base: `fbdf8c74` (PR #27). This is one bounded integration batch, not a new phase completion.

## What changed

- **Phase 6 — Theorycrafting handoff.** Selecting an existing skill previously recreated the
  group from a subset of fields. A seeded Fireball in Edge lost Controlled Destruction's
  explicit fourth socket, support level/quality/enabled/verified/stat-set metadata, and saved
  skill context when using Theorycrafting → Use in Skills. The shared handoff now preserves
  existing group fields, retains inactive weapon sets, and assigns a new recommended support
  to the first vacant socket without displacing its neighbours. Adding a support retains only
  own linked metadata, not inherited or stale metadata from an unlinked support. Full groups and
  the 100-group limit reject additions with a visible status. Experiment creation uses the
  same handoff on a separate Lab variant, not a write to the Working Character.
- **Phase 7 — Build Lab milestone level plan.** Comparing adjacent saved milestones now shows
  the planned level interval, warns if the target goes backwards in saved order, and compares
  each actual captured level to its own target (below, equal, above, unavailable). It does not
  modify captured snapshots, saved order, or target levels. This is a level-only observation,
  not a prediction of gear/gem/passive requirements, legality or subsequent modeled metrics.
- **Phase 8 — repeatable local integration preflight.** Run `npm run verify:integration` (or
  `node scripts/verify-integration.mjs`) in the app directory with both dependency sets
  installed, Microsoft Edge, and Playwright resolvable (optionally via `PLAYWRIGHT_MODULE`).
  The command typechecks both engines and renderer, builds the tracked production renderer,
  runs the full existing app/renderer test set and the named browser smoke scripts, and exits
  nonzero on failure. It creates isolated Market fixture data, clears inherited live Market
  contact/relay configuration and writes QA evidence to ignored validation or temporary
  directories. Independence browser QA now uses a fresh validation temp path instead of
  sharing a directory under dependencies. It does not install dependencies or publish artifacts.

## Regression strategy

- Skill handoff: exact full-group preservation, selected-group matching, inactive weapon set,
  first free socket with a legacy ordered link, new group, duplicate/full links, 100-group cap,
  and imported unknown support IDs resembling inherited object properties.
- Milestones: forward, equal and backward target intervals; below/equal/above/unknown captured
  values; malformed target/captured values; original selected snapshots and numeric comparison
  gates unchanged.
- Independent code and workflow review by the integration reviewers caught an inherited-key
  edge case in the new support metadata merge and a silent group-cap rejection. Both were
  addressed before final integration. The first integrated milestone checks also exposed
  stale test navigation: the current Character screen hides Build Lab until the player
  opens it. Both milestone browser scripts now open the panel explicitly, including on
  reload; the comparison workflow asserts real keyboard focus and activation. The existing
  save, numeric-gate and reorder assertions are retained.

## Verification

Final combined run of `node scripts/verify-integration.mjs` (Node 24.24.0, locally installed
lockfile-resolved TypeScript and Vite 7.3.8) exited **0**, with all 13 steps passing:

| Check | Result |
| --- | --- |
| Crafting, calculation and renderer typechecks | Pass |
| Production Vite build | Pass; tracked bundle regenerated |
| Full app and renderer regression set | 1,436 passed, 0 failed/skipped/cancelled |
| Workspace QA | Seven routes at 1440/768/390 px; reload, retired saves, denied storage and offline requests |
| Engine independence | Normal/preview endpoints 404; offline local calculations, no native or external request |
| Build flow | Data retry, crafting, item and skill handoffs, tree allocation/refund/undo and reload |
| Skill sockets | 1679/390 px; search, placement, reload and removal |
| Theorycrafting handoff | 1440/390 px; old socket 4, new support socket 1, exact metadata/reload, inactive set, Lab seed, 100-group no-op |
| Milestone comparisons | 1440/390 px; level plan, keyboard, gated metrics, exact storage, reload and snapshot copy |
| Milestone ordering | 1440/390 px; keyboard focus, stale writes, no eager data demand, duplicate and quota protection |
| Offline Market fixtures | 24 categories, converter, responsive widths, 159 loopback requests and 0 external |

The original `main` bundle also passed seven-route boot and cross-screen build flow before
changes. Vite reported its module-directive and large-chunk warnings; the workspace smoke
continued to report 17 missing currency artworks (also observed on baseline). Neither is a
new phase-completion or performance claim. Independent code and workflow reviewers inspected
the final source and revised test fixtures; both approved. `git diff --check` passed.

## Unchanged boundaries

No calculation rule, pinned source, dependency lockfile, save key/schema, migration, installer,
live Market connection, optimizer eligibility or Spirit-cost interpretation changes. Phase 3.4
remains blocked on the documented coverage gate and Phase 4 stays closed. The local preflight
is not a hosted CI workflow, strict phase verifier, fresh dependency installation, packaged
Electron test, full visual review or live Market verification. Run the broader release and
source-evidence checks separately when their scope requires them.
