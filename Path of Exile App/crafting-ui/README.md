# Local application server

The production interface is the React app in `../renderer/`. This folder keeps
the local HTTP server, PoE2 Market service, shared Settings models, and design
tokens still imported by React.

- `server.mjs` serves the built React entry at `127.0.0.1:4317`, the curated
  PoE2 package under `/poe2/`, and the local Market API.
- `market/` owns the local exchange and stash estimate service.
- `features/settings/` owns persisted Settings validation and appearance
  preference models.
- `styles/tokens.css` owns shared design tokens.
- `test/` covers retained settings, Market, PoE2 package, and server behavior.

PoE1 datasets, game artwork, domain adapters, and server endpoints have been
retired. The React development preview remains in `../renderer/server.mjs` on
port 4321.
