# Theorycrafting

**Sandbox** is the default. Each skill gets its own links, gem settings, shortlist
and undo history. The active character’s level, equipment, attributes and passive
points don’t restrict suggestions. Gem compatibility, source parts and socket
limits still matter.

- **Skill** opens the plan for the selected gem. **Change skill** lets you search by
  name, tag or weapon. Returning to a gem restores its plan for this session.
- Try supports in **Advisor** or select an empty socket to search **Links** for that
  slot. Select a filled socket to remove its support. Use **Undo** to restore it.
- In **Base gem**, move the level slider to compare source values for the selected
  skill part. The bars show how a listed cost, reservation or attack value changes
  with level. **Use level** stages one change. **Cancel** or Escape discards the preview.
  Set quality, skill part and scenario inputs in **Skill context and conditions**.
- **Passives** maps skill matches on the tree. Gold markers include small nodes.
  Select a node to see its effects and **Why it matches**. Drag to pan, scroll or
  use **+** and **−** to zoom, and use the arrow keys to step through matches.
  Expand the map to inspect clusters. **All nodes** also lets you search beyond
  the skill matches. Damage depends on the rest of the build.
- **Ascendancies** appear around the wheel as portraits. The badge counts the
  highlighted nodes in that branch. Select a portrait to zoom in and inspect
  the first match. **Fit passive tree** returns to the current search results.
- **Shortlist** a passive or unique without allocating or equipping it. Squares
  mark shortlisted passives. In **Advisor**, **Consider for advice** lets you
  include one resolved source from that list.
- **Unique** lets you search for an item, then follow a matching skill or choose any skill. The item goes
  onto that skill’s shortlist. A weapon conflict describes the pairing itself.
- **Mechanic** shows how effects interact. Choose a relationship to inspect its
  conditions and sources, or open **Discover** to explore related build ideas.
- **Open plan in Canvas** saves a reference map of the skill, links and shortlist.
  Sandbox history lasts until reload. **Use in Skills** opens or adds the skill
  in the active build without copying sandbox links.

Switch to **Current build** to check the same skill against your character or load
the active skill. The character trial has its own settings, route checks, previews
and variant saving. Switch back to resume the sandbox plan.

## Build around this

Select a gem under **Skill** or an item under **Unique**, then choose **Build around this**.
The overview shows one starting point per category. Open **Skills**, **Supports**,
**Uniques**, **Notables** or **Ascendancies** to compare up to 12 suggestions.
Select a row or move with the arrow keys. The details show the relevant effects
together, including an intermediate skill or item when a connection is indirect.
Keystones in **Notables** carry a separate label.

- Start with **Voltaxic Rift**. Select **Arc** in **Skills** and choose **Focus on this skill**.
  The item stays in place. The list now favours gear and passives that work with
  both pieces. Select **Clear focus** to return to the original suggestions.
  Switching to **Lightning Arrow** in **Supports** changes the focus and the links together.
  **Try link in Sandbox** checks the target plan, adds the support and shortlists
  the item together. One **Undo** reverses both. Your character stays unchanged.
- Start with **Flicker Strike**. Look at the charge generators, then check how
  each one works between uses. Flicker Strike prevents Power Charge gain during
  the skill. **Rapid Shot** and **Cluster Grenade** show a similar setup for Heat.
- Start with **Fireball** and open **Living Bomb** to see where a Fire Infusion can
  come from. Follow **Build around Living Bomb** to explore that skill, then use
  the back arrow to return to Fireball.
- When a skill has no sockets, pick a companion skill to see links for that
  companion. When an item depends on a roll, read the condition first. For
  **Prism of Belief**, choose the skill named on the jewel.

The catalog uses skill effects, item modifiers, tree stats, weapon restrictions,
grant rules and reviewed pairs. Bonuses to a stat, sources of it and effects that
spend it have different roles. A focused recommendation checks one possible
equipment set including known grant sources. Conditional bonuses still need
their stated trigger. A support suggestion is checked individually, and the
Sandbox checks it again against the other links when you try it. Broader associations and roll-dependent examples
are leads to investigate. Each suggestion stands on its own. Check your actual
gear, skill part, resources, rolls and path before planning around several together.
**Search mechanic chains** opens Discover for deeper checks.

When a unique has no local modifier rows, an attributed offline summary may
supply research context. The source link identifies the reference. Summaries and
examples never enter the calculation engine as item rolls.

## Discover

Open **Theorycrafting → Discover** on the [local workspace](http://127.0.0.1:4317/#theorycrafting).
For a direct shortcut, press **Ctrl+K** and choose **Discover build ideas**.
Discover follows the chosen context. Use **Explore freely** to start without a character. **Use current build** brings in the active character and selected
weapon set. The question and the results stay local.

## A two-minute experiment

1. Choose **Voltaxic Rift**. Follow the conversion to Chaos, then the three branches
   into Shock, Freeze and Electrocute. Select **Beyond Reach** to inspect the exact
   buildup clauses and reduced attack speed. **Open reference** leads to the
   corresponding source. Return to the same question to keep exploring.
2. Select **Steps** or choose a node on the graph. Expand **Evidence and scope** for the original modifier. The Shock step still needs a
   successful check on that enemy. **Assume for this search** lets you explore a
   condition without declaring it measured. Open **Requirements and tradeoffs**
   to see the other thresholds, occupied slots and duration costs.
3. Open **Supports**. The proposed delivery skill is Lightning Arrow. Inspect
   **Xoph's Pyre** and then **Pairs**. Its Chaos clause can enable Ignite even if
   its Fire-as-extra-Chaos clause is inactive. Eternal Flame I can improve the
   newly possible Ignite. The pair needs two free sockets. Enter the number you
   have under **Goals & limits → Open support sockets**. Leave it blank to explore
   with a warning. **Conflicts** explains why Elemental Focus breaks the idea
   despite fitting the skill.
4. Try the pair or open **Try this idea**. Select only the changes you want. Review
   the exact grant and part, level, quality and support sockets. **Use level 1 and
   0% quality** is an explicit preview choice when that source row exists. Supply
   the remaining setup or remove an unwanted piece. **Create isolated trial step**
   stages the selection. Review a metric's eligibility before using the number.
   Undo, redo or discard without editing the working character.

For the reverse question, **Clear** and pick **Yoke of Suffering**. The explorer
uses **Work backward**. Under **Goals & limits** choose **Use one damage type for
several ailments** if you are editing the question manually. Follow the proof
forward from Voltaxic. **Compare** shows how a quiver or an extra support socket
changes the route. Pin just the bow and amulet and use **Connect pieces** to see
the independent bridges. The amulet's source inspector also lets you search for
**Stormbreaker** or work backward from the three ordered Liquid Emotions. A recipe
does not grant the passive.

## Ask a different question

Type a name, part of a modifier, a passive, an attribute or a short description.
Use the arrow keys and Enter to choose a local match. For instance, enter
“I want melee hits to trigger Fire spells without manual casting, preferably with
a unique weapon.” Check the proposed goal, optional preference and any unmatched
phrases. You can correct them before exploring. An unsupported phrase never
establishes a game rule.

| Question | Where to start |
| --- | --- |
| What else can this modifier do? | Choose **Follow this modifier** in its source, or pin a piece and choose **What can it enable?** |
| What produces this event? | Pick **Work backward** and a goal such as Heavy Stun. Inspect every required input. |
| Can two pins work together? | **Connect pieces** searches for bridges and validates the result in play order. |
| What did I leave out? | **What’s missing?** checks requirements and alternatives under your limits. |
| Can I live with this cost? | **Solve a drawback** separates mitigation, prevention and recovery. Select a specific self-damage clause if multiple sources fit. |
| Where can one investment help twice? | **Find shared scaling** compares independent effects and the next threshold. |
| Will a spell fire? | **Explore triggers** distinguishes previous target state, event ownership, energy, cooldowns and legal payloads. |
| What if I give up a piece? | Remove it from the proof to see lost, remaining and newly unmet effects. Restore or undo to return. |
| What have I overlooked? | **Find ideas** scans with your limits and exclusions. Click again for the next five ideas. **Start over** returns to the first batch after the last result. |

The direction determines what you ask. Intent changes how candidates are ordered.
**Discover** favors useful new mechanisms, **Complete** favors closing gaps and
**Solve** focuses on a drawback. **Experiment** allows more uncertain branches.
**Budget** weighs the equipment, points and sockets you need to change. It has no
live price feed. **Optimize** keeps comparisons inside the current independent
metric gates. Broader automatic upgrade ranking remains unavailable.

## Reading a result

* **Rule verified** indicates a supported implication from the displayed inputs.
  A proposed item is still a proposal. An ability to build Freeze is different
  from an actual Freeze and from keeping an enemy Frozen.
* **Check setup** means the rule may be established while the character still
  needs a level, attribute, item version, allocation or other eligibility check.
  Open **Requirements and tradeoffs** to see which one.
* **Conditional** shows what still needs to happen. Declared assumptions stay
  labeled throughout downstream steps. **Unknown** marks unavailable evidence.
  An experiment can remain useful while those conditions are open.
* **Conflict** gives the specific prohibition or illegal choice. The conflict
  list, source browser and alternate routes remain accessible.
* A calculated difference is available only for comparable, eligible contexts
  in the independent TypeScript engine. Inspect both sides of the comparison.
  A missing result is never interpreted as zero.

Use **Why it ranked here** for the score breakdown. **Bounded results** explains
where search stopped. Try fewer pins, a narrower outcome or different limits if
a search stops early. Missing coverage and an exhausted search are different
from a proven conflict. Expand **Offline sources** to see mapped and unresolved
clauses and inspect representative records. Retry a failed source after fixing
its availability.

The graph shows only the current proof. Dotted links signal conditions. Group or
expand linked effects, move nodes, zoom and recenter. Use Tab to reach a node and
Shift plus an arrow key to move it. **Steps** presents the same evidence in order
and is the default on compact layouts. Open a piece to pin, exclude, swap or
inspect its source. Escape closes a dialog and returns focus.

## Test a different enemy

Open **Try this idea** or **Supports**. The target control shows the resistance
and penalty used for this trial. Free search starts with 0% for both. A character
trial follows your Lab target until you edit it. **Apply to trial** uses your
draft for support advice and both sides of the comparison. **Follow Lab**
returns to the shared target. Neither action edits the Lab. Review any proposed
support package again after a target change. Boss focus still requires real
threshold evidence.

## Keep the question, the board or the build

| Object | What lasts |
| --- | --- |
| **Save → Library** | Stores a versioned question, pins, chosen variants, exclusions, assumptions and notes locally. Load reruns the proof. Export a copy before changing browsers or origin. |
| **Boards** | Starts from eligible research or Canvas references. **Board** on a result stages selected references for a research board or separate Canvas board. Explicitly choose a subset if a board limit is reached. |
| **Isolated experiment** | Captures the original and each trial step in memory. Closing the dialog, discarding or reloading loses unsaved work. A changed character invalidates the baseline. |
| **Save as Lab variant** | Saves a separate build through the existing Lab. The working character stays intact. A proposed socketed trigger is session-only and excluded from the saved variant. |

Research associations, documented interaction trails, player-drawn Canvas links and
rule-backed derivations have different meanings. Staging cards never upgrades a
hypothesis to verified evidence. The existing Skill first, Unique first and
Mechanic first modes still provide handoffs and reference information. Skill
source picks and the all-support browser remain available separately from advice.
Under **Skill first → Source picks**, use **Compare with advice** to see how the
selected setup changes the recommendation.

On the starting screen, **Recent concepts** opens any of the three most recently
saved ideas in the library for review. **Load query** reruns it with the installed
rules. Review stale references before rebinding. Open **Library** for older ideas.

**Catalog changes** can keep one local source baseline for later comparisons.
Without one, the panel explains why there is no earlier snapshot. On a later
compatible catalog, compare changed records and replay a saved query to inspect
new and lost connections. Wording edits are separated from changes to mechanic
inputs. Missing or stale references require review. Rebind explicitly and retain
your notes. There is no live patch feed, automatic download or account requirement.

## Checking connections

From the app directory, run `node --experimental-strip-types scripts/audit-build-around.mjs`
to check the current catalogs for empty results, missing evidence, conflicting
gear and invalid support hosts. Use `--samples 2` for examples or `--json <path>`
for a detailed local report. After building the renderer, run
`node scripts/test-poe2-build-around.mjs` to exercise the desktop and narrow
layouts, host selection, undo and character isolation in a disposable Edge profile.

## Technical references

* [Benchmark results and controls](THEORYCRAFTING-BENCHMARKS.md) and
  [production checks](THEORYCRAFTING-QA.md)
* [Catalog and affixes](THEORYCRAFTING-CATALOG.md), [socketables and instillation](THEORYCRAFTING-SOCKETS.md),
  [charges](THEORYCRAFTING-CHARGES.md), [defence](THEORYCRAFTING-DEFENCE.md) and
  [mastery choices](THEORYCRAFTING-MASTERY.md)
* [Triggers](THEORYCRAFTING-TRIGGERS.md), [payloads](THEORYCRAFTING-TRIGGER-PLANS.md),
  [support advice](THEORYCRAFTING-SUPPORT.md), [candidate trials](THEORYCRAFTING-TRIALS.md)
  and [ideas and catalog changes](THEORYCRAFTING-IDEAS.md)
* [File ownership](FILE-ORGANIZATION.md) and [storage boundaries](POE2-STORAGE-AUDIT.md)
