# Current UI design rules

Use the [current handoff](HANDOFF.md), [UI standard](UI-STANDARDIZATION.md) and [renderer guide](../renderer/README.md) for current implementation and tuning. Earlier Character pilot requirements and screenshots remain in [design history](ui-overhaul/README.md).

- Carbon is the default. Ink uses near-black adjoining panels, violet actions and tabular figures. Existing custom palette overrides can be suspended in Settings → Appearance.
- Character places the wide Equipment workspace beside a narrower statistics rail, with resistance and skill context below. The grid stacks below 1050px. Keep the compact composition, portraits and Overview/Comparison states.
- Use opaque token surfaces for all workspace panels, menus, dialogs and editors. Share the document palette across both games and portals.
- Keep controls compact, motion restrained, and keyboard focus visible. Respect OS and app reduced motion. Preserve SpringSelect keyboard/search behavior, disclosure motion, Plan Switch behavior, dialog focus restoration and nested Escape handling.
- Item rarity, equipped cards, gems, portraits and tree symbols retain their game-specific colors, typography and artwork. Keep complete property, requirement, modifier and source evidence available.
- Gear edits are drafts until saved; dismissing a draft never saves it. Preserve class/level/campaign context synchronization, seeded crafting and RNG restoration on undo, save validation and session-memory storage fallback.

Check desktop and narrow layouts, both interfaces, dialogs, open dropdowns, contrast and local-only requests in isolated storage. Rebuild tracked renderer output for renderer changes. Record new results separately from [historical QA](REACT-QA.md); a targeted check does not establish full mechanics or release acceptance.
