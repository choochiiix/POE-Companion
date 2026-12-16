# Character gear editor

For the separate PoE2 implementation and its verification, see the linked guides. [PoE2 guide](POE2.md) · [QA record](POE2-QA.md)

## Current implementation

The editor is `renderer/src/features/character/GearEditor.tsx`; shared validation and calculation evidence live in `crafting-ui/features/character/gear-model.js`. Character places the wide Equipment workspace beside a narrower statistics rail, with resistance/skill context below and stacking below 1050px. Preserve rarity colors, complete item evidence and draft-only editing until Save.

Supported rolled local physical weapon damage, attack speed and critical chance now resolve through the calculation adapter, alongside local defences. Unmapped and special mechanics remain diagnostics. The November 21 record reports 145 passing Node tests, successful typechecks/build and a ten-slot React gear-editor regression. See [current calculation coverage](../calculation-engine/reference/v2.68.1/README.md).

## Historical visual changes

The following visual milestones and test counts describe the former vanilla UI. Their screenshots and removed browser scripts are historical evidence; use the current implementation above and [UI standard](UI-STANDARDIZATION.md) for present layout and styling.

Theme consistency correction: equipped normal/magic/rare cards now scope their game-reference palette and local typography independently of app themes. Unique-library cards use the same separation, retaining orange unique titles and dark/blue reference bodies. Surrounding panels, controls and Settings continue using the selected app theme; forced-colors rendering remains browser-managed. Fixed item palette tokens are outside the theme-import allowlist. `scripts/test-gear-themes-ui.mjs` compares normal/magic/rare and library unique card computed colors, gradients, typography, borders and styles across all11 palettes and an independent font change; it also verifies the surrounding app background changes. That browser suite and all130 Node tests pass. Theme storage/import schemas are unchanged.

Latest minor polish preserves the approved card/body layout: eligible-affix counts and useful no-match/full-side messages, Clear search, Enter in search to add the selected eligible affix, draft-only Clear affixes, friendlier slot headings, and explicit Base requires wording. Cancel never commits cleared draft affixes.130 regression tests and the updated desktop/mobile gear browser suite pass; browser assertions cover empty searches, clearing filters, clearing a draft then cancelling, persistence and storage failure.

The approved body-shaped equipment layout remains. Each ordinary equipment slot offers Add item or an equipped card with Edit/Remove. Cards use the existing reference typography, modifier blue and theme tokens. Normal/common names use primary white text, magic names/borders use blue, rare names/borders use gold. Rarity is also written as text; color is not the only cue. No generated gem/item artwork is introduced.

Latest visual correction follows the user's attached PoE tooltip examples: equipped slots now contain full black reference cards with ornamented rarity title bars, base/class properties, requirements, separated implicit/explicit modifier blocks and blue modifier text. Magic titles use actual prefix/base/suffix names; rare titles use a neutral Rare + base label rather than inventing an in-game rare name. Edit/Remove controls sit below the card. Existing unique-card structure also enables inline definitions; focus restoration explicitly targets the action buttons, not glossary buttons inside the card. Base presentation data now includes requirements; known local defence/weapon properties use shared calculation helpers. Requirements shown are base requirements, not proof of all modifier-adjusted character requirements. Ordinary inventory artwork is not substituted with unrelated unique art. Full regression130 passed; desktop/mobile gear-editor checks passed. Close-up: `docs/previews/gear-tooltip-panel.png`.

## Item creation and rules

The native modal selects a compatible base and item level, then searches eligible prefixes or suffixes. Every selected modifier exposes exact integer roll inputs constrained to its source ranges. Modifier names/descriptions come from the preserved local dataset; unavailable tier labels are not guessed. Unknown scaled units remain explicitly source units rather than invented percentages. Known life/mana/attribute/resistance/local-defence values have readable card labels.

`crafting-ui/features/character/gear-model.js` replays each item through the actual crafting engine's `modPool`. This enforces domain, base tags, item level, ordered spawn/generation weights, duplicate IDs, exclusion groups and base affix caps. Every save and load revalidates exact rolls. `renderer/src/features/character/GearEditor.tsx` owns presentation/draft/persistence; it does not duplicate eligibility logic. Base changes clear the draft's explicit affixes. Invalid item-level reductions are refused rather than silently deleting affixes. A dependent affix must be removed before the affix granting its eligibility. Only source-supported ordinary equipment is included; no bench/influence/essence/special-base extensions are implied.

The editor derives the **minimum ordinary rarity fitting the chosen affixes**: zero explicit affixes → normal; at most one prefix and one suffix → magic; otherwise rare, subject to supported rare caps (ordinarily three prefixes and three suffixes). A hybrid modifier may have multiple stat rolls but occupies one affix slot. Two prefixes already require rare despite only two mods. Adding mods does not manufacture a unique item. The editor is a deterministic manual item builder, not a claim about random currency count distributions or an exact reproduction of all possible in-game rarity histories.

## Integration and saves

Existing `poe-companion.equipment.v1` continues storing base IDs, so old equipment selections load as normal base-only cards. New `poe-companion.gear.v1` stores `{version:1,items:{slot:{baseId,itemLevel,rarity,mods:[{id,values}]}}}`. Source definitions and base data are not duplicated in saves. Validation derives rarity rather than trusting the saved label; invalid saved details are withheld while base selections remain available. Main/off-hand compatibility retains existing rules; changed/incompatible bases invalidate stale detailed items. Storage failure keeps current gear in memory with a session notice.

Calculation input merges the validated manual gear's exact rolled explicit stats with the item's base implicits (still midpoint estimates). Recognized raw life/mana/attributes/resistances and local defensive rolls feed the engine; local armour/evasion/energy-shield modifiers apply per item before global scaling. Supported local physical weapon damage, attack speed and critical chance also resolve; unmapped raw stats and unsupported special mechanics remain calculation diagnostics. Do not mistake legal affix selection for complete calculation coverage. There is no quality selector, unique editor, or character-requirement enforcement yet.

Existing Catalog/Crafting comparison/equip actions remain operational. Those external calculation-only item details remain separate; opening the manual builder starts from a base unless a validated manual item exists. Saving the manual draft replaces that slot's earlier calculation-only details; Cancel leaves them unchanged. Manual item rows take precedence during calculation and are cleared by explicit replacement/removal.

## Historical verification and files

129 Node regression tests passed, including four new real-snapshot gear-model tests and an additional local-defence adapter test. `scripts/test-gear-editor-ui.mjs` passed for base creation, rarity transitions, exact rolled-life calculation, conflicts, persistence, removal, Escape/focus, unavailable storage, 390px reflow and zero external requests. `test-calculations-ui.mjs` also passed after its removal step was updated to the new visible Remove action. Static tsc remains unavailable; passing these checks is not complete game-mechanic or accessibility certification.

Preview: `docs/previews/gear-cards.png`; mobile editor: `docs/previews/gear-editor-mobile.png`. The server explicitly allowlists the new character modules and pure crafting-engine module URLs. Refresh the same app origin to load them; refreshing clears session-only crafting history.
