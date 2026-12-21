# Pinned Spirit table investigation

The 17 unresolved grants were checked against the pinned RePoE skill records and PoB2 skill, minion, and cost tables. All 17 exact grant IDs occur in the pinned PoB2 skill blocks. None has a numeric spiritReservationFlat or spiritReservationPercent, a minionId reference, or an exact matching Minions.lua key. The raw RePoE grant records contain no Spirit or reservation field keys.

PoB2's [Minions.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/Minions.lua) includes spectreReservation and companionReservation values on individual minion records. Those values apply to selected captured identities. The missing grants do not supply an exact link to a matching minion record, so these values cannot establish their costs. The [Costs.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/Costs.lua) table describes per-use resource costs and has no skill-specific Spirit reservation table.

The pinned RePoE [active skill gem stat descriptions](https://github.com/repoe-fork/poe2/blob/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data/stat_translations/active_skill_gem_stat_descriptions.json) describe the socketed curse and banner reservation stats. Descriptions supply formatting for source stat values and do not supply missing values for the 17 grants.

Run `node --experimental-strip-types scripts/audit-poe2-spirit-pinned-tables.mjs` from the app directory. The audit fetches immutable revisions, checks SHA256 for each table, and prints exact grant matches and numeric fields. Network access is required. No production data is modified.
