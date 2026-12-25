# POE Companion · Carbon and Ink desktop redesign

## Assignment

Implement the complete redesign in the current POE Companion checkout in one coordinated delivery. You own the production React UI, integration, regression fixes, verification, documentation and rebuilt renderer. Work through the steps below without waiting for separate design approvals. An audit, a plan, a prototype, a theme switcher, a new shell or one polished screen is an intermediate result. Keep working until the completion checks at the end have evidence.

The owner chose the **Carbon** and **Ink** desktop browser mockups. Ship **Carbon as the default** and **Ink as an equally complete selectable alternative**. Use one layout and component system across PoE1 and PoE2. Replace the Aurora and frosted-glass presentation with solid surfaces, compact controls, clear typography and predictable alignment. Aim for a desktop application used for hours to inspect builds, items and numbers. Keep the existing game artwork and mechanics.

## 1. Open the approved references before editing

Use the files next to this brief in the handoff package. On the owner's PC the originals are in `C:/Users/wshan/.codex/visualizations/2026/12/19/01a28be2-e4d8-7900-b857-51223dcd3e10/Workshop-designs/`. If this brief is the only attachment, the measurements, colors and screen requirements below are sufficient to proceed. State which references you could open.

| File | What to use |
| --- | --- |
| [Carbon at 1440 × 900](C:/Users/wshan/.codex/visualizations/2026/12/19/01a28be2-e4d8-7900-b857-51223dcd3e10/Workshop-designs/Carbon-1440.png) | Primary design target for the shell, hierarchy, spacing, workshop and controls |
| [Ink at 1440 × 900](C:/Users/wshan/.codex/visualizations/2026/12/19/01a28be2-e4d8-7900-b857-51223dcd3e10/Workshop-designs/Ink-1440.png) | Blue-black surfaces, joined panes, numerical styling and stronger separators |
| [Laptop](C:/Users/wshan/.codex/visualizations/2026/12/19/01a28be2-e4d8-7900-b857-51223dcd3e10/Workshop-designs/Carbon-1366.png) · [Small desktop](C:/Users/wshan/.codex/visualizations/2026/12/19/01a28be2-e4d8-7900-b857-51223dcd3e10/Workshop-designs/Carbon-1280.png) · [Full HD](C:/Users/wshan/.codex/visualizations/2026/12/19/01a28be2-e4d8-7900-b857-51223dcd3e10/Workshop-designs/Carbon-1920.png) | Density and height adaptations |
| [Interactive study](C:/Users/wshan/.codex/visualizations/2026/12/19/01a28be2-e4d8-7900-b857-51223dcd3e10/Workshop-designs/Workshop.html) · [Reference CSS](C:/Users/wshan/.codex/visualizations/2026/12/19/01a28be2-e4d8-7900-b857-51223dcd3e10/Workshop-designs/desk.css) | Inspect the HTML in a browser at 100% zoom. Keys 1 and 2 switch the study. Inspect computed dimensions and colors. |

The PNGs use a 2× pixel ratio. A 2880 × 1800 file represents a **1440 × 900 CSS pixel viewport**. Never double the CSS sizes. Compare at matching viewport and scale.

Only Carbon and Ink are approved. Ignore the third demo theme, the mockup-only footer selector and number shortcuts, fabricated session entries and static placeholders. Do not use the earlier generated concepts called Graphite, Warm Paper or Precision. Use real React controls, actual game data, local icons and current accessible workflows. Never mount the study, copy its base64 assets, ship a screenshot as UI or paste its global CSS into the application. Resolve any conflict in favor of preserving real functionality while following the new visual direction.

## 2. Establish scope and protect the checkout

- Read the applicable `AGENTS.md` files and current app README, `START-HERE.md`, `docs/HANDOFF.md`, `docs/FILE-ORGANIZATION.md`, `docs/UI-STANDARDIZATION.md`, `renderer/README.md` and relevant QA notes. Paths below are relative to `Path of Exile App/` unless specified. Follow the repository's current toolchain and agent rules. Keep one owner for shared styles, the shell and final integration.
- Run `git status --short`, inspect staged and unstaged diffs and untracked work, and record a baseline. Work from the actual checkout. At drafting time Market 1.0/1.1 existed locally with tracked and untracked changes beyond the last merge. Preserve those changes, including route registration, icons, discovery, server, tests and docs. Do not reset, stash, clean, switch branches, discard or overwrite another task's edits. Coordinate any active writer before rebuilding shared outputs. If Market genuinely does not exist in this checkout, complete the available surfaces, disclose the missing area and do not manufacture a Market backend or claim it was verified.
- Inventory routes from `renderer/src/App.tsx` and `renderer/src/features/poe2/Workspace.tsx`. Include lazy-loaded and previously visited views, dialogs, drawers, menus, tooltips, charts, canvas annotations, empty states, error boundaries and settings. Inspect actual imports and CSS order. Search for glass wrappers, Aurora, inline styles, fixed font sizes, hard-coded colors, gradients, backdrop filters, old shadows and generated selectors. Record the initial results in a short working checklist and proceed immediately to code.
- Capture the current Character, Workshop, Market if present, representative overlays and narrow states using isolated test data. Prefer the same seeded fixture, browser, font, viewport and preferences before and after. Check whether the tracked bundle matches current source. Keep baseline failures separate from introduced failures.
- Keep `127.0.0.1:4317`, route hashes, URL aliases, save formats, per-game session restoration, storage fallback, mounted route state, build handoffs and offline behavior. Use isolated QA origins, profiles and fixture databases. Never operate on personal saves, reset preferences or change live market data.
- No mechanical, economic or build-evaluation changes. Preserve independent TypeScript calculations, visible unsupported states, deterministic crafting and RNG restoration, item legality, worker behavior, PoB interchange and the ban on runtime PoB calculation. Preserve source hashes, licenses and local art. No remote fonts, CDN assets, new telemetry, paid services or external calls for the redesign. No commit, push, PR, installer, publishing or release unless separately requested.

## 3. Implement one visual system

Trace `renderer/src/main.tsx`, `renderer/src/styles/{index,workspace,games,icons,spring-dropdown}.css`, `crafting-ui/styles/tokens.css`, Tailwind mappings, feature CSS and the generated Character palette. Build a small semantic token layer with shared dimensions and two root palettes. Alias existing variables where appropriate. Scope feature rules to their owners. Use CSS custom properties for theme differences and design roles for states. Keep the cascade understandable without a final blanket override, widespread `!important`, global scaling, browser zoom tricks or per-route theme forks.

### Palette targets

| Role | Carbon | Ink |
| --- | --- | --- |
| Workspace | `#111314` | `#0E1420` |
| Navigation | `#151719` | `#101827` |
| Panel | `#191C1F` | `#151F30` |
| Raised control or header | `#212529` | `#1F2C42` |
| Border | `#33373B` | `#32425A` |
| Subtle divider | `#2A2E31` | `#253249` |
| Primary text | `#EDEDEC` | `#EEF2FF` |
| Secondary text | `#C3C8CB` | `#C1CFE3` |
| Muted text | `#9BA4AA` | `#9AAEC9` |
| Accent and focus | `#79D4BE` | `#86B4FF` |
| Selected surface | `#1D3532` | `#223858` |
| Text on primary action | `#101F1B` | `#07162A` |
| Rare and warm emphasis | `#E1BB7B` | `#F5C788` |
| Prefix | `#89BDE8` | `#6DD7CF` |
| Suffix | `#C6A2EA` | `#F3A7BC` |

- Carbon uses discrete matte panels with 1px edges, 6px corners and 12px gutters. Ink uses connected square panes with single shared separators, raised title strips, 2px control corners, thin prefix/suffix markers and restrained monospace figures. Both keep the same navigation, content order and actions. Keep the artwork well clean and quiet.
- Add semantic colors for danger, warning, success, unavailable, selected, focus, gains/losses, chart series and existing rarity, gem and damage types. Check computed colors on actual backgrounds. Where a reference edge or muted color is too subtle for a necessary control or text, improve contrast locally. Aim for WCAG AA, 4.5:1 for normal text and 3:1 for large text and necessary control or focus distinctions. Pair color with labels, marks, shape or signs.
- Remove decorative backdrops from all active UI. Stop mounting `LiquidGlassLayer` and `GlassSurface` for app chrome, including dialogs, panels, Character, gear editor, defence, Skills and Tree. Remove the inline Aurora shell background and runtime palette effects. Inspect pseudo-elements and portal layers. Retire unused imports and render work. Preserve repository-owned historical assets and provenance. Leave gameplay art, passive tree backgrounds, data charts and functional modal scrims intact. Never hand-edit generated CSS. If generator-owned outputs must change, change their source and regenerate.
- No aurora gradients, frosted translucency, simulated lens filters, glowing frames, giant marketing headings, giant icon cards, pill-shaped labels everywhere or nested card grids. Reserve subtle shadows for floating overlays. Keep the visual emphasis on the selected record, relevant numbers and the immediate action.

### Default desktop geometry in CSS pixels

| Element | Target at 1440 × 900 with standard preferences |
| --- | --- |
| Type | Segoe UI or existing local equivalent, 13px body, 12px metadata, 14px semibold panel titles, 20–21px page/item title, 10.5–11px only for short nonessential labels |
| Numbers | Tabular figures, right-aligned columns, stable signs and units. Ink may use Consolas for numeric cells |
| Shell | 184px expanded rail, about 56–60px collapsed, 20px horizontal page inset, 45px utility bar, 34px navigation rows |
| Controls | 28–32px standard height, 33–34px main action, 14–16px line icons, 4px Carbon corners, 1px borders |
| Content | 12–16px panel padding, 6–10px related gaps, 12px separation between Carbon panes, 34–41px panel headings |
| Art | 22–28px list artwork, 40–48px selected reagent, about 94 × 61px equipped item well, contained proportions |
| Data | 32–40px single rows, 43–55px two-line rows at laptop and standard desktop sizes, compact 24–28px group strips |

Use scalable typography and responsive layout. Honor existing large text, custom fonts, compact density and reduced motion. Keep adequate targets for pointer and keyboard users, enlarge touch targets where needed and preserve visible focus. Do not shrink the entire app to satisfy a screenshot.

## 4. Wire appearance and shared controls

1. Integrate with `renderer/src/adapters/appearance.ts`, `adapters/aurora.ts`, the storage adapter, Settings and `crafting-ui/features/settings/`. Make Carbon and Ink a clear, immediately effective choice under Settings → Appearance, with accurate small previews. Share the choice across games and apply it on the document root before the first visible frame, including portals, lazy-loaded routes and browser top-layer menus. Update native dark controls, scrollbars, SVG, charts and canvas UI where applicable.
2. Preserve existing validated settings, theme presets, custom colors, font choices, density, text size, motion and scoped resets. Use a distinct validated appearance preference such as `poe-companion.interface.v1` with values `carbon` and `ink`. Keep old saves intact. Carbon is the new base when absent or invalid. Make saved palette overrides explicit and reversible so users can return to either exact reference palette without erasing custom colors. Respect existing custom choices on upgrade. Resolve legacy controller inline variables deterministically. Verify selection in either order, reload, same-tab and cross-tab updates, malformed values and denied storage with a visible session-only warning. Leave the old Aurora key untouched and retire the obsolete background picker and descriptions. No automatic save migration.
3. Refactor shared primitives in `renderer/src/components/ui/`, including Button, Panel, Input, Select, SpringSelect, dialogs, disclosures, Plan Switch, tables, checkboxes, segmented controls and contextual help. Reuse the existing icon barrel and local Artwork component. Preserve accessible names and native selection events, keyboard search, focus return, scroll locking, nested Escape order, outside dismissal and reduced motion. Handle loading, dirty, selected, focus, disabled with reason, destructive, empty, stale, partial and error states. Keep warnings near affected actions.
4. Keep the game selector usable in expanded and collapsed states. Preserve actual navigation order and availability, active indicators, saved collapse state, discovery shortcut, active-build selector, settings dialog, save warnings and skip link. Compact the build selector into a utility row where possible. Avoid duplicate global and screen headers. Retain `#catalog`, `?screen=`, last-route behavior, React Activity, visited-page caching, `workspace:change`, `build:change` and `poe-companion:build-change` where used. Switching theme, route or game must not reset in-memory edits or duplicate active listeners.

## 5. Complete the production Workshop first, then carry the system through every surface

Work on the real PoE2 `Crafting.tsx`, `CurrencyPicker.tsx`, `Workshop*.tsx`, `WellOfSouls.tsx`, item views, sockets and owning styles. Establish fidelity here, verify it, then continue through the entire route matrix in this same task.

### Workshop reference scene

Recreate the app's existing seeded Rare Rawhide Belt session, item level 85, seed 42, Abyss → Preserved Collarbone, using actual app controls and pinned data. Use this for visual comparison only. If current rules give different results or the selection is ineligible, display the true result, document the difference and exercise a legal case as well. Never add special-case fixture rendering.

- **Header.** Keep target, base search, class, base, item level, rarity, seed and session creation in one compact row when space permits. Place real session tabs, fork, undo, redo, pool, history, recipes and compare together. Keep paste/import, vault, equipment and session notices accessible.
- **Three panes.** At 1440 × 900, target approximately 25.5% library, 46% item, 28.5% inspector after the sidebar and gaps. Give the center priority. At standard settings the main action, all attributes of the reference item, modifier headers and bottom item actions should be visible without page scrolling. Allow long lists to scroll within clearly bounded regions. Do not clip or conceal data to force a fit.
- **Library.** Retain search, recent, all current category shortcuts with authentic icons, tier filters, usable-only filtering, counts, eligibility and accessible reasons. Use the reference 4 × 3 arrangement for today's 12 categories. Derive categories and choices from existing data. Design for long names and missing icons. Keep all actual options including those omitted in the study.
- **Current item.** Use a compact illustration, rarity, base or unique name, properties, level and relevant capacities. Put implicit, prefix and suffix groups in one scannable table with counts, filled and open slots, effect, affix name, actual roll, range, band or tier and required level where supported. Use existing label and display functions. Handle multiline, hybrid, negative, fixed and unknown rolls without fabricated precision. Show range position only for a known meaningful interval. Preserve full game-style inspection through an accessible details view, including variants, provenance, corruption, sockets, augments, special modifiers, unresolved data and comparisons. Avoid two competing full-size copies of the same information. Retain pin, save, edit, vault, preview and equip destinations.
- **Inspector.** Show actual art, action name, operation, readiness or blocking reason, target, input quantity, consequences and one clear primary action. Preserve conditional targets, applicable Omens and their descriptions, arming, source evidence, uncertainty warnings and spending. Preserve every alternate layout including multi-input benches, recombination, instilling, runeforging, socket operations, previews and pending Well choices. Keep legal option counts driven by the engine. Do not present estimates as known odds or invent currency prices.
- **Secondary workflows.** Finish every dialog and result state including multi-session history, modifier pool, recipes, forks, odds, comparison and complex errors. Verify a valid craft, undo, redo, replay, an invalid action and a complete desecration and reveal flow. Verify the RNG and session state through route and theme changes.

### Remaining route matrix

Apply the same craft and attention to each distinct screen in **both games wherever present**. Inspect each feature's actual layout and interactions. A recolored shell with unchanged feature panels fails this task. Do not force the Workshop's columns onto unrelated screens.

| Surface | Required design and verification |
| --- | --- |
| Character and gear | Preserve portrait and slot geometry, progression, equipment, weapon sets, stat rail, defence, resistances, resource breakdowns, skills, identity, combat assumptions, gear editing, comparison and equip previews. Align values and deltas. Verify populated, empty and invalid states. |
| PoE1 Crafting | Apply compact session, currency, item, outcome, cost, history, odds and equipment patterns. Preserve its own rules, workers and save handoffs. |
| Skill tree | Give the canvas available space. Modernize toolbars, class and ascendancy selection, search results, point counts, allocation details and tooltips. Preserve original symbols and art, hit testing at different pixel ratios, drag, zoom, fit, allocate, refund, masteries and exports. |
| Skills | Coordinate searchable gem lists, group editors, filters, sockets, support compatibility, requirements, reservation, inspection and skill comparisons. Keep selected, incompatible and unallocated states distinguishable. Verify the Character handoff. |
| Theorycrafting and build tools | Cover calculations, assumptions, Build Lab, scenarios, component details, proposals, comparisons, optimization or intelligence views wherever exposed. Align baselines, new values and signed deltas. Preserve zero versus unavailable and estimated versus verified. Check chart labels, legends and tooltips in both themes. |
| Item library and connected editors | Cover filters, grids, tables, variants, full item inspection, Rare Editor, paste/import, Item Vault, destinations, compare, equip and save prompts. Preserve contained artwork and missing-record fallbacks. Test long rare names, many modifiers, alternate variants and cancellation. |
| Compendium and discovery | Cover collections, definitions, search, variant details, source links, shortcuts, keyboard results, tooltip and popover positioning. Keep technical identifiers accessible in details. |
| PoE2 Market | Include Overview, Explorer, Converter, item detail, search, categories, league and unit controls, movers, charts, sparklines, historical ranges, expanded chart, freshness and source states. Test populated fixtures, no database data, stale and missing values, errors, offline use, focus return and PoE1 exclusion. Preserve existing categories, units, gaps, timestamps, provider distinctions, caching and privacy. No live provider setup or backend expansion. |
| Settings, transfer and overlays | Cover Appearance, preferences, reset confirmation, import/export, build transfer, diagnostics, notifications, nested dialogs, shortcuts, keyboard focus and denied storage. Verify route content underneath survives closing. |

## 6. Responsive behavior

- Design first for 1440 × 900. Verify 1920 × 1080, 1366 × 768 and 1280 × 800. Compact vertical padding before hiding essential controls. At 1280px aim for a 158px sidebar and 12px page inset. Keep usable three-pane Workshop layouts where they fit.
- At 1100px and 768px adapt via compact navigation, wrapping tools, two panes or the existing view switchers. At 390px keep the established narrow workflows, preserve selection across pane changes and keep long tables scrollable in labeled containers. Do not leave a desktop minimum width on the document. The study's fixed minimum is a prototype limitation.
- Check large text, compact density, long build names, keyboard-only navigation, 200% zoom, OS and in-app reduced motion. Prevent body overflow, hidden focus, clipped popovers and sticky bars covering the final row. Constrain intentional scrolling to the appropriate list, table or canvas. Keep dialog actions reachable at short heights. Verify reopen, resize and scrolling with real content.

## 7. Verify, inspect, correct and rerun

Use Node 22.18+ or the stricter current package requirement, pnpm and the project's Playwright setup. Read actual scripts before execution. Install from each frozen lockfile only if needed. Run app commands from `Path of Exile App/`. Use the built renderer, isolated loopback ports and clean test profiles. Keep captures in a new local QA folder. Redirect scripts that would overwrite historical captures. Retain real browser and storage checks.

### Automated checks

Run and record results for the following, using actual successors if a script has moved.

```powershell
pnpm -C renderer run typecheck
pnpm -C renderer run build
npm run typecheck
npm test
npm run poe2:check-independence
npm run poe2:workshop:check-coverage
npm run poe2:workshop:check
npm run market:test
npm run market:qa
npm run market:runtimes
```

Market commands apply when that implementation is present. Run impacted colocated renderer tests directly since the app suite omits them. Check the Workshop evidence workflow in `docs/POE2-WORKSHOP-REVIEW.md`. When required by intentional bundle changes use the actual recorder, currently `npm run poe2:workshop:qa`, review its generated diff and rerun the guard. Preserve hashes, evidence rules, mechanics coverage gates and historical reports. Distinguish known strict coverage gaps from UI regressions.

Exercise the relevant scripts in `scripts/`, including `test-react-{foundation,theme,storage,spring-select,character-defence,gear-editor,crafting,items,tree,theorycrafting,screens,wave}-qa.mjs` (expand the names, one at a time), the visual sweep, PoE2 workspace, consumer and affected scenario checks. Use the actual available browser runtime and `PLAYWRIGHT_MODULE` where necessary. Diagnose and retry environment failures through available approved alternatives.

Inspect existing Aurora migration, theme and screenshot assertions. If one specifically requires an intentionally removed visual behavior, replace that assertion with an equally meaningful check for the new contract and document why. Preserve independent behavioral assertions. Do not remove failing tests, weaken numerical comparisons, silently bless screenshots, edit historical evidence manually or classify a new regression as pre-existing.

### Add repeatable UI coverage

Add or extend a browser design regression script. Document how to rerun it. It must exercise both themes on the real built app and produce a compact result table.

1. Cover all seven shared routes in each game and PoE2 Market where available, plus Settings in each game. Capture every route in both themes at 1440 × 900 and exercise every route at 390px. Include representative dialogs, selected dropdowns, long names, populated items, charts and empty states. Capture Character, Workshop, Tree and Market at the other critical widths. Seed fixtures through approved test mechanisms only.
2. Check accessible names and focus order, overflow bounds, readable computed foreground/background pairs, visible focus, responsive view selection and actual control heights. Verify root palette, shared surfaces and portaled controls after switching. Assert that inactive and lazy pages inherit the current theme, no live glass layers or decorative backdrop filters remain and the default startup has no Aurora flash or load.
3. Test both theme selection orders, previous palette and font saves, malformed values, storage denial, reload, rapid switching, and game changes with a draft and active Workshop history. Confirm theme selection does not mutate fixture build or vault data. Verify a popup opened after theme change inherits the correct theme. Check for browser errors, unexpected requests, scroll traps and stale canvas colors.
4. **Open and inspect the rendered screenshots yourself.** Compare the 1440 × 900 seeded Workshop beside both references. Compare rail, toolbar, item artwork, first and last modifier row, selected currency, Omens and action placement. Record measured sizes and explain necessary differences. Inspect every route for old styles and uneven spacing. Fix problems, rebuild and recapture. A script that only navigates successfully cannot establish visual quality.
5. Verify the normal production server and preview use the rebuilt UI. Check Electron's shared renderer through the available safe smoke path with isolated data. Do not launch the owner's active profile or build an installer. If a runtime cannot be exercised, report it as unverified.

## 8. Completion contract

Update the relevant UI standard, appearance and QA guides, renderer documentation and handoff to reflect Carbon and Ink, storage precedence, retired Aurora behavior, responsive layouts, test commands and known limitations. Preserve historical notes as history. Rebuild tracked `renderer/dist/` from source after the final change. Review `git diff --check`, the final diff, untracked files and generated bundle. Exclude temporary captures, personal data, unrelated edits and prototype files from shipped code.

Keep a checklist with **verified**, **failed** or **blocked** for each gate. No gate passes without evidence.

- [ ] Carbon and Ink match the approved desktop density and distinct visual treatments. The default path and all overlays use opaque surfaces.
- [ ] Both game workspaces and all available routes, secondary editors, dialogs, charts and narrow layouts have been restyled and visually inspected.
- [ ] Appearance persists, defaults safely and preserves existing preferences, accessibility settings, saves, current sessions and drafts.
- [ ] Real Workshop and other key workflows pass, including navigation, comparison, import/export, failures, offline states and the Market fixtures where present.
- [ ] Types, build, regression checks, design checks, independence and applicable evidence guards have been run. All introduced failures are resolved.
- [ ] Tracked distribution and current documentation match the source. All relevant differences and remaining external blockers are disclosed.

Do not stop after planning, after one route, after delegation, after a build or because an initial test failed. Continue fixing and verifying all work within scope. If a genuine blocker persists after reasonable recovery, complete every independent part and identify the exact unmet gate, evidence and dependency. Never report completion for unverified work.

Return a concise implementation summary, a route-by-theme verification matrix, links to representative before/after captures and both final Workshop designs, the checks run and their outcomes, and any known exceptions. State explicitly whether each completion gate passed. Leave the changes in the working tree for review.
