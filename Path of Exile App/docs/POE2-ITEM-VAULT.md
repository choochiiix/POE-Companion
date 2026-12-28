# PoE2 Rare Editor and Item Vault

## Plan and reuse gear

Choose **PoE2 → Item library → Tools → Rare editor**. Search by base name, class or implicit, then choose an equipment base. Designs start at item level 100 with minimum rolls. Set the intended item level before searching for prefixes and suffixes. The pool uses base links, required level, tags, families and remaining slots. Choose **Replace** to search with an existing affix removed. A fracture lock protects one rare affix until explicitly unlocked. It represents a design choice and consumes no currency.

Set a final supported quality percentage and choose compatible augments. Switching quality type resets the percentage. Remove occupied augments before reducing socket count. Check the item card for unscaled values and adjusted text. The editor retains in-memory work through navigation and game switching. Reloading discards an unsaved design.

**Save as new** creates a separate copy. **Update vault entry** targets the structured entry opened for editing and checks its last update. Use **Item Vault** to filter, inspect, rename, tag, duplicate or delete copies. **Save to vault** is also available on the library selection, current craft, equipped gear and parsed English item dialog. Saving a craft leaves the session, seed, history and Omen alone. Craft history remains session-only.

Select a slot and, for weapons, an available set. Check the active build, equipped item and requirements, then **Preview**. Comparison uses the selected set for both sides under the same encounter and the independent TypeScript calculation path. Applying equipment to another set leaves the active set selection alone. Apply to the current build or test in a new Build Lab variant. Each receives embedded equipment by value. Later vault changes leave Working Character, variants, checkpoints and build exports independent. Copies are planning templates.

## Organize, stage and compare

- **Rare Editor → Forge variants** lets you review source-valid minimum, midpoint, maximum and explicitly chosen rolls for the current design. Compare the recorded modifier ranges and keep named versions as separate Vault copies.
- **Item Vault** supports multi-selection, pinned folders, saved filter views, tag collections, base and item ID search, eligibility by slot and matching equipped evidence across the current character's weapon sets. Duplicate candidate groups compare stored identity and roll evidence. Independently copied references may match without establishing exact in-game rolls.
- **Loadout studio** stages compatible Vault copies together. Review the active weapon set, requirements, source evidence and independent calculation before saving a named loadout or creating a build variant. A changed Vault entry must be reviewed and staged again.
- **Character → Gear locker** captures the equipped armor, accessories and each available weapon set, including empty slots. Save an outfit, select changed positions, compare on a selected set, and choose **Create gear variant** once the equipment combination is verified for all available sets. Selecting an empty stored position clears that slot in the new variant.
- **Sale staging** accepts selected Vault entries and a stash tab, including a selected pinned folder as the initial tab name. Set desired amount and currency for individual drafts or a selected group. Totals group matching denominations without conversion. Copy the visible ready WTS lines or export CSV with guarded spreadsheet cells. Changed and removed items are excluded until reviewed. Removing a sale draft only removes the listing draft.
- The paste inbox reviews multiple explicitly pasted items, recognizes supported sources, and allows chosen Vault captures. A note's **Collect gear** control reviews actual linked equipment references and stores named catalog copies without asserting exact raw rolls.

These tools use the same validated equipment and item adapters. Comparisons remain limited by supported calculation coverage. Sale prices are user-entered intentions. No live listing, game stash access or transaction execution is implied. See the [innovation overview](INNOVATION-LAB.md).

## What can be edited

The editor and vault share a rarity-coloured item card. The header identifies Normal, Magic, Rare or Unique equipment. The property block shows base values with modeled quality, before any local modifier effects. For example, Quill Rain shows the Shortbow's base attack rate separately from its attack speed modifier. Expand **Details & rolls** for source IDs, unscaled rolls, modifier groups and model warnings. Original clipboard text remains separately accessible.

The pinned snapshot is `poe2-1.0.0-hotfix9`. See [source provenance](POE2-SOURCES.md), [crafting coverage](POE2-CRAFTING.md) and [Build Intelligence](BUILD-INTELLIGENCE.md). Runtime reads use local items and augments only.

- `crafting-engine/poe2/manual-item.ts` replays ordinary affixes through the engine in recorded order, checks every integer stat and uses the existing quality and socket caps. Unproven dependencies can reject a design. A valid partial design does not guarantee in-game obtainability or joint roll feasibility.
- `renderer/src/features/poe2/item-editor/item-bridge.ts` resolves canonical base, modifier and augment IDs. Structured snapshots keep unscaled rolls separate from the equipment representation. Ambiguous translations show unresolved values. Caster skill quality, local ordering, conditional effects, additional requirements, hand exceptions, bonded bonuses and character-wide augment limits remain partial. Jewels have no equipment destination.
- Library variants and clipboard imports retain reference details, including original pasted text and unresolved lines. Unique items cannot become rares. Starting from a reference base creates a separate design without importing its lines. Equipped copies can reuse a matching structured snapshot or restricted verified recovery. Unsupported crafts, special modifiers and unknown socket-bound state stay references. No currency recipe or session is synthesized.

## Local storage and transfer

The separate origin-local key is `poe-companion.poe2.item-vault.v1`. There is no migration or automatic collection. The vault is shared by PoE2 builds on that origin. Preview ports and localhost have separate storage. **Export vault** downloads a JSON archive with format `poe-companion-poe2-item-vault`, schema version 1, game, snapshot, revision and entries. Native build and Lab archives remain separate.

The Vault's new preferences are independent of entry metadata and equipment. Their keys are `poe-companion.poe2.vault-views.v1` (24 views), `poe-companion.poe2.vault-folders.v1` (30 pinned folders), `poe-companion.poe2.vault-loadouts.v1` (30 named loadouts), `poe-companion.poe2.vault-sale-drafts.v1` (100 listing drafts) and `poe-companion.poe2.gear-locker.v1` (24 outfits). Each has validated local storage and session fallback. Folder membership does not update equipment or invalidate a staged Vault revision. The Vault JSON archive contains Vault entries rather than these independent preferences.

The Workshop's **Vault & equipment** drawer opens a new independent session from a validated structured Vault item (**Craft a copy**) or a supported equipped item (**Recover a copy**). Completed Workshop items can be saved as copies or equipped after handoff validation. Transfers preserve exact unscaled implicit and explicit rolls, modifier origins and sources, quality, supported sockets, and validated special metadata. Unknown or unresolved lines stay reference-only; pending choices and states the destination cannot represent are blocked. Verified granted-skill records are retained as raw item metadata through save and recovery, but character calculations do not currently consume them.

Limits are 100 entries, 120 characters per label, 1,000 per note, 12 tags of 40 characters each, 16,000 clipboard characters and 2 MiB UTF-8 per store or archive. Import previews names, status and collisions. Append validates the complete collection, remaps conflicting vault IDs and leaves original item IDs intact. A validation failure rejects the entire append.

Storage denial or quota failure keeps a session copy. Export before closing or reloading. Invalid stored data blocks edits. If another tab changes storage, export unsaved work before reloading and reviewing the newer vault. The store checks the last observed value before writing. Browser localStorage offers no atomic cross-tab compare-and-swap, so simultaneous writers can still race.

## Verification

From the app directory, run `node --experimental-strip-types --test renderer/src/features/poe2/item-vault/store.test.ts`. Nine tests cover deterministic Iron Ring life and cold resistance, Chain Mail multi-stat rolls and augments, jewel and Breach Ring limits, all catalog uniques, clipboard preservation, malformed archives, stale writers and quota fallback.

Run renderer TypeScript and Vite build, then `node scripts/test-poe2-item-vault.mjs` with PLAYWRIGHT_MODULE pointing to Playwright and Edge installed. It uses a random loopback port and isolated profiles. Local captures go to ignored `.validation/`. No release or installer is involved.

### December 16 local verification

App and renderer typechecks passed with the installed TypeScript binaries. The direct Node suites passed 196 app tests, 53 top-level PoE2 renderer tests, six Build Intelligence tests and nine vault and domain tests. The strict manifest, crafting audit and 11 defence comparisons passed. Vite rebuilt the tracked renderer with module directive and chunk-size warnings.

Historical isolated Edge checks passed the item vault, build flow, Build Intelligence, transfer, PoB file workflow and seven-route workspace scripts. The vault run covered Iron Ring rolls and quality, repeated updates, Chain Mail sockets, a second weapon set, variant isolation, archive append, crafted undo, clipboard text, session fallback and stale writes. The viewport checks used 1440, 768 and 390 pixels with reduced motion. This was not an exhaustive accessibility or in-game mechanics audit. The optional handoff into a new seeded crafting session is omitted.
