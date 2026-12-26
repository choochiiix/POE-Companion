# Theorycrafting source catalog

The offline discovery catalog is an in-memory normalized view of the checked-in renderer
snapshots. `calculation-engine/poe2/discovery/catalog.ts` retains source identity, wording,
structured stats, source references, variants, skill definitions, passive choices and source
artifact revision. It does not treat a source entity as an equipped or allocated build piece.

## Rebuild and audit

Run `node --experimental-strip-types scripts/poe2-discovery-audit.mjs` from this app directory.
The command reads only checked-in local snapshots, normalizes them, indexes them through
`buildIndex`, and writes `docs/theorycrafting-catalog-audit.json`. It records SHA-256 hashes for
each input, entity and clause denominators, recognized rule coverage by broad mechanic family,
unresolved examples, empty records and known grant gaps. A repeated run with unchanged inputs
produces the same substantive report and catalog revision.
The in-memory revision uses a deterministic 64-bit FNV-1a fingerprint over sorted normalized
entities and source manifests. This is a cache identity, not a security check. The audit JSON
stores SHA-256 digests for each snapshot and source/import manifest for reproducibility.

The audited index contains 19,456 records and 58,794 clauses, including 2,277
source definitions and 480 noise clauses. 4,341 records have no standalone clause.
The index maps 7,202 distinct clauses and retains the rest for inspection. One rule
can cover multiple source levels, and one clause can support several effects.
The 6,929 executable effects comprise 3,801 structured mappings, 2,208 reviewed
mappings and 920 partial mappings. A partial rule keeps its unresolved conditions.
All effect citations resolve. These numbers include access, prerequisites and
prohibitions. They do not measure whole-build numerical coverage.

The audit separates definition clauses from authored lines, actual rule families
from text buckets, and empty sources from malformed ones. For example, there are
159 conversion effects, 159 trigger effects, 36 drawback effects and 24 payoff
effects. Generic delivery and defence effects are counted separately. All 140
referenced item grants have source matches. The index still flags 165 grant
warnings, including 8 conflicting grants and records with multiple possible
skills. Re-run `npm run poe2:discovery:audit -- --check` to compare the full report.

## Inputs and version scope

| Public snapshot | Source path / generator | Version note |
| --- | --- | --- |
| `items/items.json` | `data-sources/poe2/items/`, `scripts/poe2-items.mjs` | RePoE data version 1.0.0.2.8, supplemented by pinned PoB2 v0.26.0 unique text and reviewed unique evidence. Its provenance explicitly does not claim exact Hotfix 9 alignment. |
| `skills/data.json` | `data-sources/poe2/skills/`, `scripts/poe2-skills.mjs` | RePoE 1.0.0.2.8 plus pinned PoB2 skill-card data. Public game label is 1.0.0 Hotfix 9. |
| `tree/tree.json` | `data-sources/poe2/tree/`, `scripts/poe2-tree-import.mjs` | Separate PoE2 tree 1.0.0 export, with its own revision. |
| `theory/index.json` | `data-sources/poe2/theory/`, `scripts/poe2-theory-import.mjs` | RePoE terms, separately versioned and hashed. |
| `augments/index.json` | `data-sources/poe2/augments/`, `scripts/poe2-augments.mjs` | 318 included entries, 18 source records reported missing by its snapshot. |
| `character/classes.json` | `data-sources/poe2/character/`, `scripts/poe2-character-import.mjs` | Class and ascendancy list, separate from the tree source. |

Dataset versions and game patch labels are retained independently. The normalizer does not
combine source snapshots or imply that matching patch labels establish identical revisions.

The catalog audit checks the shape of source collections when they are present. Full versioned
snapshots must contain their family collections, and present collections must match the source
contract. Item bases, uniques, modifier rows, skill gems, passive-tree nodes and jewel-slot IDs,
theory terms, augment entries, and classes are checked independently. A malformed collection is
reported with its family and up to four examples while other valid collections continue to
normalize. Small unversioned fixtures may provide only the collections they exercise. This
distinguishes a deliberate partial test fixture from a versioned snapshot that silently lost a
required array. The tree's `jewelSlots` collection is specifically a list of string node IDs.

## Identity and clause handling

Unique item versions are separate records. Tree nodes with selectable variant effects are also
expanded into one record per effect, while preserving a base node without variant clauses. Their
IDs end in the source `effectId` and retain a source-derived display label. For example, current Yoke is
`unique:unique:270@variant-2`, with `rawId` `unique:270`, `variant` `Current`, and
`selectable: true`. Historical Yoke is `unique:unique:270@variant-1` and is marked unavailable
for unpinned current searches. Unique rows without a version list are retained as
`unique:<rawId>@unversioned`. Their clauses are not merged with other items or variants.

Skill and support records preserve primary definition ID, source-defined delivery restrictions,
types, manual-use state, part, level-specific stat lines and stat IDs. Each active skill's
delivery definition has a separately labeled `:identity` clause. Weapon records similarly have
a synthetic equipment-slot identity clause. Those clauses state the source definition and do
not imply that the item is equipped or the skill is used.

The Yoke payoff is split across two adjacent PoB lines. The normalizer joins only the exact
anchored Yoke pair “Enemies take … for each Elemental Ailment type among” and “your Ailments on
them”, retaining both source IDs and the pre-joined wording. It does not join other adjacent
item text. Bracket alternatives are rendered using the right-hand form while the original text
is retained. RePoE modifier ranges remain available in text and range metadata. Source-specific
numeric stat IDs and fixed values remain in `stats` and `statIds`.

## Oro's Sacrifice grant audit

The pinned RePoE `uniques.json` record 449 contains identity and artwork fields only. The
generated item is skeletal, with no explicit mods or granted skills. The item generator copies
`skills_granted` from source base records and has narrowly verified display-grant handling for
Raise Shield, Parry and Spear Throw. Its reviewed unique evidence can also add grants from a
`referenceImplicits` field after validating the unique identity, modifier groups and citations.
No checked-in record links Oro to Infernal Step through an implicit, grant row or
skill definition. The separate Infernal Step definition is available. An item name,
flavor text or icon supplies no missing grant identity. No grant was inferred or added. This remains an explicit gap in the audit
JSON. A source-backed addition can be made through the existing reviewed implicit mechanism
once the pinned evidence exists.

## Known coverage limits

Most records are available as source text, but source text is not equivalent to a reviewed
mechanical mapping. Unsupported text stays visible as unresolved research material. A number of
passive nodes and bases legitimately carry no standalone clause. Terms with no definition also
remain counted. The audit JSON has exact counts and representative examples by coarse mechanic
bucket. Rules should be added only with source-backed scope and tested near-miss cases.

## Affix source binding

`calculation-engine/poe2/discovery/affixes.ts` builds a small lookup over base and affix entities.
The per-base modifier-pool links remain the original source arrays, and the lookup stores link
references rather than copying the 278,240 link records. `checkAffixEligibility` requires the
exact modifier ID to occur in the proposed base's `modPoolLinks`, checks the source spawn weights
against the base's raw source tags, and applies that link's `requiredItemLevel` when an item level
is supplied. If the proposed item level or raw tags are missing, the result stays explicitly
unverified. A link/weight contradiction is also surfaced instead of treated as compatible.

The catalog integration contract is to retain `base.modPoolLinks` and raw `base.sourceTags`, plus
`affix.affixType` and `affix.spawnWeights`, by reference to the normalized source rows. The helper
exports `buildAffixPoolIndex`, `checkAffixEligibility`, and `affixCompatibilityFact` for the
index and legality layers to use when they have a concrete proposed base.

The `attributeAffixRules` mapper recognizes the complete Strength, Dexterity and Intelligence
modifier clauses only when their structured stat ID and range agree with the text. The resulting
rule is gated by a base-compatibility fact and retains the source range on the clause. Its
explanation names the range and records that no exact affix roll has been selected. It therefore
describes a possible threshold contribution without claiming that the modifier is present or
assigning an invented roll.

## Jewellery socket target classes

The catalog carries `socketClass` only for a base whose native implicit ID is verified by the
crafting engine's `socketTargetClass` helper. The three pinned cases are Corona Amulet as Helmet,
Grasping Ring as Gloves, and Stalking Belt as Boots. A unique receives the same field only when
its exact `baseId` resolves to one of those base records. The source base's real item class,
requirements, and equipment slot remain unchanged. Malformed raw implicit data prevents the
socket-class classification and creates a malformed-source issue instead of trusting a partial
implicit line.

An ordinary Jewel Socket identity clause is emitted only when the node has type `jewelSocket`,
sets `isJewelSocket: true`, occurs by exact node ID in `tree.jewelSlots`, has the canonical name
`[Jewel] Socket` or `Jewel Socket`, has no source stats, and is not an ascendancy node. Special
Sinister sockets, Crystalline Phylactery, and Zarokh's Gift retain their source lines without
being treated as ordinary Jewel Socket access. Public `tree.jewelSlots` also contains ID `43398`
without a matching `tree.nodes` record. It is excluded rather than represented by a synthetic node,
and the offline audit reports this dangling source-list ID.
