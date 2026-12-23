import type { Item, Status } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { readSave } from '@/adapters/storage';
import { parsePortfolio, positionKey, summarizePortfolio } from './portfolio-model';
import { usePortfolioQuotes } from './Portfolio';
import type { ComparePin } from './compare-model';
import { parseMappingSave } from './mapping-model';
import { validateShopping } from './shopping-model';
import { Art, format, unitName } from './shared';
import { Spark } from './Chart';
import './cockpit.css';

type Props = {
  status: Status;
  quote: string;
  pins: ComparePin[];
  open: (item: Item) => void;
  navigate: (tab: string) => void;
};

function age(time: number, now: number) {
  if (!time) return 'No observations';
  const elapsed = Math.max(0, now - time);
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return 'Just observed';
  if (minutes < 60) return minutes + 'm ago';
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return hours + 'h ago';
  return Math.floor(hours / 24) + 'd ago';
}

function movement(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return <span className="market-muted">—</span>;
  return <span className={value > 0 ? 'market-positive' : value < 0 ? 'market-negative' : 'market-muted'}>
    {value > 0 ? '+' : ''}{value.toFixed(1)}%
  </span>;
}

export function Cockpit({ status, quote, pins, open, navigate }: Props) {
  const { league, categories, feeds } = status;
  const now = Date.now();
  const observed = categories.map((category) => feeds[category.type])
    .filter((feed) => feed && !feed.empty && typeof feed.data === 'number' && feed.data > 0);
  const times = observed.map((feed) => feed.data!);
  const latest = times.length ? Math.max(...times) : 0;
  const oldest = times.length ? Math.min(...times) : 0;
  const recent = times.filter((time) => now - time <= 7_200_000).length;
  const total = categories.length;
  const portfolio = readSave('poe-companion:market-portfolio:v1:' + encodeURIComponent(league),
    (value) => parsePortfolio(value, league));
  const shopping = readSave('poe-companion:market-shopping:v1:' + encodeURIComponent(league),
    (value) => validateShopping(value, league));
  const mapping = readSave('poe-companion:mapping-log:v1', parseMappingSave);
  const sameQuote = portfolio?.quote === quote;
  const combined = [...new Map([...pins, ...(sameQuote ? portfolio?.positions || [] : [])]
    .map((position) => [positionKey(position), position])).values()];
  const favorites = usePortfolioQuotes(league, quote, combined);
  const otherPortfolio = usePortfolioQuotes(league, sameQuote ? '' : portfolio?.quote || '',
    sameQuote ? [] : portfolio?.positions || []);
  const portfolioSummary = portfolio ? summarizePortfolio(portfolio.positions,
    sameQuote ? favorites.items : otherPortfolio.items, portfolio.quote, now) : undefined;
  const portfolioLoading = sameQuote ? 'loading' in favorites && favorites.loading :
    'loading' in otherPortfolio && otherPortfolio.loading;
  const shoppingLines = shopping.baskets.reduce((sum, basket) => sum +
    basket.lines.filter((line) => line.quantity > line.filled).length, 0);
  const groupRuns = mapping.runs.filter((run) => run.league === league);
  const activeRun = mapping.active;
  return (
    <section className="market-cockpit" aria-label="Market home">
      <div className="cockpit-grid">
        <section className="cockpit-card cockpit-coverage">
          <header><h2>League snapshot</h2><span className={'cockpit-state ' + (status.online && !status.paused ? 'online' : '')}>
            <i />{status.online ? status.paused ? 'Paused' : status.busy ? 'Syncing' : 'Online' : 'Offline'}
          </span></header>
          <strong>{league || 'No cached league'}</strong>
          <div className="cockpit-coverage-metric"><b>{observed.length}/{total}</b><span>categories with data</span></div>
          <div className="cockpit-coverage-track" aria-label={observed.length + ' categories covered, ' + recent + ' recent'}>
            <span className="covered" style={{ width: (total ? observed.length / total * 100 : 0) + '%' }} />
            <span className="recent" style={{ width: (total ? recent / total * 100 : 0) + '%' }} />
          </div>
          <div className="cockpit-coverage-facts">
            <span><i className="recent" />{recent} within 2h</span>
            <span><i className="covered" />{observed.length - recent} older</span>
            <span>{total - observed.length} without data</span>
          </div>
          <dl>
            <div><dt>Latest snapshot</dt><dd title={latest ? new Date(latest).toLocaleString() : ''}>{age(latest, now)}</dd></div>
            <div><dt>Oldest covered category</dt><dd>{age(oldest, now)}</dd></div>
          </dl>
        </section>
        <section className="cockpit-card">
          <header><h2>Portfolio</h2><Button variant="ghost" size="xs" disabled={!league} onClick={() => navigate('Portfolio')}>Open →</Button></header>
          <div className="cockpit-value"><strong>{format(portfolioSummary?.value)}</strong><span>{portfolio ? unitName(portfolio.quote) : 'No saved positions'}</span></div>
          <p>{portfolioSummary ? portfolioLoading ? 'Reading cached holdings…' :
            'Known value · ' + portfolioSummary.priced + '/' + portfolioSummary.held + ' holdings priced' :
            'Track positions to see their estimated value here.'}</p>
          <dl>
            <div><dt>Watch targets</dt><dd>{portfolio?.positions.filter((position) => position.target !== null).length ?? 0}</dd></div>
            <div><dt>Targets met (cached)</dt><dd>{portfolioLoading ? '…' : portfolioSummary?.alerts.length ?? 0}{!portfolioLoading && !!portfolioSummary?.alerts.some((row) => row.stale) && ' · stale observations'}</dd></div>
            <div><dt>Stale priced holdings</dt><dd>{portfolioLoading ? '…' : portfolioSummary?.stale ?? 0}</dd></div>
          </dl>
        </section>
        <section className="cockpit-card cockpit-workflows">
          <header><h2>Plan &amp; track</h2></header>
          <button type="button" className="cockpit-workflow" disabled={!league} onClick={() => navigate('Shopping')}>
            <span><strong>Purchase planner</strong><small>{shopping.baskets.length} baskets · {shoppingLines} remaining items</small></span><span aria-hidden="true">→</span>
          </button>
          <button type="button" className="cockpit-workflow" onClick={() => navigate('Mapping log')}>
            <span><strong>Mapping profit log</strong><small>{activeRun ? 'Active run · ' + activeRun.name + ' · ' + activeRun.league : league ? groupRuns.length + ' recorded runs in this league' : mapping.runs.length + ' recorded local runs'}</small></span><span aria-hidden="true">→</span>
          </button>
          <button type="button" className="cockpit-workflow" disabled={!league} onClick={() => navigate('Compare')}>
            <span><strong>Compare charts</strong><small>{pins.length} pinned favorites</small></span><span aria-hidden="true">→</span>
          </button>
        </section>
      </div>
      <section className="cockpit-card cockpit-favorites">
        <header><div><h2>Pinned favorites</h2><p>Price changes over observed periods · {unitName(quote)}</p></div>
          <Button size="xs" variant="outline" disabled={!league} onClick={() => navigate('Compare')}>Compare pins →</Button></header>
        {pins.length ? (
          <div className="cockpit-favorite-scroll">
            <table className="cockpit-favorite-table">
              <thead><tr><th>Item</th><th>Cached price</th><th>Trend</th><th>24h</th><th>7d</th><th>30d</th><th>Observation</th></tr></thead>
              <tbody>{pins.map((pin) => {
                const item = favorites.items.get(positionKey(pin));
                return <tr key={positionKey(pin)}>
                  <td><button type="button" className="market-link-button cockpit-favorite-item" disabled={!item} onClick={() => item && open(item)}>{item && <Art item={item} size={27} />}<span>{pin.name}</span></button></td>
                  <td className="cockpit-price">{format(item?.price)}</td><td className="cockpit-favorite-spark">{item ? <Spark item={item} /> : '—'}</td>
                  <td>{movement(item?.changes?.['1'])}</td><td>{movement(item?.changes?.['7'])}</td><td>{movement(item?.changes?.['30'])}</td>
                  <td title={item?.time ? new Date(item.time).toLocaleString() : ''}>{age(item?.time || 0, now)}</td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        ) : <p className="cockpit-empty">Pin Market items from their detail page or Compare to keep their observed moves visible here.</p>}
      </section>
    </section>
  );
}
