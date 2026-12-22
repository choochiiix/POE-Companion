# Spirit reservation upstream comparison

## December 22, 2026 · Recheck

Both the pinned-table audit and the immutable later-revision audit exited 0. All 19 later grant blocks were present. None contained a flat Spirit cost or an explicit reservation amount. The audit exit validates the fetched bytes and the extraction. The [runtime evidence](../calculation-engine/poe2/validation/phase34-spirit.json) still marks all 680 missing costs unknown. No production pin changed.

The pinned RePoE export is [1.0.0.2.8](https://github.com/repoe-fork/poe2/commit/5fd57bd592f1d08a9768e3283aa14ba7fbc71511), committed December 12, 2026. Its skill records flag reservation for the missing-cost identities but provide no numeric reservation. The pinned PoB2 [0.26.0 revision](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/commit/3d6df1a6600976d50131baa5698e606f31e51db5) was committed December 14.

As a cross-check, the [PoB2 skills history](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/commits/dev/src/Data/Skills/other.lua) shows a December 11 1.0 export and subsequent skill fixes through December 19. The later [revision](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/commit/09b676c5f088b17f57b56087a6102ab59e25bbad) contains all 19 missing-cost inventory grant blocks across the four skill files. None provides a spiritReservationFlat value or a line explicitly identifying a Spirit reservation amount. This later revision does not establish an exact Hotfix 9 cost, and its absence of numeric values is not evidence of zero.

The inventory includes two secondary definitions, Mirage Deadeye's spawn and Projected Mirage's spawn, without independent HasReservation flags. They should not be charged separately on the strength of persistence alone. The other 17 flagged grants still lack verified numeric costs. The pinned RePoE cost_types file describes resource categories; it does not supply skill-specific costs.

Run `node scripts/audit-poe2-spirit-upstream-history.mjs` from the app directory to reproduce the later-revision comparison. This audit fetches immutable upstream files and verifies their SHA256 hashes before extracting exact grant blocks. It requires network access. No downloaded files or production costs are modified.

Blasphemy and Enduring Legacy remain configurable through explicit socket relationships, with source stat IDs identifying the per-socket reservation. The remaining skills require a version-matched numeric source or explicit user-provided cost evidence before they can be calculated reliably.
