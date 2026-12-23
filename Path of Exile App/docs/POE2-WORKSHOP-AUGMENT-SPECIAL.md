# PoE2 Workshop special Augment mechanics

Special placement is integrated through `previewSocket` and `CraftSession.socket`.
`specialSocketTransformation(item, id, index)` returns a transformed item, a
blocking reason, or `undefined` for an ordinary socket. Aldur conversion Runes
use `previewRuneConversion` before ordinary placement. Socket entries retain
canonical IDs and effects. Cadigan's topology change is recorded on the item
as a Jewel socket, separate from Augment sockets.

The implementation source is RePoE commit
`5fd57bd592f1d08a9768e3283aa14ba7fbc71511`, export `1.0.0.2.8`; it does not
assert exact Hotfix 9 alignment. Live evidence below was checked on 2026-12-23
and may be from later balance data.

## Runtime-supported behavior

| Mechanic | Runtime behavior | Witness and boundary |
| --- | --- | --- |
| Native jewellery sockets | Three exact bases have one hidden native Augment socket: Corona Amulet uses Helmet effect targets, Grasping Ring uses Gloves targets, and Stalking Belt uses Boots targets. Item-class and crafting rules continue to see Amulet, Ring and Belt. The special effect class is not a general permission to add sockets. | The socket report examines nine released native-socket bases (including the three jewellery bases), for 2,862 base/augment checks and 1,059 placements. It records five unresolved special cases. Grasping Ring's source says it gains bonuses from socketed items as though it were Gloves and has a hidden socket ([PoE2DB](https://poe2db.tw/us/Grasping_Ring), [Rune socket reference](https://www.poe2wiki.net/wiki/Rune_socket)). |
| Cadigan's Epiphany | On compatible Gloves, consumes an empty Augment socket, destroys other non-socket-bound Augments, removes all Augment sockets and records one Jewel socket. It rejects Ring targets and does not silently destroy another bound Augment. `canonicalSocketCap` becomes zero after conversion. | A session witness converts a corrupted two-socket Gloves item, verifies destruction of the other Rune and checks the new topology. Cadigan's conversion on native Grasping Ring is rejected as unverified; having a Gloves effect class does not turn its socket into a Gloves base. |
| Masterwork Rune | Upgrades a socketed Rune to the next released tier of the same named family when that identity exists and remains compatible. It consumes the input and charges the Masterwork cost. Empty sockets, non-tiered Runes, bound occupants and incompatible outputs are rejected. | Real tier upgrades are exercised across all 27 canonical socketable classes and 47 catalog transitions. Pinned wording says “upgrades a socketed Rune”; adjacent-tier matching is the conservative implemented rule, not a claim about every live transition. |
| Aldur's Legacy | Requires a supported non-corrupted Unique and empty Augment socket. It destroys the Unique and returns the exact derived Rune as a secondary result; other socketed Augments are recorded as destroyed. A paid Artificer's Orb can first add a socket where that base permits it. | The current matrix executes 63 exact Unique-to-Rune paths across 17 classes, including an Artificer's Orb then Aldur path for Bramblejack. Eleven canonical classes have no released source Unique with a pinned output mapping. Wrong source, wrong class and corrupted input are rejected. |
| Aldur output limits | Every generated Legacy Rune output is socket-bound and has the shared source limit `1 Aldur's Legacy`. The engine rejects returning a Rune to its source Unique and applies the shared limit across sockets on one item. | GGG's [1.0.0 release notes](https://pathofexile2.com/community/post/683/comment/1453) explicitly prohibit socketing the created Rune back into its source Unique. The model does not track a character's full equipped gear, so it cannot enforce a character-wide limit across separate items. |
| Aldur modifier conversion | The four conversion Runes transform supported existing natural elemental modifiers at socket time. The current model requires a uniquely matched equivalent with the same type, affix, domain, hand profile, level and stat ranges. Converted rolls keep source-Rune and previous-natural-roll provenance. Fractured rolls are skipped; ambiguous, special-origin, no-change and unverified range cases are blocked. | Runtime changes are witnessed on Staff/Wand for Betrayal and Ire, and Sceptre/Staff/Wand for Breath and Passion. Other classes have per-base candidate exhaustion reasons in the matrix. The [PoE2DB equivalency table](https://poe2db.tw/Breath_of_Aldur) pairs tiers whose numeric ranges can differ; no verified before/after numeric witness establishes preservation, remapping or rerolling. The equal-range rule is therefore a conservative coverage boundary, not a claimed game rule. |
| Serle's Triumph | Adds one suffix capacity on Magic and Rare items, and one to total explicit capacity, when its socket is occupied. The Rune is socket-bound and cannot be replaced. The augment's `All` target is limited by the canonical socket map; jewellery is only included through an exact native socket exception. | The live session witness raises Rare Body Armour suffix capacity from three to four. Capacity helpers and validation read this bonus; the report does not claim a full extra suffix craft on every compatible class. [PoE2DB](https://poe2db.tw/us/Serles_Triumph) exposes its current identity and `+1 Suffix Modifier allowed` effect. |
| Astrid's Creativity | Current engine behavior gives a Rare item one extra crafted-modifier slot while the Rune occupies a socket. Replacing it removes the bonus; retained-craft state prevents the item from saving with an invalid crafted-modifier count. | The runtime witness checks the limit from one to two, accepts a different compatible replacement and returns the limit to one. This conflicts with the current [PoE2DB Augment index](https://poe2db.tw/us/Augment), which marks Astrid socket-bound. The pinned record has no bound field and the helper currently permits replacement. Treat replacement as modeled behavior, not settled live-game parity. |

## Warping pools and corruption restrictions

The six influence Runes expand a target base's eligible modifier pool using raw
modifier IDs, type, domain, generation type, tags, level and spawn weights.
Pool construction combines the base pool with the applicable influence tags,
respecting first matching weights and zero-weight exclusions. At item level 85,
the focused audit counts 17 Chronomancy, 11 Soul, 30 Berserking, 28 Marksman,
23 Decay and 7 Destruction candidates across its first per-class witnesses.
The full [influence audit](POE2-WORKSHOP-INFLUENCE.md) records exact base/mod
pairs.

GGG's [0.5.4 patch notes](https://store.steampowered.com/news/posts/?enddate=1782363728&feed=steam_community_announcements)
restrict nine Warp Augments on Corrupted or Sanctified equipment: Astrid's
Creativity, Katla's Gloom, Kolr's Hunt, Medved's Tending, Raven-Touched Shard,
Serle's Triumph, Thrud's Might, Uhtred's Sidereus and Vorana's Carnage. The
runtime enforces this even though the pinned RePoE rows do not carry that
restriction. Existing sockets after ordinary corruption can still be used by
compatible Augments where the explicit restriction does not apply.

On native jewellery, ordinary target matching uses the mapped effect class,
but influence-pool expansion is blocked unless a pool is verified for the
jewellery base. This leaves native-socket cases unresolved for Vorana's
Carnage on Corona Amulet; Cadigan, Katla and Kolr on Grasping Ring; and Uhtred
on Stalking Belt. Other compatible socket effects use the exact native socket
and mapped effect class.

## Shared limits and socket-bound state

The special-rule table contains 93 identities: 73 Aldur-derived Rune outputs
and 20 special inputs. The current implementation marks 90 identities
socket-bound. The four Aldur conversion Runes and all 73 derived Legacy Runes
are bound. Serle's Triumph is bound. Masterwork is consumed rather than saved.
Astrid is currently replaceable in code despite the contrary PoE2DB index
label noted above.

Canonical shared limits apply among an item's sockets. This includes the shared
`1 Aldur's Legacy` limit on the derived Legacy Runes, even when two outputs have
different names. It does not imply that the engine tracks all items equipped
by a character. `IdolCorrupted1` through `IdolCorrupted3` are item identity/tier
names with the `corrupted_idol` tag; they are not Corrupted-item requirements
or socket transformations. Four Atziri Soul Core Augments have separate
forced-change behavior in the corruption engine; ordinary compatible socket
placement remains legal.

## Report and sources

The current [socket witness matrix](POE2-WORKSHOP-SOCKETS.json) covers 318
identities and 2,999 runtime rows across 27 canonical socketable classes. It
records 308 supported identities, 10 partial identities, no blocked identities
and no implementation gaps. The nine special witnesses cover Masterwork,
Astrid, Serle, Cadigan, Aldur's Legacy and four conversion Runes. Native socket
coverage is reported separately, including the five unresolved native special
interactions listed above.

- [Pinned RePoE data](https://github.com/repoe-fork/poe2/tree/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data)
  and local `data-sources/poe2/items/provenance.json` identify the implementation
  snapshot.
- [PoE2DB Augment index](https://poe2db.tw/us/Augment) provides current names,
  effects and socket-bound labels; its patch may differ from the pin.
- [PoE2DB Aldur's Legacy](https://poe2db.tw/us/Aldurs_Legacy) lists the output
  Rune identities used by the source-name mapping.
- [PoE2DB Serle's Triumph](https://poe2db.tw/us/Serles_Triumph),
  [Astrid's Creativity](https://poe2db.tw/us/Astrids_Creativity) and
  [Grasping Ring](https://poe2db.tw/us/Grasping_Ring) provide individual
  metadata and effect corroboration.

Focused checks from `Path of Exile App/`:

```powershell
node --experimental-strip-types --test crafting-engine/test/poe2-workshop-augment-special.test.ts
node --experimental-strip-types --test crafting-engine/test/poe2-workshop-augment-conversion.test.ts
node --experimental-strip-types --test crafting-engine/test/poe2-workshop-influence.test.ts
node scripts/poe2-workshop-sockets.mjs --check
```

These checks demonstrate the current model against pinned data and documented
live evidence. They do not establish full game parity or simulate every
conditional effect.
