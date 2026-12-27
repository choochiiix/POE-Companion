# Market provider transport and shared relay

The Market backend uses `crafting-ui/market/transport.mjs` for four HTTPS feeds: poe.ninja leagues, exchange overviews and stash overviews, plus GGG's public PoE2 currency exchange digest. Calls return `{ raw?, status, etag?, next?, time? }`. `next` is an epoch-millisecond earliest retry derived from provider cache/rate headers; `time` is the digest's provider cursor converted from Unix seconds to milliseconds. HTTP failures throw with `status` and, when available, `next` attached.

## Local development

Direct requests from local development builds use the [GitHub repository](https://github.com/choochiiix/POE-Companion) as the public contact. Choose **Go online** in the top toolbar to begin syncing. To override the contact, launch the app in the same PowerShell session after setting it:

```powershell
$env:POE_MARKET_CONTACT = Read-Host 'Public developer contact'
node crafting-ui/server.mjs
```

Never commit contact details or put placeholders in a distributed configuration. Direct mode sends `POE-Companion/1.0 (contact: …)` to poe.ninja and `OAuth POE-Companion/1.0 (contact: …)` to GGG's public digest, following GGG's documented User-Agent shape. poe.ninja asks clients to proxy/cache and respect ETags and its roughly hourly PoE2 update cadence.

## Shared relay

Run the standalone relay on a trusted machine reachable by the companion clients. The relay keeps an in-memory cache shared across its clients, deduplicates concurrent identical requests, forwards ETags upstream, and exposes only the four allowlisted public feed shapes. It is bound to loopback by default. To share it on a private network, place it behind an access-controlled reverse proxy or adjust the listener binding in a reviewed deployment configuration; do not expose an unauthenticated relay to the public internet.

```powershell
$env:POE_MARKET_CONTACT = Read-Host 'Public relay operator contact'
$env:POE_MARKET_RELAY_PORT = '4318'
node crafting-ui/market/relay.mjs
```

Point the app at the relay base URL (the client appends `/market`):

```powershell
$env:POE_MARKET_RELAY = 'http://127.0.0.1:4318'
node crafting-ui/server.mjs
```

The relay cache is memory-only, capped at 256 entries and 128 MiB of response bodies, with per-response bounds of 2 MiB for league/exchange data, 12 MiB for stash and 32 MiB for GGG, and resets when its process restarts. Requests time out after 15 seconds. Its default cache windows are five minutes for poe.ninja and one hour for GGG; upstream `max-age` takes precedence. It forwards conditional ETags and rate-limit timing, and holds later upstream requests until `Retry-After` or `X-RateLimit-Reset` permits them. Clients should persist their own observations and ETags through the Market sync layer. The relay does not store player credentials, account data or private information.

## Packaged app

Packaged direct requests are forbidden by `POE_MARKET_PACKAGED=1`. A package should set `POE_MARKET_RELAY` through its launch environment or another operator-managed configuration channel. Without a relay, Market sync receives a clear configuration error and should present its offline data. Do not bake a personal contact address or shared relay credential into the application bundle.

## References

- poe.ninja's [API reference and usage guidelines](https://poe.ninja/docs/api) document the public economy endpoints, conditional HTTP caching, descriptive User-Agent and restrained request volume.
- GGG's [developer documentation](https://www.pathofexile.com/developer/docs) documents API identification, rate-limit headers and the [Currency Exchange reference](https://www.pathofexile.com/developer/docs/reference#currency-exchange).

No live provider request is needed to test this transport. Run `node --test crafting-ui/market/transport.test.mjs` from the app directory.
