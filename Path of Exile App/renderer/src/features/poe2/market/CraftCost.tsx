import { useEffect, useState } from 'react';
import type { Item, Results, Status } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { format, read, unitName } from './shared';
import { calculateCraftCost, exactCostMatch, parseCostAmount } from './craft-cost-model';
import type { CostMatch } from './craft-cost-model';
import './craft-cost.css';

type Props = { costs: Record<string, number> };
const DEFAULT_QUOTES = ['exalted-orb', 'divine-orb', 'chaos-orb'];

function useCostMatches(names: string[], league: string, quote: string, enabled: boolean, refresh: number, rates: Item[]) {
  const identities = JSON.stringify(names);
  const key = JSON.stringify([identities, league, quote, refresh, rates.map((i) => [i.id, i.time])]);
  const [result, setResult] = useState<{ key: string; matches: Map<string, CostMatch> }>();
  useEffect(() => {
    if (!enabled || !league || !quote) return;
    const controller = new AbortController();
    const matches = new Map<string, CostMatch>();
    const queue = JSON.parse(identities) as string[];
    async function worker() {
      while (queue.length && !controller.signal.aborted) {
        const name = queue.shift()!;
        try {
          const direct = rates.filter((item) => item.id === name);
          let results: Results;
          if (direct.length === 1) {
            const item = await read<Item | null>('item?' + new URLSearchParams({
              league, quote, type: direct[0].type, id: direct[0].id,
            }), { signal: controller.signal });
            results = { items: item ? [item] : [], total: item ? 1 : 0 };
          } else {
            results = await read<Results>('overview?' + new URLSearchParams({
              league, quote, q: name, limit: '100',
            }), { signal: controller.signal });
          }
          matches.set(name, exactCostMatch(name, results, quote));
        } catch {
          if (!controller.signal.aborted) matches.set(name, { rate: null, reason: 'Cache request unavailable' });
        }
      }
    }
    void Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker)).then(() => {
      if (!controller.signal.aborted) setResult({ key, matches });
    });
    return () => controller.abort();
  }, [key, enabled]);
  return result?.key === key ? { matches: result.matches, loading: false } : {
    matches: new Map<string, CostMatch>(), loading: enabled && !!league && !!quote && !!names.length,
  };
}

const signed = (value: number | null) => value === null ? '—' : (value > 0 ? '+' : '') + format(value);

export function CraftCost({ costs }: Props) {
  const [open, setOpen] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [status, setStatus] = useState<Status>();
  const [statusError, setStatusError] = useState('');
  const [leagueChoice, setLeagueChoice] = useState('');
  const [quote, setQuote] = useState(DEFAULT_QUOTES[0]);
  const [rateSnapshot, setRateSnapshot] = useState<{ league: string; items: Item[] }>();
  const [overrides, setOverrides] = useState(new Map<string, string>());
  const [salePrices, setSalePrices] = useState(new Map<string, string>());
  const league = leagueChoice || status?.league || '';
  const rates = rateSnapshot?.league === league ? rateSnapshot.items : [];
  const units = [...new Set([...DEFAULT_QUOTES, ...rates.map((item) => item.primary),
    ...rates.filter((item) => /^(Exalted|Divine|Chaos) Orb$/i.test(item.name)).map((item) => item.id)])].filter(Boolean);
  const cacheQuote = !!league && rates.some((item) => item.id === quote || item.primary === quote);
  const names = Object.entries(costs).filter(([, quantity]) => Number.isFinite(quantity) && quantity > 0)
    .map(([name]) => name);
  const estimates = useCostMatches(names, league, quote, open && cacheQuote, refresh, rates);
  const scope = JSON.stringify([league, quote]);
  const overrideKey = (name: string) => JSON.stringify([scope, name]);
  const scopedOverrides = new Map(names.map((name) => [name, overrides.get(overrideKey(name)) || '']));
  const sale = salePrices.get(scope) || '';
  const saleAmount = parseCostAmount(sale);
  const result = calculateCraftCost(costs, estimates.matches, scopedOverrides, saleAmount);
  const unit = unitName(quote);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void read<Status>('status', { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) {
        setStatus(data);
        setStatusError('');
      }
    }).catch(() => {
      if (!controller.signal.aborted) setStatusError('Local market unavailable. Manual pricing is available.');
    });
    return () => controller.abort();
  }, [open, refresh]);

  useEffect(() => {
    if (!open || !league) return;
    const controller = new AbortController();
    void read<Item[]>('rates?' + new URLSearchParams({ league }), { signal: controller.signal }).then((items) => {
      if (!controller.signal.aborted) setRateSnapshot({ league, items });
    }).catch(() => {
      if (!controller.signal.aborted) setRateSnapshot({ league, items: [] });
    });
    return () => controller.abort();
  }, [open, league, refresh]);

  function override(name: string, value: string) {
    setOverrides((previous) => {
      const next = new Map(previous);
      if (value) next.set(overrideKey(name), value);
      else next.delete(overrideKey(name));
      return next;
    });
  }

  return (
    <details className="craft-cost" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Crafting cost &amp; break-even <small>{result.count} currency types</small></summary>
      <div className="craft-cost-body">
        <div className="craft-cost-tools">
          <label>Market league
            <SpringSelect value={league} disabled={!status?.leagues.length} onChange={(e) => setLeagueChoice(e.target.value)}>
              {!league && <option value="">No cached league</option>}
              {status?.leagues.map((entry) => <option key={entry.id} value={entry.id}>{entry.id}{entry.archived ? ' · Archived' : ''}</option>)}
            </SpringSelect>
          </label>
          <label>Accounting currency
            <SpringSelect value={quote} onChange={(e) => setQuote(e.target.value)}>
              {units.map((id) => <option key={id} value={id}>{unitName(id)}</option>)}
            </SpringSelect>
          </label>
          <Button size="sm" variant="outline" onClick={() => setRefresh((value) => value + 1)}>Read cache again</Button>
        </div>
        <div className="craft-cost-metrics">
          <div><span>Known spend</span><strong>{format(result.known)}</strong><small>{result.priced}/{result.count} priced · {unit}</small></div>
          <div><span>Material break-even</span><strong>{format(result.total)}</strong><small>{unit}</small></div>
          <div><span>Estimated sale margin</span><strong className={result.margin == null ? '' : result.margin >= 0 ? 'gain' : 'loss'}>{signed(result.margin)}</strong><small>{unit}</small></div>
        </div>
        <p className="craft-cost-note" role="status">
          {statusError || (estimates.loading ? 'Reading matching items from the local cache…'
            : !cacheQuote ? 'No comparable cached currency. Enter manual unit values below.'
            : result.priced < result.count ? 'Partial spend shown. Unpriced materials need a manual value.'
            : 'Live Workshop quantities valued in the selected currency.')}
        </p>
        <div className="craft-cost-sale">
          <label>Expected sale price in {unit}
            <input inputMode="decimal" value={sale} placeholder="Enter item sale value" maxLength={35}
              onChange={(event) => setSalePrices((previous) => new Map(previous).set(scope, event.target.value))} />
          </label>
          {sale.trim() && saleAmount === null && <small>Enter a finite non-negative value.</small>}
        </div>
        {result.rows.length ? (
          <div className="craft-cost-table-wrap">
            <table className="craft-cost-table">
              <thead><tr><th>Workshop material</th><th>Used</th><th>Market mapping</th><th>Unit price</th><th>Manual / unit</th><th>Cost</th></tr></thead>
              <tbody>{result.rows.map((row) => (
                <tr key={row.name}>
                  <td>{row.name}</td>
                  <td>{format(row.quantity)}</td>
                  <td>{row.match?.item ? (
                    <><strong>{row.match.item.name}</strong><small>{row.match.item.type} · {row.match.item.id}</small>
                      <small>{row.match.item.time ? new Date(row.match.item.time).toLocaleString() : 'No observation'}
                        {row.match.item.time > 0 && Date.now() - row.match.item.time > 7_200_000 && ' · Stale'}</small></>
                  ) : <span className="craft-cost-note">{estimates.loading ? 'Checking…' : row.match?.reason || 'No cached mapping'}</span>}</td>
                  <td>{format(row.rate)}<small>{row.source}</small></td>
                  <td><input aria-label={'Manual price for ' + row.name} inputMode="decimal" placeholder="Use cache"
                    value={scopedOverrides.get(row.name) || ''} maxLength={35}
                    onChange={(event) => override(row.name, event.target.value)} />
                  </td>
                  <td>{format(row.value)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p>No currency has been spent on the current craft.</p>}
        <small className="craft-cost-note">Only exact cached identities are priced automatically. Material costs exclude the original item's purchase cost, fees and other expenses. Manual overrides apply to this league and accounting currency.</small>
      </div>
    </details>
  );
}
