# PoE2 Market 1.0 and 1.1

From the app folder, run `node crafting-ui/server.mjs`, open [the local app](http://127.0.0.1:4317/), and open **Market**. The [#market](http://127.0.0.1:4317/#market) route opens the workspace directly. Market never changes a build, Workshop session or calculation provider.

## Live trade and the Windows overlay

Open **Market → Live trade**. Copy English equipment text with Ctrl+C, paste it and choose
**Read item**. Load the official leagues or enter one manually. Check the base, rarity and
selected minimums, then choose **Search live offers**. For magic items, remove affix names
from the base field. You can also enter a base directly. Results show up to ten instant-buyout
asking prices in their original currencies. Open the full search to inspect additional offers.
An empty search does not imply zero value. Matching uses single-number explicit modifiers only.
Review ambiguous lines and unlabelled implicit modifiers before searching.

For the Windows desktop overlay, start Electron with port 4317 free so it can own its server.
In **Market → Live trade**, set the overlay league, choose a shortcut and select **Enable overlay**.
Hover over English equipment in the foreground PoE2 window and press and release **Ctrl+D**.
That manual press sends one Ctrl+C, replaces the clipboard, and checks for fresh item text. The
captured text stays local by default. **Compare locally** asks the main window for its current
character name and revision, then hands the full item text, league, context and optional manually
entered offer to the main window. The comparison uses the current build and encounter.
If either changes before review, select **Refresh comparison**. No price request is needed.
**Copy criteria and item text** creates a clipboard note for a manual search or offer review.
**Check live offers** is a separate, explicit action. It requests the public modifier list, parses
the full pasted text, then sends recognized explicit-modifier minimums to the official trade
website. Use **Edit search filters** to broaden a search if the item has few matches. Close the
overlay or press Escape while it has focus. Choose **Disable overlay** or quit the app to stop the
helper.

Change the shortcut with **Save settings**. Combine Ctrl, Alt or Shift with a letter or digit.
Ctrl+C is reserved. The league and shortcut are stored in `trade-overlay.json` in Electron user
data. Activation lasts for the current session. Windows PowerShell and .NET must be available.
The helper watches foreground window changes and registers the shortcut only for recognized
PoE2 clients. It sends no input when the foreground check fails. Avoid exclusive fullscreen
and running the game at a higher privilege level than Companion.

The optional live path operates independently of the background Market sync switch and relay.
Loading leagues requests the league catalog. Checking an item requests the public stat catalog,
then sends the league, base, rarity, optional unique name and selected modifier minimums to the
official trade website. **Compare locally** keeps the text inside the app. **Copy criteria
and item text** writes the note to the system clipboard. No account credentials are used.
Offer cards show the provider's indexed time when available. Missing ages stay unknown. The
overlay separately labels its configured league and local snapshot version. Do not treat offer
index time as a guaranteed current or executable quote. Identical searches share a 15-second
in-memory cache. Catalogs are cached for ten minutes.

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

### GGG policy review

The [GGG Developer Docs](https://www.pathofexile.com/developer/docs) say clipboard reads for
standalone apps must be visible to the user and may happen only once per manual key press. They
also say apps must use documented resources and that reverse-engineering internal website APIs is
against the Terms of Use. The docs currently say GGG cannot process new application registrations.
The helper's one manual shortcut press and one Ctrl+C capture fit the stated frequency limit, but
that does not establish authorization for the live trade integration. This app's trade-site
interface is undocumented, so its use remains a policy and availability risk. Do not expand or
ship that integration as newly authorized without an owner decision and a permitted documented
resource. The docs also require a visible non-affiliation notice for public or widely available
apps. Review that notice before any distribution.

Source reviewed on 2026-12-26: [Path of Exile Developer Docs, policies and registration](https://www.pathofexile.com/developer/docs)
and [GGG macro guidance](https://www.pathofexile.com/forum/view-thread/2077975). The forum guide
is community-authored; the current Developer Docs are the primary policy source.

The same-origin JSON POST routes `/api/market/trade/parse`, `/api/market/trade/leagues` and
`/api/market/trade/search` require the same control header as sync. Run
`node --test crafting-ui/market/trade*.test.mjs desktop/trade-*.test.cjs` offline.
After rebuilding the renderer, `node scripts/test-live-trade.mjs` checks a synthetic live search
in Edge. `node scripts/test-trade-overlay.mjs` simulates a shortcut capture in Electron and checks
live results, failed copies and shortcut changes. Both use isolated profiles and require Playwright.

## First use and network access for cached estimates

Every server starts offline. The app reads its connection state from the local server. A new database contains no prices. Local development uses the [project repository](https://github.com/choochiiix/POE-Companion) as the provider contact by default. Set `POE_MARKET_CONTACT` before launch only to override it.

Choose **Go online** in the top toolbar on any screen to discover leagues and start automatic updates for the Item library, Market, crafting costs and note price checks. The first league is the default. Choose a different league in **Market**. That choice persists even if the league becomes archived. Select an active league to resume collecting estimates. **Sources** shows coverage, individual errors and trade history bounds. **Go offline** stops background requests for all windows using this server. Closing a tab leaves the server running. Manual refresh only requests due feeds. Live trade searches and the desktop shortcut still require a separate user action.

Background sync requests public league, category and trade digest data. Cached Explorer searches, builds and quantities stay local. It uses local artwork first. Personal direct mode can also cache selected raster icons from approved provider hosts. Shared or packaged clients use local and cached art with an initial fallback. Packaged clients require the [shared relay](MARKET-RELAY.md) for background data. No relay is deployed by this project.

## Prices in the Item library

Select a card in **Item library → Uniques** to see the league, poe.ninja estimate, listing count and observation age. Browsing prioritizes the selected equipment category in the existing queue. Item names stay local. The first sync may take a few seconds. Prices are estimates from periodic snapshots, so individual offers and rolls may differ.

The inspector matches the unique name and base type. Expand **Other bases and variants** for alternate versions. If the catalog lacks a distinct base, compare the labelled provider rows. Historical catalog versions do not have separate market estimates.

For prices below one Divine Orb, the inspector uses the most valuable Chaos or Exalted unit that fits at least once, or a fraction of the cheaper unit. Rates must share the league and reference currency and be within one hour of the item observation. If no rate qualifies, the inspector shows **<1 Divine Orb** and flags the missing rate. Cached prices remain visible offline.

After rebuilding the renderer, run `node scripts/test-poe2-unique-prices.mjs` from the app folder for an isolated Edge check with a local fixture relay.

## Reading prices

- [poe.ninja](https://poe.ninja/docs/api) supplies current estimates and recent trends. Exchange activity is value in the reported reference currency. Stash activity counts listings. The undated sparklines use provider samples, which can refer to a different highest-volume pair. They do not supply historical prices.
- Currency, Fragments, Abyssal Bones, Uncut Gems, Lineage Gems, Essences, Soul Cores, Idols, Runes, Omens, Expedition, Liquid Emotions, Catalysts, Verisium and Forgemarks & Bloodmarks use exchange overviews.
- Unique Weapons, Unique Armour, Unique Accessories, Unique Flasks, Unique Charms, Unique Jewels, Unique Relics, Unique Tablets and Precursor Tablets use stash overviews. The exact wire names and labels live in `crafting-ui/market/ninja.mjs`.
- Prices are quote units per base item. Converter totals add quantity × source price / target price from one Currency snapshot. Missing or invalid legs produce partial totals. These are estimates. No trade execution or fill is implied.
- The local observation time is the successful sampling time when the source supplies no timestamp. A 304 updates the check time only. The scheduler serializes jobs, normally three seconds apart, and waits at least an hour per successfully sampled league/category. Failures use exponential delays with jitter and respect later retry deadlines. Prices older than two hours may be stale.
- Change uses the closest sample within one hour of the target, with a positive starting price. Currency conversions use nearby compatible reference observations within one hour, never a current rate retroactively. The raw rates map is retained separately. A rate-only reference is priced only when priced lines establish direction. Movers require a seven-day comparison and at least one primary unit of comparable exchange volume. Rankings exclude listing counts.
- [GGG Currency Exchange](https://www.pathofexile.com/developer/docs/reference#currency-exchange) provides historical aggregates across leagues. A single checkpoint advances atomically with a digest. The continuation is interpreted as the boundary following the completed hour. The importer requests one page per minute while catching up and waits for the next UTC hour on a stationary cursor. Unknown pairs stay in SQLite. The versioned four-currency crosswalk uses local base IDs for Divine, Exalted, Chaos and Mirror. Live provider ID compatibility and cursor timing still need verification. Stock and ratio dictionaries are retained. Ratio extrema are not plotted without verified orientation.
- Traded prices divide summed quote amounts by summed base amounts, with daily UTC buckets beyond seven days. For local periods longer than 90 days, points are daily sample means with the last observed activity. The displayed mean is arithmetic across available chart points. Gaps are unknown. League means all available history. Neither source establishes complete coverage. The responsive SVG chart ships in the lazy Market bundle so it needs no CDN, chart runtime or canvas lifecycle. Keyboard arrows inspect points, and the observations table provides numeric values.

## Workspace and personal planning

Market opens in **Explorer**. Choose a category or use the Market search to find items across
all categories. Clear the search to return to your selection. Sort by **Activity** to see the
most active items, or sort by **Change** and use **More filters** to see gainers or losers.
**Sources** shows category coverage and freshness. **Converter** uses compatible cached currency rates.

Choose **Watchlist** in Explorer's category list for your **Compare** pins and benchmark currencies.
Short lists include other active items until there are five rows. Only items you pin are saved.
Sort by **Item**, **Price** or **Change**. Choose **1D**, **7D** or **30D** to change both the
percentage and the trend line. Each range ends at the item's latest cached observation. A dash
means there is too little comparable history, and breaks in the line mark gaps in observations.

Select a row to expand its chart, then choose **Item details** to pin it or track it in
**Portfolio**.

- **Portfolio** records user-entered holdings and thresholds, highlights observed prices and estimated exposure, and supports local export. Its **Portfolio P&L** journal records manual buys and sells, tracks FIFO costs, and distinguishes realized values and open positions. Enter price, denomination and quantity explicitly. These entries are your private accounting inputs.
- **Shopping** creates named purchase baskets. Add cached items, set quantities, fill progress, budget, target prices and priority. The planner distinguishes estimated costs, unavailable legs and tracked shortlist values. It can copy a remaining shopping list for manual use.
- **Mapping log** records a timed mapping session, entry cost and manually entered loot and consumption. Finish to freeze the recorded values, and repeat setups or compare strategy labels and recorded value per hour across compatible runs. Results describe the recorded runs using their frozen price estimates. Export the local JSON log when needed.
- **Workshop → History** includes a crafting cost panel based on recorded consumption, exact cached identity matches and manual overrides. Missing prices remain visible. **Item Vault → Sale staging** separately records intended asking prices, exports plain-text WTS drafts and CSV, and leaves both the Vault item and price feed intact.

These planning tools read the local Market cache and can operate with previously observed data while offline. Unpriced, missing and stale values remain visible. Estimates describe provider observations or explicitly entered values and do not establish attainable fill prices. No game account, stash data, trade execution or outbound listing submission is required. See the [innovation overview](INNOVATION-LAB.md).

## Service and storage

Use Node 22.18+ with built-in SQLite. The standalone directory is `%LOCALAPPDATA%\ExileCompanion\market` on Windows, falling back to the home directory when LOCALAPPDATA is absent. Electron passes its userData market subdirectory. An absolute `POE_MARKET_DIR` overrides either for testing. Do not point it into the app or repository. The schema is version 1 and uses WAL. Preserve the entire directory when backing up with the server stopped. There is no automatic pruning. Disk use grows with successive item observations, imported active pairs across leagues and cached icon bytes. An incompatible or inaccessible database leaves other features usable. Check free space, version and write permissions before restarting.

Personal planning state uses origin-local renderer storage, independently of the SQLite observations. The keys `poe-companion:market-compare:v1:`, `poe-companion:market-portfolio:v1:`, `poe-companion:market-shopping:v1:` and `poe-companion:market-trade-journal:v1:` each append the URL-encoded league name. The mapping ledger uses `poe-companion:mapping-log:v1` and records league and quote denomination within each run. The renderer validates these saved records and uses the shared session fallback when storage is denied. A Market database backup does not include these personal drafts. Use the available local export controls separately.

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
