import type { Item } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { Art, format, unitName } from './shared';
import { Chart, Spark } from './Chart';
import './chart.css';

export function Detail({
  item,
  league,
  onBack,
  onTrack,
  onCompare,
  onShop,
  onTrade,
}: {
  item: Item;
  league: string;
  onBack: () => void;
  onTrack: (item: Item) => void;
  onCompare: (item: Item) => void;
  onShop: (item: Item) => void;
  onTrade: (item: Item) => void;
}) {
  const exactName = [item.name, item.variant, item.corrupted ? 'Corrupted' : undefined]
    .filter(Boolean)
    .join(' · ');
  return (
    <main className="market-detail">
      <button type="button" className="market-back" onClick={onBack}>
        ← Back to market
      </button>
      <header className="market-detail-head">
        <Art item={item} size={72} />
        <div>
          <p className="market-detail-kicker">
            {item.type} · {league}
          </p>
          <h1>{exactName}</h1>
          <div className="compare-detail-actions">
          <Button type="button" size="sm" variant="outline" onClick={() => onTrack(item)}>
            Track in portfolio
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => onCompare(item)}>
            Pin to comparison
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => onShop(item)}>Add to shopping basket</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => onTrade(item)}>Record trade</Button>
          </div>
          <p className="market-detail-price">
            {item.price == null
              ? 'No current estimate'
              : `${format(item.price)} ${unitName(item.primary)}`}
          </p>
        </div>
      </header>
      <dl className="market-detail-facts">
        {(
          [
            ['24h change', item.changes?.['1']],
            ['7d change', item.changes?.['7']],
            ['30d change', item.changes?.['30']],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value == null ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(1)}%`}</dd>
          </div>
        ))}
        <div>
          <dt>Observed</dt>
          <dd>{item.time ? new Date(item.time).toLocaleString() : '—'}</dd>
        </div>
        <div>
          <dt>{item.volume != null ? 'Volume' : 'Listing count'}</dt>
          <dd>
            {item.volume != null
              ? `${format(item.volume)} ${unitName(item.volumeUnit || item.primary)}`
              : item.listings != null
                ? format(item.listings)
                : '—'}
          </dd>
        </div>
        <div>
          <dt>Downloaded</dt>
          <dd>{item.fetched ? new Date(item.fetched).toLocaleString() : '—'}</dd>
        </div>
      </dl>
      {item.stats?.length ? (
        <section className="market-detail-stats">
          <h2>Item details</h2>
          <ul>
            {item.stats.map((stat, index) => (
              <li key={`${index}-${stat}`}>{stat}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <p>
        {item.baseType} ·{' '}
        <a href="https://poe.ninja/docs/api" target="_blank" rel="noreferrer">
          poe.ninja estimate ↗
        </a>{' '}
        {Date.now() - item.time > 7200000 ? '· Stale' : ''}
        {(item.listings ?? item.volume ?? Infinity) < 5
          ? ' · Thin market. A few observations can move this estimate.'
          : ''}
      </p>
      {item.trend?.length ? (
        <div>
          Recent relative trend · {item.pair ? 'paired with ' + item.pair : 'poe.ninja'} · undated{' '}
          <Spark item={item} />
        </div>
      ) : null}
      <Chart item={item} league={league} />
      <p className="market-detail-footnote">
        Prices are observations from the selected market source. Missing values indicate no
        comparable observation.{' '}
        {item.type === 'Currency' && (
          <a
            href="https://www.pathofexile.com/developer/docs/reference#currency-exchange"
            target="_blank"
            rel="noreferrer"
          >
            GGG Currency Exchange data reference ↗
          </a>
        )}
      </p>
    </main>
  );
}
