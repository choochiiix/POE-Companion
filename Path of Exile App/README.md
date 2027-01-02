# POE Companion

POE Companion is a local-first Path of Exile 2 workspace for builds, crafting, passive trees,
skills, item reference and market tools. React 19 and TypeScript provide the interface; a
loopback Node server serves the built renderer, offline data, artwork and the Market API. Electron
wraps the same server and renderer on Windows.

## Run

Start in the `Path of Exile App` folder of your checkout. If you use multiple worktrees,
run `git worktree list` to see their paths and branches.

Use Node.js 22.18 or newer. From this directory, run `npm start` or open `Start Crafting.cmd`,
then visit **http://127.0.0.1:4317/**. The tracked `renderer/dist/` is the production UI. Keep
this origin for existing browser saves; localhost and other ports have separate storage. Crafting
history is session-only and clears on refresh.

### Desktop preview

Follow the [desktop workspace walkthrough](docs/INNOVATION-LAB.md) to create a build, stage a
support experiment, link sources in Notes and export a printable guide. **Build Studio** is the
starting screen. **Ctrl+Shift+J** captures a note, and Shift-clicking a section opens a second
pane. Build exports, notebooks, boards and Vault archives have separate transfer formats.

### Compare an item or follow a build

Use **Build Studio → New build** to create a level-one plan, import a character or compare a guide.
Open **Item library → Paste item** and paste complete English item text. **Swap preview** shows
what changes in the selected slot. Use **Edit goals & penalty** to adjust your targets. For
items that fit multiple slots, **Compare all slots** shows the result for each destination.
Save an exact plan, try it on a separate build or send the
missing roll to Crafting. The same checks are available from the Item Vault and Build Doctor.
Use **Settings → Workspace backup** for a private transfer between profiles.

See [player decisions](docs/PLAYER-DECISIONS.md) for worked examples, evidence limits and
[workspace backup and recovery](docs/WORKSPACE-ARCHIVE.md) for restore behavior.

### Finding details in the workspace

Use **Search** or **Ctrl+K** (**⌘K** on Mac) to find a tool, build or game record. Use the
arrow keys to review results and **Enter** to open one. Open the portrait in the top bar to
switch builds. Each entry pairs the build name with its level, class and chosen ascendancy
when those details are available. Press **Escape** to close the list without switching.
On phones, swipe the section row or open **All sections**. Tap the current section to return
to the top.

On wider screens, **Split** opens a related tool. Pick a different tool in either pane, swap
the panes, or click the ratio to restore equal widths. **Workspace layouts** saves the pairing
and divider position.

- **Build Studio → Overview** brings the active character, its snapshot and **My builds**
  together. In **Build readiness**, expand a stat to inspect the calculation or find out
  which inputs are missing. **Planning** opens Remix, Compare, Projection, Progression and Guide.
  The menu shows the selected tool while you use it.
- **Character → Equipment** opens with your active weapon set. Select a filled slot to
  inspect its rolls or an empty slot to choose an item. Choose **Cold** under **Bonuses
  from gear** to find each contributing piece. Press **Escape** to return. **Compare**
  checks a pasted or saved alternative. **Card & actions** includes saving and removal.
  Switch to **Cards** for the full outfit. **Edit profile** changes your character details.
- **Character → Calculations** shows values and status together. Expand a value with a
  chevron or a warning to inspect its sources and limits. **Encounter settings** groups
  the campaign penalty, saved presets, hit chance and conditional effects.
- **Item library → Tools** opens the Rare editor, Item vault and scouting tools.
  Use **Filters** to narrow the catalog and **Sort & view** to change its layout.
- **Skill tree** keeps the main wheel in the center. Press **/** to search, **Enter** to
  step through matches and **Escape** to close the results. **Tree options** shows the
  allowance from levels alongside the planning budgets. **More** contains import, export
  and clear actions. Select an Ascendancy portrait to inspect its tree without changing
  your class. Use **Fit** to return
  to the overview and **Focus ascendancy** to find your chosen branch.
- **Skills → Gem tools** opens gem progression, Link studio for active skills and
  the option to add the selected gem to Notes.
- **[Theorycrafting → Discover](docs/THEORYCRAFTING.md)** starts from an item, a skill
  or an outcome. Try Voltaxic Rift to see how a quiver can let Chaos hits build Freeze
  and Electrocute. Check the supporting clauses and missing conditions before trying
  a change. Save the concept separately from the character.
- **Theorycrafting → Sandbox** opens by default. Start with any skill or unique,
  then open **Explore** to try links or shortlist passives and uniques. Switch to
  **Current build** to check equipment, level and passive routes before saving a variant.
- **Crafting Workshop** shows the current item beside the selected action. Review cost and
  risk before **Apply**, then check changed rolls and removed modifiers on the item. Use
  **History** to review steps and materials. **New item** opens setup. **Experiments**
  contains Simulation lab, Recipes and Branch bench. Use **Item tools** for the modifier
  pool or to clear a session. **Full item card** opens the detailed game view.
- **Canvas → New board** starts a blank board, maps the active build or opens Wild Draft.
  Select a card for its full effects and use **View** to follow a connection.
  In **Notes**, open **References** or select a link to inspect it.
- **Settings** opens on **Appearance**. Choose Carbon for charcoal panels with mint
  controls or Ink for near-black panels with violet accents. Emberforge and Orchid
  Nocturne are also available. If custom colors are active,
  **Restore original theme** suspends them and retains the saved palette. **Display**
  contains text and density controls. **Build transfer** handles individual builds.
- **Settings → Developer panel** checks for local UI changes and can reload the app.
  Save work before reloading. Crafting history is held in memory.
- Choose **Go online** in the top toolbar to start price updates across the app. In
  **Item library → Uniques**, select an item to see its poe.ninja price, league, listing
  count and age. Change the league in **Market**. Use **Compare** to read the latest
  prices alongside the chart and **Converter** to calculate a total in another currency.
  Cached estimates remain available offline. Missing price changes appear separately from zero.

### PoE2 calculations

The [project roadmap](../POE2-PROJECT-ROADMAP.md) tracks all phases and the current completion
decision. Phase 3.4 is in progress and Phase 4 remains closed. See the
[current validation review](calculation-engine/poe2/validation/PHASE34-FINAL-REVIEW.md) and
[Phase 4 readiness contract](calculation-engine/poe2/validation/PHASE4-READINESS.md).

Production calculations use the independent TypeScript engine in `calculation-engine/poe2/`.
Character, comparisons, Combat, Build Lab, item previews and Build Doctor share this calculation
path. The engine reports unsupported effects and leaves values unavailable when required inputs
are missing; it does not claim full game parity. Normal startup, previews and Electron do not
require or launch Path of Building, Python, Lua or network access.

The [PoB2 import guide](docs/POE2.md#import-a-pob2-build) covers local XML and compressed
codes, partial recovery, reimport conflicts and encounter settings. See the
[import roadmap](../POE2-IMPORT-OVERHAUL.md) for verified examples and open mechanics.
Imported totals remain read-only. The pinned PoB2 v0.26.0 fixture corpus is an external development
reference only; compare captured values with `npm run poe2:compare-reference`. An optional,
explicit capture command is documented in [calculation validation](calculation-engine/poe2/validation/README.md);
it requires a separately staged, hash-verified reference environment and is not part of app
setup, build or normal use.

## Develop and verify

Install dependencies with `pnpm install --frozen-lockfile` in this directory and separately in
`renderer/`; each has its own lockfile.

| Directory | Command | Purpose |
| --- | --- | --- |
| App | `npm run typecheck` | Check engine and app TypeScript projects |
| App | `npm test` | Run the app Node regression suite |
| App | `npm run test:calculations` | Run calculation engine tests |
| App | `npm run preflight` | Check pinned manifests, types, regressions including desktop, Discover and independence |
| App | `npm run poe2:decisions` | Exercise the built UI at desktop and narrow widths with isolated fixtures |
| App | `npm run desktop:decisions -- --exe "<path>"` | Measure and verify two clean profiles of an unpacked Windows build |
| App | `npm run verify:integration` | Types, fresh production build, regressions and isolated browser smoke |
| App | `npm run poe2:discovery:audit -- --check` | Verify catalog coverage, provenance and rule drift |
| App | `npm run poe2:discovery:benchmarks -- --check` | Replay retrieval, rejected routes and isolated plans |
| App | `npm run poe2:discovery:performance` | Measure cold indexing, warm searches and cancellation |
| App | `npm run poe2:discovery:qa` | Run the full isolated Edge workflow on the built renderer |
| App | `npm run poe2:compare-reference` | Compare with captured PoB2 values |
| App | `npm run poe2:check-independence` | Check production paths and removed endpoints |
| App | `node renderer/server.mjs` | Built preview plus data/artwork on port 4321 |
| `renderer/` | `pnpm dev` | Vite on port 4320; start the 4321 server first for proxies |
| `renderer/` | `pnpm typecheck` / `pnpm build` | Check types / check types and rebuild tracked `dist/` |
| App | `node scripts/test-react-design-qa.mjs` | Capture the PoE2 interface across isolated browser fixtures |
| App | `pnpm desktop:dev` | Launch Electron |

React browser checks live in `scripts/test-react-*.mjs`; use isolated storage and ports. See the
[renderer guide](renderer/README.md) for preview details. Installer builds (`pnpm desktop:dist`),
commits, pushes, tags and publishing require explicit authorization.

For a small integration PR, run `npm run verify:integration` (or
`node scripts/verify-integration.mjs`) from the app directory in an isolated checkout with
both dependency sets installed and Microsoft Edge plus a resolvable Playwright module. It
rebuilds the tracked renderer, fails on the first failing check, and isolates Market QA data
under ignored `.validation/` or the fixture test's own temporary directory; no live feeds
or installer builds are requested. This is a local preflight, not a substitute for strict
calculation coverage or release checks. See
[the integration record](docs/INTEGRATION-2026-12-23.md).

Integration also checks the [catalog](docs/THEORYCRAFTING-CATALOG.md),
[benchmarks](docs/THEORYCRAFTING-BENCHMARKS.md) and a two-layout Discover smoke
test. Run the full discovery QA command for the eight theme and viewport
combinations, recovery, advice, catalog replay and the longer player journey.
See [dated evidence and limits](docs/THEORYCRAFTING-QA.md).

## Current evidence and limits

The December 22 calculation review records 44 open skill/support source groups and 680 Spirit
cost rows without verified dispositions. Phase 4 remains closed. These are recorded results, not
a fresh run. See the [current review](calculation-engine/poe2/validation/PHASE34-FINAL-REVIEW.md)
and [remaining cases](calculation-engine/poe2/validation/PHASE34-REMAINING.md).

The original React migration preservation baseline is missing; that historical SHA-256 comparison
remains unverified. See [QA evidence](docs/REACT-QA.md) for dated results and release boundaries.

## Guides and ownership

Start with [START-HERE](START-HERE.md), the [current handoff](docs/HANDOFF.md),
[PoE2 guide](docs/POE2.md), [file organization](docs/FILE-ORGANIZATION.md),
[UI standard](docs/UI-STANDARDIZATION.md) and [next-task guide](docs/NEXT-TASK.md). Pure mechanics
belong in `crafting-engine/` and `calculation-engine/`; retained domain adapters live in
`crafting-ui/`. Preserve saved keys/formats, offline behavior, source hashes, artwork, archives and
licenses. Historical design, migration and calculation records are labeled by date and describe
earlier implementations.
