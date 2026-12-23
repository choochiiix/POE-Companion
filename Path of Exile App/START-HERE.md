# Start here

Choose **PoE2 → Market** to open cached rates. The first visit has no prices until you [configure a provider contact or relay](docs/POE2-MARKET.md) and choose **Go online**. Market league selection is independent of the active build.

In PoE2 **Skills**, select **Self Sacrifice** and set Quality to 20%. Open **Explore component formulas**, expand the recovery line under Quality contribution, confirm that the condition applies and enter 200 for Life sacrificed. The selected 300% base and 30% bonus recover 660 Life over four seconds. **Source values** shows the coefficient and rounding. Change the preview level or gem to clear the example.

In **Character → Calculations**, open the skill or support’s **component formulas** for its selected level, skill part and quality. Leave a condition unspecified if you do not know whether it applies. These values stay in the panel. They never change saved build data, DPS, Doctor recommendations or upgrade rankings. The [remaining groups](calculation-engine/poe2/validation/PHASE34-REMAINING.md) explain why some effects still need evidence.

In PoE2 Character, open Calculations and the encounter conditions to set Enemy immobilised. Expand the conditional hit to inspect the source and multiplier. Summon and Energy scenarios under Spirit reservation use session-only inputs. An unavailable result needs the specified context or additional source evidence. See the [current limits](calculation-engine/poe2/validation/PHASE34-FINAL-REVIEW.md).

Under Offence, expand **Action limit** for the selected skill. For example, Ball Lightning with a 1,000 ms active window and the first opportunity at 0 ms shows five opportunities. Target movement may reduce the actual hits. Armour Breaker shows Armour lost after a landed hit separately from damage, including quality and applicable Armour Demolisher bonuses.

[PoE2 crafting workshop](docs/POE2-CRAFTING.md) covers currency rules, artwork, limitations and verification.

Choose **PoE1** or **PoE2** under the app name. PoE1 is the default. PoE2 has separate saves and Settings import and export. [PoE2 guide](docs/POE2.md) · [QA record](docs/POE2-QA.md)

The production app is the React renderer. Read the project [README](README.md), [roadmap](../POE2-PROJECT-ROADMAP.md), [handoff](docs/HANDOFF.md) and [next-task notes](docs/NEXT-TASK.md). The remaining Phase 3.3 work is source-family and Spirit reservation coverage. The roadmap records the planned Phase 4–8 sequence; follow the owner's current task request before starting implementation.

Run the app with **Start Crafting.cmd** or `npm start`, then use **http://127.0.0.1:4317/**. Keep this origin for existing browser saves. The React preview on port 4321 has separate browser storage. Crafting history is session-only and is cleared by refresh.

PoE2 Character, comparison and preview calculations run through the Companion's independent TypeScript engine. The calculation model is partial and reports unsupported effects. PoB2 XML or compressed codes can be imported as build data; imported totals are not displayed as current calculations. Production use does not need a PoB installation, Python, Lua, or internet access. See the [calculation validation guide](calculation-engine/poe2/validation/README.md) for captured-reference checks.

Choose Carbon (default) or Ink in Settings → Appearance. Both games share this choice. In Crafting, open Full item card in the PoE2 Workshop to inspect the original game layout.

## Project map

- `renderer/src/`: React screens, shared UI components, and visual system.
- `renderer/dist/`: generated bundle served by the normal local app.
- `crafting-ui/server.mjs`: local server for the React bundle, offline data, artwork, and engine modules.
- `crafting-ui/features/`: retained domain models/adapters and selected styles used by React.
- `crafting-engine/`, `calculation-engine/`: game logic; keep mechanics out of presentation components.
- `crafting-data/`, `crafting-ui/*.json`, `crafting-ui/assets/`, `glossary/`, `data-sources/`: offline datasets and artwork.
- `resources/`, `references/`, `vendor/`: source material, provenance, licenses, and preserved upstream projects.

The old vanilla frontend is retired. See [file organization](docs/FILE-ORGANIZATION.md) for current ownership. Preserve user changes, saved-data keys/formats, offline behavior, source data, artwork, and licenses. Do not commit or push unless the user asks.
