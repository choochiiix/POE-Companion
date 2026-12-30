# PoE2 Market 1.0 and 1.1

From the app folder, run `node crafting-ui/server.mjs`, open [the local app](http://127.0.0.1:4317/), and open **Market**. The [#market](http://127.0.0.1:4317/#market) route opens the workspace directly. Market never changes a build, Workshop session or calculation provider.

## Windows overlay compatibility

Market now contains Explorer, Compare and Converter. The live equipment search and
overlay configuration have been retired from the Market screen. Existing desktop
bridge and capture code is retained for compatibility. Opening Market does not
register a shortcut or send a trade search. Historical settings and archives are
left intact.

### Main-window bridge contract

The main workspace mounts `LocalTradeReview`, which connects `TradeMainWindowBridge` to the
current Lab entry. It sends the character name and a short-lived revision token to the
overlay. Switching builds or changing the name, build, goals or encounter changes the token.
On a local comparison, the main window receives this payload.

```ts
{
  text: string; // complete copied item text
  league: string;
  context: { characterName: string; revision: string };
  manualOffer?: { amount: string; currency: string };
}
```

The main window rejects stale context before it evaluates a candidate. Refreshing compares
the same item against the newly displayed character. Saving a Vault copy or trying a
separate build requires an explicit action. See `npm run poe2:decisions` for the offline
test with a simulated desktop bridge and blocked live trade routes.

The old live search, league and item parsing endpoints have been removed. The
desktop comparison window shows copied equipment and an optional manual price.
It does not request offers. Run `node scripts/test-live-trade.mjs` for an offline
regression check and `node scripts/test-trade-overlay.mjs` to exercise the isolated
Electron bridge on Windows.

## First use and network access for cached estimates

Every server starts offline. The app reads its connection state from the local server. A new database contains no prices. Local development uses the [project repository](https://github.com/choochiiix/POE-Companion) as the provider contact by default. Set `POE_MARKET_CONTACT` before launch only to override it.

Choose **Go online** in the top toolbar on any screen to discover leagues and start automatic updates for the Item library, Market, crafting costs and note price checks. The first league is the default. Choose a different league in **Market**. That choice persists even if the league becomes archived. Select an active league to resume collecting estimates. Open the update status beside the league selector to check coverage, individual errors and trade history bounds. **Go offline** stops background requests for all windows using this server. Closing a tab leaves the server running. Manual refresh only requests due feeds.

Background sync requests public league, category and trade digest data. Cached Explorer searches, builds and quantities stay local. It uses local artwork first. Personal direct mode can also cache selected raster icons from approved provider hosts. Shared or packaged clients use local and cached art with an initial fallback. Packaged clients require the [shared relay](MARKET-RELAY.md) for background data. No relay is deployed by this project.

## Prices in the Item library

The gallery and list in **Item library → Uniques** show cached estimates for unambiguous name and base matches. Select a card to see the league, poe.ninja estimate, listing count and observation age. Browsing prioritizes the selected equipment category in the existing queue. Item names stay local. The first sync may take a few seconds. Prices are estimates from periodic snapshots, so individual offers and rolls may differ.

The inspector matches the unique name and base type. Expand **Other bases and variants** for alternate versions. If the catalog lacks a distinct base, compare the labelled provider rows. Historical catalog versions do not have separate market estimates.

Uniques use the same automatic denomination as Market, including alternate bases. Hover over an estimate or focus the inspector price to compare amounts in other orbs. A missing rate for a fractional Divine estimate is marked **<1 Divine Orb** with a warning. The gallery skips estimates that lack a reliable conversion.

After rebuilding the renderer, run `node scripts/test-poe2-unique-prices.mjs` from the app folder for an isolated Edge check with a local fixture relay.

## Reading prices

Open an Explorer row to inspect the price, activity and history. Auto quotes a currency against a different orb when a compatible rate exists. The inspector requests history in the displayed unit using the rate at each observation. Select a quantity or enter your own to value a stack. Expand **Price source & timing** for the original timestamps.

Short histories show dated bars with the value and the change since the previous observation. Longer histories use a time axis with gaps where data is missing. Use **Volume** or **Listings** to inspect activity, and **GGG history** for historical exchange data where available.

- [poe.ninja](https://poe.ninja/docs/api) supplies current estimates and recent trends. Exchange activity is value in the reported reference currency. Stash activity counts listings. The undated sparklines use provider samples, which can refer to a different highest-volume pair. They do not supply historical prices.
- Currency, Fragments, Abyssal Bones, Uncut Gems, Lineage Gems, Essences, Soul Cores, Idols, Runes, Omens, Expedition, Liquid Emotions, Catalysts, Verisium and Forgemarks & Bloodmarks use exchange overviews.
- Unique Weapons, Unique Armour, Unique Accessories, Unique Flasks, Unique Charms, Unique Jewels, Unique Relics, Unique Tablets and Precursor Tablets use stash overviews. The exact wire names and labels live in `crafting-ui/market/ninja.mjs`.
- Prices are quote units per base item. Converter totals add quantity × source price / target price from one Currency snapshot. Missing or invalid legs produce partial totals. These are estimates. No trade execution or fill is implied.
- The local observation time is the successful sampling time when the source supplies no timestamp. A 304 updates the check time only. The scheduler serializes jobs, normally three seconds apart, and waits at least an hour per successfully sampled league/category. Failures use exponential delays with jitter and respect later retry deadlines. Prices older than two hours may be stale.
- Change uses the closest sample within one hour of the target, with a positive starting price. Currency conversions use nearby compatible reference observations within one hour, never a current rate retroactively. The raw rates map is retained separately. A rate-only reference is priced only when priced lines establish direction. Movers require a seven-day comparison and at least one primary unit of comparable exchange volume. Rankings exclude listing counts.
- [GGG Currency Exchange](https://www.pathofexile.com/developer/docs/reference#currency-exchange) provides historical aggregates across leagues. A single checkpoint advances atomically with a digest. The continuation is interpreted as the boundary following the completed hour. The importer requests one page per minute while catching up and waits for the next UTC hour on a stationary cursor. Unknown pairs stay in SQLite. The versioned four-currency crosswalk uses local base IDs for Divine, Exalted, Chaos and Mirror. Live provider ID compatibility and cursor timing still need verification. Stock and ratio dictionaries are retained. Ratio extrema are not plotted without verified orientation.
- Traded prices divide summed quote amounts by summed base amounts, with daily UTC buckets beyond seven days. For local periods longer than 90 days, points are daily sample means with the last observed activity. The displayed mean is arithmetic across available chart points. Gaps are unknown. League means all available history. Neither source establishes complete coverage. The responsive SVG chart ships in the lazy Market bundle so it needs no CDN, chart runtime or canvas lifecycle. Keyboard arrows inspect points, and the observations table provides numeric values.

## Using Market

With an empty cache, enter the two quantities under **Check a trade** to calculate a unit price. This uses only local artwork and your inputs. **Start price updates** is an explicit opt-in to the same background updates as **Go online**.

- **Explorer** searches across categories. Clear the search to return to the selected category. Sort with the column headings, filter by gainers or losers and open **More filters** for price limits, activity and item properties.
- **Auto** uses Exalted Orbs for small amounts and switches to Chaos and then Divine when the unrounded amount buys a whole orb. Rates come from the same league and must be within an hour of the item observation. Prices show at most one decimal place. A positive amount below one tenth displays as **<0.1**. Hover over a price or focus it to see conversions and the observation time. The selector also offers fixed denominations.
- **Compare** uses up to five pins per league. Compare percentage movement or quoted prices over the same period. Sorting, limits and historical charts keep one reference currency across items so that switching display units cannot reorder results.
- **Converter** values one or more quantities in a target currency from a compatible cached snapshot.

Select a trend in Explorer or an item in **Watchlist** to open its history. Watchlist includes your pins, benchmarks and other active items up to five rows. Its 1D, 7D and 30D periods change both the percentage and the graph. Each local range ends at the latest observation. Missing observations leave gaps.

Price history uses a percentage scale for narrow spreads that would produce duplicate rounded labels. The tooltip still reports the observed price. Switch to **Volume** or **Listings** for activity. Hover, use the arrow keys, or press Home or End to inspect observations. Zoom and pan update the summary and data table to reflect the visible period.

## Service and storage

Use Node 22.18+ with built-in SQLite. The standalone directory is `%LOCALAPPDATA%\ExileCompanion\market` on Windows, falling back to the home directory when LOCALAPPDATA is absent. Electron passes its userData market subdirectory. An absolute `POE_MARKET_DIR` overrides either for testing. Do not point it into the app or repository. The schema is version 1 and uses WAL. Preserve the entire directory when backing up with the server stopped. There is no automatic pruning. Disk use grows with successive item observations, imported active pairs across leagues and cached icon bytes. An incompatible or inaccessible database leaves other features usable. Check free space, version and write permissions before restarting.

Comparison pins use the origin-local key `poe-companion:market-compare:v1:` followed by the URL-encoded league name. Legacy Portfolio, Shopping, Trade Journal and Mapping Log records remain in storage and are recognized by archive import and export. Back up renderer records separately from the SQLite observations.

The main server and preview share `crafting-ui/market/api.mjs`. Vite proxies the prefix to preview. All paths below start with `/api/market/`. Use URL-encoded parameters, epoch milliseconds for times and provider seconds only for the GGG cursor. JSON is same-origin and uncached at the HTTP layer. The renderer coalesces identical requests and invalidates on feed revisions.

| Method and path | Contract |
| --- | --- |
| GET status | Sync flags, selected league, leagues, categories, feeds with checked/success/data/next/error when available, global first/last and cursor |
| GET leagues / categories | Ordered league objects with archived flag, or exact type/label/feed registry |
| GET rates | league → current Currency rows in primary units |
| GET dashboard | league, quote → cards, gainers, losers, active, volumeUnit and eligibility |
| GET overview | league, optional quote, type, q, min, max, activity, baseType, rarity, corrupted (true or false), direction (up or down), sort (name, price, volume, listings, time or change), dir (asc or desc), offset and limit (1–100) → items and total |
| GET item | league, type, id, quote → item with changes or null |
| GET series | league, type, id, quote, from, to, source (local or ggg) → points, step, unit, activityUnit and source. GGG requires a non-identity Currency pair |
| GET art | key supplied in a response → cached raster or 204. No URL parameter |
| POST sync | Query action online, offline, refresh, pause, resume, select (league) or prioritize (type). Send same-origin Origin and X-Market-Control header set to 1. Returns status |

Invalid parameters return 400, disallowed origins 403, unknown endpoints 404, unsupported methods 405 and storage failures 503. Sync errors remain in feed status so cached reads still work.

## Verification

Run from the app directory after building the renderer. These commands do not need npm wrappers.

```powershell
node --experimental-strip-types --test crafting-ui/market/*.test.mjs renderer/src/features/poe2/market/*.test.ts
node scripts/test-market-runtimes.mjs
node scripts/test-market.mjs
node scripts/test-poe2-independence.mjs
node scripts/test-poe2-workshop.mjs --check
```

The first three have pnpm aliases `market:test`, `market:runtimes` and `market:qa`. Browser checks use installed Edge and Playwright, optionally resolved via PLAYWRIGHT_MODULE. Fixtures are synthetic. Screenshots and databases go to temporary directories. For an explicit network check, run `node scripts/market-live.mjs` (`pnpm market:live`). This uses isolated storage and the paced scheduler for a single pass, reporting each category, response keys, dates and unverified feeds. Do not repeat it to bypass provider cache periods.


## Verification record · December 22, 2026

Node 24.24.0 and Edge were used on Windows. The baseline and final app suite each passed 907 tests. Both package typechecks passed. The renderer used its installed TypeScript and Vite executables because pnpm stopped at an ignored esbuild install script. The new lazy Market chunk measured 37.83 kB JavaScript and 24.96 kB CSS before compression, 11.51 kB and 5.29 kB gzipped. Existing large bundle and module directive warnings remain.

| Gate | Result |
| --- | --- |
| Real providers | Blocked. The opt-in command exited before external requests because neither a real contact nor a relay was configured. All 24 live categories, live league discovery, the GGG hour interpretation and production rate direction remain unverified. |
| Category coverage | Passed with synthetic payloads for 15 exchange and 9 stash categories. Built Edge opened each category and detail, checked price/activity units, changed range and returned. An archived empty category was also exercised. |
| History | Passed with fixtures. The last browser run imported 25 synthetic hours from 2026-12-22 02:00 UTC through 2026-12-23 02:00 UTC. Reopen tests recovered exchange and stash estimates, multi-league trades and the global cursor. No real hours were imported. |
| Arithmetic | Passed with synthetic data, including 3 × 20 / 5 = 12, inverse direction, missing conversions and volume-weighted 70 / 4 = 17.5. |
| Reliability | Passed the covered scenarios. The 66 focused tests include retries, 304 handling, rollover, cancellation, invalid payloads, schema refusal, storage failure, offline reopen and relay coalescing. Actual disk exhaustion and upstream rate policies were not induced. |
| Visual and regression | Inspected overview captures at 1440, 1100, 900, 768 and 390 pixels and checked the narrow converter. Edge exercised reduced motion, keyboard return focus, chart expansion, GGG source, converter, game switching, denied storage and reload. The final fixture pass made 162 loopback Market requests and zero external browser requests. A 5,000-item synthetic SQLite lookup took 75 ms and the smaller cross-category browser search took 46 ms to display results. Timings describe a single local run. |
| Delivery | Rebuilt tracked renderer. Main and preview servers, Vite proxy, Electron as Node and resource filter checks passed. Independence passed. Workshop's stale evidence was regenerated with its recorder, and all 19 browser checks passed with the original guard. No installer or deployment was produced. |
