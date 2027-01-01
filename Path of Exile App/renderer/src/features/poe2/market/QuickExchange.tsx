import { useId, useState } from 'react';
import type { Item } from '@legacy/market/model.ts';
import { ArrowLeftRight } from '@/components/ui/icons';
import { Art } from './shared';
import { convertLeg, isStale, quoteRates } from './convert';

// Show enough precision for fractions of a Divine. Never reuse a rounded result as the input.
function quantity(value: number | null) {
  if (value == null) return '';
  return String(Number(value.toPrecision(6)));
}

export function QuickExchange({ currencies, quote }: { currencies: Item[]; quote: string }) {
  const hintId = useId();
  const rates = quoteRates(currencies, quote);
  const orbs = [rates.divine, rates.chaos, rates.exalted].filter(
    (item): item is Item => !!item && Number.isFinite(item.price) && (item.price ?? 0) > 0,
  );
  const [entry, setEntry] = useState<{ id: string; amount: string }>();
  if (orbs.length < 2) return null;
  const source = orbs.find(item => item.id === entry?.id) ?? orbs[0];
  const amount = entry?.id === source.id ? entry.amount : '1';
  // A native number field may silently drop a typed comma and turn 1,5 into 15.
  const input = amount.trim();
  const count = Number(input);
  const valid = /^(?:\d+\.?\d*|\.\d+)$/.test(input) && Number.isFinite(count) && count > 0;
  const invalid = !!amount && !valid;
  const stale = orbs.some(item => isStale(item));
  const fields = orbs.map(item => {
    const result = valid
      ? convertLeg({ currencyId: source.id, quantity: count }, orbs, item)
      : undefined;
    const active = item.id === source.id;
    const value = active ? amount : quantity(result?.converted ?? null);
    return { item, value, active, reason: result?.reason };
  });
  return (
    <section className="market-quick-exchange" aria-label="Quick exchange">
      <div className="market-quick-exchange-fields">
        {fields.map(({ item, value, active, reason }, index) => (
          <label key={item.id} data-source={active}>
            {index > 0 && <ArrowLeftRight size={15} aria-hidden />}
            <Art item={item} size={46} />
            <span>{item.name}</span>
            <input
              type="text"
              inputMode="decimal"
              aria-label={item.name + ' amount'}
              aria-describedby={hintId}
              aria-invalid={active && invalid}
              value={value}
              placeholder={reason ? 'Unavailable' : '—'}
              title={reason}
              onFocus={event => event.currentTarget.select()}
              onChange={event => setEntry({ id: item.id, amount: event.target.value })}
            />
          </label>
        ))}
      </div>
      <div className="market-quick-exchange-note" id={hintId}>
        {invalid ? <span role="alert">Use a positive number with a decimal point if needed, like 1.5.</span> :
          <span className="sr-only">Enter any amount to estimate its value in the other orbs.</span>}
        {stale && <span className="market-stale">Cached rates may be out of date</span>}
      </div>
      <span className="sr-only" role="status">
        {valid && fields.filter(field => !field.active)
          .map(({ value, item }) => item.name + ' ' + (value || 'unavailable')).join(', ')}
      </span>
    </section>
  );
}
