# Additional gem quality effects

The pinned skill catalog preserves `quality_stats` as `qualityLines` and
`alt_quality_stats` as `alternateQualityLines`. These additional effects apply
when Advanced Thaumaturgy is allocated.

## Source evidence

- Tree node 14429, source ID `AscendancyMercenary3Notable4`, is Advanced
  Thaumaturgy, a Gemling Legionnaire notable. Its text is “Gem Quality grants
  Socketed Skills an additional effect.”
- [Pinned PoB2 ModParser](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Modules/ModParser.lua#L3453)
  maps this text to the `GemlingQuality` flag.
- [Pinned CalcSetup](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Modules/CalcSetup.lua#L1153)
  sets `useAltGemQualityStats` from that flag on allocated nodes.
- [Pinned CalcActiveSkill](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Modules/CalcActiveSkill.lua#L81)
  passes the flag to the skill-instance stat builder.
- [Pinned CalcTools](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Modules/CalcTools.lua#L161)
  adds alternate stats to ordinary stats only when the flag is set. It
  truncates each coefficient times gem quality. Catalog coefficients use
  thousandths per quality point. For example, the pinned Frost Wall
  `ice_crystal_maximum_life_+%` coefficient is 5000, yielding 100% at 20 quality.

The current pinned catalog contains 323 active gems with additional quality,
486 stat sets, 486 lines and 183 distinct stat IDs. No support gems have
additional quality lines. Eleven lines have empty display text and 19 have
multiple source IDs. The source IDs and values remain available in the catalog.

## Implementation boundary

The existing calculation does not activate these lines. Supporting them
requires verifying the allocated ascendancy node and its applicability to the
socketed skill, mapping the relevant source stats and their conditions, and
adding the resulting modifiers alongside ordinary quality. Unmapped effects
must remain visible as unresolved. Examples include Arc's remaining-chain
damage and Fireball's chance to fire additional projectiles, which require
separate delivery context. The allocated passive establishes activation for
applicable socketed skills.
