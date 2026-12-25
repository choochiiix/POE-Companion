import { parseTradeItem } from './trade-parse.mjs';

function check(condition, message = 'Invalid trade filters.') {
  if (!condition) throw Object.assign(new Error(message), { status: 400 });
}

async function readBody(req) {
  check(/^application\/json(?:;|$)/i.test(req.headers['content-type'] || ''), 'Expected JSON.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    check(size <= 65536, 'Trade request too large.');
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    check(false, 'Invalid JSON.');
  }
  check(body && typeof body === 'object' && !Array.isArray(body));
  return body;
}

function label(value) {
  return typeof value === 'string' && value.length <= 120 && !!value.trim() &&
    !/[\u0000-\u001f\u007f]/.test(value);
}

export function buildSearch({ league, base, name = '', rarity, mods = [] }) {
  check(label(league) && /^[\p{L}\p{N}][\p{L}\p{N} '\u2019()-]*$/u.test(league), 'Enter a valid league.');
  check(label(base), 'Enter an item base.');
  check(['normal', 'magic', 'rare', 'unique'].includes(rarity));
  check(name === '' || (rarity === 'unique' && label(name)));
  check(Array.isArray(mods) && mods.length <= 16);
  const seen = new Set();
  const filters = mods.map((mod) => {
    check(typeof mod?.id === 'string' && /^explicit\.stat_\d{1,12}$/.test(mod.id));
    check(!seen.has(mod.id) && Number.isFinite(mod.min) && Math.abs(mod.min) <= 1000000);
    seen.add(mod.id);
    return { id: mod.id, value: { min: mod.min } };
  });
  // Build only supported filters. Never forward raw item text or arbitrary query objects.
  return {
    status: { option: 'securable' },
    type: base.trim(),
    ...(name && { name: name.trim() }),
    stats: [{ type: 'and', filters }],
    filters: { type_filters: { filters: { rarity: { option: rarity } } } },
  };
}

export async function handleTrade(req, path, trade, send) {
  try {
    const body = await readBody(req);
    if (path === 'trade/leagues') return send(200, { leagues: await trade.leagues() });
    if (path === 'trade/parse') {
      check(typeof body.text === 'string' && body.text.trim() && body.text.length <= 16000,
        'Paste English item text up to 16,000 characters.');
      check(body.text.split(/\r?\n/).length <= 150 && /^Rarity: (Normal|Magic|Rare|Unique)\s*$/m.test(body.text),
        'Expected copied English equipment with a Rarity line.');
      const stats = await trade.stats();
      let item;
      try {
        item = parseTradeItem(body.text, stats);
      } catch (error) {
        return send(400, { error: error.message });
      }
      check(label(item.base), 'Could not read an equipment base. Check the item header.');
      return send(200, item);
    }
    const query = buildSearch(body);
    const result = await trade.search(body.league, query);
    const url = 'https://www.pathofexile.com/trade2/search/poe2/' +
      encodeURIComponent(body.league) + '/' + encodeURIComponent(result.id);
    return send(200, { ...result, url });
  } catch (error) {
    if (Number.isInteger(error.status) && error.status >= 400 && error.status < 600)
      return send(error.status, { error: error.message });
    return send(502, { error: 'Trade service unavailable. Try again later.' });
  }
}
