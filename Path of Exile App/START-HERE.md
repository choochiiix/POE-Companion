# Start here

Run the app with **Start Crafting.cmd** or `npm start`, then use
**http://127.0.0.1:4317/**. Keep this origin for existing browser saves. The React preview on
port 4321 has separate browser storage. Crafting history is session-only and clears on refresh.

Start in **Build Studio**. Open **New build** to choose a class and starter skill, or select
a saved character. Capture a checkpoint before experimenting or use **Fork** to try a variant.
Press **Ctrl+K** to find a tool, item or note. On phones, open **All sections** from the grid
button at the top left. In **Notes**, type `@` for a game reference, `[[` for another note and `#` for
a tag. The [desktop walkthrough](docs/INNOVATION-LAB.md) covers support trials, target plans,
saved layouts and exporting a guide.

Open **Build Studio → Planning** to compare builds or prepare a guide. In the **Item library**,
open **Tools** for the Rare editor and Item vault. In **Crafting**, choose **New item** to
start another session or **Experiments** to find recipes and simulations.

To explore an idea before making a build, open **Theorycrafting → Discover**.
Pick **Voltaxic Rift** and follow the branches to **Beyond Reach** and **Yoke of
Suffering**. Open **Steps** for the exact rules and conditions. **Try this idea**
opens a private trial. **Save** keeps a question in your concept library.
**Find ideas** can start with nothing selected. See the
[walkthrough](docs/THEORYCRAFTING.md) for reverse search, supports and boards.

Choose **Go online** in the top toolbar to start updates across the app. Open **Item library →
Uniques** and select an item to see its poe.ninja estimate. Change leagues in **Market**. Local development
uses the project's GitHub URL as the provider contact. Packaged builds need a
[shared relay](docs/MARKET-RELAY.md). Market league selection is independent of the active build.

In PoE2 Skills, select a gem and open **Explore component formulas**. In Character → Calculations,
inspect component formulas for the selected level, skill part and quality. Leave a condition
unspecified if you do not know whether it applies. These previews stay in the panel and never
change saved build data, DPS, Doctor recommendations or upgrade rankings. See the
[current calculation limits](calculation-engine/poe2/validation/PHASE34-FINAL-REVIEW.md).

The [PoE2 crafting workshop](docs/POE2-CRAFTING.md) covers currency rules, artwork, limitations
and verification. The [PoE2 guide](docs/POE2.md) covers the main workspaces and saved build
interchange. In **Settings → Appearance**, choose Carbon for charcoal panels or Ink for
a near-black workspace. Choose **Restore original theme** if custom colors hide the
difference. Use **Display** to adjust the text size and density.

To [import a PoB2 build](docs/POE2.md#import-a-pob2-build), open **Settings → Other formats**,
paste XML or a compressed code and choose **Review import**. Choose **Create separate variant**
to try the build while keeping your working character unchanged.

Production character, comparison and preview calculations run through the Companion's independent
TypeScript engine. The calculation model is partial and reports unsupported effects. Original PoB2
totals are available for comparison only. Production use does not need a PoB installation,
Python, Lua or internet access. See
the [calculation validation guide](calculation-engine/poe2/validation/README.md) for captured-
reference checks.

The production app is the React renderer. Read the project [README](README.md),
[roadmap](../POE2-PROJECT-ROADMAP.md), [handoff](docs/HANDOFF.md) and
[next-task notes](docs/NEXT-TASK.md). Phase 3.4 calculation evidence and the planned Phase 4–8
sequence are tracked in the roadmap. Follow the owner's current task request before starting
implementation.

## Try a player decision

Open **Character → Equipment** and select a slot. **Change item** equips a replacement.
To inspect a bonus without editing your build, choose **Life** or an elemental resistance
under **Bonuses from gear**. Select a contributing item to read its rolls. **Full calculations**
shows how the character totals are calculated, including modifiers and caps.

Open **Build Studio → New build → Start fresh** to choose a class and create a build.
For a saved character, choose **Import my character** in **New build**. In **Overview**,
read **Build readiness** to see which values have enough evidence for comparisons.
Use **Build Studio → Target** to pair a guide or **Item library → Paste item** to check
a replacement. Read the incoming item on the left and choose the slot to replace on
the right. **Try on a copy** creates a separate build. The [walkthrough](docs/PLAYER-DECISIONS.md)
shows how to compare ring slots, read changes outside your goals and check a legal roll.

Use [Settings → Workspace backup](docs/WORKSPACE-ARCHIVE.md) for a private archive. Check the contents
before transferring it to another profile. The **Share guide** preview provides a smaller
checklist for other players.

## Project map

- `renderer/src/`: React screens, shared UI components and visual system.
- `renderer/dist/`: generated bundle served by the normal local app.
- `crafting-ui/server.mjs`: local server for the React bundle, offline data, artwork and engine modules.
- `crafting-ui/features/`: retained domain models/adapters and selected styles used by React.
- `crafting-engine/`, `calculation-engine/`: game logic; keep mechanics out of presentation components.
- `crafting-ui/*.json`, `crafting-ui/assets/`, `glossary/`, `data-sources/`: offline datasets and artwork.
- `resources/`, `references/`, `vendor/`: source material, provenance, licenses and preserved upstream projects.

The old vanilla frontend is retired. See [file organization](docs/FILE-ORGANIZATION.md) for
current ownership. Preserve user changes, saved-data keys/formats, offline behavior, source data,
artwork and licenses. Do not commit or push unless the user asks.
