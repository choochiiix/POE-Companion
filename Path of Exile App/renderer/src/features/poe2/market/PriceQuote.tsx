import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Tooltip } from 'radix-ui';
import type { Item } from '@legacy/market/model.ts';
import { automaticQuote, quoteRates, rowConversion, isStale } from './convert';
import { format, unitName } from './shared';
import './price-quote.css';

const Rates = createContext({ rates: quoteRates([], ''), auto: false });

export function QuoteProvider({
  currencies,
  quote,
  auto,
  children,
}: {
  currencies: Item[];
  quote: string;
  auto: boolean;
  children: ReactNode;
}) {
  const value = useMemo(
    () => ({ rates: quoteRates(currencies, quote), auto }),
    [currencies, quote, auto],
  );
  return (
    <Rates.Provider value={value}>
      <Tooltip.Provider delayDuration={150} skipDelayDuration={350}>
        {children}
      </Tooltip.Provider>
    </Rates.Provider>
  );
}

export function PriceQuote({
  item,
  variant = 'row',
}: {
  item: Item;
  variant?: 'row' | 'watch' | 'detail';
}) {
  const { rates, auto } = useContext(Rates);
  if (item.price == null || !Number.isFinite(item.price)) return <>—</>;
  const display = auto ? automaticQuote(item, rates) : { value: item.price, unit: item.primary };
  const price = format(display.value);
  const unit = unitName(display.unit);
  return (
    <ConversionTip item={item} rates={rates} price={price} unit={unit} variant={variant}>
      {price}
      {variant === 'detail'
        ? ' ' + unit
        : (auto || variant === 'row') && (
            <>
              {' '}
              <small>{unit}</small>
            </>
          )}
    </ConversionTip>
  );
}

export function ConversionTip({
  item,
  rates,
  price,
  unit,
  variant,
  children,
}: {
  item: Item;
  rates: ReturnType<typeof quoteRates>;
  price: string;
  unit: string;
  variant: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const keys =
    unit === 'Exalted Orb'
      ? (['divine', 'chaos'] as const)
      : (['divine', 'chaos', 'exalted'] as const);
  return (
    <Tooltip.Root open={open} onOpenChange={setOpen}>
      <Tooltip.Trigger asChild>
        {variant === 'card' ? (
          <span className="unique-card-price" aria-label={price + ' ' + unit}>
            {children}
          </span>
        ) : (
          <button
            type="button"
            className="market-price-trigger"
            data-variant={variant}
            aria-label={item.name + ' · ' + price + ' ' + unit + ' · Show conversions'}
            onClick={(event) => {
              event.stopPropagation();
              setOpen(true);
            }}
          >
            {children}
          </button>
        )}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          className="market-quote-tip"
          side="top"
          sideOffset={7}
          collisionPadding={10}
          onClick={(event) => event.stopPropagation()}
        >
          {keys.map((key) => {
            const value = rowConversion(item, rates, key);
            return (
              <span className="quote-equivalent" key={key} data-orb={key}>
                <img
                  alt=""
                  src={'/poe2/crafting/currency/' + key + '.webp'}
                  width={27}
                  height={27}
                />
                {unitName(key)}
                {value == null ? <small>Unavailable</small> : <strong>{format(value)}</strong>}
              </span>
            );
          })}
          <span className="quote-observed">
            {isStale(item) ? 'Stale · ' : 'Observed '}
            {new Date(item.time).toLocaleString(undefined, {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </span>
          <Tooltip.Arrow width={12} height={6} />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
