import { useState } from 'react';
import type { Item } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Pin } from '@/components/ui/icons';
import { Art, format, unitName } from './shared';
import { orbId, quoteRates, rowConversion, type Orb } from './convert';
import { ConversionTip } from './PriceQuote';
import { Chart } from './Chart';
import './chart.css';
import './detail.css';

const timestamp = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function OrbArt({ unit }: { unit: Orb }) {
  return <img width={28} height={28} alt="" src={'/poe2/crafting/currency/' + unit + '.webp'} />;
}

function Exchange({ item, rates }: { item: Item; rates: ReturnType<typeof quoteRates> }) {
  const [input, setInput] = useState('1');
  const quantity = Number(input);
  const valid = input !== '' && Number.isFinite(quantity) && quantity > 0;
  const self = item.type === 'Currency' ? (orbId(item.id) ?? orbId(item.name)) : undefined;
  const others = (['exalted', 'chaos', 'divine'] as const).filter((key) => key !== self);
  return (
    <section className="market-exchange" aria-label="Exchange value">
      <h2>{item.type === 'Currency' ? 'Exchange value' : 'Price equivalents'}</h2>
      <label>
        <Art item={item} size={30} />
        <span>{item.name}</span>
        <input
          aria-label={'Quantity of ' + item.name}
          type="number"
          inputMode="decimal"
          value={input}
          min="0"
          step="any"
          onChange={(event) => setInput(event.target.value)}
          onFocus={(event) => event.target.select()}
          aria-invalid={!valid}
        />
      </label>
      {item.type === 'Currency' && (
        <div className="market-amounts" role="group" aria-label="Quick quantities">
          <span>Quantity</span>
          {[1, 10, 100].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={quantity === n}
              onClick={() => setInput(String(n))}
            >
              {n}
            </button>
          ))}
        </div>
      )}
      {!valid && <p role="alert">Enter a quantity above zero.</p>}
      <dl aria-live="polite">
        {others.map((key) => {
          const value = rowConversion(item, rates, key);
          const total = value == null || !valid ? null : value * quantity;
          const inverse = value && value < 1 ? 1 / value : null;
          return (
            <div key={key}>
              <dt>
                <OrbArt unit={key} />
                {unitName(key)}
              </dt>
              <dd>{value == null ? <small>Unavailable</small> : format(total)}</dd>
              {inverse && Number.isFinite(inverse) && (
                <dd className="market-reciprocal">
                  1 {unitName(key)} ≈ {format(inverse)} {item.name}
                  {item.name.endsWith(' Orb') && 's'}
                </dd>
              )}
            </div>
          );
        })}
      </dl>
    </section>
  );
}

export function Detail({
  item,
  currencies,
  league,
  pinned,
  pending,
  onBack,
  onCompare,
}: {
  item: Item;
  currencies: Item[];
  league: string;
  pinned: boolean;
  pending: boolean;
  onBack: () => void;
  onCompare: (item: Item) => void;
}) {
  const exactName = [item.name, item.variant, item.corrupted ? 'Corrupted' : undefined]
    .filter(Boolean)
    .join(' · ');
  const stale = item.time > 0 && Date.now() - item.time > 7_200_000;
  const thin = (item.listings ?? item.volume ?? Infinity) < 5;
  const rates = quoteRates(currencies, item.primary);
  const unit = unitName(item.primary);
  const orb = orbId(item.primary);
  const changes = [
    ['24h', '1'],
    ['7d', '7'],
    ['30d', '30'],
  ].flatMap(([label, key]) => {
    const value = item.changes?.[key];
    return value == null || !Number.isFinite(value) ? [] : [{ label, value }];
  });
  const identity = item.type === 'Currency' && item.id === item.primary;
  const category =
    item.type === 'Currency' ? 'Currency' : item.baseType || item.category || item.type;
  return (
    <main className="market-detail">
      <div className="market-detail-nav">
        <button type="button" className="market-back" onClick={onBack}>
          <ArrowLeft size={16} /> Back to market
        </button>
        <Button type="button" size="sm" variant="outline" onClick={() => onCompare(item)}>
          <Pin size={15} /> {pinned ? 'View comparison' : 'Pin to comparison'}
        </Button>
      </div>
      <header className="market-detail-head">
        <div className="market-detail-identity">
          <Art item={item} size={78} />
          <div>
            <h1>{exactName}</h1>
            <p>
              {category}
              {item.time > 0 && (
                <>
                  {' '}
                  ·{' '}
                  <span className={stale ? 'market-stale' : undefined}>
                    {stale ? 'Stale · ' : ''}
                    {timestamp.format(item.time)}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="market-current-rate" aria-label="Current market estimate">
          {pending ? (
            <p role="status">Updating price…</p>
          ) : item.price == null || identity ? (
            <p>No comparable price</p>
          ) : (
            <ConversionTip
              item={item}
              rates={rates}
              unit={unit}
              price={format(item.price)}
              variant="detail"
            >
              {orb && <OrbArt unit={orb} />} <strong>{format(item.price)}</strong> {unit}
            </ConversionTip>
          )}
          {changes.length > 0 && !pending && (
            <dl className="market-detail-changes">
              {changes.map(({ label, value }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd className={!value ? undefined : value > 0 ? 'gain' : 'loss'}>
                    {value >= 0.1 ? '+' : ''}
                    {format(value)}%
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {(item.volume != null || item.listings != null) && (
          <div className="market-detail-activity">
            <p>{item.volume != null ? 'Volume' : 'Listings'}</p>
            <strong>{format(item.volume ?? item.listings)}</strong>
            {item.volume != null && <span> {unitName(item.volumeUnit || item.primary)}</span>}
          </div>
        )}
      </header>
      {thin && (
        <p className="market-info">
          Low activity. A few listings or trades can move this estimate.
        </p>
      )}
      <div className="market-inspection">
        <div className="market-inspection-main">
          {pending ? (
            <p role="status">Loading history…</p>
          ) : (
            <Chart item={item} league={league} inspection />
          )}
          {item.stats?.length ? (
            <section className="market-detail-stats">
              <h2>Item details</h2>
              <ul>
                {item.stats.map((stat, index) => (
                  <li key={index}>{stat}</li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
        <aside aria-label="Price information">
          <Exchange item={item} rates={rates} />
          <details className="market-provenance">
            <summary>Price source &amp; timing</summary>
            <p>
              {league} ·{' '}
              <a href="https://poe.ninja/docs/api" target="_blank" rel="noreferrer">
                poe.ninja estimate ↗
              </a>
            </p>
            {item.time > 0 && <p>Observed {new Date(item.time).toLocaleString()}</p>}
            {item.fetched > 0 && <p>Downloaded {new Date(item.fetched).toLocaleString()}</p>}
            {item.type === 'Currency' && (
              <a
                href="https://www.pathofexile.com/developer/docs/reference#currency-exchange"
                target="_blank"
                rel="noreferrer"
              >
                GGG Currency Exchange ↗
              </a>
            )}
          </details>
        </aside>
      </div>
    </main>
  );
}
