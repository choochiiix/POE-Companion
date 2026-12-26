# Theorycrafting socketable rules

`calculation-engine/poe2/discovery/socketables.ts` maps a small set of socketable
effects whose exact source wording and, where available, structured stats can be
checked. It exports `socketableRules`, a `Mapper`. The main discovery index registers it alongside generic delivery, damage and defence rules.

## Mapped evidence

- Emergent Possibility on Gloves gains 1% of damage as extra damage of a random
  element for each Rune socketed in equipped items. The rule is count-gated by
  `augment:socketed-rune`. It preserves the random element as an unresolved outcome
  and does not calculate an element-specific damage value.
- Its separate Gloves bonded modifier, “20% increased Elemental Damage,” is mapped
  as a global player damage modifier and remains gated on bonded state.
- Carved Majesty on Body Armour adds 3 Spirit per Idol socketed in equipment. The
  rule is count-gated by `augment:socketed-idol`.
- Cadigan's Epiphany on Gloves destroys all Augment Sockets on that item and creates
  a Jewel Socket. Both sides are represented as a same-item socket tradeoff. A
  concrete equipment instance must still bind the placement and destroyed sockets.
- `JewelAilmentEffect` and `JewelAilmentThresholdfromEnergyShield` require exact
  text, structured stat ID, and 8–12 source range. Their effect also requires an
  eligible and rolled affix on a socketed Jewel. No affix roll is chosen.

## Active equipment and Jewel evidence

`renderer/src/features/poe2/discovery/socket-context.ts` checks the actual saved
item, position, socket capacity, occupied slots and augment definitions with the
Workshop validators. Only a locked, selected host in the active set can supply
placement. The engine rechecks its slot, source tags and allowed target. A matching
name does not establish placement. Each physical Rune or Idol position contributes
once to its count. Target and bonding gates include the exact augment ID. An
unverified bond remains separate even when placement succeeds.

A verified Cadigan's Epiphany topology has zero remaining Augment Sockets and one
Jewel Socket on the changed Gloves. It does not consume sockets on other items.
Unknown socket topology, invalid position, incompatible target or wrong weapon set
cannot contribute an active effect.

An affix candidate needs the exact base pool, tags, spawn weights and item-level
evidence. Jewel affixes also need an actual roll and legal placement. Discovery can
show the missing checks and accept a temporary declared assumption. It never equips a
Jewel as ordinary gear or assigns its roll. Of 68 listed tree sockets, 60 meet the
ordinary socket test. Seven have special or unsupported identities and `43398` is
absent from the pinned tree. A radius effect such as `JewelRadiusNotableEffectNew`
still requires a known socket, radius and allocated nodes in range.

The audit includes 318 augments with 1,046 clauses, of which 127 are mapped and
919 unresolved. A named effect such as Raven-Touched on a Helmet cannot establish
a granted passive without matching evidence.

## Amulet instillation

`calculation-engine/poe2/discovery/instillation.ts` joins the generated recipes from
`scripts/poe2-workshop-distillation.mjs` to current public tree nodes by exact
`sourceId`. It also checks the tree node name and that at least one normalized
passive clause matches the public tree's exact stat text. The recipe generator
selects passive notables and Zarokh's Gift with a three-emotion recipe. It currently
emits 959 recipe records from `data-sources/poe2/tree/source-1.0.0/data.json`.
The focused source join verified all 959 generated IDs against one public-tree node,
one normalized passive, and at least one exact stat clause.

`indexInstillations` builds a separate, on-demand recipe index, keyed by the exact
passive and ordered currency IDs. `AmuletRecipes.tsx` exposes the lookup from an
Amulet or a matching passive in the source inspector. Choose the three emotions in
order to narrow the list, or start from a notable to see its ingredients and clause
references. The join checks exact source IDs, names and normalized stat text. Two
tree labels have trailing whitespace. Trimming that whitespace never changes the
source ID or raw evidence.

The local compatibility check follows `crafting-engine/poe2/distillation.ts` and its
`canInstill` guard. The 13 available ordinary and concentrated currency records
exclude ancient emotions. The 1,727 installed-effect clauses stay outside the
ordinary combat and pathing rules. They describe a separate grant requiring
`item:amulet` and `item:instilled-notable:<recipeId>`. Recipe access alone does not
establish ownership, installation, allocation or a point saving. Inspection performs
no crafting action. See the [catalog audit](theorycrafting-catalog-audit.json).
