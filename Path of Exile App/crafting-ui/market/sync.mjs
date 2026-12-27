import { categories, normalize, normalizeLeagues } from './ninja.mjs';

const HOUR = 3600000;

// One queue per server. A provider cursor is never a request deadline.
export function createSync(
  store,
  history,
  request,
  configMessage = '',
  now = Date.now,
  pace = 3000,
) {
  let online = false,
    paused = false,
    closed = false;
  let timer,
    controller,
    priority,
    message = configMessage;
  let league = store.get('league', '');
  let leagues = store.get('leagues', []);
  const global = store.get('providers', {});
  let local = store.get('feeds:' + league, {});
  const enabled = () => online && !paused && !closed;
  const status = () => ({
    online,
    paused,
    busy: !!controller,
    message,
    league,
    leagues,
    categories,
    feeds: { ...global, ...local },
    ...history.status(),
  });

  function persist() {
    store.set('providers', global);
    store.set('leagues', leagues);
    store.set('league', league);
    if (league) store.set('feeds:' + league, local);
  }
  function select(id) {
    league = id;
    local = store.get('feeds:' + league, {});
    priority = undefined;
  }
  function jobs() {
    const active = leagues.some((l) => l.id === league && !l.archived);
    const ordered = active
      ? [...new Set(['Currency', priority, ...categories.map((c) => c.type)])].filter(Boolean)
      : [];
    const queue = ordered.map((type) => ({
      feed: categories.find((c) => c.type === type).feed,
      type,
    }));
    queue.splice(2, 0, { feed: 'ggg' });
    queue.unshift({ feed: 'leagues' });
    return queue.map((job) => {
      const record = (job.type ? local : global)[job.type || job.feed] || {};
      return {
        ...job,
        record,
        due: Math.max(record.next || 0, job.feed === 'ggg' ? 0 : global.blocked?.next || 0),
      };
    });
  }
  function schedule(delay) {
    clearTimeout(timer);
    if (!enabled() || controller) return;
    timer = setTimeout(() => void run(), Math.max(0, Math.min(delay, HOUR)));
    timer.unref?.();
  }
  async function run() {
    if (!enabled() || controller) return;
    const queue = jobs();
    const at = now();
    const job = queue.find((j) => j.due <= at);
    if (!job) return schedule(Math.min(...queue.map((j) => j.due)) - at);
    const { feed, type, record: old } = job;
    const target = type ? local : global;
    const key = type || feed;
    const ac = (controller = new AbortController());
    try {
      const cursor = feed === 'ggg' && !old.rediscover ? history.status().cursor : undefined;
      const result = await request({
        feed,
        type,
        league: type ? league : undefined,
        cursor,
        etag: feed === 'ggg' ? undefined : old.etag,
        signal: ac.signal,
      });
      if (ac.signal.aborted) return;
      const fetched = now();
      const next = Math.max(result.next || 0, fetched + HOUR);
      const info = { checked: at, success: fetched, etag: result.etag, next };
      if (result.status === 304 && old.success != null) {
        target[key] = { ...old, checked: at, next, error: undefined, attempts: 0 };
      } else {
        if (result.status !== 200) throw Object.assign(Error('HTTP ' + result.status), result);
        if (feed === 'leagues') {
          const ids = normalizeLeagues(result.raw);
          if (!ids.length) throw Error('No active leagues returned');
          leagues = [
            ...ids.map((id) => ({ id, archived: false })),
            ...leagues.filter((l) => !ids.includes(l.id)).map((l) => ({ ...l, archived: true })),
          ];
          if (!league) select(ids[0]);
        } else if (feed === 'ggg') {
          history.ingest(result.raw, fetched);
          const stationary = result.raw.next_change_id === cursor;
          info.next = stationary
            ? Math.max(result.next || 0, (Math.floor(fetched / HOUR) + 1) * HOUR)
            : fetched + 60000;
        } else {
          const time = result.time ?? fetched;
          const raw = result.raw;
          if (!raw?.core?.primary && feed === 'stash') {
            const reference = store.currencies(league)[0];
            if (!reference) throw Error('Waiting for Currency reference');
            raw.core = { ...raw.core, primary: reference.primary };
          }
          const snapshot = normalize(raw, type, time, fetched);
          if (snapshot.primary === 'Unknown' && raw.lines.length)
            throw Error('Missing reference currency');
          const empty = !result.raw.lines.length;
          if (
            !empty &&
            old.data &&
            !snapshot.items.some((i) => i.price > 0 && i.id !== snapshot.primary)
          ) {
            throw Error('No usable prices. Previous prices retained.');
          }
          if (empty && old.data && !old.empty)
            throw Error('Unexpected empty response. Previous prices retained.');
          if (time < (old.data || 0)) throw Error('Older snapshot ignored');
          store.save(league, type, { ...snapshot, time, fetched });
          Object.assign(info, { data: time, empty });
        }
        target[key] = info;
      }
      message = '';
    } catch (error) {
      if (ac.signal.aborted) return;
      const attempts = (old.attempts || 0) + 1;
      const delay = Math.min(HOUR, 30000 * 2 ** Math.min(attempts - 1, 7)) + Math.random() * 5000;
      const next = Math.max(error.next || 0, now() + delay);
      if (error.status === 429 && feed !== 'ggg') global.blocked = { next };
      if (error.status === 404 && type && global.leagues?.checked < at - 300000)
        global.leagues.next = at;
      message =
        key + ' · ' + (error instanceof SyntaxError ? 'Invalid provider JSON' : error.message);
      target[key] = {
        ...old,
        checked: at,
        error: message,
        attempts,
        next,
        rediscover: feed === 'ggg' && (error.status === 404 || error.status === 410),
      };
    } finally {
      controller = undefined;
      if (!ac.signal.aborted) {
        try {
          persist();
        } catch {
          online = false;
          message = 'Sync stopped. Check Market storage and free space.';
        }
      }
      schedule(ac.signal.aborted ? 0 : pace);
    }
  }
  function control(action, id, type) {
    if (closed) return status();
    if (action === 'online' && !configMessage) {
      online = true;
      paused = false;
    }
    if (action === 'offline') {
      online = false;
      paused = false;
    }
    if (action === 'pause') paused = true;
    if (action === 'resume') paused = false;
    if (action === 'select' && id !== league && leagues.some((l) => l.id === id)) {
      controller?.abort();
      select(id);
      persist();
    }
    if (categories.some((c) => c.type === type)) priority = type;
    if (!enabled()) {
      clearTimeout(timer);
      controller?.abort();
    } else if (!controller && action !== 'prioritize') {
      // Browsing changes the next job, never the delay between provider requests.
      clearTimeout(timer);
      void run();
    }
    return status();
  }
  return {
    status,
    control,
    close() {
      closed = true;
      clearTimeout(timer);
      controller?.abort();
    },
  };
}
