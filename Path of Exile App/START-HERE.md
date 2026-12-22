# Start here

[PoE2 crafting workshop](docs/POE2-CRAFTING.md) covers currency rules, artwork, limitations and verification.

Choose **PoE1** or **PoE2** under the app name. PoE1 is the default. PoE2 has separate saves and Settings import and export. [PoE2 guide](docs/POE2.md) · [QA record](docs/POE2-QA.md)

The production app is the React renderer. Read the project [README](README.md), [roadmap](../POE2-PROJECT-ROADMAP.md), [handoff](docs/HANDOFF.md) and [next-task notes](docs/NEXT-TASK.md). The remaining Phase 3.3 work is source-family and Spirit reservation coverage. The roadmap records the planned Phase 4–8 sequence; follow the owner's current task request before starting implementation.

Run the app with **Start Crafting.cmd** or `npm start`, then use **http://127.0.0.1:4317/**. Keep this origin for existing browser saves. The React preview on port 4321 has separate browser storage. Crafting history is session-only and is cleared by refresh.

PoE2 Character, comparison and preview calculations run through the Companion's independent TypeScript engine. The calculation model is partial and reports unsupported effects. PoB2 XML or compressed codes can be imported as build data; imported totals are not displayed as current calculations. Production use does not need a PoB installation, Python, Lua, or internet access. See the [calculation validation guide](calculation-engine/poe2/validation/README.md) for captured-reference checks.

## Project map

- `renderer/src/`: React screens, shared UI components, and visual system.
- `renderer/dist/`: generated bundle served by the normal local app.
- `crafting-ui/server.mjs`: local server for the React bundle, offline data, artwork, and engine modules.
- `crafting-ui/features/`: retained domain models/adapters and selected styles used by React.
- `crafting-engine/`, `calculation-engine/`: game logic; keep mechanics out of presentation components.
- `crafting-data/`, `crafting-ui/*.json`, `crafting-ui/assets/`, `glossary/`, `data-sources/`: offline datasets and artwork.
- `resources/`, `references/`, `vendor/`: source material, provenance, licenses, and preserved upstream projects.

The old vanilla frontend is retired. See [file organization](docs/FILE-ORGANIZATION.md) for current ownership. Preserve user changes, saved-data keys/formats, offline behavior, source data, artwork, and licenses. Do not commit or push unless the user asks.
