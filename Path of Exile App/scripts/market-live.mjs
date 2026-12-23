// Explicit, paced live contract check. No player state or personal Market database.
import { setTimeout as delay } from 'node:timers/promises';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTransport } from '../crafting-ui/market/transport.mjs';
import { openStore } from '../crafting-ui/market/store.mjs';
import { openHistory } from '../crafting-ui/market/ggg.mjs';
import { createSync } from '../crafting-ui/market/sync.mjs';

const { request, configMessage } = createTransport();
if (configMessage) {
  console.error('Live check blocked. ' + configMessage);
  process.exitCode = 2;
} else {
  const dir = mkdtempSync(join(tmpdir(), 'market-live-'));
  const store = openStore(dir);
  const history = openHistory(store.db);
  const seen = new Set();
  const sync = createSync(store, history, async (options) => {
    const key = options.type || options.feed;
    if (seen.has(key)) throw Error('Already attempted during smoke check');
    seen.add(key);
    const result = await request(options);
    const raw = result.raw;
    const row = raw?.lines?.[0] || raw?.markets?.[0] || raw?.[0];
    console.log(
      new Date().toISOString(),
      key,
      result.status,
      Object.keys(row || {}).join(','),
      raw?.lines?.length ?? raw?.markets?.length ?? raw?.length,
    );
    if (options.type === 'Currency')
      console.log({
        primary: raw.core?.primary,
        secondary: raw.core?.secondary,
        id: row?.id,
        primaryValue: row?.primaryValue,
        rate: raw.core?.rates?.[row?.id],
      });
    return result;
  });
  try {
    sync.control('online');
    const deadline = Date.now() + 180000;
    while (Date.now() < deadline) {
      await delay(500);
      const status = sync.status();
      if (!status.busy && (seen.size >= 26 || (status.feeds.leagues?.error && seen.has('ggg'))))
        break;
    }
    const s = sync.control('offline');
    console.log({ league: s.league, first: s.first, last: s.last, requests: seen.size, dir });
    for (const key of ['leagues', 'ggg', ...s.categories.map((c) => c.type)]) {
      const f = s.feeds[key];
      console.log(key, f?.error || (f?.success ? (f.empty ? 'empty' : 'success') : 'unverified'));
      if (!f?.success || f.error) process.exitCode = 1;
    }
  } finally {
    sync.close();
    store.close();
  }
}
