# PoE2 calculation validation

## Native dependency and provider

The local native provider uses Path of Building Community PoE2 v0.26.0, revision `3d6df1a6600976d50131baa5698e606f31e51db5`, archive SHA-256 `7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8`. Companion data targets PoE2 1.0.0 Hotfix 9. The reference and game patch are distinct version identifiers. The pinned release is December 14, 2026.

On Windows x64, use the following from the application directory. Provisioning requires a network connection once. The calculator subsequently uses local files.

```powershell
powershell -NoProfile -File scripts/pob2-setup.ps1
powershell -NoProfile -File scripts/pob2-setup.ps1 -Check
node --experimental-strip-types scripts/pob2-reference.mjs --capture
node --experimental-strip-types scripts/pob2-reference.mjs
node --experimental-strip-types scripts/test-pob2-native-runtime.mjs
node --experimental-strip-types scripts/pob2-benchmark.mjs
```

The setup script downloads the pinned upstream archive and Python 3.12.10 Windows x64 embeddable package into ignored `node_modules/` and verifies SHA-256 before loading either. A compatible installed 64-bit Python 3.11+ can also host the worker when the portable package is absent. The Python host loads LuaJIT through `ctypes`; the Node server starts it automatically and supervises requests, timeouts, cancellation and shutdown. The UI remains TypeScript and React. For a future packaged Electron copy, `POB2_HOME` can point to a separately provisioned local directory (use `-DependencyDirectory` with setup). The installed default is a `pob2` folder under Electron user data. The normal development default is `node_modules`.

Upstream PoB2 includes the MIT notice for David Gowor and a detailed third-party license inventory for the Lua interpreter, LuaJIT, Lua-cURL/libcurl and other dependencies. The complete notices stay in the locally downloaded archive. This source change ships the Companion worker scripts and no upstream runtime binaries or archives. See the [pinned upstream license](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/LICENSE.md), [release](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/tag/v0.26.0) and [Python package release](https://www.python.org/downloads/release/python-31210/). A future redistribution must include applicable notices and review the third-party runtime and game data terms.

## Independent whole-build corpus

`fixtures.json` identifies the ten runs. `scripts/pob2-fixture-inputs.mjs` contains actual Companion build inputs alongside independently authored upstream XML. `scripts/pob2-reference.lua` executes the upstream HeadlessWrapper directly through the existing probe bootstrap, without importing the Companion mapper, provider or transport. `whole-build-reference.json` contains captured PoB2 metrics and hashes of both inputs. `whole-build-report.json` records the values observed by the production mapping and worker, the tolerance, unavailable metrics, mapping omissions and a separate TypeScript subset comparison. The comparison rejects stale fixture or reference archive hashes. The tolerance was declared before capture as the greater of 0.05 absolute units and 1% relative error.

| Scenario | Available metric comparisons | Illustrative captured values |
| --- | ---: | --- |
| Ranger level 1 | 24 | Life 65, Mana 50 |
| Ranger level 80 | 24 | Life 1,061, Mana 382 |
| Geared physical Rolling Slam | 24 | Selected-skill DPS 2.60718, weapon physical 13–24 |
| Fireball with two linked supports | 24 | Selected-skill DPS 235.27083 |
| Herald of Ash reservation | 24 | Spirit 100, unreserved 70 |
| Weapon set 1 | 24 | DPS 2.60718, armour 0 |
| Weapon set 2 | 24 | DPS 4.97829, armour 20 |
| Authored full PoB2 import fixture | 24 | Life 1,660, Armour 860 |
| Ring modifier edit | 24 | Life 1,692, Armour 860 |
| Fireball level 20 edit | 24 | Selected-skill DPS 455.6875 |

The full fixture has ten equipment slots, rolled items, linked skills and 30 connected passive allocations. It is an authored representative build with a reproducible PoB2 XML import and contains no personal player data. The ten runs matched 240 available native values and recorded 20 unavailable metrics. The TypeScript overlap has 12 matches, 48 differences and 40 unavailable entries across the same resource/resistance comparison. Its offence model remains separately reported because the definitions and coverage differ. These results establish the listed fixtures only. They do not extend to arbitrary unsupported modifiers, all skill parts or full game parity.

The native API emits nullable raw stat fields and metric units in the contract. Character shows native results and separately identified TypeScript metrics. Comparisons use one provider on both sides and suppress native deltas for partial mapping, mismatched skill/part or weapon set. Unresolved roll ranges, unrepresented passive variants, custom overrides, unsupported weapon set 3, and imported configuration beyond the exposed encounter controls are surfaced as omissions. Sockets mapped through modifier text require manual review. Third-party or game-client roundtrips have not been verified.

## Performance and lifecycle

The benchmark uses the same corpus, 3 cold starts and 36 warm samples per provider/transport path. It writes raw times, median, p95, throughput, environment and Node and available native worker memory measurements to ignored `node_modules/pob2-benchmark-report.json`. Cold time includes archive verification, isolated extraction and Lua startup. Warm time includes mapping and evaluation. HTTP time includes JSON serialization and request/response roundtrip. The repeatability test alternates levels and weapon sets and exercises cancellation, startup timeout, forced worker termination and recovery.

December 18 run on Windows x64, Node 24.24.0, Ryzen 7 7700X, 32 GiB system memory.

| Path | Samples | Median | p95 | Evaluations/s |
| --- | ---: | ---: | ---: | ---: |
| Cold native startup and first evaluation | 3 | 4,031 ms | 4,472 ms | 0.24 |
| Warm native mapping and evaluation | 36 | 189 ms | 385 ms | 4.84 |
| Warm native HTTP roundtrip | 36 | 183 ms | 564 ms | 4.52 |
| TypeScript subset | 36 | 4.94 ms | 7.59 ms | 227.78 |

The worker working set measured 1,102 MB (peak 1,115 MB) and the benchmark Node process measured 244 MB RSS. Timings and memory depend on the machine and selected builds.

Fresh verification passed 200 app Node tests, 79 renderer domain tests, the PoE1 Skills browser workflow, both typechecks, PoE1 release comparisons (190/190), PoE2 defence comparisons (11/11), strict source manifest and crafting audit, and the production Vite build. The native browser checks exercised the PoB2 import, ring and Fireball edits, stale response prevention, narrow layout, unavailable-provider retry and PoE1 return. The existing build flow, import, Build Lab and item vault workflows passed. The isolated built preview, Vite development proxy and Electron lifecycle passed, including shutdown of the Electron-owned server.

## Existing reference guards

`report.json` records the analytical and primitive coverage. The executable analytical fixture inputs are in `../reference-fixtures.ts` and are exercised by `calculation-engine/test/poe2-calculation.test.ts`. The external `scripts/compare-poe2-defence.mjs` comparison covers armour and attack hit chance at 1e-9 tolerance. The PoE1 release check remains separate.

```powershell
node --experimental-strip-types --test calculation-engine/test/poe2-calculation.test.ts
node --experimental-strip-types scripts/compare-poe2-defence.mjs
node --experimental-strip-types calculation-engine/reference/v2.68.1/compare.mjs
node --experimental-strip-types scripts/test-poe2-native-qa.mjs
node --experimental-strip-types scripts/test-pob2-entrypoints.mjs
```

Set `PLAYWRIGHT_MODULE` to the installed module for the browser and Electron QA. The scripts use separate profiles and ephemeral ports. The existing browser scripts and the new scripts can run without opening or modifying the working browser save.
